// Shared helpers + content model. Loaded by every page.
const U = {
  esc(s){ return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); },
  uid(n=8){ const a='abcdefghijkmnpqrstuvwxyz23456789'; let s=''; const r=crypto.getRandomValues(new Uint8Array(n)); for(const x of r) s+=a[x%a.length]; return s; },
  code(){ const a='ABCDEFGHJKMNPQRSTUVWXYZ'; let s=''; const r=crypto.getRandomValues(new Uint8Array(4)); for(const x of r) s+=a[x%a.length]; return s; },
  // normalize free text for matching
  norm(s){ return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
      .replace(/&/g,' and ').replace(/[^a-z0-9 ]+/g,' ').replace(/\b(the|a|an|my|our|his|her|their|of)\b/g,' ')
      .replace(/s\b/g,'').replace(/\s+/g,' ').trim(); },
  letters(s){ return String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,''); },
  lev(a,b){ if(a===b) return 0; const m=a.length,n=b.length; if(!m) return n; if(!n) return m;
    let prev=Array.from({length:n+1},(_,i)=>i), cur=new Array(n+1);
    for(let i=1;i<=m;i++){ cur[0]=i; for(let j=1;j<=n;j++){ cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1)); } [prev,cur]=[cur,prev]; }
    return prev[n]; },
  // does free-text guess match a target (with optional alternates)?
  similar(guess, target){
    const g=U.norm(guess), t=U.norm(target); if(!g||!t) return false;
    if(g===t) return true;
    if(g.replace(/ /g,'')===t.replace(/ /g,'')) return true;
    const tol = t.length<=4 ? 0 : t.length<=7 ? 1 : 2;
    if(U.lev(g,t)<=tol) return true;
    // whole-word containment either way ("pumpkin pie" vs "pie" no; "grandma's pie" vs "pie" no) -> only if the shorter is >=5 chars
    const [s,l] = g.length<t.length?[g,t]:[t,g];
    if(s.length>=5 && (' '+l+' ').includes(' '+s+' ')) return true;
    return false;
  },
  sameName(a,b){ const x=U.norm(a), y=U.norm(b); if(!x||!y) return false; if(x===y) return true;
    return x.split(' ')[0]===y.split(' ')[0]; },
  toast(msg, ms=2200){ let t=document.querySelector('.toast'); if(!t){ t=document.createElement('div'); t.className='toast'; document.body.appendChild(t);} 
    t.textContent=msg; t.classList.remove('hidden'); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.add('hidden'),ms); },
  baseUrl(){ return location.href.replace(/[^/]*([?#].*)?$/,''); },
  qrImg(text){ const q=qrcode(0,'M'); q.addData(text); q.make(); return q.createDataURL(8,2); },
  shuffle(a){ a=a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; },
  fmt(n){ return (n<0?'-':'')+Math.abs(Math.round(n)).toLocaleString('en-US'); },
};

const CONTENT_KEY='fgs-content-v1';

// Choices from the family questionnaire form, so options nobody picked still show (at 0%).
const KNOWN_CHOICES = {
  'pineapple on pizza?': ['Yes', 'No', "Only if no one's looking"],
  'best christmas movie?': ['Home Alone', 'Elf', 'Die Hard', 'Christmas Vacation', 'The Grinch'],
  'when should presents be opened?': ['Christmas Eve', 'Christmas morning', 'One on the Eve, rest in the morning'],
  'toilet paper goes...': ['Over', 'Under', "I don't care"],
  'pick a superpower:': ['Flight', 'Invisibility', 'Teleportation', 'Read minds'],
  'is a hot dog a sandwich?': ['Yes', 'No', 'Absolutely not, how dare you'],
  'best christmas cookie?': ['Sugar cookie', 'Gingerbread', 'Chocolate chip', 'Peanut butter blossom', 'Snickerdoodle'],
  'real tree or fake tree?': ['Real', 'Fake', 'Who cares, presents'],
  'would you rather fight...': ['One horse-sized duck', '100 duck-sized horses'],
  'when do you finish christmas shopping?': ['November', 'Mid-December', 'Dec 23', 'Gas station on Christmas Eve'],
};

const DEFAULT_CONTENT = {
  title: 'Family Holiday Showdown',
  roster: [],          // names from the questionnaire; phones offer them as tap-to-join buttons
  hostNotes: [],       // [{name, text}] "anything NOT to use" answers. Never shown on TV/phones.
  prizes: [            // closet items. use: 'price' (Price Guess), 'case' (Case Finale), 'either'
    {id:'p1', name:'Mystery Mug', desc:'Holds coffee. Probably.', price:12, img:'', use:'price'},
    {id:'p2', name:'Glow-in-the-Dark Socks', desc:'One size fits most feet.', price:9, img:'', use:'price'},
    {id:'p3', name:'Desk Fan', desc:'USB powered breeze.', price:18, img:'', use:'price'},
    {id:'p4', name:'Board Game (sealed)', desc:'Never opened. We tried.', price:25, img:'', use:'price'},
  ],
  surveys: [           // answers sorted by count, count = number of people who said it
    {id:'s1', q:'Name something people leave out for Santa.', answers:[
      {text:'Cookies',count:5,alts:['cookie']},{text:'Milk',count:2,alts:[]},{text:'Carrots',count:1,alts:['carrot']},{text:'Letter',count:1,alts:['note','list']}]},
    {id:'s2', q:'Name something that ALWAYS happens at a family Christmas.', answers:[
      {text:'Someone falls asleep',count:3,alts:['nap','napping','asleep']},{text:'Too much food',count:2,alts:['overeating','eating']},{text:'An argument',count:2,alts:['fight','arguing']},{text:'Someone cries',count:1,alts:['crying']},{text:'Lost batteries',count:1,alts:['batteries']}]},
    {id:'s3', q:'Name a food that HAS to be on the table at a family holiday.', answers:[
      {text:'Ham',count:3,alts:[]},{text:'Mashed potatoes',count:2,alts:['potatoes']},{text:'Rolls',count:2,alts:['bread','dinner rolls']},{text:'Pie',count:1,alts:['pumpkin pie']},{text:'Green bean casserole',count:1,alts:['green beans']}]},
    {id:'s4', q:"Name something people do at midnight on New Year's Eve.", answers:[
      {text:'Kiss',count:3,alts:['smooch','kissing']},{text:'Watch the ball drop',count:2,alts:['ball drop','countdown','count down']},{text:'Toast with champagne',count:2,alts:['champagne','toast','drink']},{text:'Fireworks',count:1,alts:['firework']},{text:'Sleep',count:1,alts:['asleep','go to bed']}]},
    {id:'s5', q:'Name a chore nobody wants to do.', answers:[
      {text:'Dishes',count:4,alts:['washing dishes','dishwasher']},{text:'Laundry',count:2,alts:['folding laundry','folding clothes']},{text:'Cleaning the bathroom',count:2,alts:['toilet','bathroom','scrubbing toilet']},{text:'Taking out the trash',count:1,alts:['trash','garbage']}]},
    {id:'s6', q:'Name something you might find in a Christmas stocking.', answers:[
      {text:'Candy',count:4,alts:['chocolate','sweets','candy cane']},{text:'Socks',count:1,alts:['sock']},{text:'An orange',count:1,alts:['orange','fruit','clementine']},{text:'Gift card',count:1,alts:['giftcard']},{text:'Toothbrush',count:1,alts:[]},{text:'Lump of coal',count:1,alts:['coal']}]},
    {id:'s7', q:'Name something that is really hard to gift-wrap.', answers:[
      {text:'Bike',count:3,alts:['bicycle']},{text:'Ball',count:2,alts:['basketball','football','soccer ball']},{text:'Pet',count:1,alts:['puppy','dog','kitten','cat']},{text:'Guitar',count:1,alts:[]},{text:'Plant',count:1,alts:['tree','flowers']},{text:'Car',count:1,alts:['truck']}]},
  ],
  puzzles: [           // lockout = names who wrote it / it is about (they can't buzz on toss-ups)
    {id:'z1', category:'Phrase', answer:'DECK THE HALLS', lockout:[]},
    {id:'z2', category:'Food & Drink', answer:'HOT COCOA WITH MARSHMALLOWS', lockout:[]},
    {id:'z3', category:'Things', answer:'UGLY HOLIDAY SWEATER', lockout:[]},
    {id:'z4', category:'Phrase', answer:'SOME ASSEMBLY REQUIRED', lockout:[]},
    {id:'z5', category:'Event', answer:'SNOWBALL FIGHT', lockout:[]},
    {id:'z6', category:'Around the House', answer:'TANGLED STRING OF LIGHTS', lockout:[]},
    {id:'z7', category:'Song Title', answer:'WINTER WONDERLAND', lockout:[]},
    {id:'z8', category:'Food & Drink', answer:'MILK AND COOKIES', lockout:[]},
    {id:'z9', category:'Phrase', answer:'NAUGHTY OR NICE', lockout:[]},
    {id:'z10', category:'Things', answer:'STOCKING STUFFERS', lockout:[]},
    {id:'z11', category:'Phrase', answer:'WRAPPING PAPER EVERYWHERE', lockout:[]},
    {id:'z12', category:'Song Lyric', answer:'CHESTNUTS ROASTING ON AN OPEN FIRE', lockout:[]},
    {id:'z13', category:'Event', answer:'FAMILY GAME NIGHT', lockout:[]},
    {id:'z14', category:'Food & Drink', answer:'GINGERBREAD HOUSE', lockout:[]},
  ],
  trivia: { categories: [
    {name:'Holiday Movies', clues:[
      {value:200, clue:'In this 1990 movie, Kevin is left home alone over the holidays', answer:'Home Alone', lockout:[]},
      {value:400, clue:'Buddy, raised at the North Pole, travels to New York in this 2003 comedy', answer:'Elf', lockout:[]},
      {value:600, clue:'George Bailey gets a visit from an angel named Clarence in this 1946 classic', answer:"It's a Wonderful Life", lockout:[]},
      {value:800, clue:'Ralphie wants a Red Ryder BB gun in this film', answer:'A Christmas Story', lockout:[]},
      {value:1000, clue:'Clark Griswold covers his house in 25,000 lights in this 1989 movie', answer:"National Lampoon's Christmas Vacation", lockout:[]},
    ]},
    {name:'Sweet Stuff', clues:[
      {value:200, clue:'The classic flavor of a red-and-white striped candy cane', answer:'Peppermint', lockout:[]},
      {value:400, clue:'This spice gives gingerbread its name', answer:'Ginger', lockout:[]},
      {value:600, clue:'Eggnog is traditionally topped with a sprinkle of this spice', answer:'Nutmeg', lockout:[]},
      {value:800, clue:'A Yule log cake is called a bûche de Noël in this country', answer:'France', lockout:[]},
      {value:1000, clue:'Fruitcake is often soaked in this, made from sugarcane', answer:'Rum', lockout:[]},
    ]},
    {name:'Winter Science', clues:[
      {value:200, clue:'Water freezes at this temperature in Fahrenheit', answer:'32 degrees', lockout:[]},
      {value:400, clue:'Snowflakes almost always have this many sides', answer:'Six', lockout:[]},
      {value:600, clue:'The shortest day of the year in the Northern Hemisphere is called this', answer:'The winter solstice', lockout:[]},
      {value:800, clue:'Reindeer are called this in North America', answer:'Caribou', lockout:[]},
      {value:1000, clue:'Frostbite most often affects these body parts first (name any two)', answer:'Fingers, toes, nose, ears', lockout:[]},
    ]},
    {name:'Songs', clues:[
      {value:200, clue:'"Dashing through the snow, in a one-horse open sleigh" starts this song', answer:'Jingle Bells', lockout:[]},
      {value:400, clue:'The number of lords a-leaping in "The Twelve Days of Christmas"', answer:'Ten', lockout:[]},
      {value:600, clue:'This snowman "was a jolly happy soul"', answer:'Frosty', lockout:[]},
      {value:800, clue:'Mariah Carey says this is all she wants for Christmas', answer:'You', lockout:[]},
      {value:1000, clue:'Bing Crosby\'s recording of this Irving Berlin song is one of the best-selling singles ever', answer:'White Christmas', lockout:[]},
    ]},
    {name:'Around the World', clues:[
      {value:200, clue:'Santa\'s workshop is said to be at this location', answer:'The North Pole', lockout:[]},
      {value:400, clue:'In this country, a popular Christmas meal is KFC', answer:'Japan', lockout:[]},
      {value:600, clue:'Christmas tree tradition is usually credited to this country', answer:'Germany', lockout:[]},
      {value:800, clue:'"Feliz Navidad" means Merry Christmas in this language', answer:'Spanish', lockout:[]},
      {value:1000, clue:'Kids in this country leave shoes out for Sinterklaas', answer:'The Netherlands', lockout:[]},
    ]},
  ]},
  mysteries: [],      // Photo Mystery: [{id, img (data URL), who, hard?, fx?, fy?}]
  spotify: 'https://open.spotify.com/playlist/2cDVi6iRxsosQrpXpl6Y6Z', // background music playlist
  pets: [],           // Pet or Not?: [{id, img, name, owner, ours (false = impostor), fx, fy (close-up spot, %)}]
  polls: [            // Majority Rules: multiple-choice questions with vote counts
    {id:'m1', q:'Real tree or fake tree?', options:[{text:'Real',count:4},{text:'Fake',count:3},{text:'Who cares, presents',count:2}]},
    {id:'m2', q:'Is a hot dog a sandwich?', options:[{text:'Yes',count:2},{text:'No',count:5},{text:'Absolutely not, how dare you',count:2}]},
  ],
  cases: [             // Case Finale contents. value is only used for sorting + banker math.
    {label:'Lump of coal', value:0},{label:'Single sock', value:1},{label:'Expired coupon', value:2},{label:'Rubber duck', value:5},
    {label:'Mystery Mug', value:12},{label:'Scratch ticket', value:15},{label:'Phone charger', value:20},{label:'Bluetooth speaker', value:35},
    {label:'Gift card', value:50},{label:'Fancy flashlight', value:60},{label:'Cozy blanket', value:75},{label:'GRAND PRIZE', value:150},
  ],
  pointValues: { priceWin: 500, priceExact: 500, surveyPerVote: 100, tossup: 1000, vowelCost: 250, minSolve: 500, pollWin: 300, caseBet: 200 },
};

const Content = {
  load(){
    try{ const raw=localStorage.getItem(CONTENT_KEY); if(raw){ return Content.fix(JSON.parse(raw)); } }catch(e){ console.warn(e); }
    return Content.fix(structuredClone(DEFAULT_CONTENT));
  },
  save(c){
    try{ localStorage.setItem(CONTENT_KEY, JSON.stringify(c)); return true; }
    catch(e){ alert('Could not save: storage is full. Use fewer or smaller photos.\n'+e.message); return false; }
  },
  fix(c){
    const d=structuredClone(DEFAULT_CONTENT);
    for(const k of Object.keys(d)) if(c[k]===undefined) c[k]=d[k];
    c.pointValues = Object.assign({}, d.pointValues, c.pointValues||{});
    // look-alike choice for the three impostors added on 12-21 (so a TV with older saved content picks it up)
    const DECOY={imp_basset:'Maggie', imp_cat:'Oso', imp_pit:'Hank'}; (c.pets||[]).forEach(p=>{ if(DECOY[p.id] && !p.decoy) p.decoy=DECOY[p.id]; });
    if(!c.trivia.categories) c.trivia={categories:[]};
    c.prizes.forEach(p=>{ if(!p.id) p.id=U.uid(); if(!p.use) p.use='price'; });
    c.surveys.forEach(s=>{ if(!s.id) s.id=U.uid(); s.answers.forEach(a=>{ a.alts=a.alts||[]; a.count=+a.count||0; }); });
    c.puzzles.forEach(p=>{ if(!p.id) p.id=U.uid(); p.lockout=p.lockout||[]; p.answer=String(p.answer||'').toUpperCase(); });
    c.polls.forEach(q=>{ if(!q.id) q.id=U.uid(); q.options=(q.options||[]).map(o=>({text:o.text, count:+o.count||0})); });
    c.trivia.categories.forEach(cat=>cat.clues.forEach(q=>{ q.lockout=q.lockout||[]; q.value=+q.value||0; }));
    return c;
  },
  // Content without photos (for sending to the host panel).
  lite(c){ const x=structuredClone(c); x.prizes.forEach(p=>{ p.hasImg=!!p.img; delete p.img; }); (x.mysteries||[]).forEach(m=>{ delete m.img; }); (x.pets||[]).forEach(m=>{ delete m.img; }); delete x.hostNotes; return x; },

  // ---------- Questionnaire import ----------
  // Parse a paste from Google Sheets (TSV) or CSV text into rows.
  parseTable(text){
    text=String(text||'').replace(/\r\n?/g,'\n');
    const tab = text.split('\n')[0].includes('\t');
    const sep = tab ? '\t' : ',';
    const rows=[]; let row=[], cell='', q=false;
    for(let i=0;i<text.length;i++){
      const ch=text[i];
      if(q){ if(ch==='"'){ if(text[i+1]==='"'){ cell+='"'; i++; } else q=false; } else cell+=ch; continue; }
      if(ch==='"' && cell===''){ q=true; continue; }
      if(ch===sep){ row.push(cell); cell=''; continue; }
      if(ch==='\n'){ row.push(cell); rows.push(row); row=[]; cell=''; continue; }
      cell+=ch;
    }
    if(cell!=='' || row.length){ row.push(cell); rows.push(row); }
    return rows.filter(r=>r.some(x=>String(x).trim()!==''));
  },
  // Guess what each questionnaire column is for.
  guessColumn(header, values){
    const g=Content._guess(header);
    if(g==='ignore' && values){ const v=values.map(x=>String(x||'').trim()).filter(Boolean); const d=new Set(v);
      if(v.length>=2 && d.size<=6 && d.size<v.length) return 'poll'; }
    return g;
  },
  _guess(header){
    const h=header.toLowerCase();
    if(/timestamp/.test(h)) return 'ignore';
    if(/^your name/.test(h) || h==='name') return 'name';
    if(/not use|should not|shouldn't use/.test(h)) return 'notes';
    if(/someone else|story about/.test(h)) return 'story';
    if(/^name (a|an|something|someone)/.test(h)) return 'survey';
    if(/^who (is|takes|would|will|always)/.test(h)) return 'poll';
    if(/fun fact|embarrass|food habit|weird|job for one day|any job/.test(h)) return 'who';
    if(/saying|catchphrase|inside joke|memory|trip|place/.test(h)) return 'puzzle';
    return 'ignore';
  },
  categoryName(header){
    const h=header.toLowerCase();
    if(/fun fact/.test(h)) return 'Fun Facts';
    if(/embarrass/.test(h)) return 'Oops!';
    if(/food/.test(h)) return 'Weird Eats';
    if(/job/.test(h)) return 'Dream Jobs';
    if(/story/.test(h)) return 'Story Time';
    if(/saying|catchphrase|joke/.test(h)) return 'Family Saying';
    if(/memory|trip|place/.test(h)) return 'Family Memory';
    return header.replace(/[?.!].*$/,'').slice(0,24);
  },
  // Tally a list of free-text answers into survey board answers.
  tally(values){
    const groups=[];
    for(const raw of values){
      const v=String(raw||'').trim(); if(!v) continue;
      let g=groups.find(g=>U.similar(v,g.text) || g.alts.some(a=>U.similar(v,a)));
      if(g){ g.count++; if(U.norm(v)!==U.norm(g.text) && !g.alts.some(a=>U.norm(a)===U.norm(v))) g.alts.push(v); }
      else groups.push({text:v.replace(/[.!]+$/,''), count:1, alts:[]});
    }
    groups.sort((a,b)=>b.count-a.count);
    return groups;
  },
  puzzleText(s){
    return String(s||'').toUpperCase().replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/[^A-Z0-9 '&!?,.\-]/g,'').replace(/\s+/g,' ').trim();
  },
  // rows[0] = headers. mapping[i] = 'name'|'survey'|'who'|'story'|'puzzle'|'notes'|'ignore'
  buildFromResponses(rows, mapping){
    const head=rows[0], data=rows.slice(1);
    const nameCol=mapping.indexOf('name');
    const nameOf = r => nameCol>=0 ? String(r[nameCol]||'').trim() : '';
    const out={roster:[], polls:[], surveys:[], puzzles:[], categories:[], notes:[], warnings:[]};
    out.roster=[...new Set(data.map(nameOf).filter(Boolean))];
    head.forEach((h,i)=>{
      const kind=mapping[i]; if(!['survey','who','story','puzzle','notes','poll'].includes(kind)) return;
      const items=data.map(r=>({by:nameOf(r), v:String(r[i]||'').trim()})).filter(x=>x.v);
      if(kind==='poll'){
        const counts={}; (KNOWN_CHOICES[h.trim().toLowerCase()]||[]).forEach(o=>counts[o]=0);
        items.forEach(x=>{ counts[x.v]=(counts[x.v]||0)+1; });
        out.polls.push({id:U.uid(), q:h.trim(), options:Object.entries(counts).map(([text,count])=>({text,count}))});
      } else if(kind==='survey'){
        const q=h.trim();
        out.surveys.push({id:U.uid(), q, answers:Content.tally(items.map(x=>x.v)).slice(0,8)});
      } else if(kind==='who' || kind==='story'){
        const cat={name:Content.categoryName(h), clues:[]};
        U.shuffle(items).forEach(x=>{
          cat.clues.push({value:0, clue:x.v, answer: kind==='who' ? x.by : '(who is it about?)', lockout: x.by?[x.by]:[], author:x.by});
        });
        if(kind==='story') out.warnings.push(`"${cat.name}": fill in who each story is about (answer) and add them to the lockout list.`);
        out.categories.push(cat);
      } else if(kind==='puzzle'){
        items.forEach(x=>{
          const ans=Content.puzzleText(x.v);
          if(U.letters(ans).length<3) return;
          if(ans.length>48) out.warnings.push(`Puzzle too long for the board, shorten it: "${ans}" (by ${x.by||'?'})`);
          out.puzzles.push({id:U.uid(), category:Content.categoryName(h), answer:ans, lockout:x.by?[x.by]:[], author:x.by});
        });
      } else if(kind==='notes'){
        items.forEach(x=>out.notes.push({name:x.by, text:x.v}));
      }
    });
    return out;
  },
};
