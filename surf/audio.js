// 소리도 전부 계산으로: 파도, 물 가르는 소리, 효과음, 배경음악
let C=null,master,mus,sfx,roar,roarF,carve,carveF,wind,noiseB;
export const A={on:true,music:true,root:0,int:0};
export function unlock(){if(C){if(C.state==='suspended')C.resume();return}
  try{C=new(window.AudioContext||window.webkitAudioContext)()}catch(e){return}
  master=C.createGain();master.gain.value=A.on?.9:0;const cp=C.createDynamicsCompressor();master.connect(cp).connect(C.destination);mus=C.createGain();mus.gain.value=A.music?.30:0;mus.connect(master);sfx=C.createGain();sfx.gain.value=.8;sfx.connect(master);
  const n=C.sampleRate*4;noiseB=C.createBuffer(1,n,C.sampleRate);const d=noiseB.getChannelData(0);let b=0;for(let i=0;i<n;i++){const w=Math.random()*2-1;b=(b+.03*w)/1.03;d[i]=b*5+w*.18}
  for(let i=0;i<2000;i++){const k=i/2000;d[i]=d[i]*k+d[n-2000+i]*(1-k)}
  const loop=(type,f,q)=>{const s=C.createBufferSource();s.buffer=noiseB;s.loop=true;const fl=C.createBiquadFilter();fl.type=type;fl.frequency.value=f;fl.Q.value=q;const g=C.createGain();g.gain.value=0;s.connect(fl).connect(g).connect(master);s.start();return[g,fl]};
  [roar,roarF]=loop('lowpass',500,.3);[carve,carveF]=loop('bandpass',2400,.6);[wind]=loop('highpass',3500,.2);next=C.currentTime+.1;setInterval(seq,60)}
export function setOn(v){A.on=v;if(master)master.gain.value=v?.9:0}
export function setMusic(v){A.music=v;if(mus)mus.gain.value=v?.30:0}
export function pause(p){if(C)p?C.suspend():C.resume()}
export function ride(near,tube,turn,spd,quiet){if(!C)return;const t=C.currentTime,k=quiet?.35:1;roar.gain.setTargetAtTime((.20+.55*near)*k,t,.15);roarF.frequency.setTargetAtTime(tube?260:420+900*near,t,.12);carve.gain.setTargetAtTime(Math.min(.35,turn*.32)*k,t,.05);wind.gain.setTargetAtTime(Math.min(.10,spd*.003)*(tube?.3:1)*k,t,.1)}
function tone(f,t,d,g,type='triangle',to=null,out=sfx){const o=C.createOscillator(),v=C.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+d);v.gain.setValueAtTime(0,t);v.gain.linearRampToValueAtTime(g,t+.006);v.gain.exponentialRampToValueAtTime(.0008,t+d);o.connect(v).connect(out);o.start(t);o.stop(t+d+.02)}
function noise(t,d,g,f,type='bandpass',out=sfx){const s=C.createBufferSource();s.buffer=noiseB;const fl=C.createBiquadFilter();fl.type=type;fl.frequency.value=f;const v=C.createGain();v.gain.setValueAtTime(g,t);v.gain.exponentialRampToValueAtTime(.001,t+d);s.connect(fl).connect(v).connect(out);s.start(t,Math.random()*3,d+.05)}
let ck=0,cks=0;
export function fx(n){if(!C)return;const t=C.currentTime;
  if(n==='ring'){ck=t-cks<.6?Math.min(ck+1,9):0;cks=t;const f=880*Math.pow(2,[0,2,4,5,7,9,11,12,14,16][ck]/12);tone(f,t,.12,.13,'square');tone(f*1.5,t+.05,.16,.10,'square');noise(t,.05,.25,5200)}
  if(n==='pump'){tone(220,t,.18,.16,'sine',420);noise(t,.2,.3,1500)}
  if(n==='air'){tone(330,t,.45,.14,'triangle',990);noise(t,.5,.35,2600)}
  if(n==='land'){noise(t,.6,1.1,700,'lowpass');noise(t,.35,.4,2600)}
  if(n==='trick'){[0,4,7].forEach((k,i)=>tone(659*Math.pow(2,k/12),t+i*.055,.2,.12,'square'))}
  if(n==='tube'){[0,7,12].forEach((k,i)=>tone(392*Math.pow(2,k/12),t+i*.08,.5,.12,'sine'))}
  if(n==='fever'){[0,3,7,10,12,15,19].forEach((k,i)=>tone(523*Math.pow(2,k/12),t+i*.05,.25,.11,'sawtooth'))}
  if(n==='power'){[0,5,9,12].forEach((k,i)=>tone(523*Math.pow(2,k/12),t+i*.06,.18,.12,'triangle'))}
  if(n==='wipe'){noise(t,1.8,1.6,420,'lowpass');noise(t,.7,.8,1700);tone(300,t,.8,.2,'sawtooth',60)}
  if(n==='tick')tone(1200,t,.04,.07,'square');if(n==='buy'){[0,4,7,12].forEach((k,i)=>tone(784*Math.pow(2,k/12),t+i*.07,.22,.12,'square'))}
  if(n==='star'){[0,7,12,16].forEach((k,i)=>tone(698*Math.pow(2,k/12),t+i*.09,.4,.13,'triangle'))}
  if(n==='no'){tone(180,t,.18,.16,'square',120)}if(n==='thunder'){noise(t,2.6,1.6,170,'lowpass')}}
let next=0,st=0;const CH=[[0,4,7,11],[9,12,16,19],[5,9,12,16],[7,11,14,17]];
function seq(){if(!C||C.state!=='running'||!A.music||!A.on){if(C)next=C.currentTime+.1;return}
  const bpm=104+A.int*22,s=60/bpm/4;while(next<C.currentTime+.2){const b=st%64,bar=b>>4,q=b%16,ch=CH[bar],base=196*Math.pow(2,A.root/12),t=next+(q%2?s*.16:0);
    if(q%4===0){tone(120,t,.16,.55,'sine',45,mus)}if(q===4||q===12)noise(t,.14,.55,1900,'bandpass',mus);if(q%2===0||A.int>.5)noise(t,.03,.16,8500,'highpass',mus);
    if([0,3,6,10,14].includes(q))tone(base/2*Math.pow(2,(ch[0]%12)/12),t,.22,.42,'triangle',null,mus);
    if([0,2,5,8,11,13].includes(q)){const k=ch[(q*3+bar)%4];tone(base*2*Math.pow(2,k/12),t,.20,.13,'square',null,mus)}
    if(q===0)ch.forEach(k=>tone(base*Math.pow(2,k/12),t,s*15,.055,'sawtooth',null,mus));next+=s;st++}}
