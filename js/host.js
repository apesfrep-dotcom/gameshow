// Host panel (Kyle's phone)
(() => {
  const $=s=>document.querySelector(s), E=U.esc;
  const qs=new URLSearchParams(location.search);
  const room=(qs.get('room')||'').toUpperCase(), key=qs.get('key')||'';
  const root=$('#root');
  let S=null, C=null, info={}, pending=false, showPlayers=false, showSetup=false, showManual=false, tEnd=null;
  const PH=[['lobby','Lobby'],['scores','Scores'],['price','Price Guess'],['survey','Survey'],['poll','Majority'],['wheel','Spin & Solve'],['trivia','Trivia'],['cases','Case Finale']];
  const LET='ABCDEFGH';

  if(!room||!key){ root.innerHTML='<div class="card">Open this page by scanning the <b>host QR code</b> on the TV (press H on the TV to show it).</div>'; return; }
  const link=NET.join(room,{
    status:s=>{ const d=$('#dbg'); if(d) d.textContent=(s||'linked, waiting for game data')+' · '+NET.info();
      const b=$('#connbar'); if(s){ b.textContent=s; b.classList.remove('hidden'); } else b.classList.add('hidden'); },
    open:()=>link.send({t:'join', role:'host', key}),
    data:m=>{
      if(m.t==='state'){ S=m.S; info=m.info; tEnd = info.until!=null ? Date.now()+info.until : null; render(); }
      else if(m.t==='content'){ C=m.C; render(); }
      else if(m.t==='err'||m.t==='toast') U.toast(m.msg,3500);
    }
  });
  const act=(a,extra={})=>{ if(!link.send({t:'act', a, ...extra})) U.toast('Not connected'); };
  window.act=act;
  const nm=pid=>(S.players[pid]||{}).name||'?';
  const plist=()=>S.order.map(id=>S.players[id]).filter(Boolean);
  const pOpts=(sel)=>plist().map(p=>`<option value="${p.pid}" ${p.pid===sel?'selected':''}>${E(p.name)}</option>`).join('');
  const btn=(label,a,extra={},cls='')=>`<button class="${cls}" data-a="${a}" data-x='${E(JSON.stringify(extra))}'>${label}</button>`;

  root.addEventListener('click', e=>{
    const b=e.target.closest('[data-a]'); if(!b) return;
    let x={}; try{ x=JSON.parse(b.dataset.x||'{}'); }catch(_){}
    if(b.dataset.confirm && !confirm(b.dataset.confirm)) return;
    // inputs referenced by id
    for(const [k,v] of Object.entries(x)) if(typeof v==='string' && v.startsWith('#')){ const el=$(v); x[k]= el ? el.value : ''; }
    if(b.dataset.a.startsWith('local:')) return local(b.dataset.a.slice(6), x);
    act(b.dataset.a, x);
  });
  root.addEventListener('focusout', ()=>{ setTimeout(()=>{ if(pending && !isTyping()){ pending=false; render(); } }, 50); });
  const isTyping=()=>{ const a=document.activeElement; return a && root.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName); };

  function local(cmd,x){
    if(cmd==='manual'){ showManual=!showManual; render(); }
    if(cmd==='players'){ showPlayers=!showPlayers; render(); }
    if(cmd==='setup'){ showSetup=!showSetup; render(); }
    if(cmd==='push'){ const mine=Content.load(); if(!localStorage.getItem(CONTENT_KEY)){ U.toast('This phone has no edited content yet. Open the editor first.'); return; }
      if(confirm(`Send this phone's content (${mine.prizes.length} prizes, ${mine.surveys.length} surveys, ${mine.puzzles.length} puzzles) to the TV? It replaces what the TV has.`)){ link.send({t:'pushContent', C:mine}); U.toast('Sending… photos can take a few seconds'); } }
  }

  // ---------- round panels ----------
  function pricePanel(r){
    const items=C.prizes.filter(p=>p.use!=='case');
    let h=`<div class="card"><h3>Pick an item</h3><div class="list">${items.map(p=>`<button data-a="price.item" data-x='${E(JSON.stringify({id:p.id}))}' class="${p.id===r.itemId?'gold':''}">${E(p.name)} · $${p.price}${S.won[p.id]?` · <span class="muted">won by ${E(nm(S.won[p.id]))}</span>`:''}${p.hasImg?'':' <span class="muted">(no photo)</span>'}</button>`).join('')||'<div class="muted">No Price Guess items yet. Add them in the editor.</div>'}</div></div>`;
    if(r.itemId){ const it=C.prizes.find(p=>p.id===r.itemId)||{};
      const bids=Object.entries(r.bids).sort((a,b)=>b[1]-a[1]);
      h=`<div class="card"><h3>${E(it.name)} <span class="pill">actual $${info.price}</span></h3><div class="muted">Stage: ${r.stage}</div>
        <div class="row" style="margin:8px 0">${btn('Open bidding','price.open',{},'gold')}${btn('Close + reveal','price.close',{},'blue')}${btn('Everyone over: rebid','price.rebid')}</div>
        <table>${bids.map(([p,b])=>`<tr><td>${E(nm(p))}</td><td>$${b}</td><td>${b>info.price?'<span class="warn">over</span>':''}${p===info.winner?' 👑':''}</td></tr>`).join('')}</table>
        <div class="muted">${Object.keys(r.bids).length} of ${plist().filter(p=>p.on).length} bid</div>
        ${(r.stage==='reveal')?`<div class="row" style="margin-top:8px">${info.winner?btn(`Award to ${E(nm(info.winner))}`,'price.award',{pid:info.winner},'green'):''}<select id="awardTo">${pOpts(info.winner)}</select>${btn('Award to selected','price.award',{pid:'#awardTo'})}</div>`:''}
        ${r.stage==='awarded'?`<div class="pill">Awarded to ${E(nm(r.winner))}</div>`:''}</div>`+h;
    }
    return h;
  }
  function surveyPanel(r){
    let h=`<div class="card"><h3>Pick a survey</h3><div class="list">${C.surveys.map(s=>`<button data-a="survey.pick" data-x='${E(JSON.stringify({id:s.id}))}' class="${s.id===r.sid?'gold':''}">${E(s.q)} <span class="muted">(${s.answers.length})</span></button>`).join('')}</div></div>`;
    const s=C.surveys.find(x=>x.id===r.sid); if(!s) return h;
    const rows=Object.entries(r.answers).map(([p,t])=>`<tr><td>${E(nm(p))}</td><td>"${E(t)}"</td><td><select onchange="act('survey.match',{pid:'${p}',idx:+this.value})"><option value="-1">✖ no match</option>${s.answers.map((a,i)=>`<option value="${i}" ${r.match[p]===i?'selected':''}>${i+1}. ${E(a.text)}</option>`).join('')}</select></td></tr>`).join('');
    return `<div class="card"><h3>${E(s.q)}</h3><div class="muted">Stage: ${r.stage} · ${Object.keys(r.answers).length} answers</div>
      <div class="row" style="margin:8px 0">${btn('Open answers','survey.open',{},'gold')}${btn('Close + auto-match','survey.close',{},'blue')}</div>
      ${rows?`<table>${rows}</table>`:''}
      <div class="row" style="margin:8px 0">${btn('Reveal next (bottom up)','survey.revealNext',{},'green')}${btn('Show misses ✖','survey.strikes',{},'red')}</div>
      <div class="list">${s.answers.map((a,i)=>`<button data-a="survey.reveal" data-x='{"idx":${i}}' ${r.shown[i]?'disabled':''}>${i+1}. ${E(a.text)} · ${a.count} <span class="muted">${Object.values(r.match).filter(x=>x===i).length} matched</span></button>`).join('')}</div></div>`+h;
  }
  function pollPanel(r){
    let h=`<div class="card"><h3>Pick a question</h3>${C.polls.map(q=>`<div style="margin:8px 0;padding-bottom:8px;border-bottom:1px solid var(--line)"><div><b>${E(q.q)}</b> ${q.id===r.qid?'<span class="pill">current</span>':''}</div>
      <div class="row mini" style="margin-top:4px">${btn('Top pick','poll.pick',{id:q.id,mode:'top'},'gold')} % for: ${q.options.map((o,i)=>btn(`${LET[i]}. ${E(o.text)}`,'poll.pick',{id:q.id,mode:'pct',target:i})).join('')}</div></div>`).join('')||'<div class="muted">No questions yet.</div>'}</div>`;
    const q=C.polls.find(x=>x.id===r.qid); if(!q) return h;
    return `<div class="card"><h3>${E(q.q)}</h3><div class="muted">${r.mode==='top'?'Guess the top pick':'Guess % for '+E(q.options[r.target].text)} · stage ${r.stage} · ${Object.keys(r.picks).length} guesses</div>
      <div class="mini">${q.options.map((o,i)=>`${LET[i]}. ${E(o.text)}: ${o.count}`).join(' · ')}</div>
      <div class="row" style="margin:8px 0">${btn('Open guessing','poll.open',{},'gold')}${btn('Reveal results','poll.reveal',{},'green')}</div></div>`+h;
  }
  function wheelPanel(r){
    let h=`<div class="card"><h3>Pick a puzzle</h3>${C.puzzles.map(p=>`<div class="row" style="margin:4px 0"><span class="grow mini">${E(p.answer)} <span class="muted">· ${E(p.category)}${p.lockout.length?' · sits out: '+E(p.lockout.join(', ')):''}</span></span>${btn('Turns','wheel.pick',{id:p.id,mode:'turns'},p.id===r.pzId&&r.mode==='turns'?'gold':'')}${btn('Toss-up','wheel.pick',{id:p.id,mode:'tossup'},p.id===r.pzId&&r.mode==='tossup'?'gold':'')}</div>`).join('')}</div>`;
    if(!r.pzId) return h;
    let c=`<div class="card"><h3 style="color:var(--gold)">${E(info.answer)}</h3><div class="muted">${r.mode==='tossup'?'Toss-up':'Turns'} · ${r.stage}${r.flash?' · '+E(r.flash):''}</div>`;
    if(r.stage==='play'){
      if(r.mode==='turns'){
        c+=`<div style="margin:8px 0">Turn: <b>${E(nm(r.turn))}</b> (${E(r.sub)})</div><div class="row">${btn('Skip turn','wheel.skip')}<select id="wt">${pOpts(r.turn)}</select>${btn('Set turn','wheel.turn',{pid:'#wt'})}</div>
          <div class="mini muted" style="margin-top:6px">${r.order.map(id=>`${E(nm(id))} $${r.bank[id]||0}`).join(' · ')}</div>`;
      } else {
        c+=`<div class="row" style="margin:8px 0">${btn(r.running?'⏸ Pause':'▶ Start / resume reveal',r.running?'wheel.pause':'wheel.go',{},'gold')}</div>`;
        if(r.buzz) c+=`<div class="card">${E(nm(r.buzz))} buzzed${r.guess?`: "${E(r.guess)}"`:', typing…'}<div class="row">${btn('Accept ✔','wheel.judge',{ok:true},'green')}${btn('Reject ✖','wheel.judge',{ok:false},'red')}</div></div>`;
      }
      c+=`<div class="row" style="margin-top:8px"><select id="wg">${pOpts(r.turn||r.buzz)}</select>${btn('Give solve to','wheel.give',{pid:'#wg'},'green')}</div>
        <div class="row" style="margin-top:8px"><input id="wl" maxlength="1" style="width:4em" placeholder="A">${btn('Reveal letter','wheel.letter',{L:'#wl'})}${btn('Reveal whole answer','wheel.revealAll',{},'red')}</div>`;
    }
    return c+'</div>'+h;
  }
  function triviaPanel(r){
    const setup=`<div class="card"><h3>Build the board</h3><div class="mini">${C.trivia.categories.map((c,i)=>`<label style="display:block"><input type="checkbox" class="tc" value="${i}" ${i<6?'checked':''} style="width:auto"> ${E(c.name)} <span class="muted">(${c.clues.length} clues)</span></label>`).join('')}</div>
      <div class="muted mini">Up to 6 categories, first 5 clues each.</div><button class="gold" id="tbuild">Build board${r.board?' (resets it)':''}</button></div>`;
    setTimeout(()=>{ const b=$('#tbuild'); if(b) b.onclick=()=>{ if(r.board && !confirm('Rebuild the board? Used clues reset.')) return; act('trivia.setup',{cats:[...document.querySelectorAll('.tc:checked')].map(x=>+x.value)}); }; },0);
    if(!r.board) return setup;
    const cats=r.board.cats, rows=Math.max(...cats.map(c=>c.clues.length));
    let grid=`<div class="tb" style="grid-template-columns:repeat(${cats.length},1fr)">${cats.map(c=>`<div class="h">${E(c.name)}</div>`).join('')}`;
    for(let i=0;i<rows;i++) grid+=cats.map((c,ci)=>{ const q=c.clues[i]; return q?`<button data-a="trivia.clue" data-x='{"c":${ci},"i":${i}}' ${q.used?'style="opacity:.25"':''} class="${r.cur&&r.cur.c===ci&&r.cur.i===i?'gold':''}">${q.value}</button>`:'<span></span>'; }).join('');
    grid+='</div>';
    let cur='';
    if(r.stage==='clue'&&r.cur){ const q=cats[r.cur.c].clues[r.cur.i];
      cur=`<div class="card"><div class="muted">${E(cats[r.cur.c].name)} · ${q.value}</div><div style="font-size:1.1em;margin:6px 0">${E(q.clue)}</div><div style="color:var(--gold)"><b>Answer:</b> ${E(q.answer)}</div>
        ${q.lockout.length?`<div class="mini muted">Sits out: ${E(q.lockout.join(', '))}</div>`:''}
        ${r.locked.length?`<div class="mini muted">Locked: ${r.locked.map(nm).map(E).join(', ')}</div>`:''}
        <div class="row" style="margin:8px 0">${btn(r.buzzOpen?'Buzzers OPEN':'Open buzzers','trivia.open',{},r.buzzOpen?'':'gold')}</div>
        ${r.buzz?`<div class="card"><b>${E(nm(r.buzz))}</b> buzzed!<div class="row">${btn('Right ✔','trivia.right',{},'green')}${btn('Wrong ✖','trivia.wrong',{},'red')}</div></div>`:''}
        <div class="row">${btn('Show answer','trivia.reveal')}${btn('Back to board','trivia.board',{},'blue')}</div></div>`; }
    return cur+`<div class="card">${grid}${r.chooser?`<div class="muted mini" style="margin-top:6px">${E(nm(r.chooser))} has control</div>`:''}</div>`+setup;
  }
  function casesPanel(r){
    const top=plist().slice().sort((a,b)=>b.score-a.score)[0];
    const setup=`<div class="card"><h3>Start the finale</h3><div class="row"><select id="cp">${pOpts(top&&top.pid)}</select><button class="gold" data-a="cases.start" data-x='{"pid":"#cp"}' ${r.cases?'data-confirm="Restart the finale? The current game of cases is lost."':''}>${r.cases?'Restart':'Start'} with this player</button></div><div class="muted mini">${C.cases.length} cases from the editor. Highest score is preselected.</div></div>`;
    if(!r.cases) return setup;
    let c=`<div class="card"><h3>${E(nm(r.player))} · ${r.stage}</h3>${r.mine?`<div>Their case: #${r.mine}</div>`:''}
      <div class="mini muted">Inside (host only): ${r.cases.map(x=>`${x.opened?'<s>':''}#${x.n} ${E(x.label)}${x.opened?'</s>':''}`).join(' · ')}</div>`;
    if(r.stage==='offer'){ const sg=info.suggest||{};
      c+=`<div class="card"><b>📞 You're the Banker.</b><div class="mini muted">Average left ≈ ${sg.ev}; suggested ≈ ${sg.target} (closest prize: ${E(sg.closest||'')})</div>
        <input id="offer" placeholder="e.g. $20 cash, or the ${E(sg.closest||'Bluetooth speaker')}" value="${E(sg.closest||'')}"><div class="row" style="margin-top:6px">${btn('Send offer','cases.offer',{text:'#offer'},'gold')}${btn('No offer, keep opening','cases.skipOffer')}</div>
        ${r.offer?`<div class="pill">Offered: ${E(r.offer.text)}</div>`:''}</div>`; }
    if(r.stage==='done') c+=`<div class="card">Result: <b>${E(r.result.text)}</b> ${r.awarded?'<span class="pill">added to prizes</span>':btn('Add to their prizes','cases.award',{},'green')}</div>`;
    return c+'</div>'+setup;
  }

  function playersPanel(){
    return `<div class="card plist"><h3>Players (${plist().length})</h3>${plist().map(p=>`<div class="pl"><span class="dot ${p.on?'on':''}"></span><span class="n">${E(p.name)}<br><b style="color:var(--gold)">${U.fmt(p.score)}</b> <span class="muted mini">${p.prizes.map(E).join(', ')}</span></span>
      ${btn('-100','adj',{pid:p.pid,n:-100})}${btn('+100','adj',{pid:p.pid,n:100})}${btn('+500','adj',{pid:p.pid,n:500})}
      <button data-a="local:menu" onclick="(function(){const n=prompt('Points to add for ${E(p.name)} (negative to subtract), or type rename:New Name, kick, prize:Item');if(!n)return;if(n==='kick'){if(confirm('Remove ${E(p.name)}?'))act('kick',{pid:'${p.pid}'});}else if(n.startsWith('rename:'))act('rename',{pid:'${p.pid}',name:n.slice(7).trim()});else if(n.startsWith('prize:'))act('givePrize',{pid:'${p.pid}',label:n.slice(6).trim()});else if(!isNaN(+n))act('adj',{pid:'${p.pid}',n:+n});})()">⋯</button></div>`).join('')}</div>`;
  }
  function setupPanel(){
    return `<div class="card"><h3>Setup</h3>
      <div class="list"><a href="edit.html" target="_blank"><button style="width:100%">✏️ Open the content editor (on this phone)</button></a>
      <button data-a="local:push" class="gold">📤 Send this phone's content to the TV</button></div>
      <div class="row" style="margin-top:8px">${btn('Reset this round','resetRound')}</div>
      <div class="row" style="margin-top:8px"><button data-a="newGame" data-x='{"keepPlayers":true}' data-confirm="Start a new game? Scores and rounds reset, players stay.">New game (keep players)</button>
      <button data-a="newGame" data-x='{}' data-confirm="Start over completely? Everyone has to rejoin." class="red">New game (clear all)</button></div>
      <div style="margin-top:10px"><b>Volume</b> <span class="muted mini">(plays on the TV)</span>
        <div class="row"><span style="width:5em">🎵 Music</span><input type="range" min="0" max="1" step="0.05" value="${(S.vol&&S.vol.music)??0.5}" class="grow" style="padding:0" onchange="act('volume',{music:+this.value})">
          <button onclick="act('volume',{musicOn:${!(S.vol&&S.vol.musicOn===false)?'false':'true'}})">${S.vol&&S.vol.musicOn===false?'Unmute':'Mute'}</button></div>
        <div class="row"><span style="width:5em">🎶 Songs</span>${[['spotify','Spotify'],['mine','My songs'],['off','Off'],['synth','Built-in']].map(([k,l])=>`<button class="${((S.vol&&S.vol.src)||(C&&C.spotify?'spotify':'mine'))===k?'gold':''}" onclick="act('volume',{src:'${k}'})">${l}</button>`).join('')}<button onclick="act('sound',{name:'nextSong'})">⏭ Skip song</button></div>
        <div class="row"><span style="width:5em">🔔 Effects</span><input type="range" min="0" max="1" step="0.05" value="${(S.vol&&S.vol.sfx)??0.8}" class="grow" style="padding:0" onchange="act('volume',{sfx:+this.value})"></div></div>
      <div class="row mini" style="margin-top:8px">Sounds: ${['fanfare','ding','buzz','bankrupt','phone','reveal','applause','drumroll'].map(s=>btn(s,'sound',{name:s})).join('')}</div></div>`;
  }

  const RN={price:'Price Guess',survey:'Family Survey',poll:'Majority Rules',wheel:'Spin & Solve',trivia:'Family Trivia',cases:'Case Finale',scores:'Scoreboard',lobby:'Lobby'};
  setInterval(()=>{ const el=$('#autoT'); if(el) el.textContent = tEnd ? Math.max(0,Math.ceil((tEnd-Date.now())/1000))+'s' : ''; }, 250);
  function judgeCard(){
    const r=S.rounds[S.phase]; if(!r) return '';
    if(S.phase==='trivia' && r.stage==='clue' && r.buzz && r.cur){ const q=r.board.cats[r.cur.c].clues[r.cur.i];
      return `<div class="card" style="border:2px solid var(--gold)"><div style="font-size:1.3em"><b>${E(nm(r.buzz))}</b> buzzed in!</div><div class="muted">Answer: <b style="color:var(--gold)">${E(q.answer)}</b></div>
        <div class="grid2" style="margin-top:10px"><button class="green" style="font-size:1.4em;padding:.9em" data-a="trivia.right">✔ Right</button><button class="red" style="font-size:1.4em;padding:.9em" data-a="trivia.wrong">✖ Wrong</button></div></div>`; }
    if(S.phase==='wheel' && r.mode==='tossup' && r.buzz){ return `<div class="card"><b>${E(nm(r.buzz))}</b> is typing a guess${r.guess?`: "${E(r.guess)}"`:'…'} <span class="muted">(checked automatically)</span><div class="row" style="margin-top:6px">${btn('Accept ✔','wheel.judge',{ok:true},'green')}${btn('Reject ✖','wheel.judge',{ok:false},'red')}</div></div>`; }
    return '';
  }
  function autoBar(){
    const A=S.auto;
    if(!A || !A.on){
      return `<div class="card" style="text-align:center"><div style="font-size:1.1em;margin-bottom:8px">${plist().filter(p=>p.on).length} players connected</div>
        <button class="gold" data-a="auto.start" style="font-size:1.5em;padding:.9em;width:100%" ${A&&!A.on?'':''}>▶ ${A?'Restart the show from Round 1':'Start the show'}</button>
        <div class="muted mini" style="margin-top:8px">The show runs itself: timers, reveals, scoring and next rounds are automatic. You only tap ✔ / ✖ when someone buzzes in on Trivia.</div>
        ${A?`<div style="margin-top:8px">${btn('▶ Resume auto-pilot here','auto.resume',{},'green')}</div>`:''}</div>`;
    }
    const r=S.rounds[S.phase];
    return `<div class="card"><div class="row"><span class="grow"><b style="font-size:1.2em">${E(RN[S.phase]||S.phase)}</b><br><span class="muted mini">${A.done?'Show complete! 🎉':A.paused?'⏸ Paused':'Auto-pilot running'}${r&&r.stage?' · '+E(r.stage):''}</span></span><span id="autoT" style="font-size:1.6em;font-weight:900;color:var(--gold)"></span></div>
      <div class="grid2" style="margin-top:10px">${A.paused?btn('▶ Resume','auto.resume',{},'green'):btn('⏸ Pause','auto.pause',{},'')}${btn('⏭ Skip ahead','auto.skip',{},'blue')}</div>
      <div class="grid2" style="margin-top:8px"><button data-a="auto.nextRound" data-confirm="End this round and go to the next one?">⏩ Next round</button><button data-a="auto.off" data-confirm="Turn off auto-pilot and run everything by hand?" class="ghost">Manual mode</button></div></div>`;
  }

  function render(){
    if(!S||!C) return;
    if(isTyping()){ pending=true; return; }
    const r=S.rounds[S.phase];
    const sy=scrollY;
    const autoOn = S.auto && S.auto.on;
    let h=`<div class="row mini muted" style="margin:6px 0">Room ${E(S.code)} · ${plist().filter(p=>p.on).length}/${plist().length} players online</div>`+judgeCard()+autoBar();
    h+=`<div class="row" style="margin-top:6px"><button data-a="local:manual" class="${showManual||!autoOn?'gold':''}">${autoOn?'Manual controls':'Manual controls'}</button><button data-a="local:players" class="${showPlayers?'gold':''}">Players & scores</button><button data-a="local:setup" class="${showSetup?'gold':''}">Setup & sound</button></div>`;
    if(autoOn && !showManual){ /* hide manual panels */ }
    else {
    h+=`<div class="tabs" style="margin-top:8px">${PH.map(([k,l])=>`<button data-a="phase" data-x='{"phase":"${k}"}' class="${S.phase===k?'on':''}">${l}</button>`).join('')}</div>`;
    if(r && r.stage==='intro') h+=`<div class="card"><b>Round intro is on the TV.</b> Read the rules out loud, then:<div style="margin-top:8px">${btn('Begin round ▶','begin',{},'gold')}</div></div>`;
    else if(S.phase==='price') h+=pricePanel(r);
    else if(S.phase==='survey') h+=surveyPanel(r);
    else if(S.phase==='poll') h+=pollPanel(r);
    else if(S.phase==='wheel') h+=wheelPanel(r);
    else if(S.phase==='trivia') h+=triviaPanel(r);
    else if(S.phase==='cases') h+=casesPanel(r);
    else if(S.phase==='lobby') h+=`<div class="card">Players join by scanning the QR on the TV. When everyone's in, tap a round above. Suggested order: Price Guess → Survey → Majority → Spin & Solve → Trivia → Scores → Case Finale.</div>`;
    else if(S.phase==='scores') h+=`<div class="card">Leaderboard is on the TV.</div>`;
    }
    if(showPlayers) h+=playersPanel();
    if(showSetup) h+=setupPanel();
    root.innerHTML=h; scrollTo(0,sy);
  }
})();
