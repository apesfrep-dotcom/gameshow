// Phone controller
(() => {
  const $=s=>document.querySelector(s), E=U.esc;
  const qs=new URLSearchParams(location.search);
  let room=(qs.get('room')||'').toUpperCase().replace(/[^A-Z]/g,'');
  const body=$('#body');
  let link=null, pid=null, joined=false, lastUi='', state=null;
  const PKEY=()=>'fgs-pid-'+room+(qs.get('slot')||'');

  function vibrate(ms){ try{ navigator.vibrate && navigator.vibrate(ms); }catch(e){} }
  function send(o){ if(!link || !link.send(o)) U.toast('Not connected yet… hang on'); }

  // ---------- entry ----------
  function askRoom(){
    body.innerHTML=`<div class="big">Join the game</div><input id="rc" maxlength="4" placeholder="Room code (on the TV)" style="text-transform:uppercase;text-align:center;font-size:1.6em" autocomplete="off"><button class="gold huge" id="go">Next</button>`;
    $('#go').onclick=()=>{ room=$('#rc').value.toUpperCase().replace(/[^A-Z]/g,''); if(room.length===4){ history.replaceState(null,'','?room='+room+NET.linkParams()); start(); } };
  }
  function askName(roster){
    pid=null;
    const names=(roster||[]).filter(n=>n);
    body.innerHTML=`<div class="big">Who are you?</div>
      ${names.length?`<div class="names">${names.map(n=>`<button class="pick" data-n="${E(n)}">${E(n)}</button>`).join('')}</div><div class="muted center">or type it:</div>`:''}
      <input id="name" maxlength="18" placeholder="Your name" autocomplete="off"><button class="gold huge" id="join">Join!</button>`;
    const doJoin=n=>{ n=String(n||'').trim(); if(!n) return; localStorage.setItem('fgs-name',n); selfie(n, look=>send(Object.assign({t:'join', role:'player', name:n}, look))); };
    body.querySelectorAll('.pick').forEach(b=>b.onclick=()=>doJoin(b.dataset.n));
    $('#name').value=localStorage.getItem('fgs-name')||'';
    $('#join').onclick=()=>doJoin($('#name').value);
  }

  // ---------- selfie + costume (mandatory; emoji only if the camera fails) ----------
  const EMOJIS=['🎅','🤶','🦌','⛄','🧝','🎄','🍪','🌟','😎','🤪','🐶','🐱','🦊','🐻','🐧','👽'];
  let inSelfie=false;
  function selfie(name, done){
    inSelfie=true; let img=null, view={x:.5,y:.42,z:1.6}, costume=localStorage.getItem('fgs-costume')||Avatar.LIST[Math.floor(Math.random()*Avatar.LIST.length)], emoji=null, face=null;
    const saved=localStorage.getItem('fgs-face');
    const finish=look=>{ inSelfie=false; done(look); body.innerHTML='<div class="big">Joining…</div>'; };
    function shoot(){
      body.innerHTML=`<div class="big">Hi ${E(name)}! Selfie time 📸</div>
        <div class="center muted">Your face goes on the TV when you win (or lose). Everybody takes one. No skipping!</div>
        <label class="gold huge btnlike">📸 Take my selfie<input id="cam" type="file" accept="image/*" capture="user" hidden></label>
        ${saved?`<button class="ghost huge" id="reuse">Use my last selfie</button>`:''}
        <div class="center"><a href="#" id="nocam" class="muted hidden" style="font-size:.9em">Camera won't work? Pick an emoji instead</a></div>`;
      $('#cam').onchange=e=>{ const f=e.target.files&&e.target.files[0]; if(!f) return; const im=new Image(); im.onload=()=>{ img=im; emoji=null; view={x:.5,y:.42,z:1.6}; adjust(); }; im.onerror=()=>{ U.toast("Couldn't read that photo. Try again?",3000); $('#nocam').classList.remove('hidden'); }; im.src=URL.createObjectURL(f); };
      if(saved) $('#reuse').onclick=()=>{ face=saved; emoji=null; img=null; costumes(); };
      $('#nocam').onclick=e=>{ e.preventDefault(); emojis(); };
      clearTimeout(shoot.t); shoot.t=setTimeout(()=>{ const n=$('#nocam'); if(n) n.classList.remove('hidden'); }, 20000);
    }
    function emojis(){
      body.innerHTML=`<div class="big">Pick your emoji</div><div class="emgrid">${EMOJIS.map(e=>`<button data-e="${e}">${e}</button>`).join('')}</div><button class="ghost" id="back">← Try the camera again</button>`;
      body.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{ emoji=b.dataset.e; face=null; img=null; costumes(); });
      $('#back').onclick=shoot;
    }
    function adjust(){
      body.innerHTML=`<div class="big">Line up your face</div><div class="center muted">Drag to move it into the circle. Slide to zoom.</div>
        <div class="avprev" id="pv"></div><input id="zm" type="range" min="1" max="4" step="0.05" value="${view.z}">
        <button class="gold huge" id="ok">Looks good →</button><button class="ghost" id="again">Retake</button>`;
      const draw=()=>{ face=Avatar.crop(img, view); $('#pv').innerHTML=Avatar.svg(face, costume); };
      draw();
      const pv=$('#pv'); let drag=null;
      const pt=e=>{ const t=e.touches?e.touches[0]:e; return {x:t.clientX,y:t.clientY}; };
      const down=e=>{ drag={p:pt(e), v:{...view}}; e.preventDefault(); };
      const move=e=>{ if(!drag) return; const q=pt(e), w=pv.clientWidth*.5; const k=1/(view.z*w/ (Math.min(img.naturalWidth,img.naturalHeight)) ) ;
        const minS=Math.min(img.naturalWidth,img.naturalHeight);
        view.x=Math.max(0,Math.min(1, drag.v.x-(q.x-drag.p.x)*k/img.naturalWidth)); view.y=Math.max(0,Math.min(1, drag.v.y-(q.y-drag.p.y)*k/img.naturalHeight)); draw(); e.preventDefault(); };
      pv.addEventListener('touchstart',down,{passive:false}); pv.addEventListener('touchmove',move,{passive:false}); pv.addEventListener('mousedown',down); window.onmousemove=move; window.onmouseup=pv.ontouchend=()=>drag=null;
      $('#zm').oninput=e=>{ view.z=+e.target.value; draw(); };
      $('#ok').onclick=()=>{ try{ localStorage.setItem('fgs-face', face); }catch(e){} costumes(); };
      $('#again').onclick=shoot;
    }
    function costumes(){
      body.innerHTML=`<div class="big">Pick your costume</div><div class="avprev" id="pv"></div>
        <div class="cosgrid">${Avatar.LIST.map(k=>`<button data-c="${k}" class="${k===costume?'gold':''}">${E(Avatar.COSTUMES[k].name)}</button>`).join('')}</div>
        <button class="gold huge" id="go">Join the game!</button><button class="ghost" id="again">Back</button>`;
      const draw=()=>{ $('#pv').innerHTML=Avatar.svg(face, costume, emoji); body.querySelectorAll('[data-c]').forEach(b=>b.classList.toggle('gold', b.dataset.c===costume)); };
      draw();
      body.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{ costume=b.dataset.c; draw(); });
      $('#go').onclick=()=>{ localStorage.setItem('fgs-costume', costume); finish(emoji?{emoji, costume}:{face, costume}); };
      $('#again').onclick=()=> img ? adjust() : emoji ? emojis() : shoot();
    }
    shoot();
  }

  function start(){
    pid=localStorage.getItem(PKEY());
    body.innerHTML='<div class="big">Connecting…</div><div class="muted center">Make sure the TV page is open.</div><div class="muted center" id="dbg" style="font-size:.8em"></div>';
    link=NET.join(room, {
      status: s=>{ const d=$('#dbg'); if(d) d.textContent=(s||'')+' · '+NET.info();
        const b=$('#connbar'); if(s){ b.textContent=s; b.classList.remove('hidden'); } else b.classList.add('hidden'); },
      open: ()=>{ if(pid) link.send({t:'join', role:'player', pid}); else if(!joined) link.send({t:'hello'}); },
      data: onMsg,
    });
  }

  function onMsg(m){
    if(m.t==='ping') return;
    if(m.t==='needface'){ if(!inSelfie) selfie(state&&state.me?state.me.name:(localStorage.getItem('fgs-name')||''), look=>{ send(Object.assign({t:'look'}, look)); lastUi=''; if(state) render(); }); return; }
    if(m.t==='roster'){ if(!joined && !inSelfie){ pid=null; localStorage.removeItem(PKEY()); askName(m.names); } return; }
    if(m.t==='joined'){ pid=m.pid; joined=true; localStorage.setItem(PKEY(), pid); vibrate(40); return; }
    if(m.t==='err'){ U.toast(m.msg, 3000); vibrate([60,40,60]); return; }
    if(m.t==='nametaken'){ if(confirm(`Someone named "${m.name}" is already playing. Is that you on another device? Tap OK to take over, Cancel to pick another name.`)) send({t:'join', role:'player', name:m.name, force:true}); else send({t:'hello'}); return; }
    if(m.t==='kicked'){ localStorage.removeItem(PKEY()); pid=null; joined=false; lastUi=''; send({t:'hello'}); U.toast('The host removed you. Join again?'); return; }
    if(m.t==='state'){ state=m; if(!inSelfie) render(); }
  }

  // ---------- countdown ----------
  let tEnd=null; const tEl=document.createElement('div'); tEl.style.cssText='position:fixed;top:8px;right:50%;transform:translateX(50%);font-weight:900;color:#2b1a00;background:var(--gold);border-radius:99px;padding:2px 12px;display:none;z-index:15';
  document.body.appendChild(tEl);
  function setTimer(ms){ tEnd = ms!=null ? Date.now()+ms : null; }
  setInterval(()=>{ if(!tEnd){ tEl.style.display='none'; return; } const left=Math.max(0,Math.ceil((tEnd-Date.now())/1000)); tEl.style.display='block'; tEl.textContent='⏱ '+left+'s'; }, 250);

  // ---------- render ----------
  function render(){
    const s=state; $('#nm').textContent=s.me.name; $('#sc').textContent=U.fmt(s.me.score);
    setTimer(s.until);
    const key=JSON.stringify(s.ui);
    if(key===lastUi) return;
    const prevK = lastUi ? JSON.parse(lastUi).k : null;
    lastUi=key; const ui=s.ui;
    if(ui.k!==prevK && ui.k!=='wait') vibrate(80);
    const head=ui.head?`<div class="muted center">${E(ui.head)}</div>`:'';
    switch(ui.k){
      case 'bid':
        body.innerHTML=`${head}<div class="big">${E(ui.item)}</div>${ui.note?`<div class="center" style="color:var(--gold)">${E(ui.note)}</div>`:''}
          <div class="row"><span style="font-size:2em">$</span><input id="v" type="number" inputmode="numeric" pattern="[0-9]*" min="0" class="grow" style="font-size:1.8em" value="${ui.mine??''}"></div>
          <button class="gold huge" id="ok">${ui.mine!=null?'Change bid':'Lock in bid'}</button>
          ${ui.mine!=null?`<div class="center">Your bid: <b style="color:var(--gold)">$${U.fmt(ui.mine)}</b></div>`:''}`;
        $('#ok').onclick=()=>{ const v=$('#v').value; if(v!=='') send({t:'in', k:'bid', v:+v}); };
        break;
      case 'text':
        body.innerHTML=`${head}<div class="big">${E(ui.prompt)}</div><input id="v" maxlength="60" placeholder="${E(ui.placeholder||'')}" value="${E(ui.mine||'')}" autocomplete="off" style="font-size:1.3em">
          <button class="gold huge" id="ok">${ui.mine?'Change answer':'Lock it in'}</button>${ui.mine?`<div class="center">Locked in: <b style="color:var(--gold)">${E(ui.mine)}</b></div>`:''}`;
        $('#ok').onclick=()=>{ const v=$('#v').value.trim(); if(v) send({t:'in', k:'answer', v}); };
        break;
      case 'choose':
        body.innerHTML=`${head}<div class="big">${E(ui.prompt)}</div>${ui.options.map((o,i)=>`<button class="huge ${ui.mine===i?'gold':''}" data-i="${i}" style="font-size:1.2em;text-align:left"><b>${'ABCDEFGH'[i]}</b> · ${E(o)}</button>`).join('')}`;
        body.querySelectorAll('button[data-i]').forEach(b=>b.onclick=()=>{ send({t:'in', k:'choose', v:+b.dataset.i}); vibrate(30); });
        break;
      case 'pct':
        body.innerHTML=`${head}<div class="center muted">${E(ui.prompt)}</div><div class="big" style="color:var(--gold)">"${E(ui.option)}"</div>
          <div class="big" id="pv">${ui.mine??50}%</div><input id="v" type="range" min="0" max="100" value="${ui.mine??50}" style="padding:0">
          <button class="gold huge" id="ok">${ui.mine!=null?'Change guess':'Lock it in'}</button>`;
        $('#v').oninput=()=>$('#pv').textContent=$('#v').value+'%';
        $('#ok').onclick=()=>send({t:'in', k:'pct', v:+$('#v').value});
        break;
      case 'buzz':
        body.innerHTML=`${head}<button class="buzz" id="bz" ${ui.enabled?'':'disabled'}>${E(ui.label)}</button>`;
        if(ui.enabled){ const b=$('#bz'); const go=e=>{ e.preventDefault(); send({t:'in', k:'buzz'}); vibrate(120); b.disabled=true; }; b.addEventListener('touchstart',go,{passive:false}); b.addEventListener('mousedown',go); }
        break;
      case 'wheelTurn':
        body.innerHTML=`<div class="big">Your turn!</div>${ui.flash?`<div class="center" style="color:var(--gold)">${E(ui.flash)}</div>`:''}<div class="center">Bank: <b style="color:var(--gold)">$${U.fmt(ui.bank)}</b></div>
          <button class="gold huge" id="spin" ${ui.canSpin?'':'disabled'}>🎡 SPIN</button>
          <button class="blue huge" id="vow" ${ui.canVowel?'':'disabled'}>Buy a vowel ($${ui.vowelCost})</button>
          <button class="green huge" id="sol">Solve the puzzle</button>`;
        $('#spin').onclick=()=>send({t:'in',k:'spin'}); $('#vow').onclick=()=>send({t:'in',k:'vowel'}); $('#sol').onclick=()=>send({t:'in',k:'solve'});
        break;
      case 'letters':
        body.innerHTML=`<div class="center"><b>${E(ui.head)}</b></div><div class="keys">${ui.letters.map(L=>`<button data-l="${L}" ${ui.used.includes(L)?'disabled':''}>${L}</button>`).join('')}</div>${ui.canCancel?'<button class="ghost" id="cx">Cancel</button>':''}`;
        body.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{ send({t:'in',k:'letter',v:b.dataset.l}); body.querySelectorAll('[data-l]').forEach(x=>x.disabled=true); });
        if(ui.canCancel) $('#cx').onclick=()=>send({t:'in',k:'cancel'});
        break;
      case 'solve':
        body.innerHTML=`<div class="big">${E(ui.head)}</div><textarea id="v" autocapitalize="characters" autocomplete="off" style="font-size:1.4em;text-transform:uppercase"></textarea>
          <button class="green huge" id="ok">Submit answer</button>${ui.canCancel?'<button class="ghost" id="cx">Cancel</button>':''}<div class="muted center">Spelling counts, spaces and punctuation don't.</div>`;
        $('#v').focus();
        $('#ok').onclick=()=>{ const v=$('#v').value.trim(); if(v){ send({t:'in',k:'guess',v}); $('#ok').disabled=true; } };
        if(ui.canCancel) $('#cx').onclick=()=>send({t:'in',k:'cancel'});
        break;
      case 'board':
        body.innerHTML=`<div class="big">${E(ui.head)}</div>${ui.cats.map((c,ci)=>`<div class="card" style="padding:.6em;margin:.3em 0"><div class="muted" style="font-size:.85em;text-transform:uppercase">${E(c.name)}</div><div class="row">${c.clues.map((v,i)=>v?`<button class="gold" data-c="${ci}" data-i="${i}" style="flex:1;padding:.6em 0">${v}</button>`:'').join('')}</div></div>`).join('')}`;
        body.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{ send({t:'in',k:'pickclue',c:+b.dataset.c,i:+b.dataset.i}); vibrate(40); });
        break;
      case 'cases':
        body.innerHTML=`<div class="big">${E(ui.head)}</div>${ui.flash?`<div class="center" style="color:var(--gold)">${E(ui.flash)}</div>`:''}
          <div class="cgrid">${ui.cases.map(c=>`<button data-n="${c.n}" class="${c.opened?'op':''} ${c.n===ui.mine?'mine':''}" ${c.n===ui.mine&&ui.mode==='open'?'disabled':''}>${c.n}</button>`).join('')}</div>`;
        body.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{ send({t:'in', k:ui.mode, v:+b.dataset.n}); vibrate(40); });
        break;
      case 'deal':
        body.innerHTML=`<div class="center muted">The Banker offers</div><div class="big" style="color:var(--gold);font-size:2em">${E(ui.offer)}</div>
          <button class="green huge" id="d">DEAL</button><button class="red huge" id="n">NO DEAL</button>`;
        $('#d').onclick=()=>{ if(confirm('Take the deal?')) send({t:'in',k:'deal'}); };
        $('#n').onclick=()=>send({t:'in',k:'nodeal'});
        break;
      case 'final':
        body.innerHTML=`<div class="big">Final decision!</div><button class="gold huge" id="k">Keep my case #${ui.mine}</button><button class="blue huge" id="s">Swap for case #${ui.other}</button>`;
        $('#k').onclick=()=>{ if(confirm(`Keep case #${ui.mine}?`)) send({t:'in',k:'keep'}); };
        $('#s').onclick=()=>{ if(confirm(`Swap to case #${ui.other}?`)) send({t:'in',k:'swap'}); };
        break;
      default:
        body.innerHTML=`${ui.head?`<div class="big" style="color:var(--gold)">${E(ui.head)}</div>`:''}${ui.big?`<div class="center" style="font-size:4em">${ui.big}</div>`:''}<div class="big" style="font-weight:600">${E(ui.msg||'')}</div>${ui.sub?`<div class="center muted">${E(ui.sub)}</div>`:''}
          ${s.me.prizes.length?`<div class="card"><div class="muted">Your prizes</div>${s.me.prizes.map(p=>`<div>🎁 ${E(p)}</div>`).join('')}</div>`:''}`;
    }
  }

  if(room.length===4) start(); else askRoom();
})();
