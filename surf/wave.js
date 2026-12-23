// 파도 단면 테이블: 가로축 δ=(x-말리는 지점)/높이, 세로축 q=바다쪽→꼭대기→립→천장→벽→면→골→앞바다
export const NQ=210, ND=320, D0=-14, D1=26;
const R_BACK=56, R_TOP=84, R_CEIL=112, R_FACE=170;       // 각 구간의 마지막 줄
export const ROW_LO=176, ROW_HI=100;                      // 서퍼가 다니는 구간 (골 → 꼭대기)
const TAU=Math.PI/180;
export const ss=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
const lerp=(a,b,t)=>a+(b-a)*t;
export const T1=new Float32Array(NQ*ND*4), T2=new Float32Array(NQ*ND*4);
const Z=new Float32Array(NQ*ND), Y=new Float32Array(NQ*ND);

function thetaTip(d){                                     // 립 끝의 각도: 118°(말리기 전) → -62°(떨어져 닿음)
  const t=1-Math.min(1,Math.max(0,(d-.55)/(3.7-.55)));return 118-180*Math.pow(t,1.55);
}
function tubePt(r,d,out){
  const wide=lerp(.60,.70,ss(3.6,.8,d)), cy=.405,b=.505,cz=wide*.98;
  const tip=thetaTip(d)*TAU, st=128*TAU;
  const inner=th=>{const a=th<Math.PI/2?wide*lerp(1,1.32,ss(90,0,th/TAU)):wide;return[cz+a*Math.cos(th),cy+b*Math.sin(th)]};
  if(r<=R_TOP&&r>R_BACK){                                  // 립 바깥면
    const s=(r-R_BACK)/(R_TOP-R_BACK), th=lerp(st,tip,s);const p=inner(th);
    const len=Math.min(1,(st-tip)/(90*TAU));const thick=.012+(.115*Math.pow(1-s,.8))*(.45+.55*len);
    const nx=Math.cos(th),ny=Math.sin(th);out[0]=p[0]+nx*thick;out[1]=p[1]+ny*thick;return}
  if(r<=R_BACK){                                           // 바다쪽 등
    const p=inner(st);const len=Math.min(1,(st-tip)/(90*TAU));const thick=.012+.115*(.45+.55*len);
    const z0=p[0]+Math.cos(st)*thick,y0=p[1]+Math.sin(st)*thick;const u=1-r/R_BACK;
    const zz=Math.pow(u,1)*.9*u+Math.pow(u,6)*30+Math.pow(u,14)*230+u*2.2;
    out[0]=z0-zz;out[1]=y0*Math.exp(-Math.pow(zz/2.7,1.55))+.05*Math.sin(Math.min(1,zz/1.0)*Math.PI);return}
  if(r<=R_CEIL){const s=(r-R_TOP)/(R_CEIL-R_TOP);const p=inner(lerp(tip,150*TAU,s));out[0]=p[0];out[1]=p[1];return}
  if(r<=R_FACE){const s=(r-R_CEIL)/(R_FACE-R_CEIL);const p=inner(lerp(150,262,s)*TAU);out[0]=p[0];out[1]=p[1];return}
  const p=inner(262*TAU);const u=(r-R_FACE)/(NQ-1-R_FACE);const zz=u*2.4+Math.pow(u,5)*30+Math.pow(u,13)*230;
  out[0]=p[0]+zz;out[1]=p[1]*Math.exp(-Math.pow(zz/1.5,1.6));
}
function humpPt(r,d,out){
  const h=lerp(.99,.42,ss(5,21,d)), L=lerp(.92,2.6,ss(3.5,17,d));   // 어깨로 갈수록 낮고 완만
  let z;
  if(r<=R_BACK){const u=1-r/R_BACK;z=-.32-(u*u*.9+Math.pow(u,6)*30+Math.pow(u,14)*230+u*2.2)}
  else if(r<=R_CEIL)z=lerp(-.32,.22*L,(r-R_BACK)/(R_CEIL-R_BACK));
  else if(r<=R_FACE)z=lerp(.22,1.95,Math.pow((r-R_CEIL)/(R_FACE-R_CEIL),1.08))*L;
  else{const u=(r-R_FACE)/(NQ-1-R_FACE);z=1.95*L+u*2.4+Math.pow(u,5)*30+Math.pow(u,13)*230}
  out[0]=z;
  out[1]=z<0?h*Math.exp(-Math.pow(-z/2.7,1.6)):h*Math.exp(-Math.pow(z/(.98*L),1.9))-.11*h*Math.exp(-Math.pow((z-1.95*L)/(.8*L),2));
}
function borePt(r,d,out){
  const k=ss(-1.5,-14,d), h=lerp(.70,.30,k), zf=lerp(1.25,1.9,k);
  let z,y;
  if(r<=R_BACK){const u=1-r/R_BACK;z=-.35-(u*u*.9+Math.pow(u,6)*30+Math.pow(u,14)*230+u*2.2);y=h*.92*Math.exp(-Math.pow(-(z+.35)/2.2,1.3))}
  else if(r<=R_CEIL){const s=(r-R_BACK)/(R_CEIL-R_BACK);z=lerp(-.35,zf-.35,s);y=h*(.92+.12*Math.sin(s*Math.PI))}
  else if(r<=R_FACE){const s=(r-R_CEIL)/(R_FACE-R_CEIL);const th=s*Math.PI*.5;z=zf-.35+.42*Math.sin(th)+.25*s*s;y=h*.92*Math.cos(th)-.02*s}
  else{const u=(r-R_FACE)/(NQ-1-R_FACE);const q=u*2.4+Math.pow(u,5)*30+Math.pow(u,13)*230;z=zf+.32+q;y=-.02*Math.exp(-q)}
  out[0]=z;out[1]=y;
}
export function build(){
  const a=[0,0],b=[0,0],c=[0,0];
  for(let i=0;i<ND;i++){const d=D0+(D1-D0)*i/(ND-1);
    const wT=ss(6.4,2.7,d), wB=ss(-.35,-2.6,d);
    for(let r=0;r<NQ;r++){tubePt(r,Math.max(d,.2),a);humpPt(r,Math.max(d,2.7),b);borePt(r,Math.min(d,-1),c);
      let z=lerp(b[0],a[0],wT),y=lerp(b[1],a[1],wT);z=lerp(z,c[0],wB);y=lerp(y,c[1],wB);
      Z[r*ND+i]=z;Y[r*ND+i]=y}
  }
  const tmp=new Float32Array(NQ*ND);
  for(let pass=0;pass<3;pass++)for(const F of[Z,Y]){        // 결 따라 부드럽게 (립 끝은 살짝만)
    tmp.set(F);for(let r=2;r<NQ-20;r++){const w=Math.abs(r-R_TOP)<5?.12:.5;for(let i=0;i<ND;i++){const k=r*ND+i;F[k]=lerp(tmp[k],(tmp[k-ND]+tmp[k+ND]+tmp[k])/3,w)}}
    tmp.set(F);for(let r=0;r<NQ;r++)for(let i=1;i<ND-1;i++){const k=r*ND+i;F[k]=(tmp[k-1]+tmp[k]*2+tmp[k+1])/4}}
  const dd=(D1-D0)/(ND-1);
  for(let i=0;i<ND;i++){const d=D0+dd*i;let arc=0;const wT=ss(6.4,2.7,d),wB=ss(-.35,-2.6,d);
    for(let r=0;r<NQ;r++){const k=r*ND+i;if(r)arc+=Math.hypot(Z[k]-Z[k-ND],Y[k]-Y[k-ND]);T1[k*4]=Z[k];T1[k*4+1]=Y[k];T1[k*4+2]=arc}
    const base=T1[(R_FACE*ND+i)*4+2];                       // 골을 0으로 맞춘 길이 (무늬가 비틀리지 않게)
    for(let r=0;r<NQ;r++){const k=r*ND+i,p=k*4;T1[p+2]-=base;
      const r0=Math.max(0,r-1),r1=Math.min(NQ-1,r+1),i0=Math.max(0,i-1),i1=Math.min(ND-1,i+1);
      const qz=Z[r1*ND+i]-Z[r0*ND+i],qy=Y[r1*ND+i]-Y[r0*ND+i];const sx=dd*(i1-i0),dz=Z[r*ND+i1]-Z[r*ND+i0],dy=Y[r*ND+i1]-Y[r*ND+i0];
      let nx=qy*dz-qz*dy,ny=qz*sx,nz=-qy*sx;const l=Math.hypot(nx,ny,nz)||1;
      T2[p]=nx/l;T2[p+1]=ny/l;T2[p+2]=nz/l;
      const y=Y[k];
      const lipness=Math.exp(-Math.pow((r-R_TOP)/9,2));
      // 거품: 부서진 물마루 + 립 끝 + 뒤에 남은 자국
      let foam=wB*(r<R_BACK?Math.exp(-(-Z[k])/7)*.95:r<=R_FACE+2?1:Math.exp(-(Z[k]-1.7)/1.1)*.8);
      foam=Math.max(foam,(ss(3.4,1.2,d)*.34+ss(.9,-.6,d)*.62)*ss(R_BACK-4,R_BACK+14,r)*(r<R_CEIL?1:0));
      foam=Math.max(foam,lipness*ss(4.6,2.6,d)*.8);
      foam=Math.max(foam,ss(1.5,.4,d)*ss(R_FACE-22,R_FACE-6,r)*Math.exp(-Math.max(0,Z[k]-1.9)/.8)*.95);   // 립이 떨어지는 자리
      let thin=ss(.38,1.02,y)*(1-wB)*ss(R_BACK-20,R_BACK-4,r)*(1-ss(R_FACE-14,R_FACE,r));
      thin=Math.max(thin*.72,ss(R_BACK-6,R_BACK+16,r)*(1-ss(R_CEIL-12,R_CEIL+26,r))*wT*(1-wB)*ss(118,60,thetaTip(d))*.95);
      const ao=1-.72*wT*ss(3.3,1.2,d)*(r>=R_TOP&&r<=R_FACE+4?ss(R_TOP,R_TOP+16,r)*(1-ss(R_FACE-18,R_FACE+4,r)*.65):0)*(1-wB);
      T1[p+3]=foam;T2[p+3]=Math.round(Math.min(1,Math.max(0,thin))*255)+Math.min(.99,Math.max(0,ao));
    }}
}
// ---- CPU 쪽 표본 (서퍼·아이템·카메라 위치 계산) ----
const col=d=>Math.min(ND-1.001,Math.max(0,(d-D0)/(D1-D0)*(ND-1)));
export function samp(d,r,o){const c=col(d),i=c|0,f=c-i;r=Math.min(NQ-1.001,Math.max(0,r));const j=r|0,g=r-j;
  const k=(j*ND+i)*4,m=k+ND*4;const mix=n=>{const a=T1[k+n]+(T1[k+4+n]-T1[k+n])*f,b=T1[m+n]+(T1[m+4+n]-T1[m+n])*f;return a+(b-a)*g};
  o.z=mix(0);o.y=mix(1);o.arc=mix(2);
  const m2=n=>{const a=T2[k+n]+(T2[k+4+n]-T2[k+n])*f,b=T2[m+n]+(T2[m+4+n]-T2[m+n])*f;return a+(b-a)*g};
  o.nx=m2(0);o.ny=m2(1);o.nz=m2(2);const l=Math.hypot(o.nx,o.ny,o.nz)||1;o.nx/=l;o.ny/=l;o.nz/=l;return o}
export const rowOf=f=>ROW_LO+(ROW_HI-ROW_LO)*f;
export {thetaTip};
