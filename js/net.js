// Transport layer. Production: PeerJS (WebRTC data channels, free public signaling broker).
// Test mode (?local in the URL): BroadcastChannel between tabs of one browser.
const NET = (() => {
  const PREFIX = 'fgshow-v1-';
  const LOCAL = new URLSearchParams(location.search).has('local');
  const PEER_OPTS = { debug: 1, config: { iceServers: [
    { urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' } ] } };

  // ---------------- server (TV) ----------------
  function serve(code, h){
    return LOCAL ? localServe(code,h) : peerServe(code,h);
  }
  function peerServe(code, h){
    let peer, dead=false;
    function start(){
      h.status('Connecting to matchmaking server…');
      peer = new Peer(PREFIX+code, PEER_OPTS);
      peer.on('open', ()=>h.status('ready'));
      peer.on('connection', c=>{
        const conn = { id: c.connectionId, send(o){ if(c.open) try{ c.send(o); }catch(e){ console.warn(e); } }, close(){ c.close(); }, _c:c };
        c.on('open', ()=>{
          h.connect(conn);
          c.on('data', d=>h.data(conn,d));
        });
        const gone=()=>{ if(conn._gone) return; conn._gone=true; h.close(conn); };
        c.on('close', gone); c.on('error', gone);
        // iceConnectionState failures do not always fire 'close'
        setTimeout(()=>{ const pc=c.peerConnection; if(pc) pc.addEventListener('iceconnectionstatechange',()=>{ if(['failed','closed','disconnected'].includes(pc.iceConnectionState)) setTimeout(()=>{ if(['failed','closed','disconnected'].includes(pc.iceConnectionState)) gone(); }, 4000); }); },0);
      });
      peer.on('disconnected', ()=>{ if(dead) return; h.status('Matchmaking server dropped, reconnecting… (games in progress keep working)'); setTimeout(()=>{ if(!peer.destroyed) try{ peer.reconnect(); }catch(e){} }, 2000); });
      peer.on('error', e=>{
        console.warn('peer error', e.type, e);
        if(e.type==='unavailable-id'){ h.status('Room code still registered from last session, retrying in 5s…'); try{peer.destroy();}catch(_){} setTimeout(start, 5000); }
        else if(e.type==='peer-unavailable'){ /* ignore */ }
        else if(['network','server-error','socket-error','socket-closed'].includes(e.type)){
          h.status('Matchmaking server unreachable, retrying…');
          setTimeout(()=>{ if(peer.destroyed) start(); else if(peer.disconnected) try{ peer.reconnect(); }catch(_){ start(); } }, 4000);
        } else h.status('Network error: '+e.type);
      });
    }
    start();
    return { stop(){ dead=true; peer.destroy(); } };
  }
  function localServe(code, h){
    const bc=new BroadcastChannel(PREFIX+code); const conns={};
    bc.onmessage=ev=>{ const m=ev.data;
      if(m.t==='hello'){ if(conns[m.cid]) return; const conn={id:m.cid, send(o){ bc.postMessage({t:'to',cid:m.cid,d:o}); }, close(){}}; conns[m.cid]=conn; bc.postMessage({t:'welcome',cid:m.cid}); h.connect(conn); }
      else if(m.t==='up' && conns[m.cid]) h.data(conns[m.cid], m.d);
      else if(m.t==='bye' && conns[m.cid]){ h.close(conns[m.cid]); delete conns[m.cid]; }
    };
    setTimeout(()=>h.status('ready'),50);
    bc.postMessage({t:'serverup'});
    return { stop(){ bc.close(); } };
  }

  // ---------------- client (phones / host) ----------------
  // h: { open(), data(msg), status(text) }
  function join(code, h){
    return LOCAL ? localJoin(code,h) : peerJoin(code,h);
  }
  function peerJoin(code, h){
    let peer=null, conn=null, closed=false, retryT=null, openT=null, last=Date.now(), tries=0;
    function start(){
      clearTimeout(retryT); clearTimeout(openT);
      if(peer) try{ peer.destroy(); }catch(e){}
      conn=null; tries++;
      h.status(tries>1?'Reconnecting…':'Connecting…');
      peer = new Peer(PEER_OPTS);
      peer.on('open', ()=>{
        const c = peer.connect(PREFIX+code, { reliable:true });
        c.on('open', ()=>{ conn=c; last=Date.now(); tries=0; clearTimeout(openT); h.status(''); h.open(); });
        c.on('data', d=>{ last=Date.now(); h.data(d); });
        c.on('close', fail); c.on('error', fail);
      });
      peer.on('error', e=>{ console.warn('peer error', e.type); if(e.type==='peer-unavailable') h.status('Game screen not found. Is the TV page open? Retrying…'); fail(); });
      openT=setTimeout(fail, 15000);
    }
    function fail(){ if(closed) return; conn=null; clearTimeout(retryT); retryT=setTimeout(start, Math.min(1500*tries, 6000)); }
    // watchdog: TV pings every 4s
    setInterval(()=>{ if(conn && Date.now()-last>14000){ console.warn('stale link'); fail(); } }, 3000);
    document.addEventListener('visibilitychange', ()=>{ if(!document.hidden && (!conn || !conn.open)) start(); });
    start();
    return { send(o){ if(conn && conn.open) { try{ conn.send(o); return true; }catch(e){} } return false; }, close(){ closed=true; if(peer) peer.destroy(); }, get up(){ return !!(conn&&conn.open); } };
  }
  function localJoin(code, h){
    const bc=new BroadcastChannel(PREFIX+code); const cid=U.uid(10); let up=false;
    bc.onmessage=ev=>{ const m=ev.data;
      if(m.t==='welcome' && m.cid===cid){ up=true; h.status(''); h.open(); }
      else if(m.t==='to' && m.cid===cid) h.data(m.d);
      else if(m.t==='serverup'){ up=false; bc.postMessage({t:'hello',cid}); }
    };
    h.status('Connecting…');
    bc.postMessage({t:'hello',cid});
    addEventListener('beforeunload', ()=>bc.postMessage({t:'bye',cid}));
    return { send(o){ if(!up) return false; bc.postMessage({t:'up',cid,d:o}); return true; }, close(){ bc.postMessage({t:'bye',cid}); bc.close(); }, get up(){ return up; } };
  }
  return { serve, join, LOCAL };
})();
