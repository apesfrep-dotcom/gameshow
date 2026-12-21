// Content editor
(() => {
  const $=s=>document.querySelector(s), E=U.esc;
  let C=Content.load(); let tab=location.hash.slice(1)||'import'; let saveT=null; let imp=null;
  const TABS=[['import','1. Import questionnaire'],['prizes','Prizes (Price Guess)'],['cases','Case Finale'],['surveys','Family Survey'],['polls','Majority Rules'],['mysteries','Photo Mystery'],['pets','Pet or Not?'],['music','🎵 Music'],['puzzles','Spin & Solve'],['trivia','Trivia'],['show','Show settings'],['backup','Backup']];

  function save(){ clearTimeout(saveT); saveT=setTimeout(()=>{ Content.save(C); usage(); }, 250); }
  function usage(){ const n=(localStorage.getItem(CONTENT_KEY)||'').length; $('#usage').textContent=`Stored content: ${(n/1024/1024).toFixed(2)} MB of about 5 MB. ${C.prizes.filter(p=>p.img).length} photos.`; }
  function getP(path){ return path.split('.').reduce((o,k)=>o?.[k], C); }
  function setP(path, val){ const ks=path.split('.'); const last=ks.pop(); const o=ks.reduce((o,k)=>o[k], C); o[last]=val; }
  const inp=(path, attrs='')=>`<input data-p="${path}" value="${E(getP(path)??'')}" ${attrs}>`;
  const num=(path, attrs='')=>`<input data-p="${path}" data-num="1" type="number" inputmode="numeric" value="${E(getP(path)??'')}" ${attrs} style="width:6em">`;
  const list=(path)=>`<input data-p="${path}" data-list="1" value="${E((getP(path)||[]).join(', '))}" placeholder="names, comma separated">`;
  const del=(path,idx)=>`<button class="ghost" data-del="${path}" data-i="${idx}" title="Delete">🗑</button>`;

  document.addEventListener('input', e=>{
    const el=e.target; if(!el.dataset.p) return;
    let v=el.value; if(el.dataset.num) v=v===''?0:+v; if(el.dataset.list) v=v.split(',').map(x=>x.trim()).filter(Boolean); if(el.dataset.upper) v=v.toUpperCase();
    setP(el.dataset.p, v); save();
  });
  document.addEventListener('change', e=>{ if(e.target.dataset.p && e.target.tagName==='SELECT'){ setP(e.target.dataset.p, e.target.value); save(); } });
  document.addEventListener('click', e=>{
    const d=e.target.closest('[data-del]'); if(d){ if(!confirm('Delete this?')) return; getP(d.dataset.del).splice(+d.dataset.i,1); save(); render(); return; }
    const m=e.target.closest('[data-move]'); if(m){ const arr=getP(m.dataset.move), i=+m.dataset.i, j=i+(+m.dataset.dir); if(j<0||j>=arr.length) return; [arr[i],arr[j]]=[arr[j],arr[i]]; save(); render(); return; }
    const t=e.target.closest('[data-tab]'); if(t){ tab=t.dataset.tab; location.hash=tab; render(); }
  });

  // ---------- photo resize ----------
  function resize(file, max=800, q=0.72){
    return new Promise((res,rej)=>{ const img=new Image(); const url=URL.createObjectURL(file);
      img.onload=()=>{ const s=Math.min(1,max/Math.max(img.width,img.height)); const c=document.createElement('canvas'); c.width=Math.round(img.width*s); c.height=Math.round(img.height*s);
        c.getContext('2d').drawImage(img,0,0,c.width,c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg',q)); };
      img.onerror=rej; img.src=url; });
  }

  const T={};
  T.show=()=>`<div class="card"><h3>Show title</h3>${inp('title')}</div>
    <div class="card"><h3>Point values</h3><table>${Object.entries({priceWin:'Price Guess win',priceExact:'Price Guess exact-bid bonus',surveyPerVote:'Survey: points per person who gave that answer',pollWin:'Majority Rules correct guess (x2 for exact %)',tossup:'Toss-up puzzle solve',minSolve:'Minimum for solving a turn puzzle',vowelCost:'Vowel cost'}).map(([k,l])=>`<tr><td>${l}</td><td>${num('pointValues.'+k)}</td></tr>`).join('')}</table></div>
    <div class="card"><h3>Player names</h3><div class="muted">Phones show these as tap-to-join buttons, so names match the questionnaire (needed for lockouts).</div>${list('roster')}</div>`;

  T.prizes=()=>`<div class="card"><div class="muted">Closet items. <b>Price Guess</b> items get bid on; <b>Case Finale</b> items go in the cases list (use the button on that tab). Take photos right from your phone.</div></div>
    <table><tr><th>Photo</th><th>Name / description</th><th>Real price $</th><th>Use in</th><th></th></tr>
    ${C.prizes.map((p,i)=>`<tr><td>${p.img?`<img class="thumb" src="${p.img}">`:'<div class="thumb" style="display:flex;align-items:center;justify-content:center">🎁</div>'}
      <label><input type="file" accept="image/*" data-photo="${i}" style="display:none"><span class="pill" style="cursor:pointer">${p.img?'Replace':'Add photo'}</span></label>${p.img?` <span class="pill" data-rmimg="${i}" style="cursor:pointer">✖</span>`:''}</td>
      <td>${inp(`prizes.${i}.name`,'placeholder="Name"')}<input data-p="prizes.${i}.desc" value="${E(p.desc||'')}" placeholder="Funny description (optional)" style="margin-top:4px"></td>
      <td>${num(`prizes.${i}.price`)}</td>
      <td><select data-p="prizes.${i}.use">${[['price','Price Guess'],['case','Case Finale'],['either','Either']].map(([v,l])=>`<option value="${v}" ${p.use===v?'selected':''}>${l}</option>`).join('')}</select></td>
      <td>${del('prizes',i)}</td></tr>`).join('')}</table>
    <button class="gold" id="addPrize">+ Add prize</button>`;

  T.cases=()=>`<div class="card"><div class="muted">One line per case. Use 10 to 16 cases. <b>Value</b> only orders the prize ladder and helps the banker math, so make the grand prize the biggest. Include some duds (lump of coal!).</div>
    <button id="fromPrizes">+ Add prizes marked “Case Finale/Either”</button></div>
    <table><tr><th>Prize in case</th><th>Value</th><th></th></tr>${C.cases.map((c,i)=>`<tr><td>${inp(`cases.${i}.label`)}</td><td>${num(`cases.${i}.value`)}</td><td>${del('cases',i)}</td></tr>`).join('')}</table>
    <button class="gold" id="addCase">+ Add case</button> <span class="muted">${C.cases.length} cases</span>`;

  T.surveys=()=>C.surveys.map((s,i)=>`<div class="card"><div class="row"><span class="grow">${inp(`surveys.${i}.q`,'placeholder="Question"')}</span>${del('surveys',i)}</div>
    <table><tr><th>Answer on board</th><th>People</th><th>Also accept (comma separated)</th><th></th></tr>
    ${s.answers.map((a,j)=>`<tr><td>${inp(`surveys.${i}.answers.${j}.text`)}</td><td>${num(`surveys.${i}.answers.${j}.count`)}</td><td>${list(`surveys.${i}.answers.${j}.alts`).replace('names, comma separated','alternates')}</td>
      <td><button class="ghost" data-merge="${i}.${j}" title="Merge into another answer">⤴</button>${del(`surveys.${i}.answers`,j)}</td></tr>`).join('')}</table>
    <div class="row"><button data-addans="${i}">+ Answer</button><button data-sortans="${i}">Sort by count</button><span class="muted mini">Board shows up to 8. Merge (⤴) combines duplicates like “Ham” + “a ham”.</span></div></div>`).join('')+`<button class="gold" id="addSurvey">+ Add survey question</button>`;

  T.polls=()=>C.polls.map((q,i)=>`<div class="card"><div class="row"><span class="grow">${inp(`polls.${i}.q`)}</span>${del('polls',i)}</div>
    <table>${q.options.map((o,j)=>`<tr><td>${'ABCDEFGHIJKL'[j]}</td><td>${inp(`polls.${i}.options.${j}.text`)}</td><td>${num(`polls.${i}.options.${j}.count`)} votes</td><td>${del(`polls.${i}.options`,j)}</td></tr>`).join('')}</table>
    <button data-addopt="${i}">+ Option</button></div>`).join('')+`<button class="gold" id="addPoll">+ Add question</button>`;

  T.mysteries=()=>`<div class="card muted">Old or baby photos of family members. The TV starts zoomed way in and slowly zooms out; players pick who it is. The person in the photo sits that one out. Use 5 to 8 photos. Cover up any name tags first.</div>
    <table><tr><th>Photo</th><th>Who is it?</th><th>Recent photo?</th><th></th></tr>${(C.mysteries||[]).map((m,i)=>`<tr><td>${m.img?`<img class="thumb" src="${m.img}">`:''}<label><input type="file" accept="image/*" data-mphoto="${i}" style="display:none"><span class="pill" style="cursor:pointer">${m.img?'Replace':'Add photo'}</span></label></td><td>${inp(`mysteries.${i}.who`,'placeholder="Name (as they will join)"')}</td><td><label class="pill" title="Recent photo? Start zoomed in tighter, blurry and black-and-white, and reveal slower."><input type="checkbox" data-mhard="${i}" ${m.hard?'checked':''}> Make it harder</label></td><td>${del('mysteries',i)}</td></tr>`).join('')}</table>
    <button class="gold" id="addMystery">+ Add photo</button>`;

  T.pets=()=>`<div class="card muted">Family pets plus a few look-alike “impostor” animals from the internet. The TV shows a blurry, zoomed-in photo that slowly comes into focus, and players pick which pet it is (or “Impostor!”). Tap a photo to choose where the zoom centers (the gold dot). Aim for about 2 of ours for every impostor.</div>
    <table><tr><th>Photo (tap to set close-up)</th><th>Pet's name</th><th>Whose?</th><th>Ours?</th><th></th></tr>${(C.pets||[]).map((m,i)=>`<tr><td>${m.img?`<div class="petpick" data-pspot="${i}"><img src="${m.img}"><i style="left:${m.fx??50}%;top:${m.fy??45}%"></i></div>`:''}<label><input type="file" accept="image/*" data-pphoto="${i}" style="display:none"><span class="pill" style="cursor:pointer">${m.img?'Replace':'Add photo'}</span></label></td><td>${inp(`pets.${i}.name`,'placeholder="e.g. Biscuit"')}</td><td>${inp(`pets.${i}.owner`,'placeholder="e.g. Krystal"')}</td><td><label class="pill"><input type="checkbox" data-pours="${i}" ${m.ours!==false?'checked':''}> Our pet</label></td><td>${del('pets',i)}</td></tr>`).join('')}</table>
    <button class="gold" id="addPet">+ Add our pet</button> <button id="addImpostor">+ Add impostor</button>`;

  T.puzzles=()=>`<div class="card muted">Keep puzzles under ~45 characters, words under 14 letters. “Sits out” = names who wrote it or it's about (skipped for turns, locked out of toss-ups).</div>
    <table><tr><th>Category</th><th>Answer</th><th>Sits out</th><th></th></tr>${C.puzzles.map((p,i)=>{ const bad=p.answer.length>48||p.answer.split(' ').some(w=>w.length>14);
      return `<tr><td>${inp(`puzzles.${i}.category`)}</td><td><input data-p="puzzles.${i}.answer" data-upper="1" value="${E(p.answer)}" style="text-transform:uppercase">${bad?'<div class="warn mini">Too long for the board</div>':''}</td><td>${list(`puzzles.${i}.lockout`)}</td><td>${del('puzzles',i)}</td></tr>`; }).join('')}</table>
    <button class="gold" id="addPuzzle">+ Add puzzle</button>`;

  T.trivia=()=>C.trivia.categories.map((c,i)=>`<div class="card"><div class="row"><b>Category</b><span class="grow">${inp(`trivia.categories.${i}.name`)}</span>${del('trivia.categories',i)}</div>
    <div class="muted mini">The board uses the first 5 clues. Value 0 = automatic (200, 400, 600…). Reorder with ▲▼.</div>
    <table><tr><th></th><th>Clue (shown on TV)</th><th>Answer</th><th>Value</th><th>Sits out</th><th></th></tr>${c.clues.map((q,j)=>`<tr style="${j>=5?'opacity:.5':''}"><td><button class="ghost" data-move="trivia.categories.${i}.clues" data-i="${j}" data-dir="-1">▲</button><button class="ghost" data-move="trivia.categories.${i}.clues" data-i="${j}" data-dir="1">▼</button></td>
      <td><textarea data-p="trivia.categories.${i}.clues.${j}.clue" style="min-height:3em">${E(q.clue)}</textarea></td><td>${inp(`trivia.categories.${i}.clues.${j}.answer`)}</td><td>${num(`trivia.categories.${i}.clues.${j}.value`)}</td><td>${list(`trivia.categories.${i}.clues.${j}.lockout`)}</td><td>${del(`trivia.categories.${i}.clues`,j)}</td></tr>`).join('')}</table>
    <button data-addclue="${i}">+ Clue</button></div>`).join('')+`<button class="gold" id="addCat">+ Add category</button>`;

  T.import=()=>{
    let h=`<div class="card"><h3>Import questionnaire answers</h3><ol class="muted"><li>Open the responses Google Sheet.</li><li>Click the top-left corner to select everything, copy.</li><li>Paste below and press Read.</li></ol>
      <textarea id="paste" placeholder="Paste the whole sheet here (header row included)" style="min-height:8em"></textarea><button class="gold" id="read">Read</button></div>`;
    if(imp){
      const kinds=[['ignore','Ignore'],['name','Respondent name'],['poll','Majority Rules (multiple choice)'],['survey','Family Survey (tally answers)'],['who','Trivia: “who is this?”'],['story','Trivia: story about someone else'],['puzzle','Spin & Solve puzzle'],['notes','Host-only notes']];
      h+=`<div class="card"><h3>${imp.rows.length-1} responses, ${imp.rows[0].length} columns</h3><table>${imp.rows[0].map((hd,i)=>`<tr><td>${E(hd)}<div class="muted mini">${E(imp.rows.slice(1,4).map(r=>r[i]).filter(Boolean).join(' · ').slice(0,90))}</div></td><td><select data-map="${i}">${kinds.map(([v,l])=>`<option value="${v}" ${imp.map[i]===v?'selected':''}>${l}</option>`).join('')}</select></td></tr>`).join('')}</table>
        <label class="row" style="margin:10px 0"><input type="checkbox" id="replace" style="width:auto"> Replace the sample Survey / Majority Rules questions (keeps your prizes, puzzles and trivia)</label>
        <button class="gold" id="doImport">Add to my content</button></div>`;
    }
    if(C.hostNotes && C.hostNotes.length) h+=`<div class="card"><h3>Host-only notes</h3>${C.hostNotes.map(n=>`<div><b>${E(n.name)}:</b> ${E(n.text)}</div>`).join('')}</div>`;
    return h;
  };

  T.music=()=>{ setTimeout(listSongs,0); return `<div class="card"><h3>🎵 Your Christmas music</h3>
    <p class="muted">Add songs you own (MP3 or M4A files, like Dolly Parton's Christmas album). They play on the TV during the show, louder between rounds and softer during questions.
    <b>Do this on the TV computer</b>: the songs stay in this browser on this computer only and never go online.</p>
    <div class="card" style="background:#1db95422"><b>Spotify (real hit songs)</b><div class="muted">Paste a Spotify playlist link, e.g. Christmas Hits. It plays in a little Spotify player on the TV. Sign in to Spotify in the TV computer's browser first to hear full songs, or you'll only get 30-second previews.</div>${inp('spotify','placeholder="https://open.spotify.com/playlist/…"')}
      <div style="margin-top:8px"><b>Want a new song at the start of every round?</b> <span class="muted">Spotify's TV player can't skip songs on its own, so give it the song list: in the Spotify desktop app open your playlist, click any song, press Ctrl+A (Cmd+A on Mac), then Ctrl+C (Cmd+C), and paste here.</span></div>
      <textarea id="sptracks" placeholder="Paste songs here" style="min-height:5em">${(C.spotifyTracks||[]).join('\n')}</textarea><div class="muted mini" id="sptn">${(C.spotifyTracks||[]).length} songs</div></div>
    <div style="margin-top:10px"><b>Or your own song files</b></div>
    <label class="pill gold" style="cursor:pointer;display:inline-block;padding:.6em 1em">➕ Add songs<input type="file" accept="audio/*" multiple id="songs" style="display:none"></label>
    <div id="songlist" style="margin-top:10px" class="muted">Loading…</div>
    <p class="muted mini">Prefer Spotify? Play it on the TV computer and pick “Off (Spotify)” under Setup &amp; sound on your host phone. Game sound effects still play.</p></div>`; };
  async function listSongs(){ const el=document.getElementById('songlist'); if(!el) return; const t=await Tracks.list();
    el.innerHTML = t.length ? t.map(x=>`<div class="row" style="justify-content:space-between"><span>🎶 ${U.esc(x.name)}</span><button data-rmsong="${x.id}">Remove</button></div>`).join('') : 'No songs yet.';
    el.querySelectorAll('[data-rmsong]').forEach(b=>b.onclick=async()=>{ await Tracks.remove(b.dataset.rmsong); listSongs(); }); }
  T.backup=()=>`<div class="card"><h3>Backup / move content</h3><div class="row"><button class="gold" id="exp">Download backup file</button>
    <label><input type="file" id="impfile" accept=".json,application/json" style="display:none"><span class="pill" style="cursor:pointer;padding:.6em 1em">Load backup file</span></label></div>
    <div class="muted" style="margin-top:8px">Use this to move content between devices without the host panel.</div></div>
    <div class="card"><h3>Start over</h3><button class="red" id="reset">Reset to sample content</button></div>`;

  function render(){
    $('#tabs').innerHTML=TABS.map(([k,l])=>`<button data-tab="${k}" class="${k===tab?'on':''}">${l}</button>`).join('');
    $('#pane').innerHTML=(T[tab]||T.import)(); usage(); wire();
  }
  function wire(){
    const spt=document.getElementById('sptracks'); if(spt) spt.oninput=()=>{ C.spotifyTracks=[...new Set((spt.value.match(/(?:open\.spotify\.com\/track\/|spotify:track:)[A-Za-z0-9]+/g)||[]).map(x=>'https://open.spotify.com/track/'+x.split(/[\/:]/).pop()))]; save(); const n=document.getElementById('sptn'); if(n) n.textContent=C.spotifyTracks.length+' songs'; };
    const sg=document.getElementById('songs'); if(sg) sg.onchange=async()=>{ const fs=[...sg.files]; if(!fs.length) return; U.toast('Adding '+fs.length+' song(s)…'); try{ await Tracks.add(fs); U.toast('Added! Reload the TV page to hear them.',3500); }catch(e){ alert('Could not save those songs: '+e.message); } listSongs(); };
    const on=(id,fn)=>{ const el=document.getElementById(id); if(el) el.onclick=fn; };
    on('addPrize',()=>{ C.prizes.push({id:U.uid(), name:'', desc:'', price:0, img:'', use:'price'}); save(); render(); });
    on('addCase',()=>{ C.cases.push({label:'', value:0}); save(); render(); });
    on('fromPrizes',()=>{ const add=C.prizes.filter(p=>p.use!=='price' && !C.cases.some(c=>c.label===p.name)); add.forEach(p=>C.cases.push({label:p.name, value:p.price})); save(); render(); U.toast(`Added ${add.length}`); });
    on('addSurvey',()=>{ C.surveys.push({id:U.uid(), q:'', answers:[{text:'',count:1,alts:[]}]}); save(); render(); });
    on('addPoll',()=>{ C.polls.push({id:U.uid(), q:'', options:[{text:'',count:0},{text:'',count:0}]}); save(); render(); });
    document.querySelectorAll('[data-mhard]').forEach(c=>c.onchange=()=>{ C.mysteries[+c.dataset.mhard].hard=c.checked; save(); });
    on('addPet',()=>{ (C.pets=C.pets||[]).push({id:U.uid(), img:'', name:'', owner:'', ours:true}); save(); render(); });
    on('addImpostor',()=>{ (C.pets=C.pets||[]).push({id:U.uid(), img:'', name:'Impostor', owner:'', ours:false}); save(); render(); });
    document.querySelectorAll('[data-pours]').forEach(c=>c.onchange=()=>{ C.pets[+c.dataset.pours].ours=c.checked; save(); });
    document.querySelectorAll('[data-pphoto]').forEach(f=>f.onchange=async()=>{ const file=f.files[0]; if(!file) return; try{ C.pets[+f.dataset.pphoto].img=await resize(file,1200,0.8); Content.save(C); render(); }catch(e){ alert('Could not read that photo.'); } });
    document.querySelectorAll('[data-pspot]').forEach(d=>d.onclick=e=>{ const b=d.getBoundingClientRect(); const m=C.pets[+d.dataset.pspot]; m.fx=Math.round((e.clientX-b.left)/b.width*100); m.fy=Math.round((e.clientY-b.top)/b.height*100); save(); render(); });
    on('addMystery',()=>{ (C.mysteries=C.mysteries||[]).push({id:U.uid(), img:'', who:''}); save(); render(); });
    document.querySelectorAll('[data-mphoto]').forEach(f=>f.onchange=async()=>{ const file=f.files[0]; if(!file) return; try{ C.mysteries[+f.dataset.mphoto].img=await resize(file,900,0.75); Content.save(C); render(); }catch(e){ alert('Could not read that photo.'); } });
    on('addPuzzle',()=>{ C.puzzles.push({id:U.uid(), category:'Phrase', answer:'', lockout:[]}); save(); render(); });
    on('addCat',()=>{ C.trivia.categories.push({name:'New category', clues:[]}); save(); render(); });
    document.querySelectorAll('[data-addans]').forEach(b=>b.onclick=()=>{ C.surveys[+b.dataset.addans].answers.push({text:'',count:1,alts:[]}); save(); render(); });
    document.querySelectorAll('[data-sortans]').forEach(b=>b.onclick=()=>{ C.surveys[+b.dataset.sortans].answers.sort((a,b)=>b.count-a.count); save(); render(); });
    document.querySelectorAll('[data-addopt]').forEach(b=>b.onclick=()=>{ C.polls[+b.dataset.addopt].options.push({text:'',count:0}); save(); render(); });
    document.querySelectorAll('[data-addclue]').forEach(b=>b.onclick=()=>{ C.trivia.categories[+b.dataset.addclue].clues.push({value:0, clue:'', answer:'', lockout:[]}); save(); render(); });
    document.querySelectorAll('[data-merge]').forEach(b=>b.onclick=()=>{
      const [i,j]=b.dataset.merge.split('.').map(Number); const ans=C.surveys[i].answers;
      const choices=ans.map((a,k)=>k===j?null:`${k+1}. ${a.text}`).filter(Boolean).join('\n');
      const t=prompt(`Merge "${ans[j].text}" into which answer? Type its number:\n${choices}`); const k=+t-1; if(!(k>=0&&k<ans.length&&k!==j)) return;
      ans[k].count+=ans[j].count; ans[k].alts=[...new Set([...ans[k].alts, ans[j].text, ...ans[j].alts])]; ans.splice(j,1); ans.sort((a,b)=>b.count-a.count); save(); render(); });
    document.querySelectorAll('[data-photo]').forEach(f=>f.onchange=async()=>{ const file=f.files[0]; if(!file) return; try{ C.prizes[+f.dataset.photo].img=await resize(file); Content.save(C); render(); }catch(e){ alert('Could not read that photo.'); } });
    document.querySelectorAll('[data-rmimg]').forEach(b=>b.onclick=()=>{ C.prizes[+b.dataset.rmimg].img=''; save(); render(); });
    document.querySelectorAll('[data-map]').forEach(s=>s.onchange=()=>{ imp.map[+s.dataset.map]=s.value; });
    on('read',()=>{ const rows=Content.parseTable($('#paste').value); if(rows.length<2){ alert('Paste the header row plus at least one response.'); return; }
      imp={rows, map:rows[0].map((h,i)=>Content.guessColumn(h, rows.slice(1).map(r=>r[i])))}; render(); });
    on('doImport',()=>{
      const out=Content.buildFromResponses(imp.rows, imp.map);
      if($('#replace').checked){ C.surveys=C.surveys.filter(s=>!/^s\d$/.test(s.id)); C.polls=C.polls.filter(q=>!/^m\d$/.test(q.id)); }
      C.roster=[...new Set([...(C.roster||[]), ...out.roster])];
      C.surveys.unshift(...out.surveys); C.polls.unshift(...out.polls); C.puzzles.unshift(...out.puzzles);
      C.trivia.categories.unshift(...out.categories); C.hostNotes=[...(C.hostNotes||[]), ...out.notes];
      Content.save(C); imp=null; render();
      alert(`Imported: ${out.roster.length} names, ${out.polls.length} Majority Rules questions, ${out.surveys.length} surveys, ${out.categories.reduce((s,c)=>s+c.clues.length,0)} trivia clues, ${out.puzzles.length} puzzles.`+(out.warnings.length?'\n\nCheck:\n- '+out.warnings.join('\n- '):'')+'\n\nReview each tab: merge similar survey answers, and trim puzzles.');
    });
    on('exp',()=>{ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(C)],{type:'application/json'})); a.download='gameshow-content.json'; a.click(); });
    const fi=document.getElementById('impfile'); if(fi) fi.onchange=async()=>{ try{ const c=Content.fix(JSON.parse(await fi.files[0].text())); if(confirm('Replace all content on this device with the file?')){ C=c; Content.save(C); render(); if(confirm('Loaded! Open the TV screen now?')) location.href='tv.html'; } }catch(e){ alert('That file is not a valid backup.'); } };
    on('reset',()=>{ if(confirm('Erase ALL content on this device and restore the samples?')){ localStorage.removeItem(CONTENT_KEY); C=Content.load(); render(); } });
  }
  document.getElementById('quickload').onchange=async e=>{
    try{ const c=Content.fix(JSON.parse(await e.target.files[0].text()));
      if(!confirm(`Load this file? It has ${c.prizes.length} prizes and replaces the content on this computer.`)) return;
      C=c; if(!Content.save(C)) return; render();
      if(confirm('Loaded! Open the TV screen now?')) location.href='tv.html';
    }catch(err){ alert('That file is not a valid content file.'); }
  };
  addEventListener('storage', e=>{ if(e.key===CONTENT_KEY){ C=Content.load(); } });
  render();
})();
