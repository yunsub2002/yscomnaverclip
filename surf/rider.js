// 주인공: 큰 머리 + 안경 + 파란 민소매 + 입에 문 링 과자 (만화풍 3D)
import * as THREE from './three.module.min.js';
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
export const BOARDS=[
 {id:'b0',name:'첫 보드',price:0,c:['#f6f0df','#e4572e','#1d6fa5'],spd:0,turn:0,air:0,desc:'모든 게 무난해요'},
 {id:'b1',name:'레몬 피쉬',price:250,c:['#ffd93b','#14304a','#ffffff'],spd:0,turn:.35,air:.05,desc:'방향 전환이 가벼워요'},
 {id:'b2',name:'번개 슬라이더',price:500,c:['#0f1c2e','#ffd93b','#29c7e8'],spd:.07,turn:.05,air:.05,desc:'속도가 빨라요'},
 {id:'b3',name:'하늘 점퍼',price:900,c:['#5ec8f2','#ffffff','#ff5c8a'],spd:.02,turn:.1,air:.35,desc:'더 높이 날아요'},
 {id:'b4',name:'호랑이 건',price:1500,c:['#ff8a1f','#1a1208','#fff1d6'],spd:.10,turn:.15,air:.15,desc:'큰 파도에 강해요'},
 {id:'b5',name:'오로라 프로',price:2600,c:['#1b1147','#39f0b4','#c86bff'],spd:.12,turn:.3,air:.35,desc:'전부 최고예요'}];
export const OUTFITS=[
 {id:'o0',name:'반짝이 블루',price:0,top:'#1f66d6',short:'#1b2230',shoe:'#e9f4ff'},
 {id:'o1',name:'딸기 레드',price:200,top:'#e23b4e',short:'#ffffff',shoe:'#ffd7dc'},
 {id:'o2',name:'라임 소다',price:400,top:'#7bd23b',short:'#23402a',shoe:'#fff7c2'},
 {id:'o3',name:'핫핑크 나이트',price:800,top:'#ff3fa4',short:'#2a0f3a',shoe:'#7df9ff'},
 {id:'o4',name:'황금 사장님',price:2000,top:'#f2b705',short:'#3a2203',shoe:'#fff3b0'}];
export class Rider{
  constructor(){
    const g=this.g=new THREE.Group();const std=(c,r=.7,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:r,...o});
    const M=this.M={skin:std('#eaa680',.62,{emissive:'#2a120a'}),top:std('#1f66d6',.38,{metalness:.25}),short:std('#1b2230',.85),shoe:std('#e9f4ff',.6),sole:std('#4aa3dd',.6),hair:std('#3a2618',.95),black:std('#15110f',.4),white:std('#fdfdfd',.35),lip:std('#c4685c',.6),ring:std('#ea8f2a',.75,{emissive:'#4a1f04'}),can:std('#f4c430',.4),canb:std('#1d4e9e',.4)};
    this.boardMat=std('#ffffff',.28);this.board=this.makeBoard();g.add(this.board);
    const body=this.body=new THREE.Group();g.add(body);
    const seg=(r1,r2,m)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(r2,r1,1,12),m);body.add(o);const a=new THREE.Mesh(new THREE.SphereGeometry(r1,12,10),m);body.add(a);const b=new THREE.Mesh(new THREE.SphereGeometry(r2,12,10),m);body.add(b);return{o,a,b}};
    this.legs=[0,1].map(()=>({th:seg(.165,.125,M.short),sh:seg(.105,.085,M.skin),ft:this.foot(body)}));
    this.arms=[0,1].map(()=>({up:seg(.092,.078,M.skin),fo:seg(.078,.062,M.skin),h:this.hand(body)}));
    /* 몸통 */
    const prof=[[0,-.30],[.20,-.29],[.27,-.18],[.285,-.02],[.26,.16],[.215,.28],[.10,.34],[0,.35]].map(p=>new THREE.Vector2(...p));
    this.torso=new THREE.Mesh(new THREE.LatheGeometry(prof,22),M.top);this.torso.scale.z=.86;body.add(this.torso);
    const hp=new THREE.Mesh(new THREE.SphereGeometry(.262,18,12),M.short);hp.scale.set(1,.72,.88);this.hip=hp;body.add(hp);
    /* 머리 */
    const H=this.head=new THREE.Group();body.add(H);const add=(geo,m,x,y,z,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(rx,ry,rz);H.add(o);return o};
    const S=new THREE.SphereGeometry(1,28,22);
    add(S,M.skin,0,.42,0,.40,.45,.39);add(S,M.skin,0,.22,.05,.355,.27,.335);                        // 얼굴 + 볼살
    add(S,M.skin,-.405,.38,-.01,.06,.105,.075);add(S,M.skin,.405,.38,-.01,.06,.105,.075);
    const cap=new THREE.SphereGeometry(1,28,14,0,Math.PI*2,0,Math.PI*.40);add(cap,M.hair,0,.445,-.035,.418,.462,.41,-.30);   // 짧은 머리
    for(const s of[-1,1]){add(S,M.hair,s*.375,.50,-.09,.05,.13,.17);add(S,M.white,s*.145,.405,.335,.078,.046,.045);add(S,M.black,s*.140,.402,.372,.033,.036,.02);
      add(new THREE.BoxGeometry(.17,.03,.04),M.hair,s*.150,.535,.352,1,1,1,-.15,s*.22,s*-.06);
      const f=new THREE.Shape();const w=.128,h=.088,r=.045;f.moveTo(-w+r,-h);f.lineTo(w-r,-h);f.quadraticCurveTo(w,-h,w,-h+r);f.lineTo(w,h-r);f.quadraticCurveTo(w,h,w-r,h);f.lineTo(-w+r,h);f.quadraticCurveTo(-w,h,-w,h-r);f.lineTo(-w,-h+r);f.quadraticCurveTo(-w,-h,-w+r,-h);
      const pts=f.getPoints(6).map(p=>V(p.x,p.y,0));pts.pop();add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts,true,'catmullrom',.2),44,.0135,6,true),M.black,s*.155,.405,.415,1,1,1,0,s*.20);
      const lens=add(new THREE.ShapeGeometry(f),new THREE.MeshStandardMaterial({color:'#cfe8ff',transparent:true,opacity:.16,roughness:.05,metalness:.3}),s*.155,.405,.414,1,1,1,0,s*.20);lens.renderOrder=3;
      add(new THREE.BoxGeometry(.012,.02,.40),M.black,s*.345,.425,.205,1,1,1,0,-s*.30)}
    add(new THREE.CylinderGeometry(.012,.012,.06,6),M.black,0,.425,.432,1,1,1,0,0,Math.PI/2);
    add(S,M.skin,0,.318,.400,.062,.052,.062);add(S,M.skin,-.045,.30,.372,.035,.03,.035);add(S,M.skin,.045,.30,.372,.035,.03,.035);
    add(S,M.black,0,.150,.350,.075,.062,.03);                                                           // 벌린 입
    this.snack=add(new THREE.TorusGeometry(.098,.044,10,22),M.ring,0,.148,.415,1,1,1);
    const rg=add(new THREE.TorusGeometry(.10,.018,6,20),M.lip,0,.150,.362,.86,.72,1);
    this.setOutfit(OUTFITS[0]);this.setBoard(BOARDS[0]);
    this.t=0;this.pose={c:.35,lean:0,tuck:0,air:0,grab:0,wipe:0,look:0,arm:0};
  }
  foot(p){const f=new THREE.Group();const a=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),this.M.shoe);a.scale.set(.10,.085,.185);a.position.set(0,.06,.05);const s=new THREE.Mesh(new THREE.SphereGeometry(1,14,8),this.M.sole);s.scale.set(.106,.035,.19);s.position.set(0,.015,.05);f.add(a,s);p.add(f);return f}
  hand(p){const h=new THREE.Mesh(new THREE.SphereGeometry(.088,12,10),this.M.skin);p.add(h);return h}
  makeBoard(){const L=2.05,W=.52,n=26,m=8,p=[],uv=[],ix=[];const half=t=>W/2*Math.pow(Math.max(0,1-Math.pow(Math.abs(t*2-1-.04),2.5+(t<.5?1.2:0))),.62);
    for(const side of[1,-1]){const b=p.length/3;for(let i=0;i<=n;i++){const t=i/n,x=(t-.5)*L,w=half(t),rk=.20*Math.pow(Math.max(0,t-.45)/.55,2.6)+.05*Math.pow(Math.max(0,.3-t)/.3,2);for(let j=0;j<=m;j++){const s=j/m*2-1,e=Math.sqrt(Math.max(0,1-s*s));p.push(x,rk+(side>0?.028+.030*e:.028-.026*e),s*w);uv.push(t,s*.5+.5)}}
      for(let i=0;i<n;i++)for(let j=0;j<m;j++){const a=b+i*(m+1)+j;side>0?ix.push(a,a+1,a+m+1,a+1,a+m+2,a+m+1):ix.push(a,a+m+1,a+1,a+1,a+m+1,a+m+2)}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();const o=new THREE.Group();o.add(new THREE.Mesh(g,this.boardMat));
    const fin=new THREE.Shape();fin.moveTo(0,0);fin.lineTo(.16,0);fin.quadraticCurveTo(.05,-.08,.0,-.17);fin.quadraticCurveTo(-.03,-.06,0,0);for(const z of[-.13,0,.13]){const f=new THREE.Mesh(new THREE.ShapeGeometry(fin),new THREE.MeshStandardMaterial({color:'#222',side:2}));f.position.set(-.86,.02,z);o.add(f)}return o}
  setBoard(b){const c=document.createElement('canvas');c.width=256;c.height=64;const x=c.getContext('2d');const[a,d,e]=b.c;x.fillStyle=a;x.fillRect(0,0,256,64);
    if(b.id==='b4'){x.fillStyle=d;for(let i=0;i<11;i++){x.beginPath();x.moveTo(i*24,0);x.lineTo(i*24+13,0);x.lineTo(i*24+2,30);x.fill();x.beginPath();x.moveTo(i*24+12,64);x.lineTo(i*24+25,64);x.lineTo(i*24+13,36);x.fill()}}
    else if(b.id==='b2'){x.fillStyle=d;x.beginPath();x.moveTo(40,20);x.lineTo(150,8);x.lineTo(135,30);x.lineTo(235,24);x.lineTo(110,56);x.lineTo(126,36);x.fill();x.fillStyle=e;x.fillRect(0,0,24,64)}
    else if(b.id==='b5'){const g=x.createLinearGradient(0,0,256,64);g.addColorStop(0,e);g.addColorStop(.5,a);g.addColorStop(1,d);x.fillStyle=g;x.fillRect(0,0,256,64);x.fillStyle=d;for(let i=0;i<256;i+=3)x.fillRect(i,32+Math.sin(i*.06)*13,3,3)}
    else{x.fillStyle=d;x.fillRect(178,0,24,64);x.fillStyle=e;x.fillRect(206,0,10,64);x.fillStyle=e;x.fillRect(0,29,256,5);x.fillStyle=d;x.beginPath();x.arc(92,32,15,0,7);x.fill()}
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;if(this.boardMat.map)this.boardMat.map.dispose();this.boardMat.map=t;this.boardMat.needsUpdate=true}
  setOutfit(o){this.M.top.color.set(o.top);this.M.short.color.set(o.short);this.M.shoe.color.set(o.shoe);
    const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,128,128);for(let i=0;i<420;i++){x.fillStyle=`rgba(${Math.random()<.5?'255,255,255':'120,150,210'},${.25+Math.random()*.6})`;x.fillRect(Math.random()*128,Math.random()*128,2,2)}const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=1000;t.repeat.set(3,2);t.colorSpace=THREE.SRGBColorSpace;this.M.top.map=t;this.M.top.emissive.set(o.top).multiplyScalar(.10);this.M.top.needsUpdate=true}
  lim(s,a,b){const d=b.clone().sub(a),l=d.length();s.o.position.copy(a).addScaledVector(d,.5);s.o.scale.y=l;s.o.quaternion.setFromUnitVectors(V(0,1,0),d.multiplyScalar(1/Math.max(l,1e-4)));s.a.position.copy(a);s.b.position.copy(b)}
  ik(a,b,l1,l2,pole){const d=b.clone().sub(a);let L=d.length();const m=(l1+l2)*.995;if(L>m){d.multiplyScalar(m/L);L=m;b.copy(a).add(d)}const u=d.clone().multiplyScalar(1/L);const x=(l1*l1-l2*l2+L*L)/(2*L),h=Math.sqrt(Math.max(0,l1*l1-x*x));const p=pole.clone().addScaledVector(u,-pole.dot(u)).normalize();return a.clone().addScaledVector(u,x).addScaledVector(p,h)}
  /* 로컬 축: +x 앞, +y 위, +z 파도 아래쪽(카메라 쪽) */
  update(dt){this.t+=dt;const P=this.pose,t=this.t;const c=P.c+.03*Math.sin(t*6),ln=P.lean;
    const hipY=.80-.36*c-P.air*.04,hz=-.02-ln*.10;const hip=V(-.06,hipY,hz-.10*c),chest=V(.03+.13*c,hipY+.44-.05*c,hz+.06+.10*c-ln*.10);
    const feet=[V(-.40,.075,.0),V(.40,.085,.0)];
    if(P.wipe){feet[0].set(-.35+Math.sin(t*13)*.2,.2,.25);feet[1].set(.35,.25+Math.cos(t*11)*.2,-.2)}
    this.hip.position.copy(hip);const up=chest.clone().sub(hip).normalize();this.torso.position.copy(hip).lerp(chest,.52);this.torso.quaternion.setFromUnitVectors(V(0,1,0),up);
    for(let i=0;i<2;i++){const s=i?1:-1,h=hip.clone().add(V(s*.14,-.03,0));const k=this.ik(h,feet[i].clone().add(V(0,.10,0)),.40,.40,V(s*.75,.1,1));this.lim(this.legs[i].th,h,k);this.lim(this.legs[i].sh,k,feet[i].clone().add(V(0,.10,-.02)));this.legs[i].ft.position.copy(feet[i]);this.legs[i].ft.rotation.y=s*.25}
    const w=Math.sin(t*3.1)*.05;const sh=[chest.clone().add(V(-.25,.10,0)),chest.clone().add(V(.25,.10,0))];
    let hb=V(-.80,chest.y+.10+w-ln*.18+.12*P.arm,.20+ln*.25),hf=V(.82,chest.y+.02-w+ln*.14,.30-ln*.20);
    if(P.tuck>0){hf.lerp(V(.72,chest.y-.02,.38),P.tuck);hb.lerp(V(-.52,chest.y+.16,-.55),P.tuck)}          // 튜브 안: 뒷손으로 벽 만지기
    if(P.air>0){hf.lerp(V(.78,chest.y+.38,.25),P.air);hb.lerp(V(-.82,chest.y+.42,.20),P.air)}
    if(P.grab>0){hb.lerp(V(-.10,.12,.24),P.grab)}
    if(P.wipe){hb.set(-.6+Math.sin(t*15)*.2,chest.y+.4,.3);hf.set(.6,chest.y+.4+Math.sin(t*17)*.2,-.2)}
    [hb,hf].forEach((h,i)=>{const e=this.ik(sh[i],h,.33,.33,V(i?.2:-.2,-1,-.25));this.lim(this.arms[i].up,sh[i],e);this.lim(this.arms[i].fo,e,h);this.arms[i].h.position.copy(h)});
    this.head.position.copy(chest).add(V(.02,.17,.03));this.head.rotation.set(.10*c-ln*.12,.12+P.look,ln*.10-.04);this.head.scale.setScalar(1.06);this.snack.rotation.z=t*1.2;this.snack.position.z=.415+Math.max(0,Math.sin(t*9))*.012}
}
export function snackCan(M){const g=new THREE.Group();const a=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,.20,16),M.can);const b=new THREE.Mesh(new THREE.CylinderGeometry(.0715,.0715,.08,16),M.canb);g.add(a,b);return g}
