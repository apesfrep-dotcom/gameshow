// Game engine. Runs ONLY on the TV page, which is the single source of truth.
// Phones and the host panel send inputs; the TV validates them and pushes state back.
const WEDGES = [500,900,300,'BANKRUPT',600,400,800,350,'LOSE A TURN',700,450,550,300,2500,400,650,500,250,750,350,600,'BANKRUPT',450,800];
const VOWELS = ['A','E','I','O','U'];
const ROUND_INFO = {
  price:  {name:'Price Guess',   rules:'A prize from the vault appears. Bid on your phone. Closest to the real price WITHOUT going over wins the prize!'},
  survey: {name:'Family Survey', rules:'We surveyed the family! Type the answer you think most people gave. The more people who said it, the more points you score.'},
  wheel:  {name:'Spin & Solve',  rules:'Spin the wheel, call a letter, build your bank. Solve the puzzle to keep it! Toss-ups: buzz in as soon as you know it.'},
  trivia: {name:'Family Trivia', rules:'Pick a category and value. Buzz in on your phone, then answer out loud. Wrong answers cost points! If a clue is about you, you sit that one out.'},
  tune:   {name:'Name That Carol', rules:'A holiday tune starts playing. Pick the song title on your phone as fast as you can. The faster you answer, the more points. One guess per song!'},
  photo:  {name:'Photo Mystery', rules:'A family photo slowly zooms out. Who is it? Pick the name on your phone. Faster = more points. If it is YOU, keep quiet and enjoy!'},
  pet:    {name:'Pet or Not?', rules:'A blurry pet slowly comes into focus. Which family pet is it? Careful: some are impostors from the internet! Tap your answer. The faster, the more points.'},
  poll:   {name:'Majority Rules', rules:'The family answered some quick questions. Predict how everyone voted! Pick the most popular answer, or guess the exact percentage.'},
  cases:  {name:'Case Finale',   rules:'The leader takes the hot seat: open presents, hear the Banker, then DEAL or NO DEAL. Everyone else bets on their phone: is the offer better than what is in the case? Every right call scores points!'},
};

const Game = (() => {
  const SKEY='fgs-state-v1';
  let C=Content.load();
  let S=null; const conns=new Map(); // connId -> {conn, role, pid}
  const listeners={change:[], fx:[], status:[]};
  const on=(ev,fn)=>listeners[ev].push(fn);
  const emit=(ev,...a)=>listeners[ev].forEach(f=>f(...a));
  let syncT=null, tossT=null, spinT=null, contentVer=1;

  function freshState(){ return { v:1, code:U.code(), key:U.uid(6), phase:'lobby', players:{}, order:[], rounds:{}, won:{}, wheelStart:0, created:Date.now() }; }
  function load(){
    let old=null; try{ const raw=localStorage.getItem(SKEY); if(raw){ old=JSON.parse(raw); } }catch(e){}
    const qs=new URLSearchParams(location.search);
    const stale = old && old.phase!=='lobby' && Date.now()-(old.savedAt||old.created||0) > 4*3600*1000;
    if(old && old.v===1 && !qs.has('new') && !stale){ S=old; return; }
    S=freshState(); if(old && old.code){ S.code=old.code; S.key=old.key; }
    FACES={}; saveFaces();
    if(qs.has('new')){ qs.delete('new'); history.replaceState(null,'',location.pathname+(qs.toString()?'?'+qs:'')); }
  }
  function save(){ S.savedAt=Date.now(); try{ localStorage.setItem(SKEY, JSON.stringify(S)); }catch(e){ console.warn(e); } }
  // selfies live outside S so host state messages stay small
  const FKEY='fgs-faces-v1'; let FACES={}; try{ FACES=JSON.parse(localStorage.getItem(FKEY)||'{}')||{}; }catch(e){}
  function saveFaces(){ try{ localStorage.setItem(FKEY, JSON.stringify(FACES)); }catch(e){ console.warn(e); } }
  function setLook(pid, m){
    const p=P(pid); if(!p) return;
    if(typeof m.face==='string' && /^data:image\/(jpeg|png|webp);base64,/.test(m.face) && m.face.length<90000){ FACES[pid]=m.face; saveFaces(); p.emoji=null; }
    else if(m.emoji){ delete FACES[pid]; saveFaces(); p.emoji=String(m.emoji).slice(0,8); }
    if(m.costume && Avatar.COSTUMES[m.costume]) p.costume=m.costume;
  }
  function avatar(pid, full){ const p=P(pid)||{}; return Avatar.svg(FACES[pid], p.costume, p.emoji, false, full); }
  function spot(pids, kind, text){ pids=(pids||[]).filter(x=>P(x)); if(pids.length) fx('spot',{pids, kind, text}); }
  function newGame(keepPlayers){
    const old=S; S=freshState(); S.code=old.code; S.key=old.key; if(!keepPlayers){ FACES={}; saveFaces(); }
    if(keepPlayers){ S.players=old.players; S.order=old.order; Object.values(S.players).forEach(p=>{ p.score=0; p.prizes=[]; }); }
    changed();
  }

  // ---------- helpers ----------
  const P = pid => S.players[pid];
  const R = () => S.rounds[S.phase];
  const plist = () => S.order.map(id=>S.players[id]).filter(Boolean);
  const connected = () => plist().filter(p=>p.on);
  const nameOf = pid => (P(pid)||{}).name || '?';
  function addScore(pid, n, why){ const p=P(pid); if(!p) return; p.score=(p.score||0)+n; }
  function lockedPids(names){ return plist().filter(p=>(names||[]).some(n=>U.sameName(n,p.name))).map(p=>p.pid); }
  function fx(name, data){ emit('fx', name, data); }
  function err(conn, msg){ conn.send({t:'err', msg}); }

  function changed(){ clearTimeout(syncT); syncT=setTimeout(sync, 15); }
  function sync(){
    save();
    emit('change', S, C);
    for(const [, c] of conns){
      if(c.role==='player') c.conn.send(playerView(c.pid));
      else if(c.role==='host') c.conn.send({t:'state', S, info:hostInfo()});
    }
  }

  // ---------- connections ----------
  function start(){
    load(); Object.values(S.players).forEach(p=>p.on=false); // phones reconnect on their own

    const srv=NET.serve(S.code, {
      status: s=>emit('status', s),
      connect: conn=>{ conns.set(conn.id, {conn, role:null}); },
      data: (conn, m)=>{ try{ handle(conn, m); }catch(e){ console.error(e); } },
      close: conn=>{ const c=conns.get(conn.id); conns.delete(conn.id); if(c && c.pid && P(c.pid)){ const still=[...conns.values()].some(x=>x.pid===c.pid); if(!still){ P(c.pid).on=false; changed(); } } },
    });
    setInterval(()=>{ for(const [,c] of conns) c.conn.send({t:'ping'}); }, 4000);
    resumeTimers();
    changed();
    return srv;
  }

  function handle(conn, m){
    const c=conns.get(conn.id); if(!c) return;
    if(m.t==='ping') return;
    const roster=()=>({t:'roster', title:C.title, names:(C.roster||[]).filter(n=>!plist().some(p=>p.on && U.norm(p.name)===U.norm(n)))});
    if(m.t==='hello'){ conn.send(roster()); return; }
    if(m.t==='join'){
      if(m.role==='host'){
        if(m.key!==S.key){ err(conn,'Wrong host key. Re-scan the host QR code on the TV.'); return; }
        c.role='host'; S.hostSeen=true; conn.send({t:'content', C:Content.lite(C), ver:contentVer}); changed(); return;
      }
      // player
      let pid=m.pid && P(m.pid) ? m.pid : null;
      const name=String(m.name||'').trim().slice(0,18);
      if(!pid){
        if(!name){ conn.send(roster()); return; }
        const same=plist().find(p=>U.norm(p.name)===U.norm(name));
        if(same){
          if(same.on && !m.force){ conn.send({t:'nametaken', name}); return; }
          pid=same.pid; // takeover (new phone / cleared browser)
        } else {
          pid=U.uid(); S.players[pid]={pid, name, score:0, prizes:[], on:true}; S.order.push(pid); setLook(pid,m); fx('join', name); spot([pid],'join',name+' is here!');
        }
      }
      // one live connection per player: drop older ones
      for(const [id,x] of conns) if(x.pid===pid && id!==conn.id){ x.conn.send({t:'err', msg:'You joined from another device.'}); x.pid=null; x.role=null; }
      c.role='player'; c.pid=pid; P(pid).on=true; if(m.face||m.emoji) setLook(pid,m);
      if(!FACES[pid] && !P(pid).emoji) conn.send({t:'needface'});
      conn.send({t:'joined', pid, code:S.code});
      changed(); return;
    }
    if(c.role==='player' && m.t==='look'){ setLook(c.pid, m); changed(); spot([c.pid],'join','Looking good, '+nameOf(c.pid)+'!'); return; }
    if(c.role==='player' && m.t==='in'){ playerInput(c.pid, m, conn); return; }
    if(c.role==='host' && m.t==='act'){ hostAct(m, conn); return; }
    if(c.role==='host' && m.t==='pushContent'){ setContent(m.C, true); conn.send({t:'toast', msg:'Content loaded on the TV ('+(m.C.prizes||[]).length+' prizes).'}); return; }
  }

  function setContent(newC, persist){
    C=Content.fix(newC); if(persist) Content.save(C); contentVer++;
    for(const [,c] of conns) if(c.role==='host') c.conn.send({t:'content', C:Content.lite(C), ver:contentVer});
    changed();
  }

  // ---------- host info (derived data the host panel needs) ----------
  function hostInfo(){
    const r=R(); const info={until: S.deadline ? S.deadline-Date.now() : null, plan: PLAN, conns:[...conns.values()].filter(c=>c.role==='player').length};
    if(S.phase==='price' && r && r.itemId){ const it=C.prizes.find(p=>p.id===r.itemId); info.price=it?it.price:null; info.winner=priceWinner(r); }
    if(S.phase==='wheel' && r && r.pzId){ const pz=C.puzzles.find(p=>p.id===r.pzId); info.answer=pz?pz.answer:''; }
    if(S.phase==='cases' && r && r.cases){ info.suggest=caseSuggest(r); }
    return info;
  }

  // ---------- views for phones ----------
  function playerView(pid){
    const p=P(pid); const r=R();
    const v={t:'state', title:C.title, phase:S.phase, until: S.deadlineShow&&S.deadline ? S.deadline-Date.now() : null, me:{name:p.name, score:p.score, prizes:p.prizes}, ui:{k:'wait', msg:'Eyes on the TV!'}};
    if(S.phase==='lobby') v.ui={k:'wait', msg:"You're in! Waiting for the host to start the show.", big:'🎄'};
    else if(S.phase==='scores'){ const rank=plist().slice().sort((a,b)=>b.score-a.score).findIndex(x=>x.pid===pid)+1; v.ui={k:'wait', msg:`You're in place #${rank} of ${plist().length}.`, big:'🏆'}; }
    else if(r && r.stage==='intro') v.ui={k:'wait', msg:ROUND_INFO[S.phase].rules, head:ROUND_INFO[S.phase].name};
    else if(S.phase==='price') v.ui=priceUi(r,pid);
    else if(S.phase==='survey') v.ui=surveyUi(r,pid);
    else if(S.phase==='wheel') v.ui=wheelUi(r,pid);
    else if(S.phase==='trivia') v.ui=triviaUi(r,pid);
    else if(S.phase==='cases') v.ui=casesUi(r,pid);
    else if(S.phase==='poll') v.ui=pollUi(r,pid);
    else if(S.phase==='tune'||S.phase==='photo'||S.phase==='pet') v.ui=quickUi(r,pid);
    return v;
  }

  // ---------- phase switching ----------
  function goPhase(ph){
    if(!['lobby','scores','price','survey','poll','tune','wheel','photo','pet','trivia','cases'].includes(ph)) return;
    S.phase=ph;
    if(ROUND_INFO[ph] && !S.rounds[ph]){ S.rounds[ph]=newRound(ph); fx('intro', {kind:ph, name:ROUND_INFO[ph].name}); }
    stopToss();
    if(ph==='scores'){ fx('fanfare'); const top=plist().slice().sort((a,b)=>b.score-a.score)[0]; if(top && top.score>0) spot([top.pid],'win','is in the lead!'); }
    changed();
  }
  function newRound(kind){ const r=newRound0(kind); r.count=0; r.usedIds=[]; return r; }
  function newRound0(kind){
    if(kind==='price') return {kind, stage:'intro', itemId:null, bids:{}, winner:null, note:''};
    if(kind==='survey') return {kind, stage:'intro', sid:null, answers:{}, match:{}, shown:[], done:[], strikes:false};
    if(kind==='wheel') return {kind, stage:'intro', pzId:null, used:[], rev:[], bank:{}, flash:'', solvedBy:null};
    if(kind==='trivia') return {kind, stage:'intro', board:null, cur:null, buzz:null, buzzOpen:false, locked:[], showAnswer:false, chooser:null};
    if(kind==='cases') return {kind, stage:'intro', player:null};
    if(kind==='poll') return {kind, stage:'intro', qid:null, picks:{}, winners:[]};
    if(kind==='tune'||kind==='photo'||kind==='pet') return {kind, stage:'intro', itemId:null, options:[], correct:-1, picks:{}, results:{}};
  }

  // ---------- host actions ----------
  function hostAct(m, conn){
    const a=m.a, r=R();
    switch(a){
      case 'phase': goPhase(m.phase); return;
      case 'adj': if(P(m.pid)){ addScore(m.pid, +m.n||0); fx(m.n>0?'ding':'buzz'); } break;
      case 'rename': if(P(m.pid) && m.name) P(m.pid).name=String(m.name).slice(0,18); break;
      case 'kick': if(P(m.pid)){ delete S.players[m.pid]; delete FACES[m.pid]; saveFaces(); S.order=S.order.filter(x=>x!==m.pid); for(const [,c] of conns) if(c.pid===m.pid){ c.conn.send({t:'kicked'}); c.pid=null; c.role=null; } } break;
      case 'givePrize': if(P(m.pid) && m.label) P(m.pid).prizes.push(String(m.label)); break;
      case 'newGame': newGame(!!m.keepPlayers); return;
      case 'resetRound': if(ROUND_INFO[S.phase]){ stopToss(); S.rounds[S.phase]=newRound(S.phase); } break;
      case 'begin': if(r && r.stage==='intro') r.stage='pick'; break;
      case 'auto.start': S.auto={on:true, paused:false, idx:0}; clearWait(); goPhase(PLAN[0][0]); return;
      case 'auto.pause': if(S.auto){ S.auto.paused=true; if(S.deadline){ S.auto.left=Math.max(0,S.deadline-Date.now()); S.deadline=null; } } break;
      case 'auto.resume': if(S.auto){ S.auto.paused=false; S.auto.on=true; if(S.auto.left!=null){ S.deadline=Date.now()+S.auto.left; S.auto.left=null; } } break;
      case 'auto.off': if(S.auto){ S.auto.on=false; } clearWait(); break;
      case 'auto.skip': S.deadline=Date.now()-1; S.skip=true; break;
      case 'auto.nextRound': clearWait(); endRound(); return;
      case 'sound': fx(m.name); return;
      case 'volume': { const v=Object.assign({music:0.5,sfx:2,musicOn:true}, S.vol||{}); if(m.music!=null) v.music=+m.music; if(m.sfx!=null) v.sfx=Math.max(0,Math.min(3,+m.sfx)); if(m.musicOn!=null) v.musicOn=!!m.musicOn; if(['spotify','mine','synth','off'].includes(m.src)) v.src=m.src; S.vol=v; } break;
      default:
        if(S.phase==='price') priceAct(r,m);
        else if(S.phase==='survey') surveyAct(r,m);
        else if(S.phase==='wheel') wheelAct(r,m);
        else if(S.phase==='trivia') triviaAct(r,m);
        else if(S.phase==='cases') casesAct(r,m);
        else if(S.phase==='poll') pollAct(r,m);
        else if(S.phase==='tune'||S.phase==='photo'||S.phase==='pet') quickAct(r,m);
    }
    changed();
  }
  function playerInput(pid, m, conn){
    const r=R(); if(!r || !P(pid)) return;
    if(S.phase==='price') priceIn(r,pid,m,conn);
    else if(S.phase==='survey') surveyIn(r,pid,m,conn);
    else if(S.phase==='wheel') wheelIn(r,pid,m,conn);
    else if(S.phase==='trivia') triviaIn(r,pid,m,conn);
    else if(S.phase==='cases') casesIn(r,pid,m,conn);
    else if(S.phase==='poll') pollIn(r,pid,m,conn);
    else if(S.phase==='tune'||S.phase==='photo'||S.phase==='pet') quickIn(r,pid,m);
    changed();
  }

  // ================= PRICE GUESS =================
  function priceWinner(r){
    const it=C.prizes.find(p=>p.id===r.itemId); if(!it) return null;
    let best=null; for(const [pid,b] of Object.entries(r.bids)){ if(b<=it.price && (best===null || b>r.bids[best])) best=pid; }
    return best;
  }
  function priceAct(r,m){
    if(m.a==='price.item'){ if(!C.prizes.find(p=>p.id===m.id)) return; Object.assign(r,{stage:'show', itemId:m.id, bids:{}, winner:null, note:''}); fx('whoosh'); }
    if(m.a==='price.open' && r.itemId){ r.stage='bid'; r.note=''; }
    if(m.a==='price.close' && r.stage==='bid'){ r.stage='reveal'; r.winner=priceWinner(r); fx('reveal');
      if(!r.winner && Object.keys(r.bids).length) r.note='Everyone went over!'; }
    if(m.a==='price.rebid'){ r.stage='bid'; r.bids={}; r.winner=null; r.note='Everyone went over! Bid again, lower this time.'; fx('buzz'); }
    if(m.a==='price.award'){
      const pid=m.pid||r.winner; const it=C.prizes.find(p=>p.id===r.itemId); if(!pid||!P(pid)||!it) return;
      const exact = r.bids[pid]===it.price;
      addScore(pid, C.pointValues.priceWin + (exact?C.pointValues.priceExact:0));
      P(pid).prizes.push(it.name); S.won[it.id]=pid; r.winner=pid; r.stage='awarded'; r.exact=exact; fx('fanfare'); spot([pid],'win','wins '+it.name+'!');
    }
  }
  function priceIn(r,pid,m,conn){
    if(m.k!=='bid' || r.stage!=='bid') return;
    const v=Math.round(Number(m.v)); if(!(v>=0) || v>1e7){ err(conn,'Enter a dollar amount'); return; }
    const clash=Object.entries(r.bids).find(([o,b])=>o!==pid && b===v);
    if(clash){ err(conn, `${nameOf(clash[0])} already bid $${v}. Pick a different amount!`); return; }
    r.bids[pid]=v;
  }
  function priceUi(r,pid){
    const it=C.prizes.find(p=>p.id===r.itemId);
    if(r.stage==='bid') return {k:'bid', item:it?it.name:'', mine:r.bids[pid]??null, note:r.note};
    if(r.stage==='reveal'||r.stage==='awarded'){ const w=r.winner===pid; return {k:'wait', big: w?'🎉':'👀', msg: w?(r.stage==='awarded'?`You won the ${it.name}!`:'You might be the winner…'):'Watch the TV for the reveal!', sub: r.bids[pid]!=null?`Your bid: $${r.bids[pid]}`:''}; }
    return {k:'wait', msg:'Next item coming up. Get your bidding thumbs ready!', big:'🏷️'};
  }

  // ================= FAMILY SURVEY =================
  function curSurvey(r){ return C.surveys.find(s=>s.id===r.sid); }
  function surveyAct(r,m){
    if(m.a==='survey.pick'){ const s=C.surveys.find(x=>x.id===m.id); if(!s) return; Object.assign(r,{stage:'show', sid:s.id, answers:{}, match:{}, shown:s.answers.map(()=>false), done:s.answers.map(()=>false), strikes:false}); fx('whoosh'); }
    const s=curSurvey(r); if(!s) return;
    if(m.a==='survey.open'){ r.stage='answer'; }
    if(m.a==='survey.close' && r.stage==='answer'){ r.stage='judge';
      for(const [pid,txt] of Object.entries(r.answers)){ r.match[pid]=s.answers.findIndex(a=>U.similar(txt,a.text) || (a.alts||[]).some(x=>U.similar(txt,x))); }
    }
    if(m.a==='survey.match'){ if(r.answers[m.pid]!==undefined && !(r.match[m.pid]>=0 && r.done[r.match[m.pid]])) r.match[m.pid]=+m.idx; }
    if(m.a==='survey.reveal' || m.a==='survey.revealNext'){
      if(r.stage==='answer') surveyAct(r,{a:'survey.close'});
      let i = m.a==='survey.reveal' ? +m.idx : (()=>{ for(let j=s.answers.length-1;j>=0;j--) if(!r.shown[j]) return j; return -1; })();
      if(i<0 || i>=s.answers.length || r.shown[i]) return;
      r.shown[i]=true; r.stage='judge';
      if(!r.done[i]){ r.done[i]=true; const pts=s.answers[i].count*C.pointValues.surveyPerVote; for(const [pid,idx] of Object.entries(r.match)) if(idx===i) addScore(pid,pts); }
      fx('ding'); spot(Object.keys(r.match).filter(p=>r.match[p]===i).slice(0,4),'win','“'+s.answers[i].text+'”');
    }
    if(m.a==='survey.strikes'){ r.strikes=true; r.stage='done'; fx('buzz'); }
  }
  function surveyIn(r,pid,m,conn){ if(m.k==='answer' && r.stage==='answer'){ const t=String(m.v||'').trim().slice(0,60); if(t) r.answers[pid]=t; } }
  function surveyUi(r,pid){
    const s=curSurvey(r);
    if(r.stage==='answer') return {k:'text', head:'Family Survey', prompt:s.q, mine:r.answers[pid]||'', placeholder:'Your answer'};
    if(r.stage==='judge'||r.stage==='done'){ const i=r.match[pid]; const got = i>=0 && r.shown[i];
      return {k:'wait', big: got?'✅':(r.strikes&&r.answers[pid]&&!(i>=0)?'❌':'👀'), msg: r.answers[pid]?`You said: "${r.answers[pid]}"`:'You did not answer this one.', sub: got?`On the board! +${s.answers[i].count*C.pointValues.surveyPerVote}`:'' }; }
    return {k:'wait', msg:'Survey question coming up…', big:'📋'};
  }

  // ================= SPIN & SOLVE =================
  function curPz(r){ return C.puzzles.find(p=>p.id===r.pzId); }
  function pzLetters(pz){ return [...new Set(U.letters(pz.answer).replace(/[0-9]/g,'').split(''))]; }
  function remaining(r,pz,kind){ return pzLetters(pz).filter(L=>!r.rev.includes(L) && (kind==='v'?VOWELS.includes(L):kind==='c'?!VOWELS.includes(L):true)); }
  function nextTurn(r){
    const order=r.order.filter(id=>P(id) && P(id).on);
    if(!order.length){ r.turn=null; return; }
    const i=order.indexOf(r.turn); r.turn=order[(i+1)%order.length]; r.sub='choose';
  }
  function solved(r, pid, pts){
    const pz=curPz(r); r.rev=pzLetters(pz); r.stage='solved'; r.solvedBy=pid; r.sub=null; stopToss();
    if(pid){ addScore(pid, pts); r.flash=`${nameOf(pid)} solved it! +${U.fmt(pts)}`; } else r.flash='The answer was…';
    fx('fanfare'); if(pid) spot([pid],'win','solved it!');
  }
  function wheelAct(r,m){
    if(m.a==='wheel.pick'){
      const pz=C.puzzles.find(p=>p.id===m.id); if(!pz) return; stopToss();
      const locked=lockedPids(pz.lockout);
      Object.assign(r,{stage:'play', pzId:pz.id, mode:m.mode==='tossup'?'tossup':'turns', used:[], rev:[], bank:{}, flash:'', solvedBy:null, sub:'choose', spin:null, locked, buzz:null, running:false});
      if(r.mode==='turns'){
        r.order=S.order.filter(id=>!locked.includes(id));
        const on=r.order.filter(id=>P(id).on); r.turn=on.length? on[S.wheelStart % on.length] : null; S.wheelStart++;
      }
      fx('whoosh'); return;
    }
    const pz=curPz(r); if(!pz) return;
    if(m.a==='wheel.skip' && r.mode==='turns' && r.stage==='play'){ r.flash=`Skipping ${nameOf(r.turn)}`; nextTurn(r); }
    if(m.a==='wheel.turn' && P(m.pid)){ r.turn=m.pid; r.sub='choose'; }
    if(m.a==='wheel.give' && r.stage==='play'){ const pts = r.mode==='tossup'?C.pointValues.tossup:Math.max(r.bank[m.pid]||0,C.pointValues.minSolve); solved(r, m.pid, pts); }
    if(m.a==='wheel.revealAll'){ solved(r, null, 0); }
    if(m.a==='wheel.letter'){ const L=String(m.L||'').toUpperCase(); if(/^[A-Z]$/.test(L) && !r.used.includes(L)){ r.used.push(L); if(pzLetters(pz).includes(L)){ r.rev.push(L); fx('ding'); } } }
    if(r.mode==='tossup'){
      if(m.a==='wheel.go' && r.stage==='play'){ r.buzz=null; startToss(); }
      if(m.a==='wheel.pause'){ stopToss(); }
      if(m.a==='wheel.judge' && r.buzz){ if(m.ok) solved(r, r.buzz, C.pointValues.tossup); else tossWrong(r); }
    }
  }
  function tossWrong(r){ spot([r.buzz],'lose','Not quite!'); r.locked.push(r.buzz); r.flash=`Not quite, ${nameOf(r.buzz)}!`; r.buzz=null; r.guess=''; fx('buzz'); startToss(); }
  function startToss(){
    const r=S.rounds.wheel; stopToss(); if(!r||r.mode!=='tossup'||r.stage!=='play') return; r.running=true;
    tossT=setInterval(()=>{
      if(S.phase!=='wheel' || r.stage!=='play' || r.buzz){ stopToss(); return; }
      const pz=curPz(r); const left=remaining(r,pz);
      if(left.length<=1){ stopToss(); r.flash='Last chance… buzz in!'; changed(); return; }
      const L=left[Math.floor(Math.random()*left.length)]; r.rev.push(L); fx('tick'); changed();
    }, 1600);
  }
  function stopToss(){ clearInterval(tossT); tossT=null; const r=S&&S.rounds.wheel; if(r) r.running=false; }
  function landSpin(){
    const r=S.rounds.wheel; if(!r || r.sub!=='spinning') return; clearTimeout(spinT);
    const w=WEDGES[r.spin.idx]; const pid=r.turn;
    if(w==='BANKRUPT'){ r.bank[pid]=0; r.flash=`BANKRUPT! Sorry ${nameOf(pid)}.`; fx('bankrupt'); spot([pid],'lose','BANKRUPT!'); nextTurn(r); }
    else if(w==='LOSE A TURN'){ r.flash=`${nameOf(pid)} loses a turn.`; fx('buzz'); nextTurn(r); }
    else { r.sub='consonant'; r.flash=`$${w}! Pick a consonant.`; }
    changed();
  }
  function wheelIn(r,pid,m,conn){
    if(r.stage!=='play') return; const pz=curPz(r); if(!pz) return;
    const answerLetters=U.letters(pz.answer);
    if(r.mode==='tossup'){
      if(m.k==='buzz'){ if(r.buzz || r.locked.includes(pid)){ return; } r.buzz=pid; r.guess=''; stopToss(); r.flash=`${nameOf(pid)} buzzed in!`; fx('buzzIn'); }
      if(m.k==='guess' && r.buzz===pid){ r.guess=String(m.v||'').slice(0,80);
        if(U.letters(m.v)===answerLetters) solved(r,pid,C.pointValues.tossup); else tossWrong(r); }
      return;
    }
    if(r.turn!==pid) return;
    if(m.k==='spin' && r.sub==='choose' && remaining(r,pz,'c').length){
      const idx=Math.floor(Math.random()*WEDGES.length); r.spin={idx, at:Date.now(), dur:4800, turns:3+Math.random()*2}; r.sub='spinning'; r.flash='';
      fx('spin', r.spin); clearTimeout(spinT); spinT=setTimeout(landSpin, r.spin.dur+300);
    }
    if(m.k==='vowel' && r.sub==='choose' && (r.bank[pid]||0)>=C.pointValues.vowelCost && remaining(r,pz,'v').length){ r.sub='vowel'; }
    if(m.k==='solve' && (r.sub==='choose')){ r.sub='solve'; }
    if(m.k==='cancel' && (r.sub==='solve'||r.sub==='vowel')){ r.sub='choose'; }
    if(m.k==='letter' && (r.sub==='consonant'||r.sub==='vowel')){
      const L=String(m.v||'').toUpperCase(); if(!/^[A-Z]$/.test(L)) return;
      const isV=VOWELS.includes(L); if(isV!==(r.sub==='vowel')) return;
      if(r.used.includes(L)){ err(conn,`${L} was already called!`); return; }
      r.used.push(L); if(isV) r.bank[pid]=(r.bank[pid]||0)-C.pointValues.vowelCost;
      const n=[...answerLetters].filter(x=>x===L).length;
      if(n>0){ r.rev.push(L); if(!isV){ const val=WEDGES[r.spin.idx]; r.bank[pid]=(r.bank[pid]||0)+val*n; }
        r.flash = `${n===1?'There is one':'There are '+n} ${L}${n===1?'':"'s"}!`; r.sub='choose'; fx('ding');
        if(remaining(r,pz).length===0){ solved(r,pid,Math.max(r.bank[pid]||0,C.pointValues.minSolve)); }
      } else { r.flash=`No ${L}. Next player!`; fx('buzz'); nextTurn(r); }
    }
    if(m.k==='guess' && r.sub==='solve'){
      if(U.letters(m.v)===answerLetters) solved(r,pid,Math.max(r.bank[pid]||0,C.pointValues.minSolve));
      else { r.flash=`"${String(m.v).slice(0,40)}" is not it!`; fx('buzz'); nextTurn(r); }
    }
  }
  function wheelUi(r,pid){
    if(r.stage!=='play') return r.stage==='solved' ? {k:'wait', big:r.solvedBy===pid?'🎉':'🧩', msg:r.flash} : {k:'wait', msg:'Puzzle coming up…', big:'🎡'};
    const pz=curPz(r);
    if(r.mode==='tossup'){
      if((r.locked||[]).includes(pid)) return {k:'wait', big:'🙊', msg: lockedPids(pz.lockout).includes(pid)?'This puzzle came from you, so you sit this one out!':'You already guessed. Sit tight!'};
      if(r.buzz===pid) return {k:'solve', head:'You buzzed in! Solve it:', canCancel:false};
      if(r.buzz) return {k:'wait', big:'⏳', msg:`${nameOf(r.buzz)} is guessing…`};
      return {k:'buzz', label:'BUZZ', enabled:true, head:'Know it? Buzz in!'};
    }
    if(!r.order.includes(pid)) return {k:'wait', big:'🙊', msg:'This puzzle came from you, so you sit this one out!'};
    if(r.turn!==pid) return {k:'wait', big:'🎡', msg:`${nameOf(r.turn)} is spinning.`, sub:`Your bank this puzzle: $${U.fmt(r.bank[pid]||0)}`};
    const bank=r.bank[pid]||0;
    if(r.sub==='choose') return {k:'wheelTurn', bank, canSpin:remaining(r,pz,'c').length>0, canVowel:bank>=C.pointValues.vowelCost && remaining(r,pz,'v').length>0, vowelCost:C.pointValues.vowelCost, flash:r.flash};
    if(r.sub==='spinning') return {k:'wait', big:'🌀', msg:'Spinning…'};
    if(r.sub==='consonant') return {k:'letters', head:`$${WEDGES[r.spin.idx]} per letter. Pick a consonant:`, letters:'BCDFGHJKLMNPQRSTVWXYZ'.split(''), used:r.used};
    if(r.sub==='vowel') return {k:'letters', head:`Buy a vowel ($${C.pointValues.vowelCost}):`, letters:VOWELS, used:r.used, canCancel:true};
    if(r.sub==='solve') return {k:'solve', head:'Type the full answer:', canCancel:true};
    return {k:'wait', msg:''};
  }

  // ================= FAMILY TRIVIA =================
  function buildBoard(catIdx){
    const cats=(catIdx&&catIdx.length?catIdx.map(i=>C.trivia.categories[i]):C.trivia.categories).filter(c=>c && c.clues.length).slice(0,6);
    return {cats:cats.map(c=>({name:c.name, clues:c.clues.slice(0,5).map((q,i)=>({clue:q.clue, answer:q.answer, value:q.value||200*(i+1), lockout:q.lockout||[], used:false}))}))};
  }
  function triviaAct(r,m){
    if(m.a==='trivia.setup'){ r.board=buildBoard(m.cats); r.stage='board'; r.cur=null; fx('whoosh'); return; }
    if(!r.board) return;
    if(m.a==='trivia.clue'){ const q=(r.board.cats[m.c]||{}).clues?.[m.i]; if(!q) return;
      Object.assign(r,{stage:'clue', cur:{c:m.c,i:m.i}, buzz:null, buzzOpen:false, locked:lockedPids(q.lockout), showAnswer:false, lastWrong:null}); fx('whoosh'); }
    const q=r.cur && r.board.cats[r.cur.c].clues[r.cur.i];
    if(m.a==='trivia.open' && q && r.stage==='clue' && !r.showAnswer){ r.buzzOpen=true; r.buzz=null; }
    if(m.a==='trivia.right' && q && r.buzz){ spot([r.buzz],'win','+'+q.value); addScore(r.buzz,q.value); r.chooser=r.buzz; r.showAnswer=true; r.buzzOpen=false; q.used=true; fx('ding'); }
    if(m.a==='trivia.wrong' && q && r.buzz){ spot([r.buzz],'lose','−'+q.value); addScore(r.buzz,-q.value); r.locked.push(r.buzz); r.lastWrong=r.buzz; r.buzz=null; r.buzzOpen=true; fx('buzz'); }
    if(m.a==='trivia.reveal' && q){ r.showAnswer=true; r.buzzOpen=false; q.used=true; fx('reveal'); }
    if(m.a==='trivia.board'){ if(q) q.used=true; r.stage='board'; r.cur=null; r.buzz=null; r.buzzOpen=false; }
  }
  function triviaIn(r,pid,m){
    if(m.k==='pickclue' && r.stage==='board' && r.chooser===pid){ const q=r.board.cats[m.c]?.clues[m.i]; if(q && !q.used) triviaAct(r,{a:'trivia.clue',c:+m.c,i:+m.i}); return; }
    if(m.k==='buzz' && r.stage==='clue' && r.buzzOpen && !r.buzz && !r.locked.includes(pid)){ r.buzz=pid; r.buzzOpen=false; fx('buzzIn'); }
  }
  function triviaUi(r,pid){
    if(r.stage==='board'||!r.cur){
      if(r.chooser===pid && r.board) return {k:'board', head:'You have control! Pick the next clue:', cats:r.board.cats.map(c=>({name:c.name, clues:c.clues.map(q=>q.used?0:q.value)}))};
      return {k:'wait', big:'🧠', msg: r.chooser?`${nameOf(r.chooser)} is picking the next clue.`:'Picking a clue…'};
    }
    const q=r.board.cats[r.cur.c].clues[r.cur.i];
    if(r.showAnswer) return {k:'wait', big:'💡', msg:'Answer is on the TV.'};
    if(lockedPids(q.lockout).includes(pid)) return {k:'wait', big:'🙊', msg:"This one's about you. Sit tight and enjoy the show!"};
    if(r.buzz===pid) return {k:'wait', big:'🎤', msg:'You buzzed first! Say your answer out loud.'};
    if(r.locked.includes(pid)) return {k:'buzz', label:'LOCKED', enabled:false, head:'You already took a shot at this one.'};
    if(r.buzz) return {k:'buzz', label:'WAIT', enabled:false, head:`${nameOf(r.buzz)} buzzed in first.`};
    if(!r.buzzOpen) return {k:'buzz', label:'WAIT', enabled:false, head:'Buzzers open after the host reads the clue.'};
    return {k:'buzz', label:'BUZZ', enabled:true, head:'Buzz in!'};
  }

  // ================= CASE FINALE =================
  function sched(n){ let rem=n-2, k=Math.max(1,Math.ceil(rem/3)); const a=[]; while(rem>0){ const x=Math.min(k,rem); a.push(x); rem-=x; k=Math.max(1,k-1); } return a; }
  function caseSuggest(r){
    if(!r.cases) return null; const left=r.cases.filter(c=>!c.opened);
    const ev=left.reduce((s,c)=>s+(+c.value||0),0)/Math.max(1,left.length);
    const factor=Math.min(0.95, 0.45+0.15*(r.roundIdx||0));
    const target=ev*factor; let closest=null;
    const fresh=left.filter(c=>c.n!==r.mine && !(r.offers||[]).includes(c.label)); for(const c of (fresh.length?fresh:left)) if(c.n!==r.mine && (!closest || Math.abs(c.value-target)<Math.abs(closest.value-target))) closest=c;
    return {ev:Math.round(ev), target:Math.round(target), closest: closest?closest.label:''};
  }
  function casesAct(r,m){
    if(m.a==='cases.start'){
      const pid=m.pid || plist().slice().sort((a,b)=>b.score-a.score)[0]?.pid; if(!pid) return;
      const items=C.cases.filter(c=>c.label); if(items.length<3) return;
      const sh=U.shuffle(items);
      Object.assign(r,{stage:'pick', player:pid, cases:sh.map((c,i)=>({n:i+1, label:c.label, value:+c.value||0, opened:false})), mine:null, sched:sched(sh.length), roundIdx:0, toOpen:0, offer:null, offers:[], result:null, flash:'', bets:{}, betRes:null});
      r.ladder=items.slice().sort((a,b)=>(+a.value)-(+b.value)).map(c=>({label:c.label, value:+c.value||0}));
      fx('whoosh'); return;
    }
    if(!r.cases) return;
    if(m.a==='cases.offer' && r.stage==='offer' && m.text){ r.offer={text:String(m.text).slice(0,60)}; r.offers.push(r.offer.text); fx('phone'); }
    if(m.a==='cases.skipOffer' && r.stage==='offer'){ nextCaseRound(r); }
    if(m.a==='cases.award' && r.result){ const p=P(r.player); if(p && !r.awarded){ p.prizes.push(r.result.text); r.awarded=true; fx('fanfare'); spot([r.player],'win','wins '+r.result.text+'!'); } }
  }
  function nextCaseRound(r){ r.roundIdx++; r.offer=null; r.toOpen=r.sched[r.roundIdx]||1; r.stage='open'; r.flash=''; }
  function betKey(r){ return r.stage==='offer'&&r.offer ? 'o'+(r.offers.length-1) : r.stage==='final' ? 'f' : null; }
  function valOf(r,label){ const x=(r.ladder||[]).find(c=>c.label===label); return x?x.value:null; }
  // everyone not in the hot seat bets: offer vs case (or, at the end, their case vs the last case)
  function settleBets(r){
    if(r.betRes) return; const mine=r.cases.find(c=>c.n===r.mine); const pts=C.pointValues.caseBet||200; const res={};
    const add=(pid,ok)=>{ const o=res[pid]||(res[pid]={right:0,total:0,pts:0}); o.total++; if(ok){ o.right++; o.pts+=pts; } };
    r.offers.forEach((t,i)=>{ const ov=valOf(r,t), mv=mine.value; const b=r.bets['o'+i]; if(!b||ov==null) return;
      for(const pid in b){ add(pid, b[pid]===0 ? ov>=mv : mv>=ov); } });
    if(r.bets.f && r.finalOther!=null){ const ov=r.cases.find(c=>c.n===r.finalOther).value; for(const pid in r.bets.f){ add(pid, r.bets.f[pid]===0 ? mine.value>=ov : ov>=mine.value); } }
    for(const pid in res) if(res[pid].pts) addScore(pid,res[pid].pts,'case bets');
    r.betRes=res; const winners=Object.keys(res).filter(pid=>res[pid].pts).sort((a,b)=>res[b].pts-res[a].pts);
    if(winners.length) setTimeout(()=>{ spot(winners.slice(0,4),'win','called it!'); changed(); },3500);
  }
  function casesIn(r,pid,m){
    if(!r.cases) return;
    if(pid!==r.player){ const k=betKey(r); if(k && m.k==='choose' && (m.v===0||m.v===1)){ (r.bets[k]||(r.bets[k]={}))[pid]=m.v; } return; }
    const cs=n=>r.cases.find(c=>c.n===+n);
    if(m.k==='pick' && r.stage==='pick' && cs(m.v)){ r.mine=+m.v; r.stage='open'; r.toOpen=r.sched[0]; r.flash=`${nameOf(pid)} keeps case #${m.v}`; fx('reveal'); }
    else if(m.k==='open' && r.stage==='open'){ const c=cs(m.v); if(!c||c.opened||c.n===r.mine) return;
      c.opened=true; r.toOpen--; r.lastOpened=c.n;
      const sorted=r.ladder.map(x=>x.value); const hi = c.value >= sorted[Math.floor(sorted.length*0.66)];
      r.flash=`Case #${c.n}: ${c.label}`; fx(hi?'buzz':'ding');
      const othersLeft=r.cases.filter(x=>!x.opened && x.n!==r.mine).length;
      if(othersLeft<=1){ r.stage='final'; r.finalOther=r.cases.find(x=>!x.opened && x.n!==r.mine).n; r.flash+=' … Final decision!'; }
      else if(r.toOpen<=0){ r.stage='offer'; r.offer=null; }
    }
    else if(r.stage==='offer' && r.offer && (m.k==='deal'||m.k==='nodeal')){
      if(m.k==='deal'){ const mine=cs(r.mine); r.result={how:'deal', text:r.offer.text, inCase:mine.label}; r.stage='done'; settleBets(r); r.flash='DEAL!'; fx('fanfare'); }
      else { r.flash='NO DEAL!'; fx('whoosh'); nextCaseRound(r); }
    }
    else if(r.stage==='final' && (m.k==='keep'||m.k==='swap')){
      const other=r.cases.find(x=>!x.opened && x.n!==r.mine); const mine=cs(r.mine);
      const final = m.k==='swap'?other:mine; const lost = m.k==='swap'?mine:other;
      r.result={how:m.k, text:final.label, other:lost.label, caseN:final.n}; r.cases.forEach(c=>c.opened=true); r.stage='done'; settleBets(r); r.flash=m.k==='swap'?'Swapped!':'Kept the case!'; fx('fanfare');
    }
  }
  function casesUi(r,pid){
    if(!r.cases || r.stage==='intro') return {k:'wait', big:'💼', msg:'The Case Finale is about to begin!'};
    const me=pid===r.player;
    if(r.stage==='done'){ const br=r.betRes&&r.betRes[pid];
      return {k:'wait', big:me?'🎁':'👏', msg: me?`You won: ${r.result.text}!`:`${nameOf(r.player)} won: ${r.result.text}`, sub: (r.result.how==='deal'?`The case had: ${r.result.inCase}. `:'')+(br?`Your bets: ${br.right} of ${br.total} right, +${br.pts} points`:'')}; }
    if(!me){ const k=betKey(r); const who=nameOf(r.player);
      if(k==='f'){ const o=r.finalOther; return {k:'choose', head:`Bet! ${who} has case #${r.mine}`, prompt:'Which present has the better prize?', options:[`${who}'s case #${r.mine}`, `The last case #${o}`], mine:r.bets.f?.[pid]}; }
      if(k) return {k:'choose', head:`Bet! The Banker offers: ${r.offer.text}`, prompt:`Is the offer better than what's in ${who}'s case?`, options:['🤝 The OFFER is better','🎁 The CASE is better'], mine:r.bets[k]?.[pid]};
      return {k:'wait', big:'🎁', msg:`${who} is in the hot seat!`, sub:"When the Banker calls, you'll bet: is the offer better than their case? Right calls score points."}; }
    const cases=r.cases.map(c=>({n:c.n, opened:c.opened}));
    if(r.stage==='pick') return {k:'cases', head:'Pick YOUR case to keep', cases, mine:null, mode:'pick'};
    if(r.stage==='open') return {k:'cases', head:`Open ${r.toOpen} more case${r.toOpen===1?'':'s'}`, cases, mine:r.mine, mode:'open', flash:r.flash};
    if(r.stage==='offer') return r.offer ? {k:'deal', offer:r.offer.text} : {k:'wait', big:'📞', msg:'The Banker is calling…'};
    if(r.stage==='final') return {k:'final', mine:r.mine, other:r.cases.find(x=>!x.opened && x.n!==r.mine).n};
    return {k:'wait', msg:''};
  }

  // ================= NAME THAT CAROL + PHOTO MYSTERY (speed multiple choice) =================
  const QUICK_MS=20000;
  const qms=r=>r.kind==='pet'?10000:QUICK_MS, qpause=(r,ms)=>r.kind==='pet'?Math.round(ms*0.55):ms;
  // random order, retrying so the same person (or same owner's pets / two impostors) never come back to back
  function spread(items, key){ let best=U.shuffle(items), bad=Infinity;
    for(let t=0;t<200 && bad>0;t++){ const o=U.shuffle(items); let b=0; for(let i=1;i<o.length;i++) if(key(o[i])===key(o[i-1])) b++; if(b<bad){ bad=b; best=o; } }
    return best; }
  function quickPick(r, id){
    if(r.kind==='tune'){
      const t=CAROLS.find(x=>x.id===id); if(!t) return false;
      const others=U.shuffle(CAROLS.filter(x=>x.id!==id)).slice(0,3).map(x=>x.title);
      const opts=U.shuffle([t.title,...others]); Object.assign(r,{itemId:id, options:opts, correct:opts.indexOf(t.title), lock:[]});
    } else if(r.kind==='pet'){
      const pt=(C.pets||[]).find(x=>x.id===id); if(!pt) return false;
      const IMP='🚫 Impostor!';
      const names=[...new Set((C.pets||[]).filter(x=>x.ours!==false && x.name).map(x=>x.name.trim()))];
      const right = pt.ours===false ? IMP : pt.name;
      // impostors can name a look-alike family pet that must appear as a choice (pt.decoy)
      const decoy = pt.ours===false && pt.decoy && names.find(n=>U.sameName(n,pt.decoy));
      const others=(decoy?[decoy]:[]).concat(U.shuffle(names.filter(n=>n!==right && n!==decoy))).slice(0, pt.ours===false?3:2);
      const opts = pt.ours===false ? U.shuffle([IMP,...others]) : U.shuffle([right,...others,IMP]);
      Object.assign(r,{itemId:id, options:opts, correct:opts.indexOf(right), lock:[], answerText: pt.ours===false ? 'IMPOSTOR! Not one of ours.' : `That's ${pt.name}!${pt.owner?' ('+pt.owner+"'s)":''}`,
        zoom:{x:pt.fx!=null?pt.fx:50, y:pt.fy!=null?pt.fy:40, Z:pt.z||2.6, blur:30, ease:1.5}});
    } else {
      const ph=(C.mysteries||[]).find(x=>x.id===id); if(!ph) return false;
      const pool=[...new Set([...(C.roster||[]), ...plist().map(p=>p.name), ...(C.mysteries||[]).map(x=>x.who)].map(n=>String(n||'').trim()).filter(Boolean))]
        .filter(n=>!U.sameName(n,ph.who));
      const opts=U.shuffle([ph.who,...U.shuffle(pool).slice(0,3)]);
      Object.assign(r,{itemId:id, options:opts, correct:opts.indexOf(ph.who), lock:lockedPids([ph.who]), zoom: ph.hard ? {x:ph.fx!=null?ph.fx:20+Math.random()*60, y:ph.fy!=null?ph.fy:15+Math.random()*50, Z:14, blur:14, ease:2.2} : {x:20+Math.random()*60, y:15+Math.random()*50, Z:7, blur:0, ease:1}});
    }
    Object.assign(r,{stage:'show', picks:{}, results:{}, startAt:null}); return true;
  }
  function quickAct(r,m){
    if(m.a==='quick.pick'){ if(quickPick(r,m.id)) fx('whoosh'); return; }
    if(!r.itemId) return;
    if(m.a==='quick.open' && r.stage==='show'){ r.stage='answer'; r.startAt=Date.now(); r.dur=qms(r); fx(r.kind==='tune'?'tune':'zoom', {id:r.itemId, dur:r.dur}); }
    if(m.a==='quick.reveal' && r.stage==='answer'){ r.stage='reveal'; r.revealAt=Date.now();
      const win=Object.entries(r.results).filter(([,x])=>x>0).map(([p])=>p);
      fx(win.length?'fanfare':'buzz'); if(win.length) spot(win.sort((a,b)=>r.results[b]-r.results[a]).slice(0,3),'win','Got it!'); }
  }
  function quickIn(r,pid,m){
    if(m.k!=='choose' || r.stage!=='answer' || r.picks[pid]!==undefined || (r.lock||[]).includes(pid)) return;
    const i=+m.v; if(!(i>=0 && i<r.options.length)) return;
    const el=Date.now()-r.startAt; r.picks[pid]=i;
    const pts = i===r.correct ? Math.max(200, Math.round((1000 - 800*el/r.dur)/10)*10) : 0;
    r.results[pid]=pts; if(pts) addScore(pid,pts);
  }
  function quickUi(r,pid){
    if(r.stage==='answer'){
      if((r.lock||[]).includes(pid)) return {k:'wait', big:'🤫', msg:"This one is YOU! Keep quiet and enjoy."};
      if(r.picks[pid]!==undefined) return {k:'wait', big:'🔒', msg:`Locked in: ${r.options[r.picks[pid]]}`};
      return {k:'choose', head: r.kind==='tune'?'Name that carol!':r.kind==='pet'?'Which pet is this?':'Who is this?', prompt:'', options:r.options, mine:null};
    }
    if(r.stage==='reveal'){ const p=r.results[pid]; return {k:'wait', big: p?'🎉':(r.picks[pid]!==undefined?'❌':'⏳'), msg: r.answerText||`It was: ${r.options[r.correct]}`, sub: p?`+${p} points`:''}; }
    return {k:'wait', big: r.kind==='tune'?'🎵':r.kind==='pet'?'🐾':'🖼️', msg: r.kind==='tune'?'Listen closely…':'Watch the TV…'};
  }
  function autoQuick(r, due, waiting){
    if(r.stage==='pick'){
      const list = r.kind==='tune' ? U.shuffle(CAROLS.map(x=>x.id)) : r.kind==='pet' ? (r.petOrder=r.petOrder||spread(C.pets||[], x=>x.ours===false?'imp':(x.owner||x.id)).map(x=>x.id)) : (r.photoOrder=r.photoOrder||spread(C.mysteries||[], x=>String(x.who||'').trim().toLowerCase()).map(x=>x.id));
      const id=list.find(x=>!r.usedIds.includes(x)); if(!id){ endRound(); return; }
      r.usedIds.push(id); step(r,'quick.pick',{id}); wait(qpause(r,3500)); return;
    }
    if(r.stage==='show'){ if(due){ step(r,'quick.open'); wait(qms(r),true); } else if(!waiting) wait(qpause(r,3500)); return; }
    if(r.stage==='answer'){ const elig=onPlayers().filter(p=>!(r.lock||[]).includes(p)); const all=elig.length>0 && elig.every(p=>r.picks[p]!==undefined);
      if(due || all){ step(r,'quick.reveal'); wait(qpause(r,6500)); } else if(!waiting) wait(qms(r),true); return; }
    if(r.stage==='reveal'){ if(!due){ if(!waiting) wait(qpause(r,6500)); return; } clearWait(); if(doneItem(r)) endRound(); else { r.stage='pick'; changed(); } }
  }

  // ================= MAJORITY RULES =================
  function curPoll(r){ return C.polls.find(p=>p.id===r.qid); }
  function pollPct(q){ const tot=q.options.reduce((s,o)=>s+(+o.count||0),0)||1; return q.options.map(o=>Math.round(100*(+o.count||0)/tot)); }
  function pollAct(r,m){
    if(m.a==='poll.pick'){ const q=C.polls.find(x=>x.id===m.id); if(!q) return;
      Object.assign(r,{stage:'show', qid:q.id, mode:m.mode==='pct'?'pct':'top', target:Math.max(0,Math.min(q.options.length-1, +m.target||0)), picks:{}, winners:[]}); fx('whoosh'); return; }
    const q=curPoll(r); if(!q) return;
    if(m.a==='poll.open') r.stage='answer';
    if(m.a==='poll.reveal' && r.stage!=='reveal'){
      r.stage='reveal'; const pct=pollPct(q); const pts=C.pointValues.pollWin;
      if(r.mode==='top'){ const max=Math.max(...q.options.map(o=>+o.count||0)); const tops=q.options.map((o,i)=>(+o.count||0)===max?i:-1).filter(i=>i>=0);
        r.winners=Object.entries(r.picks).filter(([,v])=>tops.includes(+v)).map(([p])=>p); }
      else { const real=pct[r.target]; let best=Infinity; for(const v of Object.values(r.picks)) best=Math.min(best,Math.abs(v-real));
        r.winners=Object.entries(r.picks).filter(([,v])=>Math.abs(v-real)===best).map(([p])=>p); r.real=real; }
      r.winners.forEach(p=>addScore(p, (r.mode==='pct' && r.real===r.picks[p]) ? pts*2 : pts));
      fx(r.winners.length?'fanfare':'buzz'); spot(r.winners.slice(0,4),'win','Nailed it!');
    }
  }
  function pollIn(r,pid,m,conn){
    if(r.stage!=='answer') return; const q=curPoll(r); if(!q) return;
    if(m.k==='choose' && r.mode==='top'){ const i=+m.v; if(i>=0 && i<q.options.length) r.picks[pid]=i; }
    if(m.k==='pct' && r.mode==='pct'){ const v=Math.round(+m.v); if(v>=0 && v<=100) r.picks[pid]=v; else err(conn,'0 to 100'); }
  }
  function pollUi(r,pid){
    const q=curPoll(r);
    if(r.stage==='answer'){
      if(r.mode==='top') return {k:'choose', head:'What did MOST of the family pick?', prompt:q.q, options:q.options.map(o=>o.text), mine:r.picks[pid]??null};
      return {k:'pct', head:'What percent of the family picked…', prompt:q.q, option:q.options[r.target].text, mine:r.picks[pid]??null};
    }
    if(r.stage==='reveal'){ const w=r.winners.includes(pid); return {k:'wait', big:w?'🎯':'📊', msg:w?'You nailed it!':'Not this time.', sub: r.picks[pid]!=null?('Your guess: '+(r.mode==='top'?q.options[r.picks[pid]].text:r.picks[pid]+'%')):''}; }
    return {k:'wait', big:'📊', msg:'Next question coming up…'};
  }

  // ================= AUTO-PILOT =================
  // The show runs itself: timers close inputs (or close early once everyone answered), reveals happen
  // automatically, and the game moves to the next item/round. The host only judges spoken trivia answers.
  const PLAN=[['price',5],['survey',3],['poll',6],['photo',9],['pet',99],['cases',1]];
  const FAST=+(new URLSearchParams(location.search).get('fast')||1);
  function wait(ms, show){ S.deadline=Date.now()+ms/FAST; S.deadlineShow=!!show; S.skip=false; changed(); }
  function clearWait(){ S.deadline=null; S.deadlineShow=false; }
  const onPlayers=()=>connected().map(p=>p.pid);
  const allIn=obj=>{ const on=onPlayers(); return on.length>0 && on.every(pid=>obj[pid]!==undefined); };
  function endRound(){
    const i=PLAN.findIndex(x=>x[0]===S.phase);
    S.auto && (S.auto.idx=i+1);
    if(S.phase==='cases' || i<0 || i>=PLAN.length-1){ goPhase('scores'); S.auto && (S.auto.done=true); clearWait(); return; }
    goPhase('scores'); wait(9000);
  }
  function nextFromScores(){ const i=S.auto.idx||0; if(i<PLAN.length){ goPhase(PLAN[i][0]); } }
  function quota(kind){ return (PLAN.find(x=>x[0]===kind)||[0,1])[1]; }
  function director(){
    if(!S || !S.auto || !S.auto.on || S.auto.paused) return;
    const now=Date.now(), r=R();
    const due = S.deadline!=null && now>=S.deadline;
    const waiting = S.deadline!=null && !due;
    if(S.phase==='lobby') return;
    if(S.phase==='scores'){ if(S.auto.done) return; if(due){ clearWait(); nextFromScores(); } else if(!waiting) wait(9000); return; }
    if(!r) return;
    if(r.stage==='intro'){ if(due){ clearWait(); hostAct({a:'begin'}); } else if(!waiting) wait(7000); return; }
    if(S.phase==='photo' && !(C.mysteries||[]).length){ endRound(); return; }
    if(S.phase==='pet' && !(C.pets||[]).length){ endRound(); return; }
    const fn={tune:autoQuick, photo:autoQuick, pet:autoQuick, price:autoPrice, survey:autoSurvey, poll:autoPoll, wheel:autoWheel, trivia:autoTrivia, cases:autoCases}[S.phase];
    if(fn) fn(r, due, waiting, now);
  }
  function step(r, a, extra){ clearWait(); hostAct(Object.assign({a}, extra||{})); }
  function doneItem(r){ r.count=(r.count||0)+1; return r.count>=quota(S.phase); }

  function autoPrice(r, due, waiting){
    if(r.stage==='pick'){
      const it=C.prizes.find(p=>p.use!=='case' && !S.won[p.id] && !r.usedIds.includes(p.id));
      if(!it){ endRound(); return; }
      r.usedIds.push(it.id); r.rebid=false; step(r,'price.item',{id:it.id}); wait(4000); return;
    }
    if(r.stage==='show'){ if(due){ step(r,'price.open'); wait(30000,true); } else if(!waiting) wait(4000); return; }
    if(r.stage==='bid'){ if(due || (allIn(r.bids) && !S.skipEarly)){ if(!Object.keys(r.bids).length && !due) return; step(r,'price.close'); wait(4000); } else if(!waiting) wait(30000,true); return; }
    if(r.stage==='reveal'){ if(!due){ if(!waiting) wait(4000); return; }
      if(r.winner){ step(r,'price.award'); wait(7000); }
      else if(!r.rebid && Object.keys(r.bids).length){ r.rebid=true; step(r,'price.rebid'); wait(25000,true); }
      else { r.stage='awarded'; r.note='No winner this time!'; r.winner=null; clearWait(); wait(5000); }
      return; }
    if(r.stage==='awarded'){ if(!due){ if(!waiting) wait(6000); return; } clearWait(); if(doneItem(r)) endRound(); else { r.stage='pick'; changed(); } }
  }
  function autoSurvey(r, due, waiting){
    if(r.stage==='pick'){
      const sv=C.surveys.find(x=>!r.usedIds.includes(x.id) && !(S.usedSurveys||[]).includes(x.id));
      if(!sv){ endRound(); return; }
      r.usedIds.push(sv.id); (S.usedSurveys=S.usedSurveys||[]).push(sv.id); step(r,'survey.pick',{id:sv.id}); wait(4000); return;
    }
    if(r.stage==='show'){ if(due){ step(r,'survey.open'); wait(35000,true); } else if(!waiting) wait(4000); return; }
    if(r.stage==='answer'){ if(due || allIn(r.answers)){ step(r,'survey.close'); wait(1500); } else if(!waiting) wait(35000,true); return; }
    if(r.stage==='judge'){ if(!due){ if(!waiting) wait(2200); return; }
      if(r.shown.some(x=>!x)){ step(r,'survey.revealNext'); wait(2200); }
      else { step(r,'survey.strikes'); wait(6000); }
      return; }
    if(r.stage==='done'){ if(!due){ if(!waiting) wait(6000); return; } clearWait(); if(doneItem(r)) endRound(); else { r.stage='pick'; changed(); } }
  }
  function autoPoll(r, due, waiting){
    if(r.stage==='pick'){
      const q=C.polls.find(x=>!r.usedIds.includes(x.id));
      if(!q){ endRound(); return; }
      r.usedIds.push(q.id); const pct=(r.count%2)===1;
      step(r,'poll.pick',{id:q.id, mode:pct?'pct':'top', target:Math.floor(Math.random()*q.options.length)}); wait(4000); return;
    }
    if(r.stage==='show'){ if(due){ step(r,'poll.open'); wait(25000,true); } else if(!waiting) wait(4000); return; }
    if(r.stage==='answer'){ if(due || allIn(r.picks)){ step(r,'poll.reveal'); wait(8000); } else if(!waiting) wait(25000,true); return; }
    if(r.stage==='reveal'){ if(!due){ if(!waiting) wait(8000); return; } clearWait(); if(doneItem(r)) endRound(); else { r.stage='pick'; changed(); } }
  }
  function autoWheel(r, due, waiting, now){
    if(r.stage==='pick'){
      const pz=C.puzzles.find(p=>!r.usedIds.includes(p.id) && !(S.usedPuzzles||[]).includes(p.id) && p.answer.length<=48);
      if(!pz){ endRound(); return; }
      r.startAt=0; r.usedIds.push(pz.id); (S.usedPuzzles=S.usedPuzzles||[]).push(pz.id);
      step(r,'wheel.pick',{id:pz.id, mode: r.count<2?'tossup':'turns'}); wait(3000); return;
    }
    if(r.stage==='play'){
      if(r.mode==='tossup'){
        if(r.buzz){ if(!r.buzzAt) r.buzzAt=now; if(now-r.buzzAt>25000/FAST){ r.buzzAt=0; tossWrong(r); changed(); } return; }
        r.buzzAt=0;
        if(!r.running){
          const pz=curPz(r); const left=remaining(r,pz);
          if(left.length<=1){ if(!r.lcAt) r.lcAt=now; if(now-r.lcAt>10000/FAST){ r.lcAt=0; step(r,'wheel.revealAll'); wait(7000); } return; }
          if(due || !waiting){ if(!waiting && !due){ wait(2500); return; } clearWait(); startToss(); changed(); }
        }
        return;
      }
      // turns: cap a puzzle at 3 minutes, and skip a player who does nothing for 30s (never mid-spin)
      if(!r.startAt) r.startAt=now;
      if(now-r.startAt>180000/FAST && r.sub!=='spinning'){ r.startAt=0; r.flash="Time's up!"; step(r,'wheel.revealAll'); r.flash="Time's up! The answer was…"; wait(7000); return; }
      const sig=r.turn+'|'+r.sub+'|'+r.used.length;
      if(sig!==r.sig){ r.sig=sig; r.sigAt=now; }
      if(r.sub!=='spinning' && now-r.sigAt>30000/FAST){ r.flash=`Time's up, ${nameOf(r.turn)}!`; fx('buzz'); nextTurn(r); r.sigAt=now; changed(); }
      return;
    }
    if(r.stage==='solved'){ if(!due){ if(!waiting) wait(7000); return; } clearWait(); if(doneItem(r)) endRound(); else { r.stage='pick'; changed(); } }
  }
  function autoTrivia(r, due, waiting, now){
    if(r.stage==='pick'){ step(r,'trivia.setup',{cats:[]}); const ps=connected(); r.chooser=ps.length?ps[Math.floor(Math.random()*ps.length)].pid:null; changed(); return; }
    if(!r.board) return;
    const left=[]; r.board.cats.forEach((c,ci)=>c.clues.forEach((q,i)=>{ if(!q.used) left.push({c:ci,i,v:q.value}); }));
    if(r.stage==='board'){
      if(!left.length || (r.count||0)>=quota('trivia')){ if(!waiting) wait(3000); else if(due) endRound(); return; }
      if(r.chooser && !(P(r.chooser)&&P(r.chooser).on)) r.chooser=null;
      if(due || (!r.chooser && !waiting)){
        if(!due && !r.chooser){ wait(2000); return; }
        left.sort((a,b)=>a.v-b.v); const lowest=left.filter(x=>x.v===left[0].v); const pick=lowest[Math.floor(Math.random()*lowest.length)];
        step(r,'trivia.clue',{c:pick.c,i:pick.i}); return;
      }
      if(!waiting) wait(20000,true);
      return;
    }
    if(r.stage==='clue'){
      const q=r.board.cats[r.cur.c].clues[r.cur.i];
      if(r.showAnswer){ if(!r.ansAt){ r.ansAt=now; clearWait(); wait(5000); return; } if(due){ r.ansAt=0; r.count=(r.count||0)+1; step(r,'trivia.board'); } return; }
      r.ansAt=0;
      if(r.buzz){ clearWait(); return; }                       // host judges Right / Wrong
      if(!r.buzzOpen){ if(due){ step(r,'trivia.open'); wait(12000,true); } else if(!waiting) wait(2500+q.clue.length*55); return; }
      if(due){ step(r,'trivia.reveal'); } else if(!waiting) wait(12000,true);
    }
  }
  function autoCases(r, due, waiting){
    if(r.stage==='pick' && !r.cases){ step(r,'cases.start',{}); return; }
    if(r.stage==='offer' && !r.offer){ if(due){ const sg=caseSuggest(r); step(r,'cases.offer',{text:sg.closest||'Mystery envelope'}); } else if(!waiting) wait(4000); return; }
    if(r.stage==='done'){ if(!r.awarded){ if(due){ step(r,'cases.award'); wait(8000); } else if(!waiting) wait(4000); return; } if(due) endRound(); else if(!waiting) wait(8000); }
  }
  setInterval(()=>{ try{ director(); }catch(e){ console.error('director', e); } }, 400);

  function resumeTimers(){
    const w=S.rounds.wheel; if(!w) return;
    if(w.sub==='spinning') landSpin();
    if(w.running) startToss();
  }

  return { PLAN, avatar, hasFace:pid=>!!FACES[pid], pollPct, start, on, get S(){ return S; }, get C(){ return C; }, setContent, changed, nameOf, plist, WEDGES, curPz:()=>S.rounds.wheel&&curPz(S.rounds.wheel), priceWinner, newGame, goPhase, hostAct, caseSuggest };
})();
