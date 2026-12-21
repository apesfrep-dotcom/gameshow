// Tiny synthesized sound effects (no audio files, nothing copyrighted).
const SFX = (() => {
  let ctx=null, master=null;
  function init(){ if(ctx) { if(ctx.state==='suspended') ctx.resume(); return; }
    ctx=new (window.AudioContext||window.webkitAudioContext)(); master=ctx.createGain(); master.gain.value=0.5; master.connect(ctx.destination); }
  function tone(freq, start, dur, type='square', vol=0.25, slideTo=null){
    if(!ctx) return; const t=ctx.currentTime+start; const o=ctx.createOscillator(), g=ctx.createGain();
    o.type=type; o.frequency.setValueAtTime(freq,t); if(slideTo) o.frequency.exponentialRampToValueAtTime(slideTo,t+dur);
    g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(vol,t+0.01); g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t+dur+0.05);
  }
  function noise(start,dur,vol=0.2){ if(!ctx) return; const t=ctx.currentTime+start; const b=ctx.createBuffer(1,ctx.sampleRate*dur,ctx.sampleRate); const d=b.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=(Math.random()*2-1)*(1-i/d.length);
    const s=ctx.createBufferSource(); s.buffer=b; const g=ctx.createGain(); g.gain.value=vol; s.connect(g); g.connect(master); s.start(t); }
  const notes=(arr,type='square',vol=.2)=>arr.forEach(([f,s,d])=>tone(f,s,d,type,vol));
  return {
    init,
    ding(){ notes([[1318,0,.25],[1760,.08,.4]],'triangle',.3); },
    buzz(){ tone(110,0,.6,'sawtooth',.3); tone(116,0,.6,'sawtooth',.25); },
    buzzIn(){ tone(880,0,.12,'square',.25); tone(1175,.1,.2,'square',.25); },
    tick(){ tone(2000,0,.03,'square',.08); },
    reveal(){ notes([[523,0,.12],[659,.1,.12],[784,.2,.25]],'triangle',.3); },
    fanfare(){ notes([[523,0,.15],[659,.15,.15],[784,.3,.15],[1047,.45,.5],[784,.7,.12],[1047,.82,.6]],'square',.18); },
    bankrupt(){ tone(400,0,1.1,'sawtooth',.25,60); },
    join(){ notes([[660,0,.1],[990,.08,.15]],'triangle',.2); },
    whoosh(){ noise(0,.4,.15); },
    phone(){ notes([[1200,0,.08],[1000,.1,.08],[1200,.2,.08],[1000,.3,.08],[1200,.6,.08],[1000,.7,.08],[1200,.8,.08],[1000,.9,.08]],'square',.15); },
    timeUp(){ notes([[440,0,.2],[349,.2,.4]],'square',.2); },
  };
})();
