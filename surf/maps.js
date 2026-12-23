// 맵 6개: 하늘색·물색·파도 크기·배경 지형
import * as THREE from './three.module.min.js';
import {U,terrainMat,SKYFN} from './engine.js';
const rnd=s=>()=>{s=(s*16807)%2147483647;return s/2147483647};
export const MAPS=[
 {id:'hawaii',name:'하와이 노스쇼어',line:['초록 절벽 아래','집채만 한 아침 파도'],diff:1,need:0,price:0,A:7.6,V:11.2,C:7.5,rough:1,haze:1500,
  sun:[.80,.30,-.62],zen:[.075,.23,.60],hor:[.40,.57,.76],sunC:[3.1,2.45,1.7],glowS:[1.35,.88,.45],cloudB:[1.5,1.35,1.18],cloudS:[.42,.50,.64],cov:.50,seed:3,
  amb:[.62,.78,.92],deep:[.003,.040,.062],mid:[.010,.155,.195],glo:[.05,.46,.40],exp:1.0,obst:'buoy',root:0},
 {id:'jeju',name:'제주 노을 바다',line:['해 지는 성벽 바위','주황빛 튜브 속으로'],diff:2,need:1,price:300,A:7.2,V:11.8,C:7.5,rough:.9,haze:1500,
  sun:[.55,.115,-.83],zen:[.16,.17,.42],hor:[1.05,.50,.28],sunC:[3.6,1.55,.62],glowS:[2.2,.85,.28],cloudB:[1.75,.78,.42],cloudS:[.34,.22,.36],cov:.46,seed:11,
  amb:[.62,.46,.52],deep:[.010,.028,.055],mid:[.030,.110,.150],glo:[.06,.34,.40],exp:1.02,obst:'buoy',root:-2},
 {id:'bali',name:'발리 산호초',line:['속이 다 비치는','에메랄드 스피드 존'],diff:3,need:3,price:600,A:6.2,V:13.2,C:7,rough:.85,haze:1700,
  sun:[.42,.80,-.42],zen:[.06,.25,.70],hor:[.52,.76,.94],sunC:[2.7,2.55,2.3],glowS:[.5,.45,.35],cloudB:[1.35,1.35,1.35],cloudS:[.55,.64,.76],cov:.42,seed:23,
  amb:[.74,.92,1.02],deep:[.004,.115,.150],mid:[.030,.350,.370],glo:[.10,.62,.50],exp:.98,obst:'log',root:3},
 {id:'nazare',name:'나자레 폭풍',line:['20미터 괴물 파도','등대가 지켜보는 폭풍'],diff:5,need:6,price:1200,A:15,V:14.6,C:10,rough:1.55,haze:620,
  sun:[.62,.42,-.62],zen:[.13,.155,.185],hor:[.34,.38,.40],sunC:[.85,.86,.86],glowS:[.30,.30,.28],cloudB:[.52,.54,.57],cloudS:[.17,.19,.22],cov:.86,seed:41,disc:0,cirrus:1,
  amb:[.42,.48,.52],deep:[.012,.036,.040],mid:[.036,.105,.105],glo:[.10,.26,.22],exp:1.12,obst:'buoy',rain:1,root:-5},
 {id:'arctic',name:'북극 오로라',line:['빙산 사이를 가르는','오로라 나이트 서핑'],diff:4,need:9,price:1800,A:8.2,V:13,C:7.5,rough:.9,haze:1500,
  sun:[.60,.34,-.70],zen:[.010,.020,.060],hor:[.045,.115,.170],sunC:[.62,.78,1.05],glowS:[.06,.09,.14],cloudB:[.14,.20,.28],cloudS:[.02,.035,.06],cov:.30,seed:57,disc:14,star:2.2,aur:.85,cirrus:.1,
  amb:[.20,.40,.44],deep:[.004,.030,.050],mid:[.012,.120,.150],glo:[.10,.62,.52],exp:1.25,obst:'ice',root:-3},
 {id:'neon',name:'네온 시티 나이트',line:['도시 불빛이 쏟아지는','형광 파도 아케이드'],diff:5,need:12,price:2500,A:7.8,V:14,C:8,rough:.8,haze:1500,
  sun:[.50,.40,-.76],zen:[.018,.014,.062],hor:[.115,.045,.165],sunC:[.80,.72,1.05],glowS:[.12,.07,.18],cloudB:[.32,.15,.42],cloudS:[.05,.03,.11],cov:.38,seed:71,disc:20,star:.7,cirrus:.3,
  amb:[.24,.22,.46],deep:[.006,.014,.050],mid:[.020,.070,.170],glo:[.08,.62,.95],neon:[.015,.42,.62],exp:1.25,obst:'neon',root:0},
];
/* 산: 물가 쪽으로 세로 골이 팬 능선 */
function hash(x,y,s){const n=Math.sin(x*127.1+y*311.7+s*74.7)*43758.5453;return n-Math.floor(n)}
function vn(x,y,s){const i=Math.floor(x),j=Math.floor(y);let f=x-i,g=y-j;f=f*f*(3-2*f);g=g*g*(3-2*g);const a=hash(i,j,s),b=hash(i+1,j,s),c=hash(i,j+1,s),d=hash(i+1,j+1,s);return a+(b-a)*f+(c-a)*g+(a-b-c+d)*f*g}
const fbm=(x,y,s,o=5)=>{let v=0,a=.5;for(let i=0;i<o;i++){v+=a*vn(x,y,s+i);x*=2.03;y*=2.03;a*=.5}return v};
const ridge=(x,y,s,o=4)=>{let v=0,a=.55;for(let i=0;i<o;i++){v+=a*(1-Math.abs(vn(x,y,s+i)*2-1));x*=2.1;y*=2.1;a*=.48}return v};
function gridGeo(nx,ny,fn){const p=new Float32Array((nx+1)*(ny+1)*3);let k=0;for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){const v=fn(i/nx,j/ny);p[k++]=v[0];p[k++]=v[1];p[k++]=v[2]}
  const ix=[];for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i;ix.push(a,a+nx+1,a+1,a+1,a+nx+1,a+nx+2)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();return g}
/* az: 방위각(라디안, 0=+x, -π/2=바다쪽 정면) */
function range(o){const{a0,a1,r0,depth,H,seed,flute=9,env}=o;
  return gridGeo(o.nx||260,o.ny||54,(u,v)=>{const az=a0+(a1-a0)*u;const shore=r0*(1+.16*(fbm(u*7,3,seed)-.5)+.05*(fbm(u*40,8,seed)-.5));const r=shore+depth*v;
    const e=env?env(u):Math.pow(Math.sin(Math.PI*u),.6);const s=u*(a1-a0)*r0/300;const pk=.55+.75*fbm(s*.9,1.5,seed+9);
    const rise=1-Math.exp(-v*4.6);const fl=ridge(s*flute*.28+fbm(s*2,v*3,seed)*.5,v*1.1,seed+3);
    const y=H*e*pk*rise*(.42+.78*fl*(1-.35*v))*(1-Math.pow(v,3)*.5)-4;return[Math.cos(az)*r,y,Math.sin(az)*r]})}
function cone(o){const{R,H,seed,rim=0,pow=1.3,n=.35,sx=1}=o;return gridGeo(96,40,(u,v)=>{const a=u*Math.PI*2,q=v;const rr=R*q*(1+.22*(fbm(Math.cos(a)*2+5,Math.sin(a)*2+5,seed)-.5));
    let h=Math.pow(1-q,pow);if(rim){const b=.42;h=q<b?1-.55*(1-Math.pow(q/b,3)):Math.pow(1-(q-b)/(1-b),.62);h*=1+.22*(ridge(a*3.2,q,seed)-.5)*(q>.2?1:0)}
    const f=ridge(Math.cos(a)*3+9,Math.sin(a)*3+q*2+9,seed+2);const y=H*h*(1-n+2*n*f*.8);return[Math.cos(a)*rr*sx,q>.985?-6:y-2,Math.sin(a)*rr]})}
function place(g,mat,az,r,y=0,rot=0,s=1){const m=new THREE.Mesh(g,mat);m.position.set(Math.cos(az)*r,y,Math.sin(az)*r);m.rotation.y=rot;m.scale.setScalar(s);m.frustumCulled=false;return m}
function lit(col,em=0){return new THREE.MeshStandardMaterial({color:col,roughness:.8,emissive:em,fog:false})}
function lighthouse(h=24){const g=new THREE.Group();const w=lit(0xf2efe6),r=lit(0xc0392b);const cyl=(a,b,hh,y,m)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(a,b,hh,16),m);o.position.y=y;g.add(o)};
  cyl(h*.10,h*.14,h*.36,h*.18,w);cyl(h*.088,h*.10,h*.14,h*.43,r);cyl(h*.075,h*.088,h*.24,h*.62,w);cyl(h*.11,h*.11,h*.03,h*.755,r);cyl(h*.06,h*.06,h*.11,h*.82,new THREE.MeshBasicMaterial({color:new THREE.Color(5,3.6,1.6)}));
  const top=new THREE.Mesh(new THREE.ConeGeometry(h*.085,h*.10,16),r);top.position.y=h*.925;g.add(top);const hs=new THREE.Mesh(new THREE.BoxGeometry(h*.6,h*.2,h*.35),w);hs.position.set(h*.4,h*.1,0);g.add(hs);const rf=new THREE.Mesh(new THREE.ConeGeometry(h*.42,h*.14,4),r);rf.rotation.y=Math.PI/4;rf.scale.z=.7;rf.position.set(h*.4,h*.27,0);g.add(rf);return g}
function palms(n,R,y,seed){const g=new THREE.Group(),r=rnd(seed);const tm=lit(0x6b4a2f),lm=new THREE.MeshStandardMaterial({color:0x2f7d32,side:THREE.DoubleSide,roughness:.8});
  const leaf=new THREE.BufferGeometry();{const p=[],ix=[];for(let i=0;i<=5;i++){const t=i/5,w=.62*Math.sin(Math.PI*(t*.86+.1));const yy=1.1*t-2.6*t*t,xx=4.6*t;p.push(xx,yy,-w,xx,yy+.12,0,xx,yy,w)}for(let i=0;i<5;i++){const a=i*3;ix.push(a,a+3,a+1,a+1,a+3,a+4,a+1,a+4,a+2,a+2,a+4,a+5)}leaf.setAttribute('position',new THREE.Float32BufferAttribute(p,3));leaf.setIndex(ix);leaf.computeVertexNormals()}
  const L=new THREE.InstancedMesh(leaf,lm,n*9),T=new THREE.InstancedMesh(new THREE.CylinderGeometry(.16,.28,1,6),tm,n);const m=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler();
  for(let i=0;i<n;i++){const a=r()*6.28,d=Math.sqrt(r())*R,h=8+r()*7,s=1.1+r()*.6,x=Math.cos(a)*d,z=Math.sin(a)*d;const tl=(r()-.5)*.3;q.setFromEuler(e.set(tl,0,-tl));m.compose(new THREE.Vector3(x,y+h/2-1,z),q,new THREE.Vector3(1,h+1,1));T.setMatrixAt(i,m);
    for(let j=0;j<9;j++){q.setFromEuler(e.set(0,j/9*6.28+r(),(r()-.5)*.4));m.compose(new THREE.Vector3(x+Math.sin(tl)*h*.5,y+h-.6,z+Math.sin(tl)*h*.5),q,new THREE.Vector3(s,s,s));L.setMatrixAt(i*9+j,m)}}
  L.frustumCulled=T.frustumCulled=false;g.add(L,T);return g}
function city(seed){const r=rnd(seed);const g=new THREE.Group();const box=new THREE.BoxGeometry(1,1,1).translate(0,.5,0);const N=300;
  const mat=new THREE.ShaderMaterial({uniforms:U,vertexShader:`attribute vec3 hue;varying vec3 vO;varying vec3 vN;varying vec3 vP;varying vec3 vH;varying vec3 vS;void main(){vS=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vO=position*vS;vN=normal;vH=hue;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
   fragmentShader:`precision highp float;varying vec3 vO;varying vec3 vN;varying vec3 vP;varying vec3 vH;varying vec3 vS;uniform float uTime;${SKYFN}
   float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   void main(){vec2 u=abs(vN.x)>.5?vO.zy:vO.xy;vec2 c=vec2(5.5,7.);vec2 i=floor(u/c),f=fract(u/c);float on=step(.66,h(i+vH.xy*91.));float d=length(vP-cameraPosition);
     float w=step(.2,f.x)*step(f.x,.8)*step(.25,f.y)*step(f.y,.78);w=mix(w,.33,smoothstep(500.,1600.,d));vec3 col=vec3(.012,.012,.03)+on*w*mix(vec3(1.5,1.0,.5),vH*1.8,step(.62,h(i+3.)))*step(abs(vN.y),.5);
     float edge=step(vS.y-4.,vO.y)*step(.6,h(vS.xy))+step(abs(abs(abs(vN.x)>.5?vO.z:vO.x)-.5*(abs(vN.x)>.5?vS.z:vS.x)),1.3)*step(.80,h(vS.yx));col+=vH*edge*2.6*step(abs(vN.y),.5);
     vec3 hz=hazeC(normalize(vP-cameraPosition));col=mix(col,hz,1.-exp(-d/3800.));gl_FragColor=vec4(col,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`});
  const I=new THREE.InstancedMesh(box,mat,N),hue=new Float32Array(N*3),m=new THREE.Matrix4();const H=[[.1,.9,1.2],[1.3,.2,.9],[.6,.3,1.4],[1.3,.7,.15],[.2,1.1,.6]];
  for(let i=0;i<N;i++){const az=-2.75+r()*3.05,rad=850+r()*750;const near=1-(rad-850)/750;const c=Math.exp(-Math.pow((az+1.15)/.55,2))+.55*Math.exp(-Math.pow((az+2.2)/.3,2));const hh=(35+r()*70+Math.pow(r(),2.2)*330*c)*(1-near*.25);const w=22+r()*34;
    m.compose(new THREE.Vector3(Math.cos(az)*rad,-2,Math.sin(az)*rad),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),-az+(r()-.5)*.3),new THREE.Vector3(w,hh,w*(.7+r()*.6)));I.setMatrixAt(i,m);const k=H[Math.floor(r()*5)];hue.set(k,i*3)}
  I.geometry.setAttribute('hue',new THREE.InstancedBufferAttribute(hue,3));I.frustumCulled=false;g.add(I);
  /* 관람차 */
  const wh=new THREE.Group();const ring=(R,c)=>new THREE.Mesh(new THREE.TorusGeometry(R,1.1,6,60),new THREE.MeshBasicMaterial({color:new THREE.Color(...c)}));wh.add(ring(62,[.2,2.2,3]),ring(54,[3,.3,1.8]));for(let i=0;i<10;i++){const b=new THREE.Mesh(new THREE.BoxGeometry(1,120,1),new THREE.MeshBasicMaterial({color:new THREE.Color(.5,.6,1.6)}));b.rotation.z=i*Math.PI/10;wh.add(b)}
  wh.position.set(Math.cos(-.42)*760,70,Math.sin(-.42)*760);wh.lookAt(0,70,0);wh.userData.spin=1;g.add(wh);return g}
export function buildScenery(m){
  const g=new THREE.Group();
  if(m.id==='hawaii'){const mt=terrainMat({rock:[.105,.085,.055],veg:[.070,.135,.030],top:[.085,.150,.045],slope:.42,haze:4300,ds:150});
    g.add(new THREE.Mesh(range({a0:-2.95,a1:-.86,r0:780,depth:900,H:700,seed:5,flute:13,env:u=>Math.pow(1-u,.62)*Math.pow(Math.min(1,u*3.4),.8)}),mt));
    g.add(new THREE.Mesh(range({a0:-1.5,a1:-.42,r0:1900,depth:900,H:470,seed:9,flute:9}),mt));g.add(place(cone({R:210,H:105,seed:4,pow:1.1}),mt,-.16,1900))}
  if(m.id==='jeju'){const mt=terrainMat({rock:[.085,.060,.050],veg:[.075,.080,.030],slope:.62,haze:7500,ds:110});
    g.add(place(cone({R:300,H:170,seed:7,rim:1}),mt,-1.28,1000));g.add(new THREE.Mesh(range({a0:-2.5,a1:-1.35,r0:1030,depth:500,H:95,seed:3,flute:5}),mt));
    g.add(place(cone({R:900,H:420,seed:15,pow:1.15,n:.12}),mt,-.72,3300));g.add(place(cone({R:60,H:26,seed:2,pow:.8}),mt,-.38,520));const l=lighthouse(30);l.position.set(Math.cos(-.38)*520,20,Math.sin(-.38)*520);l.rotation.y=.5;g.add(l)}
  if(m.id==='bali'){const mt=terrainMat({rock:[.34,.29,.21],veg:[.060,.150,.035],slope:.50,haze:4200,ds:70});const r=rnd(77);
    for(let i=0;i<9;i++){const az=-2.7+i*.31+r()*.12,rad=560+r()*760,s=.6+r()*.9;g.add(place(cone({R:70+r()*50,H:60+r()*110,seed:20+i,pow:.42,n:.28}),mt,az,rad,0,r()*6,s))}
    const sand=terrainMat({rock:[.62,.52,.36],veg:[.62,.52,.36],haze:4200});for(const [az,rad,n] of [[-1.72,360,16],[-.52,420,14]]){const c=place(cone({R:46,H:4.5,seed:3,pow:.7,n:.1,sx:1.7}),sand,az,rad);g.add(c);const p=palms(n,26,2,n);p.position.copy(c.position);p.scale.x=1.4;g.add(p)}}
  if(m.id==='nazare'){const mt=terrainMat({rock:[.120,.088,.062],veg:[.060,.066,.035],slope:.80,haze:1250,ds:60});
    g.add(new THREE.Mesh(gridGeo(170,40,(u,v)=>{const x=-420+u*600,k=Math.pow(1-Math.max(0,(u-.62)/.38),.6);const h=(128*k*(.8+.4*fbm(u*9,2,4)))*(1-Math.exp(-v*16))+ridge(u*26,v*5,3)*16*k*(v>.02?1:0);return[x,h-3,-430-v*190+36*fbm(u*12,1,8)+(1-k)*-40]}),mt));
    const l=lighthouse(52);l.position.set(40,118,-480);g.add(l)}
  if(m.id==='arctic'){const mt=terrainMat({rock:[.26,.46,.62],veg:[.66,.80,.90],slope:.45,haze:3600,ds:60});const r=rnd(91);
    for(let i=0;i<15;i++){const az=-2.85+i*.2+r()*.1,rad=380+r()*1200;g.add(place(cone({R:50+r()*80,H:45+r()*120,seed:40+i,pow:.55+r()*.7,n:.42}),mt,az,rad,0,r()*6,.6+r()*.8))}
    g.add(new THREE.Mesh(range({a0:-3,a1:-.2,r0:2300,depth:800,H:520,seed:12,flute:4}),mt))}
  if(m.id==='neon')g.add(city(33));
  g.traverse(o=>{o.frustumCulled=false});return g}
/* 갈매기 */
export function birds(n){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([0,0,.16,0,0,-.16,.9,.0,-.05,0,0,.16,-.9,0,-.05,0,0,-.16],3));g.setAttribute('w',new THREE.Float32BufferAttribute([0,0,1,0,1,0],1));
  const o=new Float32Array(n*4);for(let i=0;i<n;i++)o.set([Math.random()*6.28,18+Math.random()*40,9+Math.random()*18,Math.random()*6],i*4);const ig=new THREE.InstancedBufferGeometry();ig.index=null;ig.attributes=g.attributes;ig.instanceCount=n;ig.setAttribute('o',new THREE.InstancedBufferAttribute(o,4));
  const m=new THREE.Mesh(ig,new THREE.ShaderMaterial({uniforms:U,side:THREE.DoubleSide,vertexShader:`attribute float w;attribute vec4 o;uniform float uTime;void main(){float a=o.x+uTime*.16*(1.+fract(o.w));vec3 c=vec3(cos(a)*o.y+18.,o.z,sin(a)*o.y-36.);vec3 p=position*1.25;p.y+=w*(.32+.42*sin(uTime*(5.+o.w)+o.w*3.));float r=-a;vec3 q=vec3(p.x*cos(r)+p.z*sin(r),p.y,-p.x*sin(r)+p.z*cos(r));gl_Position=projectionMatrix*viewMatrix*(modelMatrix*vec4(c+q,1.));}`,
    fragmentShader:`uniform vec3 uAmb,uSunC;void main(){gl_FragColor=vec4(uAmb*.55+uSunC*.12,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`}));m.frustumCulled=false;return m}
export function rain(n){const p=new Float32Array(n*6);for(let i=0;i<n;i++){const x=Math.random(),y=Math.random(),z=Math.random();p.set([x,y,z,x,y,z+2],i*6)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));const m=new THREE.LineSegments(g,new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,vertexShader:`uniform float uTime;varying float a;void main(){float e=step(1.5,position.z);vec3 q=vec3(position.xy,position.z-e*2.);q.y=fract(q.y-uTime*1.5);q.x=fract(q.x+uTime*.35);vec3 w=(q-.5)*vec3(44.,24.,44.)+cameraPosition;w+=e*vec3(-.28,.95,0.)*.85;a=.30*(1.-e*.8);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,fragmentShader:'varying float a;void main(){gl_FragColor=vec4(.8,.87,.92,a);}'}));m.frustumCulled=false;return m}
