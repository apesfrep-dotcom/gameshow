// Transport layer.
// Production: MQTT over secure WebSocket through a free public broker (works on any Wi-Fi or cellular
// network, no peer-to-peer/NAT problems). The TV is the only "server"; every phone gets its own topic.
// Test mode (?local in the URL): BroadcastChannel between tabs of one browser.
const NET = (() => {
  const qs = new URLSearchParams(location.search);
  const LOCAL = qs.has('local');
  const BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt',
  ];
  // ?broker=<url> overrides (used for testing); ?b=<index> picks a listed broker (the TV puts it in the QR)
  const custom = qs.get('broker');
  let bIdx = Math.max(0, Math.min(BROKERS.length-1, +(qs.get('b')||0)));
  const brokerUrl = () => custom || BROKERS[bIdx];
  const ROOT = 'fgshow-v2/';
  const CHUNK = 60000;

  // ---------- chunking for big messages (content with photos) ----------
  function packets(obj){
    const s = JSON.stringify(obj);
    if (s.length <= CHUNK) return [s];
    const id = U.uid(6), n = Math.ceil(s.length/CHUNK), out = [];
    for (let i=0;i<n;i++) out.push(JSON.stringify({_k:id, i, n, d:s.slice(i*CHUNK,(i+1)*CHUNK)}));
    return out;
  }
  function assembler(){
    const parts = {};
    return raw => {
      let m; try { m = JSON.parse(raw); } catch(e) { return null; }
      if (!m || m._k === undefined) return m;
      const p = parts[m._k] || (parts[m._k] = {n:m.n, got:0, a:[]});
      if (p.a[m.i] === undefined) { p.a[m.i] = m.d; p.got++; }
      if (p.got < p.n) return null;
      delete parts[m._k];
      try { return JSON.parse(p.a.join('')); } catch(e) { return null; }
    };
  }
  function connectBroker(onStatus){
    const url = brokerUrl();
    const c = mqtt.connect(url, { clientId: 'fgs_'+U.uid(12), clean: true, keepalive: 20, reconnectPeriod: 2000, connectTimeout: 10000 });
    c.on('offline', ()=>onStatus('Reconnecting to the game relay…'));
    c.on('reconnect', ()=>onStatus('Reconnecting to the game relay…'));
    c.on('error', e=>{ console.warn('mqtt error', e && e.message); onStatus('Relay error ('+url.replace(/^wss?:\/\//,'')+'): '+(e && e.message || 'unknown')); });
    c.on('close', ()=>{ if(!c.connected) onStatus('Cannot reach the relay '+url.replace(/^wss?:\/\//,'').replace(/[:/].*$/,'')+', retrying…'); });
    return c;
  }

  // ---------------- server (TV) ----------------
  // h: { status(text), connect(conn), data(conn,msg), close(conn) }
  function serve(code, h){ return LOCAL ? localServe(code,h) : mqttServe(code,h); }
  function mqttServe(code, h){
    const base = ROOT+code+'/';
    const conns = {}; // cid -> {conn, last, asm}
    let c = null, ok = false;
    const pub = (topic, p, q=1) => { if (c && c.connected) c.publish(topic, p, {qos:q}); };
    function start(){
      ok = false;
      h.status('Connecting to the game relay…');
      c = connectBroker(h.status);
      const mine = c;
      // If this relay can't be reached, fail over to the next one (the QR code follows automatically).
      const failT = setTimeout(()=>{ if (!ok && !custom && mine === c) { mine.end(true); bIdx = (bIdx+1) % BROKERS.length; start(); } }, 12000);
      c.on('connect', ()=>{
        c.subscribe(base+'up/+', {qos:1}, err=>{
          if (err) { h.status('Relay subscribe failed: '+err.message); return; }
          ok = true; clearTimeout(failT);
          h.status('ready');
          pub(base+'serverup', '1');
        });
      });
      c.on('message', (topic, payload)=>{
        const cid = topic.slice((base+'up/').length); if (!cid) return;
        let x = conns[cid];
        const raw = payload.toString();
        if (!x) {
          const conn = { id: cid, send(o){ for (const p of packets(o)) pub(base+'down/'+cid, p); }, close(){} };
          x = conns[cid] = { conn, last: Date.now(), asm: assembler() };
          h.connect(conn);
          if (!raw.includes('"_open"')) conn.send({t:'_rejoin'}); // TV forgot this phone (restart/timeout): make it join again
        }
        x.last = Date.now();
        const m = x.asm(raw); if (!m) return;
        if (m.t === '_open') { x.conn.send({t:'_welcome'}); return; }
        if (m.t === '_bye') { delete conns[cid]; h.close(x.conn); return; }
        if (m.t === 'ping') return;
        h.data(x.conn, m);
      });
    }
    start();
    // drop phones that went quiet (they ping every 4s)
    setInterval(()=>{ const now=Date.now(); for (const [cid,x] of Object.entries(conns)) if (now-x.last > 25000) { delete conns[cid]; h.close(x.conn); } }, 5000);
    return { stop(){ c && c.end(true); } };
  }

  // ---------------- client (phones / host) ----------------
  // h: { open(), data(msg), status(text) }
  function join(code, h){ return LOCAL ? localJoin(code,h) : mqttJoin(code,h); }
  function mqttJoin(code, h){
    const base = ROOT+code+'/', cid = U.uid(10), up = base+'up/'+cid;
    const asm = assembler();
    let welcomed = false, last = Date.now(), helloT = null;
    h.status('Connecting…');
    const c = connectBroker(s=>{ welcomed=false; h.status(s); });
    const hello = ()=>{ if (c.connected) c.publish(up, JSON.stringify({t:'_open'}), {qos:1}); };
    c.on('connect', ()=>{
      h.status('Looking for the TV…');
      c.subscribe([base+'down/'+cid, base+'serverup'], {qos:1}, ()=>{ welcomed=false; hello(); });
    });
    c.on('message', (topic, payload)=>{
      if (topic === base+'serverup') { welcomed = false; hello(); return; }
      last = Date.now();
      const m = asm(payload.toString()); if (!m) return;
      if (m.t === '_rejoin') { welcomed = false; hello(); return; }
      if (m.t === '_welcome') { if (!welcomed) { welcomed = true; h.status(''); h.open(); } return; }
      if (!welcomed) { welcomed = true; h.status(''); h.open(); }
      h.data(m);
    });
    // keep saying hello until the TV answers; ping so the TV knows we're here
    setInterval(()=>{
      if (!c.connected) return;
      if (!welcomed) { hello(); h.status('Connected to relay, waiting for the TV to answer… ('+info()+'). Is the TV screen open?'); }
      else { c.publish(up, JSON.stringify({t:'ping'}), {qos:0}); if (Date.now()-last > 15000) { welcomed=false; hello(); } }
    }, 4000);
    document.addEventListener('visibilitychange', ()=>{ if (!document.hidden) { if (!c.connected) c.reconnect(); else { welcomed=false; hello(); } } });
    addEventListener('pagehide', ()=>{ try { c.publish(up, JSON.stringify({t:'_bye'}), {qos:0}); } catch(e){} });
    return {
      send(o){ if (!c.connected || !welcomed) return false; for (const p of packets(o)) c.publish(up, p, {qos:1}); return true; },
      close(){ c.end(true); },
      get up(){ return c.connected && welcomed; },
    };
  }

  // ---------------- local test transport ----------------
  function localServe(code, h){
    const bc=new BroadcastChannel(ROOT+code); const conns={};
    bc.onmessage=ev=>{ const m=ev.data;
      if(m.t==='hello'){ if(conns[m.cid]) return; const conn={id:m.cid, send(o){ bc.postMessage({t:'to',cid:m.cid,d:o}); }, close(){}}; conns[m.cid]=conn; bc.postMessage({t:'welcome',cid:m.cid}); h.connect(conn); }
      else if(m.t==='up' && conns[m.cid]) h.data(conns[m.cid], m.d);
      else if(m.t==='bye' && conns[m.cid]){ h.close(conns[m.cid]); delete conns[m.cid]; }
    };
    setTimeout(()=>h.status('ready'),50);
    bc.postMessage({t:'serverup'});
    return { stop(){ bc.close(); }, brokerIndex:null };
  }
  function localJoin(code, h){
    const bc=new BroadcastChannel(ROOT+code); const cid=U.uid(10); let up=false;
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

  // Extra query string the TV adds to join/host links so phones use the same relay.
  function linkParams(){ if (LOCAL) return '&local'; if (custom) return '&broker='+encodeURIComponent(custom); return bIdx ? '&b='+bIdx : ''; }
  const VERSION='v21';
  function info(){ return VERSION+' · relay '+(LOCAL?'local':(custom||BROKERS[bIdx]).replace(/^wss?:\/\//,'').replace(/[:/].*$/,'')); }
  return { serve, join, LOCAL, linkParams, info, VERSION };
})();
