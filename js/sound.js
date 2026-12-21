// Synthesized sound effects + an original holiday game-show music loop (Web Audio; no audio files,
// nothing copied from real shows).
const SFX = (() => {
  let ctx=null, master=null, sfxBus=null, musicBus=null, duckGain=null, noiseBuf=null;
  let vol={music:0.5, sfx:1};
  function init(){
    if(ctx){ if(ctx.state==='suspended') ctx.resume(); return; }
    ctx=new (window.AudioContext||window.webkitAudioContext)();
    master=ctx.createGain(); master.gain.value=1; master.connect(ctx.destination);
    // limiter after the effects so a big boost (to sit over Spotify) doesn't distort
    const lim=ctx.createDynamicsCompressor(); lim.threshold.value=-8; lim.knee.value=4; lim.ratio.value=16; lim.attack.value=0.002; lim.release.value=0.15; lim.connect(master);
    sfxBus=ctx.createGain(); sfxBus.gain.value=vol.sfx; sfxBus.connect(lim);
    duckGain=ctx.createGain(); duckGain.gain.value=1; duckGain.connect(master);
    musicBus=ctx.createGain(); musicBus.gain.value=vol.music*0.55; musicBus.connect(duckGain);
    noiseBuf=ctx.createBuffer(1, ctx.sampleRate*2, ctx.sampleRate); const d=noiseBuf.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
    Music.start(); Playlist.load(); loadSamples();
  }
  // real recorded sounds (CC0, see sfx/CREDITS.md); synth versions are the fallback until these load
  const BUF={};
  function loadSamples(){ ['applause','ding','fanfare','win','lose','reveal','stinger','whoosh'].forEach(n=>fetch('sfx/'+n+'.mp3?v=12').then(r=>r.arrayBuffer()).then(a=>ctx.decodeAudioData(a)).then(b=>{ BUF[n]=b; }).catch(()=>{})); }
  function samp(n, v=1, delay=0){ if(!ctx||!BUF[n]) return false; const s=ctx.createBufferSource(), g=ctx.createGain(); s.buffer=BUF[n]; g.gain.value=v; s.connect(g); g.connect(sfxBus); s.start(T()+delay); return true; }
  const T=()=>ctx.currentTime;
  function tone(freq, start, dur, type='square', v=0.25, slideTo=null, bus){
    if(!ctx) return; const t=T()+start; const o=ctx.createOscillator(), g=ctx.createGain();
    o.type=type; o.frequency.setValueAtTime(freq,t); if(slideTo) o.frequency.exponentialRampToValueAtTime(slideTo,t+dur);
    g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(v,t+0.01); g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    o.connect(g); g.connect(bus||sfxBus); o.start(t); o.stop(t+dur+0.05);
  }
  function noise(start, dur, v=0.2, hp=0, lp=0, bus, attack=0.005){
    if(!ctx) return; const t=T()+start; const s=ctx.createBufferSource(); s.buffer=noiseBuf;
    let node=s; if(hp){ const f=ctx.createBiquadFilter(); f.type='highpass'; f.frequency.value=hp; node.connect(f); node=f; } if(lp){ const f=ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=lp; node.connect(f); node=f; }
    const g=ctx.createGain(); g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(v,t+attack); g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    node.connect(g); g.connect(bus||sfxBus); s.start(t, Math.random()); s.stop(t+dur+0.05);
  }
  const notes=(arr,type='square',v=.2)=>arr.forEach(([f,s,d])=>tone(f,s,d,type,v));
  let onDuck=null;
  function duck(sec=1.6, level=0.25){ if(onDuck) try{ onDuck(sec); }catch(e){} if(!ctx) return; const t=T(); duckGain.gain.cancelScheduledValues(t); duckGain.gain.setTargetAtTime(level,t,0.05); duckGain.gain.setTargetAtTime(1,t+sec,0.4); }

  // ---------------- music ----------------
  const Music = (() => {
    const BPM=128, STEP=60/BPM/4; // 16th notes
    let mode='main', on=true, next=0, step=0, timer=null;
    const N=n=>440*Math.pow(2,(n-69)/12);
    // I - vi - IV - V in C, with a festive V7 turnaround (original progression voicing)
    const CH=[[48,[60,64,67]],[45,[57,60,64]],[41,[57,60,65]],[43,[59,62,65,67]]];
    // original glockenspiel hook, one bar per chord (16 steps each); null = rest
    const MEL=[
      [72,null,76,null,79,null,76,null,77,null,76,null,74,null,72,null],
      [69,null,72,null,76,null,72,null,74,null,72,null,71,null,69,null],
      [65,null,69,null,72,null,77,null,76,null,74,null,72,null,69,null],
      [67,null,71,null,74,null,79,null,77,null,74,null,71,74,77,79],
    ];
    function bell(f,t,v){ // glockenspiel-ish: sine + inharmonic partial
      [[1,v],[2.76,v*0.3],[5.4,v*0.12]].forEach(([m,a])=>{ const o=ctx.createOscillator(), g=ctx.createGain(); o.type='sine'; o.frequency.value=f*m;
        g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(a,t+0.005); g.gain.exponentialRampToValueAtTime(0.0001,t+(m===1?0.9:0.3)); o.connect(g); g.connect(musicBus); o.start(t); o.stop(t+1); });
    }
    function voice(f,t,dur,type,v,filt){ const o=ctx.createOscillator(), g=ctx.createGain(); o.type=type; o.frequency.value=f;
      let n=o; if(filt){ const fl=ctx.createBiquadFilter(); fl.type='lowpass'; fl.frequency.value=filt; o.connect(fl); n=fl; }
      g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(v,t+0.01); g.gain.exponentialRampToValueAtTime(0.0001,t+dur); n.connect(g); g.connect(musicBus); o.start(t); o.stop(t+dur+0.05); }
    function kick(t,v){ const o=ctx.createOscillator(), g=ctx.createGain(); o.frequency.setValueAtTime(140,t); o.frequency.exponentialRampToValueAtTime(45,t+0.12); g.gain.setValueAtTime(v,t); g.gain.exponentialRampToValueAtTime(0.0001,t+0.2); o.connect(g); g.connect(musicBus); o.start(t); o.stop(t+0.25); }
    function sleigh(t,v){ const s=ctx.createBufferSource(); s.buffer=noiseBuf; const f=ctx.createBiquadFilter(); f.type='bandpass'; f.frequency.value=7500; f.Q.value=1.5; const g=ctx.createGain();
      g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(v,t+0.004); g.gain.exponentialRampToValueAtTime(0.0001,t+0.09); s.connect(f); f.connect(g); g.connect(musicBus); s.start(t,Math.random()); s.stop(t+0.12); }
    function schedule(){
      if(!ctx) return;
      while(next < ctx.currentTime+0.25){
        if(on && mode!=='off') play(step, next);
        next+=STEP*(step%2 ? 0.86 : 1.14); // light swing
        step=(step+1)%64;
      }
    }
    function play(s,t){
      const bar=Math.floor(s/16), i=s%16, [root,chord]=CH[bar];
      const think = mode==='think', bed = mode==='bed';
      // sleigh bells on 8ths (always: the holiday glue)
      if(i%2===0) sleigh(t, think?0.05:0.09);
      if(think){
        if(i%4===0) voice(N(root),t,0.25,'triangle',0.22,600);
        if(i===0||i===8) bell(N(chord[0]+12),t,0.05);
        if(i%4===0) voice(2000,t,0.02,'square',0.03);            // clock tick
        return;
      }
      if(i===0||i===8) kick(t,0.5); if(i===4||i===12) kick(t,0.25);
      // walking bass on 8ths: root, fifth, octave, fifth
      if(i%2===0){ const w=[0,7,12,7][(i/2)%4]; voice(N(root+w),t,0.22,'triangle',0.32,900); }
      // offbeat chord stabs ("brass")
      if(i%4===2){ chord.forEach(n=>voice(N(n),t,0.14,'sawtooth',bed?0.025:0.04,2200)); }
      // melody
      const m=MEL[bar][i]; if(m && !bed) bell(N(m),t,0.11); else if(m && bed && i%4===0) bell(N(m),t,0.05);
    }
    function start(){ if(timer) return; next=ctx.currentTime+0.1; timer=setInterval(schedule,50); }
    return { start, setMode(m){ mode=m; }, get mode(){ return mode; }, setOn(v){ on=v; } };
  })();

  // ---------------- your own songs (MP3s loaded in the editor) ----------------
  const Playlist = (() => {
    let el=null, src=null, gain=null, list=[], idx=0, level=1, want=1, enabled=true, loaded=false;
    const LEVEL={main:1, bed:0.5, think:0.28, off:0};
    async function load(){
      if(typeof Tracks==='undefined') return; const t=await Tracks.list(); list=t.map(x=>({name:x.name, url:URL.createObjectURL(x.blob)}));
      for(let i=list.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [list[i],list[j]]=[list[j],list[i]]; }
      loaded=true; if(list.length) play(0);
    }
    function ensure(){ if(el||!ctx) return; el=new Audio(); el.crossOrigin='anonymous'; el.onended=()=>play(idx+1); el.onerror=()=>setTimeout(()=>play(idx+1),500);
      src=ctx.createMediaElementSource(el); gain=ctx.createGain(); gain.gain.value=0; src.connect(gain); gain.connect(musicBus); }
    function play(i){ if(!list.length) return; ensure(); idx=(i+list.length)%list.length; el.src=list[idx].url; el.play().catch(()=>{}); }
    function apply(){ if(!gain) return; const v=enabled?want:0; gain.gain.setTargetAtTime(v*1.6, ctx.currentTime, v<level?0.6:1.2); level=v; if(enabled && list.length && el && el.paused && v>0) el.play().catch(()=>{}); }
    return { load, get count(){ return list.length; }, get loaded(){ return loaded; }, get now(){ return list[idx]&&list[idx].name; },
      setMode(m){ want=LEVEL[m]??0.5; apply(); }, setOn(v){ enabled=v; apply(); }, next(){ play(idx+1); } };
  })();

  return {
    init, duck, Music, Playlist, set onDuck(f){ onDuck=f; },
    setVolume(v){ vol=Object.assign(vol,v); if(!ctx) return; sfxBus.gain.setTargetAtTime(vol.sfx,T(),0.05); musicBus.gain.setTargetAtTime(vol.music*0.55,T(),0.1); },
    ding(){ duck(0.8,0.5); if(samp('ding',0.9)) return; notes([[1318,0,.25],[1760,.08,.45]],'triangle',.3); },
    buzz(){ duck(0.9,0.3); tone(110,0,.6,'sawtooth',.3); tone(116,0,.6,'sawtooth',.25); },
    buzzIn(){ duck(1.2,0.3); tone(880,0,.12,'square',.25); tone(1175,.1,.25,'square',.25); },
    tick(){ tone(2000,0,.03,'square',.08); },
    reveal(){ duck(1.6,0.35); drumroll(0.9); if(samp('reveal',0.8,0.95)) return; notes([[523,.95,.12],[659,1.05,.12],[784,1.15,.3]],'triangle',.3); },
    fanfare(){ duck(3.5,0.2); if(samp('fanfare',0.9)){ samp('applause',0.7,0.9); return; } notes([[523,0,.15],[659,.15,.15],[784,.3,.15],[1047,.45,.5],[784,.7,.12],[1047,.82,.7]],'square',.16); notes([[262,0,.3],[330,.3,.3],[392,.45,.9]],'triangle',.2); applause(.5); },
    bankrupt(){ duck(1.5,0.2); tone(400,0,1.1,'sawtooth',.25,60); },
    join(){ notes([[1047,0,.1],[1568,.08,.25]],'triangle',.2); },
    whoosh(){ if(samp('whoosh',0.7)) return; noise(0,.45,.15,800,0,null,0.15); },
    phone(){ duck(3,0.3); notes([[1200,0,.08],[1000,.1,.08],[1200,.2,.08],[1000,.3,.08],[1200,.8,.08],[1000,.9,.08],[1200,1,.08],[1000,1.1,.08]],'square',.15); },
    timeUp(){ duck(1,0.4); notes([[440,0,.2],[349,.2,.45]],'square',.2); },
    drumroll, applause(st=0){ if(samp('applause',0.8,st)) return; applause(st); },
    win(){ duck(1.5,0.4); samp('win',0.9); }, lose(){ duck(1.5,0.4); samp('lose',0.9); }, stinger(){ duck(1.5,0.3); samp('stinger',1) || noise(0,.45,.15,800,0,null,0.15); samp('whoosh',0.5); },
    playTune(notes, bpm, loops=3){ // returns stop()
      if(!ctx) return ()=>{}; const beat=60/bpm; let t=T()+0.15; const nodes=[];
      for(let l=0;l<loops;l++){ for(const [n,b] of notes){ const f=440*Math.pow(2,(n-69)/12);
          [[1,0.28],[2,0.06],[3,0.03]].forEach(([m,a])=>{ const o=ctx.createOscillator(), g=ctx.createGain(); o.type= m===1?'triangle':'sine'; o.frequency.value=f*m;
            g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(a,t+0.01); g.gain.exponentialRampToValueAtTime(0.0001,t+Math.max(0.25,b*beat*0.95)); o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t+b*beat+0.1); nodes.push(o); });
          t+=b*beat; } t+=2.2; }
      return ()=>nodes.forEach(o=>{ try{o.stop();}catch(e){} });
    },
  };
  function drumroll(dur=1.5){ if(!ctx) return; for(let t=0;t<dur;t+=0.045) noise(t,0.05,0.04+0.12*(t/dur),300,4000); noise(dur,0.35,0.3,60,3000); tone(90,dur,0.3,'sine',.4,50); }
  function applause(start=0){ if(!ctx) return; noise(start,2.8,0.12,500,6000,null,0.3); for(let i=0;i<70;i++) noise(start+Math.random()*2.5,0.03,0.08+Math.random()*0.1,1200,5000); }
})();
