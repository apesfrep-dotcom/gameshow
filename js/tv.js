// TV renderer
(() => {
  const $=s=>document.querySelector(s), E=U.esc;
  const stage=$('#stage'); let showHostQR=false; let lastKey='';
  

  // ---------- persistent wheel canvas ----------
  const wheel=document.createElement('canvas'); wheel.width=900; wheel.height=900;
  let rot=0, anim=null;
  const COLORS=['#e63946','#f4a261','#2a9d8f','#e9c46a','#8338ec','#3a86ff','#ff006e','#06d6a0','#fb5607','#118ab2','#ffbe0b','#8ac926'];
  const TOP=-Math.PI/2;
  function drawWheel(){
    const g=wheel.getContext('2d'), N=Game.WEDGES.length, a=2*Math.PI/N, R=430;
    g.clearRect(0,0,900,900); g.save(); g.translate(450,450);
    // outer rim
    g.beginPath(); g.arc(0,0,R+16,0,2*Math.PI); const rim=g.createRadialGradient(0,0,R,0,0,R+16); rim.addColorStop(0,'#7a4b00'); rim.addColorStop(.5,'#ffe27a'); rim.addColorStop(1,'#7a4b00'); g.fillStyle=rim; g.fill();
    g.rotate(rot);
    for(let i=0;i<N;i++){
      const w=Game.WEDGES[i];
      g.beginPath(); g.moveTo(0,0); g.arc(0,0,R,i*a,(i+1)*a); g.closePath();
      const base = w==='BANKRUPT'?'#111': w==='LOSE A TURN'?'#f4f4f4': w===2500?'#d9d9d9': COLORS[i%COLORS.length];
      const gr=g.createRadialGradient(0,0,60,0,0,R); gr.addColorStop(0,shade(base,-30)); gr.addColorStop(.75,base); gr.addColorStop(1,shade(base,25));
      g.fillStyle=gr; g.fill(); g.strokeStyle='#0006'; g.lineWidth=2; g.stroke();
      // text: stacked characters reading from rim toward the hub
      g.save(); g.rotate((i+.5)*a); g.translate(R-34,0); g.rotate(Math.PI/2);
      g.fillStyle = w==='LOSE A TURN'||w===2500?'#111':'#fff'; g.textAlign='center'; g.textBaseline='middle';
      g.shadowColor='#0009'; g.shadowBlur=3;
      if(typeof w==='number'){ const t=String(w); g.font='900 40px Anton, Oswald, sans-serif'; [...t].forEach((ch,k)=>g.fillText(ch,0,k*38)); }
      else { const words=w.split(' '); g.font='700 20px Oswald, sans-serif'; let y=0; words.forEach(wd=>{ [...wd].forEach(ch=>{ g.fillText(ch,0,y); y+=19; }); y+=8; }); }
      g.restore();
      // peg
      g.save(); g.rotate(i*a); g.beginPath(); g.arc(R-8,0,6,0,2*Math.PI); g.fillStyle='#fff3c4'; g.fill(); g.strokeStyle='#7a4b00'; g.lineWidth=2; g.stroke(); g.restore();
    }
    g.restore();
    // hub
    const hub=g.createRadialGradient(435,435,10,450,450,90); hub.addColorStop(0,'#fff6cc'); hub.addColorStop(.6,'#ffcf40'); hub.addColorStop(1,'#8a5a00');
    g.beginPath(); g.arc(450,450,88,0,2*Math.PI); g.fillStyle=hub; g.fill(); g.lineWidth=6; g.strokeStyle='#5a3a00'; g.stroke();
    g.fillStyle='#5a2a00'; g.font='400 30px Bungee, sans-serif'; g.textAlign='center'; g.textBaseline='middle'; g.fillText('SPIN',450,436); g.font='700 22px Oswald, sans-serif'; g.fillText('& SOLVE',450,470);
  }
  function shade(hex,p){ const n=parseInt(hex.slice(1),16); let r=n>>16,gg=(n>>8)&255,b=n&255; const f=v=>Math.max(0,Math.min(255,Math.round(v+(p/100)*255))); return '#'+[f(r),f(gg),f(b)].map(x=>x.toString(16).padStart(2,'0')).join(''); }
  function spinTo(spin){
    const N=Game.WEDGES.length, a=2*Math.PI/N;
    const jitter=(Math.random()-.5)*a*0.6;
    const want = TOP-(spin.idx+.5)*a + jitter;           // rot that puts the wedge under the top pointer
    const TAU=2*Math.PI; let target = want + TAU*Math.ceil((rot-want)/TAU);  // first equivalent >= rot
    target += TAU*Math.ceil(spin.turns);                  // clockwise extra turns
    const from=rot, t0=performance.now(), dur=spin.dur; let lastW=-1;
    cancelAnimationFrame(anim);
    const step=now=>{
      const t=Math.min(1,(now-t0)/dur); const e=1-Math.pow(1-t,3.2);
      rot=from+(target-from)*e; drawWheel();
      const w=Math.floor((((TOP-rot)%TAU)+TAU)%TAU/a); if(w!==lastW){ lastW=w; SFX.tick(); }
      if(t<1) anim=requestAnimationFrame(step);
    };
    anim=requestAnimationFrame(step);
  }
  drawWheel(); document.fonts && document.fonts.ready.then(drawWheel);

  // ---------- effects ----------
  Game.on('fx', (name, data)=>{
    if(name==='spin') return spinTo(data);
    if(name==='join'){ SFX.join(); return; }
    if(name==='fanfare') confetti();
    if(name==='tune'){ const t=CAROLS.find(x=>x.id===data.id); if(t){ stopTune(); stopTune=SFX.playTune(t.notes,t.bpm,3); } return; }
    if(name==='zoom'){ return; }
    if(name==='nextSong'){ SFX.Playlist.next(); return; }
    if(name==='intro'){ wipe(data&&data.name); SFX.stinger(); Spot.newSong(); return; }
    if(name==='spot'){ spot(data); return; }
    if(name==='buzz' && ['survey','trivia','wheel'].includes(Game.S.phase)) bigX();
    if(SFX[name]) SFX[name]();
  });
  Game.on('status', s=>{ const el=$('#status'); el.textContent = s==='ready' ? NET.info() : s+' · '+NET.info(); el.style.cssText = s==='ready' ? '' : 'font-size:1.6vw;opacity:1;background:#000c;padding:.6vh 1vw;border-radius:.5vw;color:#ffcf40'; if(s==='ready'){ lastKey=''; render(); } });

  let stopTune=()=>{};
  setInterval(()=>{ const S=Game.S; if(!S) return; const r=S.rounds.tune; if(!(S.phase==='tune' && r && r.stage==='answer')){ stopTune(); stopTune=()=>{}; } }, 300);
  // big face pop-up when someone wins or flubs
  const spotQ=[]; let spotBusy=false;
  function spot(d){ if(!d||!d.pids||!d.pids.length) return; spotQ.push(d); if(spotQ.length>3) spotQ.splice(0,spotQ.length-3); if(!spotBusy) nextSpot(); }
  function nextSpot(){
    const d=spotQ.shift(); const el=$('#spot'); if(!d){ spotBusy=false; el.innerHTML=''; el.className=''; return; }
    spotBusy=true; const lose=d.kind==='lose'; if(lose) SFX.lose();
    el.className='on '+(lose?'lose':d.kind==='join'?'join':'win');
    el.innerHTML=`<div class="faces">${d.pids.map(pid=>`<div class="sf"><div class="av">${Game.avatar(pid,true)}</div><div class="snm">${E(Game.nameOf(pid))}</div></div>`).join('')}</div>${d.text?`<div class="stx">${E(d.text)}</div>`:''}`;
    clearTimeout(nextSpot.t); nextSpot.t=setTimeout(()=>{ el.className='out'; setTimeout(nextSpot,350); }, d.kind==='join'?1800:2800);
  }
  // ---------- confetti + big X ----------
  const cv=$('#confetti'); let parts=[], cAnim=null;
  function confetti(){
    cv.width=innerWidth; cv.height=innerHeight; const cols=['#ffcf40','#ff3d6e','#3a86ff','#2ec27e','#ffffff','#b14cff'];
    for(let i=0;i<220;i++) parts.push({x:Math.random()*cv.width, y:-20-Math.random()*cv.height*.5, vx:(Math.random()-.5)*4, vy:2+Math.random()*4, r:Math.random()*6.28, vr:(Math.random()-.5)*.3, w:8+Math.random()*10, h:5+Math.random()*6, c:cols[i%cols.length]});
    if(!cAnim) tickC();
  }
  function tickC(){
    const g=cv.getContext('2d'); g.clearRect(0,0,cv.width,cv.height);
    parts=parts.filter(p=>p.y<cv.height+30);
    for(const p of parts){ p.x+=p.vx; p.y+=p.vy; p.vy+=.04; p.r+=p.vr; g.save(); g.translate(p.x,p.y); g.rotate(p.r); g.fillStyle=p.c; g.fillRect(-p.w/2,-p.h/2,p.w,p.h*Math.abs(Math.cos(p.r*2))); g.restore(); }
    cAnim = parts.length ? requestAnimationFrame(tickC) : null; if(!cAnim) g.clearRect(0,0,cv.width,cv.height);
  }
  // broadcast-style wipe between rounds
  function wipe(title){ const w=document.createElement('div'); w.className='wipe'; w.innerHTML=`<i></i><i></i><i></i><b>${E(title||'')}</b>`; document.body.appendChild(w); setTimeout(()=>w.remove(),1700); }
  // light snowfall
  (()=>{ const c=document.createElement('canvas'); c.id='snow'; document.body.appendChild(c); const g=c.getContext('2d'); let fl=[];
    const rs=()=>{ c.width=innerWidth; c.height=innerHeight; fl=Array.from({length:90},()=>({x:Math.random()*c.width,y:Math.random()*c.height,r:1+Math.random()*2.6,v:.3+Math.random()*.9,w:Math.random()*6})); }; rs(); addEventListener('resize',rs);
    (function f(){ g.clearRect(0,0,c.width,c.height); g.fillStyle='rgba(255,255,255,.55)'; for(const p of fl){ p.y+=p.v; p.w+=.01; p.x+=Math.sin(p.w)*.4; if(p.y>c.height){ p.y=-5; p.x=Math.random()*c.width; } g.beginPath(); g.arc(p.x,p.y,p.r,0,6.3); g.fill(); } requestAnimationFrame(f); })(); })();
  function bigX(){ const l=$('#xlayer'); l.innerHTML='<div class="bigX"><span>✕</span></div>'; clearTimeout(bigX.t); bigX.t=setTimeout(()=>l.innerHTML='',1400); }

  // ---------- common pieces ----------
  function header(S,C,round){
    return `<header class="bar"><div class="title">${E(C.title)}</div>${round?`<div class="round">${E(round)}</div>`:''}
      <div class="code">Join: <b>${E(U.baseUrl().replace(/^https?:\/\//,''))}</b> · code <b style="color:var(--gold)">${E(S.code)}</b></div></header>`;
  }
  function ticker(S, hl=[]){
    const ps=Game.plist(); if(!ps.length) return '';
    return `<div class="ticker">${ps.map(p=>`<span class="p ${p.on?'':'off'} ${hl.includes(p.pid)?'hl':''}"><i class="mini">${Game.avatar(p.pid)}</i>${E(p.name)}<b>${U.fmt(p.score)}</b></span>`).join('')}</div>`;
  }
  function frame(S,C,round,inner,hl){ return header(S,C,round)+`<main>${inner}</main>`+ticker(S,hl); }
  const ROUND_NO=Object.fromEntries(Game.PLAN.map((x,i)=>[x[0],i+1]));
  const KICK=['And now…','Get ready for…','Next up…','It\'s time for…','Here we go!'];
  function intro(kind){ const i=ROUND_INFO[kind]; return `<div class="intro"><div class="rays"></div><div class="kicker">${KICK[(ROUND_NO[kind]||0)%KICK.length]}</div><div class="marquee"><div class="ms">Round ${ROUND_NO[kind]||''}</div><div class="mt">${E(i.name)}</div></div><div class="rules">${E(i.rules)}</div></div>`; }
  function waitingChips(S, answered){ return `<div class="waiting">${Game.plist().filter(p=>p.on).map(p=>`<span class="${answered[p.pid]!==undefined?'done':''}">${E(p.name)}</span>`).join('')}</div>`; }

  // ---------- screens ----------
  function lobby(S,C){
    const url=U.baseUrl()+'play.html?room='+S.code+NET.linkParams();
    return frame(S,C,'',`<div class="lobby"><div class="qr"><img src="${U.qrImg(url)}" alt="QR"></div>
      <div><div class="logo"><div class="marquee"><div class="mt">${E(C.title)}</div><div class="ms">Live from the living room</div></div></div>
      <p class="sub" style="text-align:left">Scan the code with your phone camera to join.<br><span class="muted">or go to</span> <b>${E(url.replace(/^https?:\/\//,''))}</b></p>
      <div class="players av">${Game.plist().map(p=>`<span style="${p.on?'':'opacity:.4'}"><i class="mini">${Game.avatar(p.pid)}</i>${E(p.name)}</span>`).join('') || '<span class="muted" style="background:none">Waiting for players…</span>'}</div>${!(C.mysteries||[]).length && !(C.pets||[]).length ? `<div style="margin-top:2vh;padding:1.2vh 1.5vw;background:#b00020;color:#fff;border-radius:.6vw;font-family:Oswald;font-weight:700;font-size:1.6vw">⚠ Your game file isn't loaded on this computer: no family photos or pets. Open edit.html → Backup → Load backup file.</div>`:''}</div></div>`);
  }
  function scores(S,C){
    const ps=Game.plist().slice().sort((a,b)=>b.score-a.score);
    return frame(S,C,'Leaderboard',`<div class="scores">${ps.map((p,i)=>`<div class="line ${i===0?'first':''}"><span class="rk">${i+1}</span><i class="mini">${Game.avatar(p.pid)}</i><span class="nm">${E(p.name)}<div class="pz">${p.prizes.map(E).join(' · ')}</div></span><span class="sc">${U.fmt(p.score)}</span></div>`).join('')}</div>`);
  }
  function price(S,C,r){
    if(r.stage==='intro'||!r.itemId) return frame(S,C,'Price Guess',intro('price'));
    const it=C.prizes.find(p=>p.id===r.itemId)||{name:'?',price:0};
    let right='';
    if(r.stage==='show') right=`<p class="sub" style="text-align:left">Get ready to bid…</p>`;
    const pods=(reveal)=>`<div class="podiums">${Game.plist().filter(p=>p.on||r.bids[p.pid]!==undefined).map(p=>{ const b=r.bids[p.pid];
      const cls = reveal ? (b===undefined?'waiting':b>it.price?'over':p.pid===r.winner?'win':'') : (b===undefined?'waiting':'in');
      return `<div class="podium ${cls}"><div class="nm">${E(p.name)}</div><div class="bd">${b===undefined?'—':reveal?'$'+U.fmt(b):'✔'}</div></div>`; }).join('')}</div>`;
    if(r.stage==='bid') right=`${r.note?`<div class="flash">${E(r.note)}</div>`:''}<p class="sub" style="text-align:left">Bid on your phone! Closest without going over.</p>`;
    if(r.stage==='reveal'||r.stage==='awarded'){
      right=`<div class="led">${[...('$'+it.price)].map(ch=>`<span>${E(ch)}</span>`).join('')}</div>${r.note&&!r.winner?`<div class="flash">${E(r.note)}</div>`:''}
        ${r.stage==='awarded'?`<div class="flash" style="margin-top:2vh">${E(Game.nameOf(r.winner))} wins${r.exact?' with an EXACT bid':''}!</div>`:''}`;
    }
    const podRow = r.stage==='bid' ? pods(false) : (r.stage==='reveal'||r.stage==='awarded') ? pods(true) : '';
    return frame(S,C,'Price Guess',`<div style="width:100%"><div class="price"><div class="photo">${it.img?`<img src="${it.img}">`:'<div class="ph">🎁</div>'}</div>
      <div><div class="name">${E(it.name)}</div><div class="desc">${E(it.desc||'')}</div>${right}</div></div>${podRow}</div>`, r.winner?[r.winner]:[]);
  }
  function survey(S,C,r){
    if(r.stage==='intro'||!r.sid) return frame(S,C,'Family Survey',intro('survey'));
    const s=C.surveys.find(x=>x.id===r.sid); if(!s) return frame(S,C,'Family Survey','Missing survey');
    const n=s.answers.length; const rows=Math.ceil(n/2);
    // column-major order like a real board: 1..rows left, rest right
    const order=[]; for(let i=0;i<rows;i++){ order.push(i); if(i+rows<n) order.push(i+rows); }
    const who=i=>Object.entries(r.match).filter(([,x])=>x===i).map(([p])=>Game.nameOf(p));
    const slots=order.map(i=>{ const a=s.answers[i];
      return `<div class="slot">${r.shown[i]?`<div class="face shown"><span>${E(a.text)}</span><span class="who">${E(who(i).join(', '))}</span><span class="ct">${a.count}</span></div>`:`<div class="face hiddenf"><span class="n">${i+1}</span></div>`}</div>`; }).join('');
    let foot='';
    if(r.stage==='answer') foot=`<p class="sub">Type your answer on your phone!</p>${waitingChips(S,r.answers)}`;
    if(r.strikes){ const miss=Object.entries(r.answers).filter(([p])=>!(r.match[p]>=0)); foot=`<div class="strikes">${miss.map(([p,t])=>`<span><b>✖</b>${E(Game.nameOf(p))}: "${E(t)}"</span>`).join('')}</div>`; }
    return frame(S,C,'Family Survey',`<div class="survey"><div class="q">${E(s.q)}</div><div class="sboard">${slots}</div>${foot}</div>`);
  }
  function puzzleHtml(answer, rev, solved){
    // wrap words into rows of max 14 chars
    const words=answer.split(' '); const rows=[]; let cur='';
    for(const w of words){ if(!cur) cur=w; else if((cur+' '+w).length<=14) cur+=' '+w; else { rows.push(cur); cur=w; } }
    if(cur) rows.push(cur);
    const prev=puzzleHtml.prev||new Set(); const now=new Set();
    const html=rows.map(row=>`<div class="pr">${[...row].map(ch=>{
      if(ch===' ') return '<div class="tilebox blank"></div>';
      if(!/[A-Z0-9]/.test(ch)) return `<div class="tilebox punct">${E(ch)}</div>`;
      const open = solved || rev.includes(ch) || /[0-9]/.test(ch);
      if(open) now.add(ch);
      return open?`<div class="tilebox open ${prev.has(ch)?'':'new'}">${ch}</div>`:'<div class="tilebox cov"></div>';
    }).join('')}</div>`).join('');
    puzzleHtml.prev=now; return html;
  }
  function wheelScreen(S,C,r){
    if(r.stage==='intro'||!r.pzId) return frame(S,C,'Spin & Solve',intro('wheel'));
    const pz=C.puzzles.find(p=>p.id===r.pzId); if(!pz) return frame(S,C,'Spin & Solve','Missing puzzle');
    const used='ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(L=>`<span class="${r.used.includes(L)||(r.mode==='tossup'&&r.rev.includes(L))?'x':''}">${L}</span>`).join('');
    const board=`<div class="puzzle">${puzzleHtml(pz.answer, r.rev, r.stage==='solved')}<div class="cat">${E(pz.category)}</div></div>`;
    let info='';
    if(r.mode==='tossup'){
      info=`<div class="turninfo">${r.stage==='solved'?'':r.buzz?`<b>${E(Game.nameOf(r.buzz))}</b> is solving…`:'TOSS-UP! Buzz in on your phone when you know it.'}</div>`;
      return frame(S,C,'Spin & Solve · Toss-Up',`<div style="width:100%">${board}<div class="flash">${E(r.flash||'')}</div>${info}</div>`, r.buzz?[r.buzz]:(r.solvedBy?[r.solvedBy]:[]));
    }
    const banks=r.order.map(id=>`<span class="${id===r.turn?'on':''}">${E(Game.nameOf(id))} $${U.fmt(r.bank[id]||0)}</span>`).join('');
    info=`<div class="flash">${E(r.flash||'')}</div>${r.stage==='play'&&r.turn?`<div class="turninfo"><b>${E(Game.nameOf(r.turn))}</b>, it's your turn!</div>`:''}<div class="used">${used}</div><div class="banks">${banks}</div>`;
    return frame(S,C,'Spin & Solve',`<div class="wheelwrap"><div id="wheelSlot"><div class="pointer"></div></div><div>${board}${info}</div></div>`, r.turn?[r.turn]:[]);
  }
  function trivia(S,C,r){
    if(r.stage==='intro'||!r.board) return frame(S,C,'Family Trivia',intro('trivia'));
    const cats=r.board.cats;
    if(r.stage==='clue'&&r.cur){
      const q=cats[r.cur.c].clues[r.cur.i];
      const lock=Game.plist().filter(p=>q.lockout.some(n=>U.sameName(n,p.name))).map(p=>p.name);
      return frame(S,C,'Family Trivia',`<div class="clue"><div class="meta">${E(cats[r.cur.c].name)} · ${q.value}</div><div class="txt">${E(q.clue)}</div>
        ${r.showAnswer?`<div class="ans">${E(q.answer)}</div>`:''}
        ${r.buzz&&!r.showAnswer?`<div class="buzzed">${E(Game.nameOf(r.buzz))}!</div>`:''}
        ${!r.buzz&&!r.showAnswer?`<div class="meta">${r.buzzOpen?'🔔 BUZZERS OPEN':'Buzzers open after the clue is read'}${lock.length?` · sitting out: ${E(lock.join(', '))}`:''}</div>`:''}</div>`, r.buzz?[r.buzz]:[]);
    }
    const cols=cats.length, rows=Math.max(...cats.map(c=>c.clues.length));
    let cells=cats.map(c=>`<div class="ch">${E(c.name)}</div>`).join('');
    for(let i=0;i<rows;i++) cells+=cats.map(c=>{ const q=c.clues[i]; return q?`<div class="cell ${q.used?'usedc':''}">${q.value}</div>`:'<div class="cell usedc"></div>'; }).join('');
    return frame(S,C,'Family Trivia',`<div class="tboard" style="grid-template-columns:repeat(${cols},1fr);grid-template-rows:1.3fr repeat(${rows},1fr)">${cells}</div>${r.chooser?`<div style="position:absolute;bottom:.5vh;font-size:1.5vw">${E(Game.nameOf(r.chooser))} has control</div>`:''}`, r.chooser?[r.chooser]:[]);
  }
  function poll(S,C,r){
    if(r.stage==='intro'||!r.qid) return frame(S,C,'Majority Rules',intro('poll'));
    const q=C.polls.find(x=>x.id===r.qid); if(!q) return frame(S,C,'Majority Rules','Missing question');
    const pct=Game.pollPct(q); const reveal=r.stage==='reveal';
    const L='ABCDEFGHIJKL';
    const opts=q.options.map((o,i)=>{ const tgt=r.mode==='pct'&&i===r.target;
      const pickers=r.mode==='top'?Object.entries(r.picks).filter(([,v])=>v===i).map(([p])=>Game.nameOf(p)):[];
      const isTop = reveal && pct[i]===Math.max(...pct);
      return `<div class="pollopt ${tgt?'tgt':''} ${isTop?'top':''}"><div class="fill" data-w="${reveal?pct[i]:0}"></div>
        <div class="in"><span class="lt">${L[i]}</span><span style="flex:1">${E(o.text)}${reveal&&pickers.length?`<span style="font-size:1.2vw;opacity:.85"> · ${E(pickers.join(', '))}</span>`:''}</span>${reveal?`<span class="pc">${pct[i]}%</span>`:''}</div></div>`; }).join('');
    let foot='';
    if(r.stage==='show') foot=`<p class="sub">${r.mode==='top'?'Which answer did MOST of the family pick?':`What percent picked <b style="color:var(--gold)">${E(q.options[r.target].text)}</b>?`}</p>`;
    if(r.stage==='answer') foot=`<p class="sub">${r.mode==='top'?'Pick the most popular answer on your phone!':`Guess the % that picked <b style="color:var(--gold)">${E(q.options[r.target].text)}</b>`}</p>${waitingChips(S,r.picks)}`;
    if(reveal){
      const guesses = r.mode==='pct' ? `<div class="waiting">${Object.entries(r.picks).sort((a,b)=>Math.abs(a[1]-r.real)-Math.abs(b[1]-r.real)).map(([p,v])=>`<span class="${r.winners.includes(p)?'done':''}">${E(Game.nameOf(p))}: ${v}%</span>`).join('')}</div>`:'';
      foot=`<div class="flash">${r.winners.length?E(r.winners.map(Game.nameOf).join(', '))+' scored!':'Nobody got it!'}</div>${guesses}`;
    }
    return frame(S,C,'Majority Rules',`<div style="width:80vw"><div class="survey"><div class="q">${E(q.q)}</div></div>${opts}${foot}</div>`, reveal?r.winners:[]);
  }
  function quick(S,C,r){
    const kind=r.kind, title=ROUND_INFO[kind].name;
    if(r.stage==='intro'||!r.itemId) return frame(S,C,title,intro(kind));
    const L='ABCD', reveal=r.stage==='reveal';
    const opts=r.options.map((o,i)=>`<div class="pollopt ${reveal&&i===r.correct?'top':''}" style="${reveal&&i!==r.correct?'opacity:.35':''}"><div class="in"><span class="lt">${L[i]}</span><span style="flex:1">${E(o)}</span></div></div>`).join('');
    const res = reveal ? `<div class="waiting">${Object.entries(r.results).sort((a,b)=>b[1]-a[1]).map(([p,v])=>`<span class="${v?'done':''}">${E(Game.nameOf(p))} ${v?'+'+v:'✖'}</span>`).join('')}</div>` : (r.stage==='answer'?waitingChips(S,r.picks):'');
    let visual;
    if(kind==='tune'){
      visual=`<div class="eq ${r.stage==='answer'?'on':''}">${Array.from({length:14},(_,i)=>`<i style="animation-delay:${(i*0.13)%0.9}s"></i>`).join('')}</div><div class="notes">${r.stage==='answer'?'♪ ♫ ♪ ♫':'🎵'}</div>`;
    } else {
      const ph=(kind==='pet'?(C.pets||[]):(C.mysteries||[])).find(x=>x.id===r.itemId)||{};
      const z=r.zoom||{x:50,y:40,Z:7};
      visual=`<div class="mystery"><canvas data-id="${E(r.itemId)}" data-kind="${kind}" data-stage="${r.stage}" data-start="${r.startAt||0}" data-dur="${r.dur||20000}" data-z="${z.Z||7}" data-blur="${z.blur||0}" data-ease="${z.ease||1}" data-tx="${z.x}" data-ty="${z.y}" data-ox="${kind==='pet'?z.x:50}" data-oy="${kind==='pet'?z.y:30}"></canvas></div>`;
    }
    return frame(S,C,title,`<div class="quick"><div>${visual}</div><div><div class="q" style="font-size:2.6vw;margin-bottom:1vh">${kind==='tune'?'Name that carol!':kind==='pet'?'Which pet is this?':'Who is this?'}</div>${opts}${res}${reveal?`<div class="flash">${E(r.answerText||r.options[r.correct]+'!')}</div>`:''}</div></div>`);
  }
  function cases(S,C,r){
    if(r.stage==='intro'||!r.cases) return frame(S,C,'Case Finale',intro('cases'));
    const lad=r.ladder||[]; const half=Math.ceil(lad.length/2);
    const openedLabels=r.cases.filter(c=>c.opened).map(c=>c.label);
    const used={}; // handle duplicate labels
    const ladItem=x=>{ const k=x.label; used[k]=(used[k]||0)+1; const gone=openedLabels.filter(l=>l===k).length>=used[k]; return `<div class="${gone&&r.stage!=='done'?'gone':''}">${E(x.label)}</div>`; };
    const lo=lad.slice(0,half).map(ladItem).join(''), hi=lad.slice(half).map(ladItem).join('');
    const grid=r.cases.map(c=>c.opened?`<div class="case open">${E(c.label)}</div>`:`<div class="case ${c.n===r.mine?'mine':''}">${c.n}</div>`).join('');
    let mid=`<div class="casegrid">${grid}</div><div class="flash">${E(r.flash||'')}</div>`;
    if(r.stage==='pick') mid+=`<p class="sub">${E(Game.nameOf(r.player))}, pick your case!</p>`;
    if(r.stage==='open') mid+=`<p class="sub">Open ${r.toOpen} more case${r.toOpen===1?'':'s'}</p>`;
    if(r.stage==='offer') mid+= r.offer?`<div class="offer">The Banker offers<b>${E(r.offer.text)}</b>DEAL or NO DEAL?</div>`:`<div class="offer"><span class="ring">📞</span> The Banker is calling…</div>`;
    if(r.stage==='final') mid+=`<div class="offer">Final decision: keep case #${r.mine} or swap for the last one?</div>`;
    if(r.stage==='done') mid+=`<div class="offer">${E(Game.nameOf(r.player))} wins<b>${E(r.result.text)}</b>${r.result.how==='deal'?`Their case #${r.mine} had: ${E(r.result.inCase)}`:`The other case had: ${E(r.result.other)}`}</div>`;
    const bk=r.stage==='offer'&&r.offer?'o'+(r.offers.length-1):r.stage==='final'?'f':null;
    if(bk){ const b=(r.bets||{})[bk]||{}; const v=Object.values(b); const n0=v.filter(x=>x===0).length, n1=v.length-n0;
      mid+=`<div class="bettally"><span>${bk==='f'?'Their case':'🤝 Offer'} <b>${n0}</b></span><em>BETS</em><span>${bk==='f'?'Last case':'🎁 Case'} <b>${n1}</b></span></div>`; }
    if(r.stage==='done' && r.betRes){ const w=Object.entries(r.betRes).filter(([,x])=>x.pts).sort((a,b)=>b[1].pts-a[1].pts);
      mid+=`<div class="bettally done">${w.length?'Called it: '+w.map(([pid,x])=>`${E(Game.nameOf(pid))} +${x.pts}`).join(' · '):'Nobody called it!'}</div>`; }
    return frame(S,C,'Case Finale',`<div class="cases"><div class="ladder lo">${lo}</div><div>${mid}</div><div class="ladder">${hi}</div></div>`, [r.player]);
  }

  function render(){
    const S=Game.S, C=Game.C; if(!S) return;
    document.title=C.title+' – TV';
    $('#sotitle').textContent=C.title;
    const r=S.rounds[S.phase];
    let html;
    switch(S.phase){
      case 'scores': html=scores(S,C); break;
      case 'price': html=price(S,C,r); break;
      case 'survey': html=survey(S,C,r); break;
      case 'wheel': html=wheelScreen(S,C,r); break;
      case 'trivia': html=trivia(S,C,r); break;
      case 'poll': html=poll(S,C,r); break;
      case 'tune': case 'photo': case 'pet': html=quick(S,C,r); break;
      case 'cases': html=cases(S,C,r); break;
      default: html=lobby(S,C);
    }
    if(S.phase!=='lobby'){ const jurl=U.baseUrl()+'play.html?room='+S.code+NET.linkParams(); html+=`<div class="joinqr"><img src="${U.qrImg(jurl)}"><div>Late? Scan to join</div></div>`; }
    html+=`<button class="newgame" onclick="if(confirm('Start a brand-new game? Scores and players are cleared.')) Game.hostAct({a:'newGame'})">↺ New game</button>`;
    if(showHostQR || !S.hostSeen){
      const hurl=U.baseUrl()+'host.html?room='+S.code+'&key='+S.key+NET.linkParams();
      html+=`<div class="hostsetup"><div><b>HOST ONLY</b></div><img src="${U.qrImg(hurl)}"><div>Scan for host controls</div><div class="muted">press H to hide</div></div>`;
    }
    document.body.className='tv theme-'+S.phase;
    mood(S);
    if(html===lastKey) return; lastKey=html;
    stage.innerHTML=html;
    if(document.querySelector('.mystery canvas')) zoomFrame();
    bulbs(); setTimeout(bulbs,600);
    requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelectorAll('.pollopt .fill').forEach(f=>f.style.width=f.dataset.w+'%')));
    const slot=document.getElementById('wheelSlot'); if(slot) slot.appendChild(wheel);
  }
  Game.on('change', render);
  // Photo Mystery zoom: driven per frame so harder photos can ease out slowly and un-blur
  // marquee light bulbs: real full circles, evenly spaced, chasing like a game show sign
  function bulbs(){ document.querySelectorAll('.marquee').forEach(m=>{ const W=m.offsetWidth, H=m.offsetHeight; if(!W) return; const key=W+'x'+H; if(m.dataset.bk===key) return; m.dataset.bk=key;
      let box=m.querySelector(':scope > .bulbs'); if(!box){ box=document.createElement('div'); box.className='bulbs'; m.prepend(box); }
      const inset=innerWidth*0.016, gap=innerWidth*0.024, w=W-2*inset, h=H-2*inset;
      const nx=Math.max(2,Math.round(w/gap)), ny=Math.max(1,Math.round(h/gap)); const pts=[];
      for(let i=0;i<nx;i++) pts.push([inset+w*i/nx, inset]); for(let i=0;i<ny;i++) pts.push([inset+w, inset+h*i/ny]);
      for(let i=0;i<nx;i++) pts.push([inset+w-w*i/nx, inset+h]); for(let i=0;i<ny;i++) pts.push([inset, inset+h-h*i/ny]);
      box.innerHTML=pts.map(([x,y],i)=>`<i class="p${i%3}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px"></i>`).join(''); }); }
  addEventListener('resize', ()=>setTimeout(bulbs,50)); document.fonts && document.fonts.ready.then(()=>bulbs());
  // Photo zoom is drawn on a canvas: CSS scale()+blur on a huge layer goes black in Safari / some GPUs.
  const IMGS={};
  function zimg(kind,id){ const k=kind+':'+id; if(IMGS[k]) return IMGS[k]; const list=kind==='pet'?(Game.C.pets||[]):(Game.C.mysteries||[]); const it=list.find(x=>x.id===id); const im=new Image(); im.onload=()=>zoomFrame(); if(it&&it.img) im.src=it.img; IMGS[k]=im; return im; }
  function zoomFrame(){
    const cv=document.querySelector('.mystery canvas'); if(!cv) return;
    const d=cv.dataset, Z=+d.z||7, B=+d.blur||0, ease=+d.ease||1;
    const im=zimg(d.kind,d.id);
    const W=Math.round(cv.clientWidth*(devicePixelRatio||1)), H=Math.round(cv.clientHeight*(devicePixelRatio||1));
    if(cv.width!==W) cv.width=W; if(cv.height!==H) cv.height=H;
    const p = d.stage==='reveal' ? 1 : d.stage==='answer' ? Math.min(1,Math.max(0,(Date.now()-(+d.start))/(+d.dur||20000))) : 0;
    const q = Math.pow(p,ease), zz = Z-(Z-1)*q;
    const g=cv.getContext('2d'); g.setTransform(1,0,0,1,0,0); g.fillStyle='#000'; g.fillRect(0,0,W,H);
    if(im.complete && im.naturalWidth){
      const iw=im.naturalWidth, ih=im.naturalHeight, c=Math.max(W/iw,H/ih), dw=iw*c, dh=ih*c;
      const dx=(W-dw)*(+d.ox/100), dy=(H-dh)*(+d.oy/100), Ox=W*(+d.tx/100), Oy=H*(+d.ty/100);
      g.translate(Ox,Oy); g.scale(zz,zz); g.translate(-Ox,-Oy); g.imageSmoothingQuality='high'; g.drawImage(im,dx,dy,dw,dh);
    }
    cv.style.filter = B ? `blur(${(B*(1-q)).toFixed(1)}px) grayscale(${(1-q).toFixed(2)})` : '';
    if(d.stage==='answer' && p<1) requestAnimationFrame(zoomFrame);
  }
  addEventListener('resize', ()=>zoomFrame());

  // ---------- Spotify playlist (official embed; full songs when signed in to Spotify in this browser) ----------
  const Spot = (() => {
    let api=null, ctl=null, cur=null, wanted=null, loading=false, started=false, queue=[], qi=-1, lastPos=0, playing=false, ducked=false, duckT=null, duckUntil=0;
    const tracks=()=>{ const t=(Game.C.spotifyTracks||[]).filter(Boolean); if(t.join()!==queue.src){ queue=t.slice().sort(()=>Math.random()-.5); queue.src=t.join(); qi=-1; } return queue; };
    const uriOf=link=>{ const m=String(link||'').match(/(playlist|album|track)[/:]([A-Za-z0-9]+)/); return m?`spotify:${m[1]}:${m[2]}`:null; };
    function boot(){ if(loading||api) return; loading=true; window.onSpotifyIframeApiReady=a=>{ api=a; sync(); }; const s=document.createElement('script'); s.src='https://open.spotify.com/embed/iframe-api/v1'; s.async=true; document.head.appendChild(s); }
    function sync(){
      let box=document.getElementById('spotbox'); const uri=uriOf(wanted);
      if(!uri){ if(ctl){ try{ ctl.pause(); }catch(e){} } if(box) box.style.display='none'; return; }
      if(!api){ boot(); return; }
      if(!box){ box=document.createElement('div'); box.id='spotbox'; box.className='idle'; box.innerHTML='<div class="sphint">🎵 Click ▶ on the Spotify player to start the music</div><div id="spotembed"></div>'; document.body.appendChild(box); }
      box.style.display='';
      if(!ctl){ const first = tracks().length ? next(true) : uri; api.createController(document.getElementById('spotembed'), {uri:first, width:'100%', height:80}, c=>{ ctl=c; cur=first; if(started) try{ c.play(); }catch(e){}
          // single-track mode: when a song ends, load the next one
          c.addListener('playback_update', e=>{ const d=e.data||{}; if(!ducked){ playing=!d.isPaused; const bx=document.getElementById('spotbox'); if(bx) bx.classList.toggle('idle', !!d.isPaused); } if(queue.length && d.duration>0 && d.isPaused && lastPos>0 && d.position>=d.duration-1500) newSong(); lastPos=d.position||0; }); }); return; }
      if(!queue.length && cur!==uri){ cur=uri; ctl.loadUri(uri); if(started) ctl.play(); }
    }
    function next(peek){ const q=tracks(); if(!q.length) return null; qi=(qi+1)%q.length; return uriOf(q[qi]); }
    // fresh song (e.g. at the start of every round), only possible with a pasted track list
    function newSong(){ if(!ctl || !wanted) return; const u=next(); if(!u) return; cur=u; lastPos=0; ctl.loadUri(u); if(started) ctl.play(); }
    // Spotify's player has no volume control, so "quieting" = a short pause while a sound effect plays
    function duck(sec){ if(!ctl || !playing || sec<0.7) return; const until=Date.now()+sec*1000+250; if(until<=duckUntil) return; duckUntil=until;
      if(!ducked){ ducked=true; try{ ctl.pause(); }catch(e){} }
      clearTimeout(duckT); duckT=setTimeout(()=>{ try{ ctl.resume(); }catch(e){} setTimeout(()=>{ ducked=false; },800); duckUntil=0; }, until-Date.now()); }
    return { duck, want(link){ if(link===wanted) return; wanted=link; sync(); }, gesture(){ started=true; if(ctl) try{ ctl.play(); }catch(e){} }, newSong };
  })();

  // (pausing Spotify under SFX was tried and felt worse; it just plays through)
  // ---------- music mood ----------
  function mood(S){
    const v=S.vol||{music:0.5,sfx:2,musicOn:true}; SFX.setVolume(v); let src=v.src||'mine'; if(src==='spotify') src='mine'; const on=v.musicOn!==false;  // Spotify removed 12-24 (Kyle): saved 'spotify' falls back to own MP3s (silent if none)
    Spot.want(null);
    SFX.Music.setOn(on && src==='synth'); SFX.Playlist.setOn(on && src==='mine');
    const r=S.rounds[S.phase];
    let m='bed';
    if(['lobby','scores'].includes(S.phase) || (r && (r.stage==='intro'||r.stage==='pick'))) m='main';
    if(S.deadline && S.deadlineShow) m='think';
    if(S.phase==='wheel' && r && r.sub==='spinning') m='bed';
    if(S.phase==='tune' && r && r.stage==='answer') m='off';
    SFX.Music.setMode(m); SFX.Playlist.setMode(m);
  }
  setInterval(()=>Game.S && mood(Game.S), 500);

  // ---------- countdown badge ----------
  const cd=document.createElement('div'); cd.id='countdown'; document.body.appendChild(cd);
  let lastSec=-1;
  setInterval(()=>{ const S=Game.S; if(!S||!S.deadline||!S.deadlineShow){ cd.style.display='none'; lastSec=-1; return; }
    const left=Math.max(0,Math.ceil((S.deadline-Date.now())/1000)); cd.style.display='flex'; cd.textContent=left;
    cd.classList.toggle('hot', left<=5);
    if(left!==lastSec){ lastSec=left; if(left<=5 && left>0) SFX.tick(); if(left===0) SFX.timeUp(); } }, 200);

  // ---------- startup ----------
  addEventListener('keydown', e=>{
    if(e.key==='f'||e.key==='F'){ if(!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); }
    if(e.key==='m'||e.key==='M'){ const S=Game.S; Game.hostAct({a:'volume', musicOn: !(S.vol&&S.vol.musicOn===false) ? false : true}); }
    if(e.key==='h'||e.key==='H'){ showHostQR=!showHostQR; lastKey=''; render(); }
  });
  $('#startover').addEventListener('click', ()=>{ SFX.init(); Spot.gesture(); document.documentElement.requestFullscreen?.().catch(()=>{}); $('#startover').classList.add('hidden'); });
  Game.start();
  // the TV keeps the newest content edited on this device too
  addEventListener('storage', e=>{ if(e.key===CONTENT_KEY) Game.setContent(Content.load(), false); });
})();
