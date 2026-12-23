import * as THREE from './three.module.min.js';
import * as W from './wave.js';
import {U,initTables,bakeDetail,bakeSky,skyTarget,makeWater,makeSkyDome,Spray,ampVar} from './engine.js';
import {MAPS,buildScenery,birds,rain} from './maps.js';
import {Rider,BOARDS,OUTFITS} from './rider.js';
import * as SND from './audio.js';
const $=i=>document.getElementById(i),clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,rnd=(a,b)=>a+Math.random()*(b-a),fmt=n=>Math.round(n).toLocaleString('ko-KR');
const TOUCH=matchMedia('(hover:none)').matches||/[?&]touch/.test(location.search);
const QP=(location.search.match(/[?&]q=(\d)/)||[])[1];
/* ================= 저장 ================= */
const KEY='bigwave-surf-v1';
const SAVE=Object.assign({rings:0,xp:0,stars:{},best:{},maps:['hawaii'],boards:['b0'],outs:['o0'],board:'b0',out:'o0',shield:0,day:'',streak:0,map:'hawaii',mode:'arcade',snd:true,mus:true,q:'auto',cam:'chase',tut:0},(()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){return{}}})());
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(SAVE))}catch(e){}};
const MIS={hawaii:[['score',8000],['tube',3],['rings',40]],jeju:[['score',15000],['spin',2],['tube',8]],bali:[['score',25000],['rings',90],['dist',2500]],nazare:[['score',40000],['air',5],['tube',12]],arctic:[['score',60000],['spin',5],['dist',3500]],neon:[['score',100000],['combo',10],['tube',25]]};
const MT={score:n=>`${fmt(n)}점 넘기`,tube:n=>`튜브 안에서 총 ${n}초`,rings:n=>`링 과자 ${n}개 모으기`,spin:n=>`360° 회전 ${n}번`,air:n=>`에어 ${n}번 성공`,dist:n=>`${fmt(n)}m 달리기`,combo:n=>`콤보 x${n} 만들기`};
const MODES={arcade:['아케이드','목숨 3개, 갈수록 빨라져요'],time:['타임어택','90초 안에 최고 점수'],rush:['링 러시','60초 동안 링 과자 잔치']};
const starN=()=>Object.values(SAVE.stars).reduce((a,s)=>a+s.filter(Boolean).length,0);
const RANKS=['맛보기 서퍼','동네 서퍼','주말 서퍼','튜브 사냥꾼','파도 사장님','빅웨이브 선수','바다의 전설'];
const rank=()=>{let l=0,n=600,x=SAVE.xp;while(x>=n&&l<60){x-=n;l++;n=Math.round(n*1.22)}return{l:l+1,name:RANKS[Math.min(RANKS.length-1,l>>1)],p:x/n}};
/* ================= 렌더러 ================= */
const R=new THREE.WebGLRenderer({canvas:$('c'),antialias:!TOUCH,powerPreference:'high-performance'});R.toneMapping=THREE.ACESFilmicToneMapping;R.info.autoReset=true;
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(58,1,.12,6000);
let Q=QP!=null?+QP:SAVE.q==='low'?0:SAVE.q==='high'?2:(TOUCH?1:2),pr=1,prMax=1;
function size(){prMax=Math.min(devicePixelRatio||1,Q===2?2:Q===1?1.6:1.1);pr=Math.min(pr||prMax,prMax);R.setPixelRatio(pr);R.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();spray&&(spray.u.uSc.value=innerHeight*pr*.9)}
let water,dome,spray,rider,scen=null,rainM,birdM,skyRT=null,M=MAPS[0];const scenCache={};
const hemi=new THREE.HemisphereLight(0xffffff,0x335566,1),sunL=new THREE.DirectionalLight(0xffffff,2),fillL=new THREE.DirectionalLight(0xffffff,.8);scene.add(hemi,sunL,fillL);
/* ---- 아이템 ---- */
const NR=90;const ringGeo=new THREE.TorusGeometry(.62,.23,10,20);const ringMat=new THREE.MeshStandardMaterial({color:0xe0a03a,roughness:.7,emissive:0x5a3205});
const rings=new THREE.InstancedMesh(ringGeo,ringMat,NR);rings.frustumCulled=false;scene.add(rings);
const PW={magnet:['🧲','링 과자 자석'],x2:['✖️2','점수 두 배'],shield:['🛡️','한 번 보호'],turbo:['🚀','터보!'],clock:['⏱️','+5초']};const pwTex={};
for(const k in PW){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');const g=x.createRadialGradient(50,42,6,64,64,62);g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(.55,'rgba(160,230,255,.55)');g.addColorStop(1,'rgba(90,200,255,.95)');x.fillStyle=g;x.beginPath();x.arc(64,64,60,0,7);x.fill();x.font='900 56px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillStyle='#0b2b3a';x.fillText(k==='x2'?'x2':PW[k][0],64,68);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;pwTex[k]=t}
const pwS=[...Array(4)].map(()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:pwTex.x2,transparent:true,depthWrite:false}));s.scale.setScalar(2.6);s.visible=false;scene.add(s);return s});
const obsG=[...Array(8)].map(()=>{const g=new THREE.Group();g.visible=false;scene.add(g);return g});let obsKind='';
function buildObs(k){if(obsKind===k)return;obsKind=k;for(const g of obsG){g.clear();const S=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.6,...o});const add=(geo,m,y,rx=0,rz=0)=>{const a=new THREE.Mesh(geo,m);a.position.y=y;a.rotation.set(rx,0,rz);g.add(a);return a};
  if(k==='buoy'){add(new THREE.CylinderGeometry(.95,.7,.8,16),S(0xe23b2e),.1);add(new THREE.CylinderGeometry(.22,.75,1.5,12),S(0xf6f1e6),1.2);add(new THREE.CylinderGeometry(.25,.32,.4,12),S(0xe23b2e),2.1);add(new THREE.SphereGeometry(.2,10,8),new THREE.MeshBasicMaterial({color:new THREE.Color(5,3,.6)}),2.45)}
  if(k==='log'){add(new THREE.CylinderGeometry(.42,.5,3.6,12),S(0x6e4a2c,{roughness:.9}),.15,Math.PI/2,.0);const b=add(new THREE.CylinderGeometry(.12,.2,1.2,8),S(0x7d5836),.8,.3,.4);b.position.z=.6}
  if(k==='ice'){for(let i=0;i<3;i++){const a=add(new THREE.IcosahedronGeometry([1.35,.8,.6][i],0),S(0xbfe9ff,{roughness:.25,flatShading:true,emissive:0x123a4a}),[.45,.35,.2][i],i,i*2);a.position.x=[0,1.2,-1][i];a.position.z=[0,.5,-.6][i]}}
  if(k==='neon'){add(new THREE.CylinderGeometry(.5,.8,.5,6),S(0x181830),.1);add(new THREE.OctahedronGeometry(.85),new THREE.MeshBasicMaterial({color:new THREE.Color(4.5,.35,2.2)}),1.5);const t=add(new THREE.TorusGeometry(1.15,.07,8,30),new THREE.MeshBasicMaterial({color:new THREE.Color(.3,3,4)}),1.5,Math.PI/2)}}}
/* ---- 물자국 리본 ---- */
const NW=80,wk=[];const wkPos=new Float32Array(NW*3*3),wkA=new Float32Array(NW*3*3);const wkG=new THREE.BufferGeometry();wkG.setAttribute('position',new THREE.BufferAttribute(wkPos,3));wkG.setAttribute('a',new THREE.BufferAttribute(wkA,3));{const ix=[];for(let i=0;i<NW-1;i++)for(let j=0;j<2;j++){const a=i*3+j;ix.push(a,a+3,a+1,a+1,a+3,a+4)}wkG.setIndex(ix)}
const wake=new THREE.Mesh(wkG,new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6,vertexShader:'attribute vec3 a;varying vec3 vA;void main(){vA=a;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
  fragmentShader:`precision highp float;varying vec3 vA;uniform sampler2D uDet;uniform vec3 uAmb,uSunC,uNeon;void main(){float f=texture2D(uDet,vec2(vA.x*.16,vA.y*.22)).a*.65+texture2D(uDet,vec2(vA.x*.43,vA.y*.6+.3)).a*.5;float e=1.-abs(vA.y);float c=smoothstep(.0,.55,e);float a=smoothstep(1.02-vA.z*.95,1.3-vA.z*.95,f+c*.35);gl_FragColor=vec4((uAmb*.66+uSunC*.32)*(.7+.35*f)+uNeon*1.4,a*c*min(1.,vA.z*1.6));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`}));wake.frustumCulled=false;wake.renderOrder=2;scene.add(wake);
/* ================= 게임 상태 ================= */
const G={state:'load',t:0,peel:0,pv:11,score:0,rings:0,lives:3,time:0,combo:0,comboT:0,flow:0,fever:0,surge:0,tubeT:0,tubeSum:0,spins:0,airs:0,maxCombo:0,mult2:0,magnet:0,turbo:0,shield:0,items:[],spawnX:0,inv:0,start:0,flash:0,nextFlash:9,cd:0,slow:0};
const P={x:0,f:.5,v:12,psi:0,om:0,air:false,h:0,vh:0,t:0,T:1,spin:0,flip:0,sv:0,fv:0,grab:0,grabT:0,wipe:0,topT:0,pump:0,lean:0,f0:1,X:0,Y:0,Z:0,snapT:0,hiT:-9,hiPsi:0};
const IN={x:0,y:0,b:false,bp:false};
const o1={},o2={};
function at(x,f,o){const d=(x-G.peel)/M.A;W.samp(d,W.rowOf(f),o);const m=M.A*ampVar(x);o.Y=o.y*m;o.Z=o.z*m;o.X=x;o.S=o.arc*m;return o}
const metre=(x,f)=>{const a=at(x,Math.min(1,f+.02),{}).S,b=at(x,Math.max(0,f-.02),{}).S;return Math.max(3,Math.abs(a-b)/(Math.min(1,f+.02)-Math.max(0,f-.02)))};
const bd=()=>BOARDS.find(b=>b.id===SAVE.board)||BOARDS[0];
const delta=()=>(P.x-G.peel)/M.A;
/* ================= 팝업 · HUD ================= */
let bigT=0;function big(t,s='',d=1.3){const e=$('big');e.innerHTML=`${t}${s?`<small>${s}</small>`:''}`;e.classList.remove('on');void e.offsetWidth;e.classList.add('on');bigT=d}
function pop(t,p){const e=document.createElement('div');e.className='pop';e.innerHTML=`<b>${t}</b>${p?` <i>+${fmt(p)}</i>`:''}`;$('pops').prepend(e);while($('pops').children.length>4)$('pops').lastChild.remove();setTimeout(()=>e.remove(),1700)}
const mulAll=()=>Math.max(1,Math.min(10,G.combo))*(G.mult2>0?2:1)*(G.fever>0?2:1);
function trick(n,p,fl=.12){if(G.state!=='play')return;const key=n.replace(/[\d.]+초/,'');if(key===G.lastT){p*=.35;fl*=.4}else G.combo=Math.min(10,G.combo+1);G.lastT=key;G.maxCombo=Math.max(G.maxCombo,G.combo);G.comboT=5.5;const s=Math.round(p*mulAll());G.score+=s;pop(n,s);addFlow(fl);SND.fx('trick')}
function addFlow(v){if(G.fever>0||G.state!=='play')return;G.flow+=v;if(G.flow>=1){G.flow=0;G.fever=9;big('바삭 타임!','점수 2배 · 링 과자가 끌려와요',1.6);SND.fx('fever');document.body.classList.add('fever')}}
let hudT=0;function hud(dt){hudT-=dt;if(hudT>0)return;hudT=.06;$('score').textContent=fmt(G.score);const mu=mulAll();$('mul').textContent='x'+mu;$('mul').classList.toggle('hot',mu>3);$('cbar').style.width=G.combo?clamp(G.comboT/5.5*100,0,100)+'%':'0';
  $('spd').textContent=Math.round(P.v*3.6);$('rg').textContent=G.rings;$('fl').style.width=(G.fever>0?G.fever/9:G.flow)*100+'%';
  $('stat').textContent=G.mode==='arcade'?'❤'.repeat(Math.max(0,G.lives))+'♡'.repeat(Math.max(0,3-G.lives)):`${Math.max(0,Math.ceil(G.time))}초`;$('stat').classList.toggle('warn',G.mode!=='arcade'&&G.time<10);
  const d=delta();$('dot').style.left=clamp((d+.2)/8.5*100,0,100)+'%';$('danger').style.opacity=G.state==='play'&&!P.wipe?clamp((1.35-d)/1.1,0,1):0;
  let b='';if(G.shield)b+='🛡️';if(G.magnet>0)b+=`🧲${Math.ceil(G.magnet)}`;if(G.mult2>0)b+=` x2 ${Math.ceil(G.mult2)}`;if(G.turbo>0)b+=' 🚀';$('buff').textContent=b}
/* ================= 아이템 뿌리기 ================= */
function spawn(){while(G.spawnX<P.x+M.A*22+60){const x=G.spawnX,r=Math.random();const rush=G.mode==='rush';const add=(k,x,f,h=0)=>G.items.push({k,x,f,h,s:0});
    const lvl=clamp((P.x-G.start)/2500,0,1);
    if(rush||r<.62){const t=Math.floor(Math.random()*5),n=rush?14:8;const b=rnd(.35,.65),am=rnd(.2,.32),ph=rnd(0,6);for(let i=0;i<n;i++){const u=i/(n-1);const f=t===0?b:t===1?b+am*Math.sin(u*6.28+ph):t===2?lerp(.2,.85,u):t===3?lerp(.85,.2,u):.95;add('ring',x+i*3.1,clamp(f,.15,.95),t===4?1.5+Math.sin(u*3.14)*3.6:0)}G.spawnX+=n*3.1+rnd(14,30)*(rush?.5:1)}
    else if(r<.62+.24*(.45+lvl)&&P.x-G.start>90){const f=rnd(.25,.72);add('obs',x+8,f);add('ring',x+8,clamp(f+(f>.5?-.3:.3),.12,.95));if(Math.random()<lvl*.5)add('obs',x+34,rnd(.25,.75));G.spawnX+=rnd(34,52)}
    else{const ks=G.mode==='arcade'?['magnet','x2','shield','turbo']:['magnet','x2','turbo','clock','clock'];add(ks[Math.floor(Math.random()*ks.length)],x+6,rnd(.3,.75));G.spawnX+=rnd(30,50)}}
  G.items=G.items.filter(i=>!i.dead&&i.x>P.x-22&&i.x>G.peel-2)}
const mt=new THREE.Matrix4(),mq=new THREE.Quaternion(),mv=new THREE.Vector3(),ms=new THREE.Vector3(),me=new THREE.Euler();
function items(dt){let n=0,p=0,o=0;const mag=G.magnet>0||G.fever>0;const L=metre(P.x,P.f);
  for(const i of G.items){at(i.x,i.f,o2);const h=1.0+i.h;let X=o2.X+o2.nx*h,Y=o2.Y+o2.ny*h,Z=o2.Z+o2.nz*h;const near=Math.abs(i.x-P.x)<2.0+(mag&&i.k==='ring'?9:0);
    if(near&&!P.wipe&&G.state==='play'){const dx=X-P.X,dy=Y-(P.Y+.7),dz=Z-P.Z,D=Math.hypot(dx,dy,dz);const rr=i.k==='ring'?(mag?9.5:2.1):i.k==='obs'?1.45:2.3;
      if(D<rr){if(i.k==='ring'){if(mag&&D>1.6){i.pull=(i.pull||0)+dt*7;X=lerp(X,P.X,Math.min(1,i.pull));Y=lerp(Y,P.Y+1,Math.min(1,i.pull));Z=lerp(Z,P.Z,Math.min(1,i.pull))}if(!mag||D<1.7||i.pull>=1){i.dead=1;G.rings++;G.score+=60*mulAll();addFlow(.012);SND.fx('ring');for(let k=0;k<4;k++)spray.add(X,Y,Z,rnd(-3,3)+P.v*.7,rnd(0,4),rnd(-3,3),.45,.22,.9)}}
        else if(i.k==='obs'){if(!P.air&&G.inv<=0){i.dead=1;if(G.fever>0||G.turbo>0){trick('부숴 버리기',300,.0);burst(X,Y,Z,24,5)}else hit('장애물에 부딪혔어요')}}
        else{i.dead=1;SND.fx('power');big(PW[i.k][0]+' '+PW[i.k][1],'',.9);if(i.k==='magnet')G.magnet=9;if(i.k==='x2')G.mult2=10;if(i.k==='shield')G.shield=1;if(i.k==='turbo')G.turbo=2.6;if(i.k==='clock')G.time+=5}}
      else if(i.k==='obs'&&D<3.4&&!i.nm&&i.x<P.x&&!P.air){i.nm=1;trick('아슬아슬',150,.05)}}
    const rx=X-U.uOx.value;
    if(i.k==='ring'&&n<NR){mt.compose(mv.set(rx,Y,Z),mq.setFromEuler(me.set(0,G.t*2.4+i.x*.3,0)),ms.setScalar(.82));rings.setMatrixAt(n++,mt)}
    else if(i.k==='obs'&&o<obsG.length){const g=obsG[o++];g.visible=true;g.position.set(o2.X-U.uOx.value+o2.nx*.1,o2.Y+o2.ny*.1,o2.Z+o2.nz*.1);g.quaternion.setFromUnitVectors(mv.set(0,1,0),ms.set(o2.nx*.55,o2.ny+.5,o2.nz*.55).normalize());g.rotateZ(Math.sin(G.t*2+i.x)*.12);if(M.obst==='neon')g.rotateY(G.t*2)}
    else if(i.k!=='ring'&&i.k!=='obs'&&p<4){const s=pwS[p++];s.visible=true;s.material.map=pwTex[i.k];s.position.set(rx,Y+.5+Math.sin(G.t*3+i.x)*.2,Z)}}
  rings.count=n;rings.instanceMatrix.needsUpdate=true;for(;p<4;p++)pwS[p].visible=false;for(;o<obsG.length;o++)obsG[o].visible=false}
function burst(x,y,z,n,s=6,vx=0){for(let i=0;i<n;i++)spray.add(x+rnd(-1,1),y+rnd(0,1),z+rnd(-1,1),rnd(-s,s)+vx,rnd(.2,1)*s*1.4,rnd(-s,s),rnd(.6,1.5),rnd(.5,2.4),.7)}
function hit(why){if(G.shield){G.shield=0;G.inv=1.5;big('방어막!','한 번 막았어요',.9);SND.fx('power');P.x=Math.max(P.x,G.peel+M.A*1.6);P.v+=4;return}wipe(why)}
/* ================= 물리 ================= */
function wipe(why){if(P.wipe||G.inv>0)return;P.wipe=2.1;P.air=false;SND.fx('wipe');burst(P.X,P.Y,P.Z,70,8,4);$('white').classList.add('on');setTimeout(()=>$('white').classList.remove('on'),420);if(navigator.vibrate)try{navigator.vibrate(180)}catch(e){}
  G.combo=0;G.flow*=.4;if(G.state==='play'){if(G.mode==='arcade')G.lives--;else G.time-=4;big('와이프아웃!',why,1.9)}}
function respawn(){P.x=G.peel+M.A*4.1;P.f=.55;P.v=G.pv+2;P.psi=0;P.air=false;P.wipe=0;P.spin=P.flip=0;G.inv=2;G.tubeT=0;wk.length=0}
function phys(dt){
  G.t+=dt;const ramp=G.state==='play'?Math.min(.38,(G.t-G.t0)/260):0;G.pv=M.V*(1+ramp)*(1+.07*Math.sin(G.t*.31)+.05*Math.sin(G.t*.83+2));if(P.wipe)G.pv*=.8;G.peel+=G.pv*dt;
  G.inv-=dt;G.magnet-=dt;G.mult2-=dt;G.turbo-=dt;G.cd-=dt;if(G.fever>0){G.fever-=dt;if(G.fever<=0)document.body.classList.remove('fever')}if(G.comboT>0){G.comboT-=dt;if(G.comboT<=0)G.combo=0}
  if(P.wipe){P.wipe-=dt;P.x+=(G.peel+M.A*1.2-P.x)*dt*1.5+G.pv*dt*.9;P.f+=(.18-P.f)*dt*2;P.v=8;if(Math.random()<.7)spray.add(P.X+rnd(-2,2),P.Y+rnd(0,1.5),P.Z+rnd(-2,2),rnd(-3,3)+6,rnd(2,7),rnd(-3,3),rnd(.5,1.2),rnd(1,2.6),.7);
    if(P.wipe<=0){P.wipe=0;if(G.state==='play'&&G.mode==='arcade'&&G.lives<=0)return finish();respawn()}return}
  const b=bd(),D=delta();
  if(!P.air){
    const L=metre(P.x,P.f);at(P.x,P.f,o1);const steep=clamp(Math.hypot(o1.nx,o1.nz)*1.15,0,1);
    let ty=clamp(IN.y,-1,1)*1.12;if(!IN.y&&P.f<.16)ty=.30;if(P.topT>0){P.topT-=dt;ty=Math.min(ty,-.75)}
    const old=P.psi;P.psi+=(ty-P.psi)*(1-Math.exp(-dt*(4.2+b.turn*5)));P.om=(P.psi-old)/dt;
    const E=(1-.55*W.ss(5.2,12,D))*W.ss(-.05,.22,P.f);
    const inT=D<2.6&&P.f<.80;const Vt=G.pv*(inT?.965+.004*(5-M.diff):.755+.012*(5-M.diff)+.235*E)+IN.x*(IN.x<0?5.2:4.0)+G.pv*b.spd*.5;
    P.v+=(Vt-P.v)*.95*dt-9.8*steep*Math.sin(P.psi)*.50*dt+(G.turbo>0?16*dt:0);
    if(IN.bp&&G.cd<=0){G.cd=.75;P.v+=2.6;P.pump=1;SND.fx('pump');for(let i=0;i<8;i++)spray.add(P.X-1,P.Y,P.Z,rnd(-4,0)+P.v*.5,rnd(1,4),rnd(-2,2),.6,rnd(.3,.9),.7)}
    P.v=clamp(P.v,4,44);const va=P.v*Math.sin(P.psi);P.x+=P.v*Math.cos(P.psi)*dt;P.f+=va*dt/L;
    if(P.psi>.62){P.hiT=G.t;P.hiPsi=P.psi}if(P.psi<-.62&&G.t-P.hiT<.85&&P.f>.35){P.hiT=-9;trick('카빙 턴',180,.08);burst(P.X,P.Y,P.Z,14,5,P.v*.4)}
    const top=lerp(.74,1,W.ss(2.9,3.7,D));
    if(P.f>=top){P.f=top;if(D>3.25&&va>3.4){P.air=true;P.vh=clamp(3.6+va*.62,5.5,12.5)*(1+b.air*.55)*(P.pump>.2?1.12:1);P.h=0;P.spin=P.flip=P.sv=P.fv=0;P.grabT=0;P.t=0;P.T=2*P.vh/11;P.f0=P.f;SND.fx('air');burst(P.X,P.Y,P.Z,18,5,P.v*.6)}
      else{if(P.psi>.45&&D>2.6&&P.sn){P.sn=0;trick('립 스냅',220,.09);burst(P.X,P.Y,P.Z,26,7,P.v*.3)}P.topT=.42;P.psi=Math.min(P.psi,-.05);P.v*=.985}}
    if(inT&&D>0){                                              // 튜브 안: 물이 위아래로 밀어서 균형을 잡아야 함
      const k=Math.min(1,.35+G.tubeT*.10+(G.pv/M.V-1));P.f+=(Math.sin(G.t*1.7+Math.sin(G.t*.9)*2)*.20+Math.sin(G.t*3.3)*.06)*k*dt;
      if(P.f>.735&&G.tubeT>.3&&IN.y>-.2){P.over=(P.over||0)+dt;if(P.over>.75){P.over=0;hit('천장으로 빨려 올라갔어요')}}else P.over=0}
    if(P.f<.55)P.sn=1;
    if(P.f<0){P.f=0;P.psi=Math.max(0,P.psi)}
    /* 튜브 */
    const tube=D<2.75&&D>-.2&&P.f>.09&&P.f<.78;
    if(tube&&G.state==='play'){G.tubeT+=dt;G.tubeSum+=dt;G.score+=dt*130*(1+Math.min(2.5,G.tubeT*.3))*Math.max(1,mulAll()*.5);G.comboT=Math.max(G.comboT,2);addFlow(dt*.09);if(G.tubeT>.45&&G.tubeT-dt<=.45){big('튜브 라이딩!','밖으로 빠져나가면 보너스',1.1);SND.fx('tube')}}
    else if(G.tubeT>0&&D>3.0){if(G.tubeT>1){trick(`튜브 탈출 ${G.tubeT.toFixed(1)}초`,Math.round(350*Math.min(12,G.tubeT)),.25);for(let i=0;i<40;i++)spray.add(P.X-6,P.Y+rnd(-1,2),P.Z+rnd(0,3),P.v+rnd(6,16),rnd(-1,3),rnd(-2,3),rnd(.6,1.2),rnd(1,3),.55)}G.tubeT=0}
    if(D<.10)hit('무너지는 물에 먹혔어요');else if(D<.85&&P.f<.09)hit('떨어지는 립에 맞았어요');
    P.lean+=(clamp(P.om*.22,-1,1)-P.lean)*Math.min(1,dt*8);
    const tr=Math.abs(P.om);if(tr>.7)for(let i=0;i<(Q?3:2);i++)spray.add(P.X-Math.cos(P.psi)*.7+rnd(-.3,.3),P.Y+.1,P.Z,P.v*.55+rnd(-2,2),rnd(1,3.5)+tr*.9,-Math.sign(P.om)*rnd(-1,-5)*-1,rnd(.35,.8),rnd(.25,.9),.75);
    else if(Math.random()<.5)spray.add(P.X-.8+rnd(-.2,.2),P.Y+.08,P.Z+rnd(-.2,.2),P.v*.55+rnd(-1.5,1.5),rnd(.8,2.8),rnd(-1.2,1.2),.42,rnd(.10,.28),.75);
  }else{
    P.t+=dt;P.vh-=11*dt;P.h+=P.vh*dt;P.x+=P.v*Math.cos(Math.min(P.psi,.5))*dt;P.f=lerp(P.f0,.60,W.ss(0,1,P.t/P.T));P.psi+=(-.55-P.psi)*dt*1.6;
    P.sv+=(IN.x*8.6-P.sv)*Math.min(1,dt*7);P.fv+=(-IN.y*7.2-P.fv)*Math.min(1,dt*7);P.spin+=P.sv*dt;P.flip+=P.fv*dt;
    const PI=Math.PI;if(!IN.x){const n=Math.round(P.spin/PI)*PI;P.spin+=(n-P.spin)*Math.min(1,dt*7)}if(!IN.y){const n=Math.round(P.flip/(2*PI))*2*PI;P.flip+=(n-P.flip)*Math.min(1,dt*(P.h<3||P.vh<0?8:3))}
    P.grab+=((IN.b?1:0)-P.grab)*Math.min(1,dt*10);if(IN.b)P.grabT+=dt;
    if(P.h<=0&&P.vh<0){P.h=0;P.air=false;const so=Math.abs(P.spin/PI-Math.round(P.spin/PI))*PI,fo=Math.abs(P.flip/(2*PI)-Math.round(P.flip/(2*PI)))*2*PI;SND.fx('land');burst(P.X,P.Y,P.Z,30,6,P.v*.5);
      if(so>1.05||fo>1.15)wipe('착지가 틀어졌어요');else{const hs=Math.round(Math.abs(P.spin)/PI),fl=Math.round(Math.abs(P.flip)/(2*PI));let n='',p=180+Math.round(P.T*110);if(hs>=1){n+=hs*180+'° ';p+=hs*320+Math.max(0,hs-2)*200}if(fl){n+=(fl>1?fl+'연속 ':'')+(P.flip>0?'앞구르기 ':'백플립 ');p+=fl*900}if(P.grabT>.25){n+='그랩 ';p+=Math.round(P.grabT*420)}
        G.airs++;if(hs>=2)G.spins+=Math.floor(hs/2);trick(n?n.trim():'에어',p,.18+hs*.05+fl*.12);if(hs>=2||fl)big(n.trim()+'!','완벽한 착지',1.2);P.v+=2}
      P.spin=P.flip=0;P.grab=0;P.psi=-.35}
    if(delta()<.1)hit('무너지는 물에 먹혔어요')}
  P.pump*=Math.exp(-dt*4);
  if(G.state==='play'){G.score+=P.v*dt*2.4*Math.max(1,mulAll()*.5);if(G.mode!=='arcade'){const o=G.time;G.time-=dt;if(G.time<10&&Math.ceil(o)!==Math.ceil(G.time))SND.fx('tick');if(G.time<=0)finish()}}
}
/* 자동으로 타기 (메뉴 배경) */
function ai(){const D=delta(),t=G.t;IN.bp=false;IN.x=D<2.3?1:D>4.4?-1:clamp((3.3-D)*.8,-1,1);const w=.50+.24*Math.sin(t*1.05);IN.y=clamp((w-P.f)*5,-1,1);IN.b=false}
/* ================= 물보라 자동 ================= */
let acc=0;function ambient(dt){acc+=dt*(Q===2?1:Q===1?.6:.35);const s=M.A/8;while(acc>.0045){acc-=.0045;const r=Math.random();const lim=M.A;
    if(r<.42){const x=G.peel+rnd(-.5,1.25)*lim;at(x,.02,o2);spray.add(x,o2.Y+rnd(0,1.2)*s,o2.Z+rnd(-1.2,1.6)*s,rnd(0,7),rnd(3,11)*Math.sqrt(s),rnd(-1,6),rnd(.8,1.8),rnd(1.4,4.2)*s,.55,8)}
    else if(r<.66){const x=G.peel-Math.pow(Math.random(),1.5)*lim*7;at(x,rnd(.2,1),o2);spray.add(x,o2.Y+.3,o2.Z,rnd(1,5),rnd(1,6)*Math.sqrt(s),rnd(0,5),rnd(.7,1.5),rnd(1.2,3.6)*s,.5,8)}
    else{const x=G.peel+rnd(.3,5.6)*lim;const k=1-(x-G.peel)/lim/5.8;W.samp((x-G.peel)/lim,86,o2);const m=lim*ampVar(x);spray.add(x,o2.y*m+.1,o2.z*m,rnd(-1,2),rnd(1,3.8)*(.5+k),rnd(-7,-2.5),rnd(.6,1.6),rnd(.3,1.5)*s*(.5+k),.34,2.2)}}}
/* ================= 카메라 · 그리기 ================= */
const cp=new THREE.Vector3(-8,8,20),cl=new THREE.Vector3(),cw=new THREE.Vector3(),lw=new THREE.Vector3();let tb=0,shake=0,camInit=true;
const N=new THREE.Vector3(),T=new THREE.Vector3(),B=new THREE.Vector3(),F=new THREE.Vector3(),UP=new THREE.Vector3(),RT=new THREE.Vector3(),bm=new THREE.Matrix4();
function place(dt){at(P.x,P.f,o1);N.set(o1.nx,o1.ny,o1.nz);T.set(1,0,0).addScaledVector(N,-N.x).normalize();B.crossVectors(T,N);
  P.X=o1.X+N.x*P.h*.35;P.Y=o1.Y+N.y*.0+P.h;P.Z=o1.Z+N.z*P.h*.5;if(P.air){N.lerp(UP.set(0,1,0),clamp(P.h/2,0,1)).normalize();T.set(1,0,0).addScaledVector(N,-N.x).normalize();B.crossVectors(T,N)}
  F.copy(T).multiplyScalar(Math.cos(P.psi)).addScaledVector(B,-Math.sin(P.psi)).normalize();UP.copy(N).multiplyScalar(.50);UP.y+=.62;UP.addScaledVector(F,-UP.dot(F)).normalize();RT.crossVectors(F,UP);
  bm.makeBasis(F,UP,RT);rider.g.quaternion.setFromRotationMatrix(bm);rider.g.position.set(P.X-U.uOx.value,P.Y,P.Z);
  if(P.air){rider.g.rotateY(-P.spin);rider.g.translateY(.8);rider.g.rotateZ(-P.flip);rider.g.translateY(-.8)}else rider.g.rotateX(-P.lean*.62);
  if(P.wipe){rider.g.rotateX(G.t*9);rider.g.rotateZ(G.t*5)}
  const p=rider.pose,k=1-Math.exp(-dt*9);const inT=!P.air&&delta()<2.7&&P.f<.8;p.c+=(((inT?.95:.38)+P.pump*.5+(P.air?.55:0)+Math.abs(P.lean)*.25)-p.c)*k;p.lean+=(P.lean-p.lean)*k;p.tuck+=((inT?1:0)-p.tuck)*k;p.air+=((P.air&&!IN.b?1:0)-p.air)*k;p.grab=P.grab;p.wipe=P.wipe;p.arm=P.lean;rider.update(dt)}
function camera(dt){
  const ox=U.uOx.value,a=M.A,s=Math.sqrt(a/7.6),D=delta(),fpv=SAVE.cam==='fpv'&&G.state!=='menu'&&!P.wipe;
  const want=!P.air&&D<2.9&&P.f<.85&&!P.wipe?1:0;tb+=(want-tb)*(1-Math.exp(-dt*(want?1.9:3)));const port=innerHeight>innerWidth;
  if(G.state==='menu'){const w=G.t*.13;cw.set(P.x-ox-4.6*s+Math.sin(w)*1.6,P.Y*.42+4.9*s+(M.A>12?5:0),P.Z+(port?12.5:9.4)*s);lw.set(P.x-ox+(port?.3:1.2)*s,P.Y*.76+(port?-1.4:.9)*s+(M.A>12?3:0),P.Z-3)}
  else{cw.set(P.x-ox-(port?6.6:5.9)*s,P.Y*.52+(4.0+P.h*.25)*s,P.Z+(port?9.6:7.9)*s);lw.set(P.x-ox+(port?2.6:3.8)*s,P.Y*.86+.9*s+P.h*.15,P.Z-1.8*s)}
  if(tb>.01){const xc=Math.max(P.x-6.4*s,G.peel+a*.12);const dc=(xc-G.peel)/a;W.samp(dc,W.rowOf(.33),o2);const m=a*ampVar(xc);const cy=.40*m,cz=.80*m;const k=W.ss(0,1,tb);mv.set(xc-ox,cy,cz);cw.lerp(mv,k);mv.set(P.x-ox+5,P.Y*.55+.20*a*.9,lerp(P.Z,.62*m,.45));lw.lerp(mv,k)}
  if(fpv){mv.set(-.62,2.30,.10).applyQuaternion(rider.g.quaternion).add(rider.g.position);const k=1-Math.exp(-dt*16);cw.copy(mv).addScaledVector(F,-.12);lw.copy(mv).addScaledVector(F,8).addScaledVector(UP,-2.5);if(P.air){lw.copy(mv);lw.x+=8;lw.y-=1.5}if(camInit){cp.copy(cw);cl.copy(lw)}cp.lerp(cw,1-Math.exp(-dt*30));cl.lerp(lw,1-Math.exp(-dt*9))}
  else{if(camInit){cp.copy(cw);cl.copy(lw)}cp.x+=(cw.x-cp.x)*(1-Math.exp(-dt*7));cp.y+=(cw.y-cp.y)*(1-Math.exp(-dt*3.4));cp.z+=(cw.z-cp.z)*(1-Math.exp(-dt*3.4));cl.x+=(lw.x-cl.x)*(1-Math.exp(-dt*9));cl.y+=(lw.y-cl.y)*(1-Math.exp(-dt*5));cl.z+=(lw.z-cl.z)*(1-Math.exp(-dt*5))}
  camInit=false;rider.head.visible=!fpv;rider.torso.visible=rider.hip.visible=!fpv;
  shake=P.wipe>1.4?.35:shake*Math.exp(-dt*4);cam.position.copy(cp);cam.position.x+=rnd(-1,1)*shake;cam.position.y+=rnd(-1,1)*shake;
  cam.up.set(0,1,0);if(!fpv)cam.up.set(P.lean*.03,1,0);else cam.up.lerp(UP,.45).normalize();cam.lookAt(cl);
  const fv=(fpv?84:port?72:57)+tb*(port?8:20)+clamp((P.v-G.pv)*.7,-2,8)+(G.fever>0?5:0);cam.fov+=(fv-cam.fov)*Math.min(1,dt*4);cam.updateProjectionMatrix()}
function wakes(dt){const last=wk[0];if(!P.air&&!P.wipe&&(!last||P.x-last.x>.42)){wk.unshift({x:P.x,f:P.f,t:G.t,w:Math.min(1,.35+Math.abs(P.om)*.35)});if(wk.length>NW)wk.length=NW}else if(P.air&&last&&!last.gap){wk.unshift({x:P.x,f:P.f,t:G.t,w:0,gap:1});if(wk.length>NW)wk.length=NW}
  const ox=U.uOx.value,rise=M.C*.30/Math.max(6,M.A*1.7);let k=0;for(let i=0;i<NW;i++){const w=wk[Math.min(i,wk.length-1)];if(!w){wkPos.fill(0);break}const age=G.t-w.t,f=w.f+rise*age;const D=(w.x-G.peel)/M.A;const top=lerp(.80,1.0,W.ss(2.9,3.8,D));const alive=i<wk.length&&f<top&&D>.3?1:0;const st=alive*w.w*Math.max(0,1-age/3.6)*(i<2?i*.5:1);const wd=(.20+age*.62)*(1+.0);const lf=wd/metreFast(D);
    for(let j=0;j<3;j++){at(w.x,clamp(f+(j-1)*lf,0,1.02),o2);const l=.10+(j===1?.03:0);wkPos[k]=o2.X-ox+o2.nx*l;wkPos[k+1]=o2.Y+o2.ny*l;wkPos[k+2]=o2.Z+o2.nz*l;wkA[k]=w.x%512;wkA[k+1]=j-1;wkA[k+2]=st;k+=3}}
  wkG.attributes.position.needsUpdate=wkG.attributes.a.needsUpdate=true}
const metreFast=D=>M.A*(D<4?1.75:lerp(1.75,3,clamp((D-4)/8,0,1)));
function frameDraw(dt){
  const ox=Math.floor(P.x/128)*128;if(ox!==U.uOx.value){const d=U.uOx.value-ox;cp.x+=d;cl.x+=d;U.uOx.value=ox}
  place(dt);camera(dt);const tm=G.t;U.uTime.value=tm%600;const fl=(tm*M.C)%128;U.uF.value.set(fl,(tm*M.C*.93)%128,0,tm%320);U.uA.value=M.A;U.uPeelR.value=G.peel-ox;const st=water.userData.step;U.uGX.value=Math.round((cam.position.x+8)/st)*st;
  at(P.x,P.f,o1);U.uSurf.value.set(o1.X-ox,o1.Y,o1.Z,P.air?Math.max(.15,1-P.h*.2):1);
  if(scen){scen.position.set(cam.position.x-Math.sin((P.x-G.start)/2600)*160,0,cam.position.z)}if(birdM)birdM.position.set(cam.position.x,0,0);
  wakes(dt);items(dt);
  if(M.rain){G.nextFlash-=dt;if(G.nextFlash<0){G.nextFlash=rnd(6,15);G.flash=1;setTimeout(()=>SND.fx('thunder'),500)}G.flash*=Math.exp(-dt*5);U.uFlash.value=G.flash*(1.6+Math.sin(tm*60)*.6)}else U.uFlash.value=0;
  R.render(scene,cam)}
/* ================= 맵 불러오기 ================= */
const wait=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));let loading=0;
async function loadMap(id,tick){const my=++loading;const m=MAPS.find(x=>x.id===id)||MAPS[0];const sk=+(location.search.match(/sky=(\d+)/)||[])[1]||0,w=sk||(Q===2?2048:1408),h=sk?sk*.34|0:Q===2?704:480;
  const rt=skyTarget(w,h);await bakeSky(R,rt,m,async p=>{tick&&tick(p);await wait()},sk?2:12);if(my!==loading){rt.dispose();return false}
  M=m;if(skyRT)skyRT.dispose();skyRT=rt;U.uSky.value=rt.texture;const v=(u,a)=>u.value.set(...a);U.uSun.value.set(...m.sun).normalize();v(U.uSunC,m.sunC);v(U.uAmb,m.amb);v(U.uDeep,m.deep);v(U.uMid,m.mid);v(U.uGlo,m.glo);v(U.uNeon,m.neon||[0,0,0]);U.uHaze.value=m.haze;U.uRough.value=m.rough;R.toneMappingExposure=m.exp;
  hemi.color.setRGB(...m.amb);hemi.groundColor.setRGB(m.mid[0]*2+m.amb[0]*.2,m.mid[1]*2+m.amb[1]*.2,m.mid[2]*2+m.amb[2]*.2);hemi.intensity=2.2;sunL.color.setRGB(...m.sunC.map(x=>x/3));sunL.intensity=3.4;sunL.position.copy(U.uSun.value).multiplyScalar(50);fillL.position.set(-10,18,30);fillL.color.setRGB(...m.amb);fillL.intensity=1.7;
  if(scen)scene.remove(scen);scen=scenCache[m.id]||(scenCache[m.id]=buildScenery(m));scene.add(scen);if(rainM)rainM.visible=!!m.rain;birdM.visible=!m.star;buildObs(m.obst);SND.A.root=m.root;ringMat.emissive.setHex(m.star?0x8a5208:0x5a3205);spray.clear();camInit=true;return true}
/* ================= 흐름 ================= */
function reset(mode){Object.assign(G,{lastT:'',score:0,rings:0,lives:3,combo:0,comboT:0,flow:0,fever:0,tubeT:0,tubeSum:0,spins:0,airs:0,maxCombo:0,mult2:0,magnet:0,turbo:0,shield:0,items:[],mode,time:mode==='time'?90:mode==='rush'?60:0,t0:G.t});document.body.classList.remove('fever');G.peel=Math.max(0,G.peel);respawn();G.start=P.x;G.spawnX=P.x+55;$('pops').innerHTML=''}
function show(n){document.body.dataset.s=n;G.state=n}
async function startGame(){SND.unlock();if(!SAVE.maps.includes(M.id))return;SAVE.map=M.id;reset(SAVE.mode);if(SAVE.shield>0){SAVE.shield--;G.shield=1}save();show('count');camInit=false;for(const c of['3','2','1']){big(c,c==='3'?MODES[SAVE.mode][1]:'',.7);SND.fx('tick');await new Promise(r=>setTimeout(r,620));if(G.state!=='count')return}
  big('출발!',TOUCH?'왼쪽을 위아래로 밀어 파도를 오르내려요':'↑ ↓ 로 파도를 오르내려요',1.6);G.t0=G.t;show('play');if(!SAVE.tut){SAVE.tut=1;save();setTimeout(()=>G.state==='play'&&big('꼭대기까지 올라가면 점프!',TOUCH?'공중에서 왼쪽 손가락으로 회전, 오른쪽 버튼으로 그랩':'공중에서 방향키로 회전, Space로 그랩',3),6500)}
  try{if(TOUCH&&document.documentElement.requestFullscreen&&!document.fullscreenElement&&!/iPhone/.test(navigator.userAgent))document.documentElement.requestFullscreen().catch(()=>{})}catch(e){}}
function val(k){return{score:G.score,tube:G.tubeSum,rings:G.rings,spin:G.spins,air:G.airs,dist:P.x-G.start,combo:G.maxCombo}[k]}
function finish(){if(G.state!=='play')return;show('over');G.fever=0;document.body.classList.remove('fever');const key=M.id+'.'+G.mode,best=SAVE.best[key]||0,nb=G.score>best;if(nb)SAVE.best[key]=Math.round(G.score);
  const st=SAVE.stars[M.id]||(SAVE.stars[M.id]=[0,0,0]);let nw=0;const ml=MIS[M.id].map(([k,n],i)=>{const ok=val(k)>=n,was=st[i];if(ok&&!was){st[i]=1;nw++}return`<li class="${st[i]?'ok':''}"><b>${st[i]?'★':'☆'}</b>${MT[k](n)}${ok&&!was?'<i>새로 달성! +100</i>':''}</li>`}).join('');
  const bonus=Math.round(Math.sqrt(G.score)*.6),got=G.rings+bonus+nw*100;const r0=rank().l;SAVE.rings+=got;SAVE.xp+=Math.round(Math.sqrt(G.score)*4);const r1=rank().l;const up=r1>r0?(r1-r0)*80:0;SAVE.rings+=up;const un=[];for(const m of MAPS)if(!SAVE.maps.includes(m.id)&&starN()>=m.need){SAVE.maps.push(m.id);un.push(m.name)}save();
  $('ov-t').textContent=nb?'새 최고 기록!':G.mode==='arcade'?'파도가 끝났어요':'시간 끝!';$('ov-s').textContent=fmt(G.score);$('ov-b').textContent=`${M.name} · ${MODES[G.mode][0]} 최고 ${fmt(SAVE.best[key]||0)}점`;
  $('ov-d').innerHTML=[['달린 거리',fmt(P.x-G.start)+'m'],['튜브',G.tubeSum.toFixed(1)+'초'],['에어',G.airs+'번'],['최대 콤보','x'+G.maxCombo]].map(a=>`<div><b>${a[1]}</b>${a[0]}</div>`).join('');$('ov-m').innerHTML=ml;
  $('ov-r').innerHTML=`<b>+${fmt(got+up)}</b> 링 과자 <small>모은 링 ${G.rings} · 점수 보너스 ${bonus}${nw?` · 미션 ${nw*100}`:''}${up?` · 레벨업 ${up}`:''}</small>${un.length?`<em>새 바다가 열렸어요: ${un.join(', ')}</em>`:''}`;if(nw||nb)setTimeout(()=>SND.fx('star'),300)}
function toMenu(){show('menu');G.items=[];G.spawnX=1e12;respawn();G.inv=1e9;camInit=true;menu()}
/* ================= 메뉴 ================= */
function menu(){const m=M,own=SAVE.maps.includes(m.id),st=SAVE.stars[m.id]||[0,0,0],rk=rank();$('w-r').textContent=fmt(SAVE.rings);$('w-s').textContent=starN()+'/18';$('w-l').textContent=`Lv.${rk.l} ${rk.name}`;$('w-p').style.width=rk.p*100+'%';
  $('m-n').textContent=`${MAPS.indexOf(m)+1}. ${m.name}`;$('m-h').innerHTML=m.line.join('<br>');$('m-i').textContent=`파도 높이 ${Math.round(m.A)}m · 난이도 ${'●'.repeat(m.diff)}${'○'.repeat(5-m.diff)} · 최고 ${fmt(SAVE.best[m.id+'.'+SAVE.mode]||0)}점`;
  $('m-m').innerHTML=MIS[m.id].map(([k,n],i)=>`<li class="${st[i]?'ok':''}"><b>${st[i]?'★':'☆'}</b>${MT[k](n)}</li>`).join('');$('dots').innerHTML=MAPS.map(x=>`<button type="button" data-m="${x.id}" class="${x.id===m.id?'on':''}" aria-label="${x.name}"></button>`).join('');
  document.querySelectorAll('#modes button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===SAVE.mode));$('go').textContent=own?'파도 타기':`${fmt(m.price)}링으로 열기`;$('go').classList.toggle('lock',!own);$('m-k').textContent=own?MODES[SAVE.mode][1]:`별 ${m.need}개를 모으면 공짜로 열려요 (지금 ${starN()}개)`}
let sw=false;async function pick(d){if(sw)return;sw=true;const i=typeof d==='number'?(MAPS.indexOf(M)+d+MAPS.length)%MAPS.length:MAPS.findIndex(x=>x.id===d);$('fade').classList.add('on');SND.fx('tick');await loadMap(MAPS[i].id);respawn();G.inv=1e9;menu();$('fade').classList.remove('on');sw=false}
function shop(){const card=(it,own,eq,kind,col,d)=>`<button type="button" class="it ${eq?'eq':''}" data-${kind}="${it.id}"><span class="sw" style="background:linear-gradient(110deg,${col.join(',')})"></span><b>${it.name}</b><small>${d||''}</small><i>${eq?'쓰는 중':own?'고르기':fmt(it.price)+'링'}</i></button>`;
  $('sh-r').textContent=fmt(SAVE.rings);$('sh-b').innerHTML=BOARDS.map(b=>card(b,SAVE.boards.includes(b.id),SAVE.board===b.id,'b',b.c.flatMap((c,i)=>[`${c} ${i*33}%`,`${c} ${i*33+33}%`]),b.desc)).join('');$('sh-o').innerHTML=OUTFITS.map(b=>card(b,SAVE.outs.includes(b.id),SAVE.out===b.id,'o',[b.top+' 60%',b.short+' 60%'],'')).join('');$('sh-s').innerHTML=`<button type="button" class="it" data-sh="1"><span class="sw" style="background:#5ec8f2"></span><b>시작 방어막</b><small>다음 판에 보호 1번 (가진 것 ${SAVE.shield}개)</small><i>80링</i></button>`}
$('shop').onclick=e=>{const b=e.target.closest('.it');if(!b)return;const buy=(list,own,cur,id)=>{const it=list.find(x=>x.id===id);if(!SAVE[own].includes(id)){if(SAVE.rings<it.price)return SND.fx('no'),toast(`링 과자가 ${fmt(it.price-SAVE.rings)}개 모자라요`);SAVE.rings-=it.price;SAVE[own].push(id);SND.fx('buy')}SAVE[cur]=id;SND.fx('tick')};
  if(b.dataset.b){buy(BOARDS,'boards','board',b.dataset.b);rider.setBoard(bd())}if(b.dataset.o){buy(OUTFITS,'outs','out',b.dataset.o);rider.setOutfit(OUTFITS.find(o=>o.id===SAVE.out))}if(b.dataset.sh){if(SAVE.rings<80)SND.fx('no'),toast('링 과자가 모자라요');else SAVE.rings-=80,SAVE.shield++,SND.fx('buy')}save();shop();menu()};
let tt;function toast(t){$('toast').textContent=t;$('toast').classList.add('on');clearTimeout(tt);tt=setTimeout(()=>$('toast').classList.remove('on'),1900)}
function setui(){document.querySelectorAll('[data-set]').forEach(b=>{const[k,v]=b.dataset.set.split(':');b.setAttribute('aria-pressed',String(SAVE[k])===v)})}
document.querySelectorAll('[data-set]').forEach(b=>b.onclick=()=>{const[k,v]=b.dataset.set.split(':');SAVE[k]=v==='true'?true:v==='false'?false:v;save();setui();SND.unlock();SND.setOn(SAVE.snd);SND.setMusic(SAVE.mus);if(k==='q'){const nq=v==='low'?0:v==='high'?2:(TOUCH?1:2);if(nq!==Q){Q=nq;scene.remove(water);water.geometry.dispose();water=makeWater(Q);scene.add(water);pr=9;size()}}});
const open=(id,on)=>{$(id).classList.toggle('on',on);if(on){if(id==='shop')shop();if(id==='sett')setui()}SND.fx('tick')};
document.addEventListener('click',e=>{const o=e.target.closest('[data-open]'),c=e.target.closest('[data-close]');if(o){SND.unlock();open(o.dataset.open,true)}if(c)open(c.dataset.close,false)});
$('prev').onclick=()=>pick(-1);$('next').onclick=()=>pick(1);$('dots').onclick=e=>{const m=e.target.dataset.m;if(m&&m!==M.id)pick(m)};
$('modes').onclick=e=>{const k=e.target.closest('button')?.dataset.k;if(k){SAVE.mode=k;save();SND.unlock();SND.fx('tick');menu()}};
$('go').onclick=()=>{SND.unlock();if(sw)return;if(SAVE.maps.includes(M.id))return startGame();if(SAVE.rings<M.price)return SND.fx('no'),toast(`링 과자가 ${fmt(M.price-SAVE.rings)}개 모자라요`);SAVE.rings-=M.price;SAVE.maps.push(M.id);save();SND.fx('buy');menu()};
$('again').onclick=()=>startGame();$('home').onclick=toMenu;$('quit').onclick=()=>{$('pause').classList.remove('on');SND.pause(false);paused=false;toMenu()};
let paused=false;function pauseG(p){if(G.state!=='play'&&p)return;paused=p;$('pause').classList.toggle('on',p);SND.pause(p)}$('pz').onclick=()=>pauseG(true);$('res').onclick=()=>pauseG(false);
$('camb').onclick=()=>{SAVE.cam=SAVE.cam==='fpv'?'chase':'fpv';save();camInit=true;toast(SAVE.cam==='fpv'?'1인칭 시점':'뒤따라가는 시점')};
document.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(G.state==='play')pauseG(true);else SND.pause(true)}else if(!paused)SND.pause(false)});
/* 메뉴 밀어서 넘기기 */
{let sx=null;$('menu').addEventListener('pointerdown',e=>{sx=e.clientX});$('menu').addEventListener('pointerup',e=>{if(sx!=null&&Math.abs(e.clientX-sx)>60&&!e.target.closest('.sheet'))pick(e.clientX<sx?1:-1);sx=null})}
/* ================= 조작 ================= */
const K={};addEventListener('keydown',e=>{if(e.repeat){if(/Arrow|Space/.test(e.code))e.preventDefault();return}K[e.code]=1;if(/Arrow|Space/.test(e.code))e.preventDefault();if(e.code==='Space')IN.bq=1;if(e.code==='KeyC')$('camb').click();if(e.code==='Escape'||e.code==='KeyP')pauseG(!paused);
  if(G.state==='menu'&&!document.querySelector('.sheet.on')){if(e.code==='ArrowLeft')pick(-1);if(e.code==='ArrowRight')pick(1);if(e.code==='Enter')$('go').click()}else if(G.state==='over'&&e.code==='Enter')startGame()});
addEventListener('keyup',e=>{K[e.code]=0});addEventListener('blur',()=>{for(const k in K)K[k]=0});
const J={id:null,x:0,y:0,dx:0,dy:0,b:null};const pad=$('pad');
pad.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&!TOUCH)return;SND.unlock();try{pad.setPointerCapture(e.pointerId)}catch(x){}if(e.clientX>innerWidth*.56){J.b=e.pointerId;IN.bq=1;$('act').classList.add('on')}else if(J.id==null){J.id=e.pointerId;J.x=e.clientX;J.y=e.clientY;J.dx=J.dy=0;const s=$('stick');s.style.left=J.x+'px';s.style.top=J.y+'px';s.classList.add('on')}});
pad.addEventListener('pointermove',e=>{if(e.pointerId!==J.id)return;const r=54;let x=(e.clientX-J.x)/r,y=(e.clientY-J.y)/r;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}J.dx=x;J.dy=y;$('knob').style.transform=`translate(${x*34}px,${y*34}px)`});
const up=e=>{if(e.pointerId===J.id){J.id=null;J.dx=J.dy=0;$('stick').classList.remove('on');$('knob').style.transform=''}if(e.pointerId===J.b){J.b=null;$('act').classList.remove('on')}};pad.addEventListener('pointerup',up);pad.addEventListener('pointercancel',up);
const dz=v=>Math.abs(v)<.16?0:Math.sign(v)*(Math.abs(v)-.16)/.84;
function input(){const z=window.__g.fixed;if(z){IN.x=z[0];IN.y=z[1];IN.b=!!z[2];IN.bp=false;return}const x=(K.ArrowRight||K.KeyD?1:0)-(K.ArrowLeft||K.KeyA?1:0),y=(K.ArrowUp||K.KeyW?1:0)-(K.ArrowDown||K.KeyS?1:0);IN.x=x||dz(J.dx);IN.y=y||dz(-J.dy);IN.b=!!(K.Space||J.b!=null);IN.bp=!!IN.bq;IN.bq=0}
/* ================= 반복 ================= */
let last=0,ft=16,ftN=-150,prCap=9;function loop(now){requestAnimationFrame(loop);const raw=now-last;last=now;let dt=clamp(raw/1000,.001,.05);if(paused||G.state==='load')return;
  ft+=(Math.min(raw,80)-ft)*.05;if(sw||raw>400){ftN=-90;ft=16}if(++ftN>90&&QP==null){ftN=0;if(ft>25&&pr>.75){prCap=pr-.1;pr=Math.max(.75,pr-.15);size()}else if(ft<18.5&&pr<Math.min(prMax,prCap)-.02){pr=Math.min(prMax,prCap,pr+.12);size()}}
  tickGame(dt)}
function tickGame(dt){if(G.state==='play')input();else ai();
  if(G.state==='over'){dt*=.45}const n=dt>.02?2:1;for(let i=0;i<n;i++){phys(dt/n);IN.bp=false}
  if(G.state==='play')spawn();ambient(dt);spray.step(dt);if(bigT>0){bigT-=dt;if(bigT<=0)$('big').classList.remove('on')}
  frameDraw(dt);if(G.state==='play'||G.state==='count')hud(dt);SND.A.int=G.state==='play'?clamp((G.t-G.t0)/90,0,1)*.6+(G.fever>0?.4:0):0;SND.ride(clamp(1.2-delta()/6,0,1),G.tubeT>0,Math.abs(P.om)*.5,P.v,G.state!=='play')}
async function boot(){const pg=p=>{$('lb').style.width=p*100+'%'};pg(.05);await wait();initTables();pg(.15);await wait();U.uDet.value=bakeDetail(R);pg(.25);await wait();water=makeWater(Q);dome=makeSkyDome();spray=new Spray(Q===2?1900:Q===1?1200:650);rider=new Rider();rider.setBoard(bd());rider.setOutfit(OUTFITS.find(o=>o.id===SAVE.out)||OUTFITS[0]);birdM=birds(9);rainM=rain(900);rainM.visible=false;rainM.renderOrder=6;scene.add(dome,water,spray.mesh,rider.g,birdM,rainM);pr=9;size();addEventListener('resize',size);
  SND.A.on=SAVE.snd;SND.A.music=SAVE.mus;await loadMap((location.search.match(/[?&]m=(\w+)/)||[])[1]||(SAVE.maps.includes(SAVE.map)?SAVE.map:'hawaii'),p=>pg(.3+.6*p));P.x=40;G.peel=8;toMenu();
  const d=new Date(),ds=`${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;if(SAVE.day!==ds){const y=new Date(d-864e5),ys=`${y.getFullYear()}-${y.getMonth()+1}-${y.getDate()}`;SAVE.streak=SAVE.day===ys?Math.min(7,SAVE.streak+1):1;SAVE.day=ds;const g=40+SAVE.streak*20;SAVE.rings+=g;save();menu();setTimeout(()=>toast(`출석 보상 ${SAVE.streak}일째! 링 과자 +${g}`),900)}
  pg(1);$('load').classList.add('off');requestAnimationFrame(t=>{last=t;loop(t)});
  if('serviceWorker' in navigator&&/github\.io$/.test(location.hostname))navigator.serviceWorker.register('sw.js').catch(()=>{})}
window.__g={fixed:null,setIn(x,y,b){this.fixed=[x,y,b]},pilot(dt){ai();this.fixed=[IN.x,IN.y,0];tickGame(dt)},G,P,IN,U,cam,MAPS,SAVE,tick:tickGame,loadMap,show,reset,startGame,finish,menu,pick,trick,delta,get M(){return M},R};
boot().catch(e=>{console.error(e);$('lt').textContent='이 기기에서는 3D 화면을 열 수 없어요 (WebGL2 필요)'});
