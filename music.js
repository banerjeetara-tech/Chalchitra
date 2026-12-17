// Chalchitra music maker: original backing tracks synthesised on the device (shared with Studio's Audio tab).
// ChalMusic.render(style, seconds) resolves to a stereo AudioBuffer; nothing is downloaded.
(function () {
const rnd=i=>{const x=Math.sin(i*12.9898)*43758.5453;return x-Math.floor(x)};
const midi=n=>440*Math.pow(2,(n-69)/12);
const STY={'Lo-fi':{bpm:76,ch:[[57,60,64,67],[50,53,57,60],[55,59,62,65],[60,64,67,71]]},'Upbeat':{bpm:118,ch:[[60,64,67],[55,59,62],[57,60,64],[53,57,60]]},
  'Dramatic':{bpm:70,ch:[[50,53,57],[46,50,53],[53,57,60],[48,52,55]]},'Funny':{bpm:132,ch:[[60,64,67],[53,57,60],[60,64,67],[55,59,62,65]]},
  'Sad piano':{bpm:64,ch:[[57,60,64],[53,57,60],[60,64,67],[55,59,62]]},'Chill':{bpm:90,ch:[[53,57,60,64],[52,55,59,62],[50,53,57,60],[48,52,55,59]]}};
function synthKit(oc){const sr=oc.sampleRate,m=oc.createGain(),comp=oc.createDynamicsCompressor();m.gain.value=.55;m.connect(comp);comp.connect(oc.destination);
  const nb=oc.createBuffer(1,sr,sr),nd=nb.getChannelData(0);for(let i=0;i<sr;i++)nd[i]=Math.random()*2-1;
  return{m,tone(f,t,d,type='triangle',v=.1,att=.01){const o=oc.createOscillator(),g=oc.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+att);g.gain.exponentialRampToValueAtTime(.0005,t+Math.max(d,att+.02));o.connect(g);g.connect(m);o.start(t);o.stop(t+d+.05);return o},
    kick(t,v=.9,f0=150,f1=42){const o=oc.createOscillator(),g=oc.createGain();o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+.14);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+.32);o.connect(g);g.connect(m);o.start(t);o.stop(t+.35)},
    noise(t,d,v=.2,hp=2000,type='highpass'){const s=oc.createBufferSource(),f=oc.createBiquadFilter(),g=oc.createGain();s.buffer=nb;f.type=type;f.frequency.value=hp;if(v>0){g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d)}s.connect(f);f.connect(g);g.connect(m);s.start(t,Math.random()*.5);s.stop(t+d+.02);return{s,f,g}}}}
async function renderMusic(style,len){const sr=44100,oc=new OfflineAudioContext(2,Math.ceil(len*sr),sr),K=synthKit(oc),P=STY[style],bt=60/P.bpm,bar=bt*4;let seed=1;const rr=()=>rnd(seed++);
  for(let b=0;b*bar<len;b++){const t0=b*bar,ch=P.ch[b%P.ch.length],root=ch[0],pick=()=>ch[Math.floor(rr()*ch.length)];
    switch(style){
    case'Lo-fi':ch.forEach(n=>K.tone(midi(n),t0,bar*.95,'triangle',.045,.08));K.tone(midi(root-12),t0,bt*1.8,'sine',.22);K.tone(midi(root-12),t0+bt*2,bt*1.8,'sine',.18);
      for(let i=0;i<4;i++){if(i%2==0)K.kick(t0+i*bt+(i?bt*.5:0),.7);else K.noise(t0+i*bt,.18,.18,1800)}for(let i=0;i<8;i++)K.noise(t0+i*bt/2+(i%2?bt*.08:0),.05,.04,7000);
      for(let i=0;i<8;i++)if(rr()<.45)K.tone(midi(pick()+12),t0+i*bt/2,bt*.6,'sine',.06);break;
    case'Upbeat':for(let i=0;i<4;i++){K.kick(t0+i*bt);K.noise(t0+i*bt+bt/2,.08,.07,6000);if(i%2)K.noise(t0+i*bt,.15,.22,1500)}
      for(let i=0;i<8;i++){K.tone(midi(root-24+(i%4==3?7:0)),t0+i*bt/2,bt*.4,'triangle',.22);if(i%2)ch.forEach(n=>K.tone(midi(n),t0+i*bt/2,bt*.3,'square',.025))}
      for(let i=0;i<8;i++)if(rr()<.5)K.tone(midi(pick()+12),t0+i*bt/2,bt*.45,'triangle',.08);break;
    case'Dramatic':ch.forEach(n=>{K.tone(midi(n),t0,bar,'sawtooth',.025,.5);K.tone(midi(n-12),t0,bar,'triangle',.06,.5)});K.kick(t0,1,90,45);K.kick(t0+bt*2,.7,90,45);
      if(b%2)for(let i=0;i<4;i++)K.kick(t0+bt*3+i*bt/4,.4+i*.1,120,60);break;
    case'Funny':for(let i=0;i<4;i++){K.tone(midi((i%2?ch[2]:root)-24),t0+i*bt,bt*.35,'triangle',.28);K.noise(t0+i*bt+bt/2,.04,.12,3000,'bandpass')}
      for(let i=0;i<8;i++)if(rr()<.65)K.tone(midi(pick()+12),t0+i*bt/2,bt*.18,'sine',.14);break;
    case'Sad piano':K.tone(midi(root-12),t0,bar,'sine',.14,.02);for(let i=0;i<8;i++){const n=ch[[0,1,2,1,0,1,2,1][i]]+(i>3?12:0);K.tone(midi(n),t0+i*bt/2,bt*2,'triangle',.09);K.tone(midi(n+12),t0+i*bt/2,bt*1.2,'sine',.025)}break;
    case'Chill':ch.forEach(n=>K.tone(midi(n),t0,bar*1.1,'sine',.06,.9));K.tone(midi(root-12),t0,bar,'sine',.15,.3);for(let i=0;i<8;i++)K.noise(t0+i*bt/2,.04,.03,8000);
      if(b%2==0)for(let i=0;i<4;i++)if(rr()<.5)K.tone(midi(ch[i%ch.length]+24),t0+i*bt,bt,'sine',.03,.05);break}}
  return oc.startRendering()}
window.ChalMusic = { styles: Object.keys(STY), render: (style, len) => renderMusic(STY[style] ? style : 'Chill', Math.max(1, Math.min(600, len))) };
})();
