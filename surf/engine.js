// 물 · 하늘 · 물보라 렌더링 (외부 이미지 없이 전부 계산으로 만듦)
import * as THREE from './three.module.min.js';
import * as W from './wave.js';
export const SKYFN=`
uniform sampler2D uSky;
vec2 skyUV(vec3 d){return vec2(atan(d.z,d.x)/6.2831853+.5,sqrt(clamp(asin(clamp(d.y,0.,1.))/1.5707963,0.,1.)));}
vec3 skyL(vec3 d,float l){return textureLod(uSky,skyUV(d),l).rgb;}
vec3 hazeC(vec3 v){return skyL(normalize(vec3(v.x,abs(v.y)*.3+.035*length(v.xz),v.z)),3.5);}
`;
const OUT=`
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;
const quadCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1), quadGeo=new THREE.PlaneGeometry(2,2);
function pass(R,frag,uniforms,rt,strips=1,y=0){
  const m=new THREE.ShaderMaterial({uniforms,vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 vU;'+frag,depthTest:false,depthWrite:false,toneMapped:false});
  const s=new THREE.Scene();const q=new THREE.Mesh(quadGeo,m);q.frustumCulled=false;s.add(q);
  const old=R.getRenderTarget();R.setRenderTarget(rt);R.render(s,quadCam);R.setRenderTarget(old);m.dispose()}

/* 잔물결 노멀(rg)·높이(b)·거품무늬(a): 이어 붙는 512 무늬 */
export function bakeDetail(R){
  const rt=new THREE.WebGLRenderTarget(512,512,{type:THREE.UnsignedByteType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,wrapS:THREE.RepeatWrapping,wrapT:THREE.RepeatWrapping,depthBuffer:false,anisotropy:Math.min(8,R.capabilities.getMaxAnisotropy())});
  // 물결 34개의 방향·세기는 자바스크립트로, 난수는 정수로 계산 (그래픽카드마다 값이 달라지지 않게)
  const ih=(x,y)=>{let n=(Math.imul(x,374761393)+Math.imul(y,668265263))|0;n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967296};
  const wv=[];for(let i=0;i<34;i++){const a=ih(i,1)*6.2831,m=1+Math.floor(Math.pow(ih(i,2),1.6)*22);let x=Math.floor(Math.cos(a)*m+.5),y=Math.floor(Math.sin(a)*m+.5);if(!x&&!y){x=1;y=2}wv.push(new THREE.Vector4(x*6.2831853,y*6.2831853,i*2.4,Math.pow(Math.hypot(x,y),-1.15)))}
  pass(R,`uniform vec4 uW[34];
  vec2 h2(vec2 p){uvec2 q=uvec2(p+.5);uint n=q.x*374761393u+q.y*668265263u;n=(n^(n>>13))*1274126177u;n^=n>>16;uint k=n*1597334677u;k^=k>>15;return vec2(float(n>>8),float(k>>8))/16777216.;}
  float vn(vec2 p,float P){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(mod(i,P)).x,h2(mod(i+vec2(1,0),P)).x,f.x),mix(h2(mod(i+vec2(0,1),P)).x,h2(mod(i+vec2(1,1),P)).x,f.x),f.y);}
  float fb(vec2 u,float P){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(u*P+float(i)*7.,P);P*=2.;a*=.5;}return s;}
  float wor(vec2 u,float P){vec2 p=u*P,i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y);vec2 r=o+h2(mod(i+o+P,P))-f;float d=dot(r,r);if(d<a){b=a;a=d;}else b=min(b,d);}return sqrt(b)-sqrt(a);}
  float hgt(vec2 u){float s=0.;for(int i=0;i<34;i++){float c=1.-abs(sin((dot(uW[i].xy,u)+uW[i].z)*.5));s+=(c*1.4-.5)*uW[i].w;}return s*.34;}
  void main(){vec2 u=vU;u+=(vec2(fb(u+.37,4.),fb(u+.71,4.))-.5)*.05;float e=1./512.;float h=hgt(u);
    vec2 g=vec2(hgt(u+vec2(e,0.))-h,hgt(u+vec2(0.,e))-h)/e;
    vec2 w=vU+(vec2(fb(vU,6.),fb(vU+.5,6.))-.5)*.10;
    float l1=1.-smoothstep(0.,.34,wor(w,7.)),l2=1.-smoothstep(0.,.42,wor(w+.3,17.));float f=max(l1*.8,l2*.62)*.62+fb(vU+.2,10.)*.52;
    gl_FragColor=vec4(clamp(g*.045+.5,0.,1.),clamp(h*.5+.5,0.,1.),clamp(f*1.05,0.,1.));}`,{uW:{value:wv}},rt);
  return rt.texture}

/* 하늘: 지도마다 한 번 구워 두고 배경·반사에 같이 씀 */
export function skyTarget(w,h){return new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,wrapS:THREE.RepeatWrapping,wrapT:THREE.ClampToEdgeWrapping,depthBuffer:false})}
export async function bakeSky(R,rt,m,tick,N=10){for(let i=0;i<N;i++){const h=rt.height/N;rt.scissorTest=true;rt.scissor.set(0,Math.floor(i*h),rt.width,Math.ceil(h)+1);bakeStrip(R,rt,m);if(tick)await tick((i+1)/N)}rt.scissorTest=false}
function bakeStrip(R,rt,m){
  const c=a=>new THREE.Vector3(...a);const s=new THREE.Vector3(...m.sun).normalize();
  pass(R,`
  uniform vec3 uSun,uZen,uHor,uSunC,uGlow,uCB,uCS;uniform float uCov,uDisc,uStar,uAur,uSeed,uHi;
  float h3(vec3 p){p=fract(p*.3183099+.1+uSeed*.013);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float fb(vec3 p){return n3(p)*.5+n3(p*2.03)*.25+n3(p*4.1)*.125+n3(p*8.3)*.0625+n3(p*16.7)*.031;}
  float bil(vec3 p){float s=0.,a=.52;for(int i=0;i<4;i++){float n=n3(p);s+=a*(1.-abs(2.*n-1.));p=p*2.17+3.1;a*=.5;}return s;}
  float dens(vec3 p,float hi){float hh=(p.y-1.)/1.6;if(hh<0.||hh>1.)return 0.;
    float cv=n3(vec3(p.x*.36,3.,p.z*.36))*.62+n3(vec3(p.x*.95,9.,p.z*.95))*.38;cv=smoothstep(1.-uCov-.05,1.-uCov+.36,cv);if(cv<=0.)return 0.;
    float top=.22+.78*cv*(.65+.7*n3(vec3(p.x*1.7,5.,p.z*1.7)));float hg=smoothstep(-.02,.07,hh)*(1.-smoothstep(top*.35,top,hh));
    float sh=cv*hg;if(sh<=.02)return 0.;float e=hi>.5?bil(p*1.35):(1.-abs(2.*n3(p*1.35)-1.))*.62+.24;return clamp((sh*1.25-e*.70+(hi>.5?-(1.-abs(2.*n3(p*13.)-1.))*.07:0.))*3.4,0.,1.);}
  void main(){
    float el=vU.y*vU.y*1.5707963,az=(vU.x-.5)*6.2831853;vec3 d=vec3(cos(az)*cos(el),sin(el),sin(az)*cos(el));
    float mu=max(dot(d,uSun),0.);
    vec3 sky=mix(uHor,uZen,1.-exp(-d.y*3.4));
    float near=pow(max(dot(normalize(d.xz+1e-4),normalize(uSun.xz+1e-4)),0.),3.);
    sky+=uGlow*(pow(mu,5.)*.55+pow(mu,40.)*1.3+near*exp(-d.y*7.)*.5);
    sky+=uSunC*pow(mu,1400.)*uDisc;
    if(uStar>0.){vec3 q=d*170.;vec3 i=floor(q);float r=h3(i+7.);float s=smoothstep(.45,.0,length(fract(q)-.5))*step(.985,r);sky+=vec3(.8,.9,1.)*s*uStar*smoothstep(.02,.3,d.y)*fract(r*917.);}
    if(uAur>0.){float a=0.;for(int i=0;i<14;i++){float t=float(i)/14.;vec2 p=d.xz/(d.y+.12)*(1.4+t*.7);float b=n3(vec3(p*1.1,2.))*2.+n3(vec3(p*2.7,5.));float r=exp(-pow(abs(fract(b*1.35)-.5)*7.5,2.));a+=r*(1.-t);}
      a/=6.;sky+=mix(vec3(.05,1.,.45),vec3(.45,.2,1.),smoothstep(.25,.75,d.y+.1*n3(d*4.)))*a*uAur*smoothstep(.03,.22,d.y)*(1.-smoothstep(.75,1.,d.y));}
    /* 높은 새털구름 */
    {vec2 p=d.xz/(d.y+.06);float c=fb(vec3(p.x*.7,p.y*2.6,1.))*1.1+fb(vec3(p*3.,4.))*.35;c=smoothstep(.55,.95,c)*uHi*smoothstep(.02,.22,d.y);sky=mix(sky,uCB*.9+uGlow*pow(mu,6.)*.8,c*.55);}
    /* 뭉게구름 레이마칭 */
    float T=1.;vec3 C=vec3(0.);
    if(d.y>.012&&uCov>0.){float t0=1./d.y,t1=min(2.6/d.y,t0+14.);float st=(t1-t0)/36.;float t=t0+st*h3(vec3(vU*911.,1.));
      for(int i=0;i<36;i++){vec3 p=d*t;float de=dens(p,1.);
        if(de>.003){float l=0.;for(int j=1;j<=3;j++)l+=dens(p+uSun*float(j*j)*.08,0.)*1.3;float sh=exp(-l*1.5)*.85+.15*exp(-l*.35),pw=1.-exp(-de*6.);
          vec3 lc=uCS*mix(.62,1.15,(p.y-1.)/1.6)+uCB*sh*(.45+.65*pw)*(1.+.9*pow(mu,12.));float a=1.-exp(-de*st*7.);C+=T*a*lc;T*=1.-a;if(T<.02)break;}t+=st;}
      float fade=exp(-max(0.,t0-6.)*.045);C*=fade;T=mix(1.,T,fade);}
    sky=sky*T+C;gl_FragColor=vec4(min(sky,vec3(60.)),1.);}`,
  {uSun:{value:s},uZen:{value:c(m.zen)},uHor:{value:c(m.hor)},uSunC:{value:c(m.sunC)},uGlow:{value:c(m.glowS)},uCB:{value:c(m.cloudB)},uCS:{value:c(m.cloudS)},uCov:{value:m.cov},uDisc:{value:m.disc??60},uStar:{value:m.star||0},uAur:{value:m.aur||0},uSeed:{value:m.seed||1},uHi:{value:m.cirrus??.6}},rt)}

/* 화면 전체가 같이 쓰는 값 */
export const U={uSky:{value:null},uDet:{value:null},uT1:{value:null},uT2:{value:null},uA:{value:8},uPeelR:{value:0},uGX:{value:0},uTime:{value:0},uF:{value:new THREE.Vector4()},
  uSun:{value:new THREE.Vector3(0,1,0)},uSunC:{value:new THREE.Vector3(1,1,1)},uAmb:{value:new THREE.Vector3(1,1,1)},uDeep:{value:new THREE.Vector3()},uMid:{value:new THREE.Vector3()},uGlo:{value:new THREE.Vector3()},
  uNeon:{value:new THREE.Vector3()},uHaze:{value:1400},uRough:{value:1},uSurf:{value:new THREE.Vector4(0,-99,0,1)},uFlash:{value:0},uOx:{value:0}};
export function initTables(){W.build();const mk=a=>{const t=new THREE.DataTexture(a,W.ND,W.NQ,THREE.RGBAFormat,THREE.FloatType);t.needsUpdate=true;return t};U.uT1.value=mk(W.T1);U.uT2.value=mk(W.T2)}
export const ampVar=x=>1+.055*Math.sin(x*Math.PI/64+1.1)+.035*Math.sin(x*Math.PI/32*1.0+4.)-.02;

export function makeWater(q){
  const nx=q>1?300:q>0?230:170, step=q>1?.62:q>0?.8:1.05, rs=q>0?1:1;const xs=[];
  const fine=Math.round(nx*.78),back=Math.round(fine*.36);for(let i=0;i<fine;i++)xs.push((i-back)*step);
  let x=xs[xs.length-1],s=step;const nc=nx-fine;for(let i=0;i<nc*.55;i++){s*=1.17;x+=s;xs.push(x)}
  x=xs[0];s=step;for(let i=0;i<nc*.45;i++){s*=1.2;x-=s;xs.unshift(x)}
  const rows=[];for(let r=0;r<W.NQ;r++){if(q===0&&r%2&&r!==W.NQ-1&&!(r>80&&r<90))continue;rows.push(r)}
  const N=xs.length,M=rows.length,pos=new Float32Array(N*M*3);let k=0;for(const r of rows)for(const xx of xs){pos[k++]=xx;pos[k++]=r;pos[k++]=0}
  const idx=new Uint32Array((N-1)*(M-1)*6);k=0;for(let j=0;j<M-1;j++)for(let i=0;i<N-1;i++){const a=j*N+i,b=a+1,c=a+N,d=c+1;idx[k++]=a;idx[k++]=c;idx[k++]=b;idx[k++]=b;idx[k++]=c;idx[k++]=d}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setIndex(new THREE.BufferAttribute(idx,1));
  const mat=new THREE.ShaderMaterial({uniforms:U,side:THREE.DoubleSide,extensions:{derivatives:true},
  vertexShader:`precision highp float;precision highp sampler2D;
  uniform sampler2D uT1,uT2,uDet;uniform float uA,uPeelR,uGX;uniform vec4 uF;
  varying vec3 vP;varying vec3 vN;varying float vArc;varying vec4 vK;varying float vH;
  void main(){
    float x=position.x+uGX;int r=int(position.y+.5);
    float c=clamp((x-uPeelR)/uA-(${W.D0.toFixed(1)}),0.,${(W.D1-W.D0).toFixed(1)})*${((W.ND-1)/(W.D1-W.D0)).toFixed(6)};int i=min(int(c),${W.ND-2});float f=c-float(i);
    vec4 a=texelFetch(uT1,ivec2(i,r),0),b=texelFetch(uT1,ivec2(i+1,r),0),a2=texelFetch(uT2,ivec2(i,r),0),b2=texelFetch(uT2,ivec2(i+1,r),0);
    vec4 p=mix(a,b,f);vec3 n=normalize(mix(a2.xyz,b2.xyz,f));
    float th=mix(floor(a2.w),floor(b2.w),f)/255.,ao=mix(fract(a2.w),fract(b2.w),f);
    float m=uA*(1.+.055*sin(x*.04908739+1.1)+.035*sin(x*.09817477+4.)-.02);
    vec3 P=vec3(x,p.y*m,p.x*m);float arc=p.z*m;
    float far=smoothstep(260.,60.,abs(position.x))*smoothstep(260.,70.,abs(P.z));
    float h1=textureLod(uDet,vec2(x,arc+uF.x)/64.,2.).b-.5;
    float h2=textureLod(uDet,vec2(x*1.+uF.w*2.,arc+uF.w*9.)/21.333,2.).b-.5,h3=textureLod(uDet,vec2(x-uF.w*3.,arc-uF.w*7.)/9.1428,1.).b-.5;
    float bore=smoothstep(.55,1.,p.w);
    P+=n*far*(h1*.55*(1.-th*.6)*(1.-bore)+bore*(h2*3.4+h3*1.8)*uA*.075);
    vP=P;vN=n;vArc=arc;vK=vec4(p.w,th,ao,bore);vH=p.y;
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }`,
  fragmentShader:`precision highp float;
  uniform sampler2D uDet;uniform vec3 uSun,uSunC,uAmb,uDeep,uMid,uGlo,uNeon;uniform float uA,uHaze,uRough,uFlash;uniform vec4 uF,uSurf;
  varying vec3 vP;varying vec3 vN;varying float vArc;varying vec4 vK;varying float vH;${SKYFN}
  void main(){
    vec3 V=cameraPosition-vP;float dist=length(V);V/=dist;
    vec3 N=normalize(vN);vec3 T=normalize(vec3(1.,0.,0.)-N*N.x),B=cross(T,N);
    vec2 p=vec2(vP.x,vArc);
    vec4 a=texture2D(uDet,(p+vec2(0.,uF.x))/21.3333),b=texture2D(uDet,(p.yx*vec2(1.,-1.)+vec2(uF.y,0.))/6.4),c=texture2D(uDet,(p+vec2(uF.w*.6,uF.x))/2.2069);
    vec4 st=texture2D(uDet,vec2(p.x/7.1111,(p.y+uF.x)/42.6667));      // 면을 타고 올라가는 물결
    float face=smoothstep(.0,.35,vH)*(1.-vK.w);
    vec2 sl=(a.rg-.5)*.62+vec2(-(b.g-.5),(b.r-.5))*.46+(c.rg-.5)*.34*smoothstep(90.,15.,dist);
    sl=mix(sl,sl*vec2(1.1,.55),face);sl.x+=(st.r-.5)*.75*face;sl*=uRough*mix(1.,.5,smoothstep(60.,700.,dist));
    N=normalize(N+T*sl.x+B*sl.y);
    float nv=clamp(dot(N,V),0.,1.);
    float F=.02+.98*pow(1.-nv,5.);F*=mix(1.,.62,smoothstep(40.,500.,dist));
    vec3 Rr=reflect(-V,N);Rr.y=abs(Rr.y)+.015;Rr=normalize(Rr);
    float ao=vK.z,thin=vK.y;
    vec3 refl=skyL(Rr,1.2+smoothstep(20.,400.,dist)*2.5)*ao;
    float ndl=dot(N,uSun);
    float up=clamp(vH,0.,1.);
    vec3 body=mix(uDeep,uMid,up*up*.55+.35*pow(nv,2.)*face+.18*(a.b-.3))*(uAmb*.75+uSunC*.22*clamp(ndl*.6+.4,0.,1.))*mix(.35,1.,ao);
    float thru=pow(clamp(dot(-V,uSun)*.5+.5,0.,1.),3.);
    body+=uGlo*uSunC*thin*thin*(.06+.42*thru)*(.55+.9*st.b);
    body+=uGlo*uAmb*thin*.16;
    vec3 col=mix(body,refl,F);
    vec3 Hh=normalize(V+uSun);float sp=pow(max(dot(N,Hh),0.),340.);
    col+=uSunC*sp*5.*ao*smoothstep(-.05,.1,uSun.y);
    /* 서퍼 그림자 */
    {vec3 s=vP-uSurf.xyz;float q=dot(s,s);col*=1.-.55*uSurf.w*exp(-q*1.1);}
    /* 거품: 레이스 무늬 → 흰 물 */
    float k=vK.x;float fp=mix(a.a,b.a,.45)*.75+c.a*.3;
    float th=1.03-k*1.0;float foam=smoothstep(th,th+.20,fp)*smoothstep(.02,.10,k);
    float str=smoothstep(.60,.92,st.a*.75+c.a*.32)*face*(.55-.35*thin)*smoothstep(140.,20.,dist);
    foam=max(foam,str*.55);
    float bl=smoothstep(.78,1.05,(a.a*.62+c.a*.5))*smoothstep(400.,30.,dist)*.22*(1.-face);foam=max(foam,bl);
    float relief=.40+.90*mix(fp,a.a*.5+c.a*.5,.4);
    vec3 fc=(uAmb*.62+uSunC*.42*clamp(ndl*.55+.5,0.,1.)+uGlo*uSunC*.12)*relief*mix(.4,1.,ao);
    fc=mix(fc*vec3(.80,.93,.97),fc,smoothstep(.4,1.,k));
    fc+=uNeon*(.55+fp);
    col=mix(col,fc,clamp(foam,0.,1.)*.94);col+=uNeon*(str*.5+thin*.25*st.a);
    /* 물안개 */
    vec3 hz=hazeC(-V);float hf=1.-exp(-pow(dist/uHaze,1.35));col=mix(col,hz,hf);
    col*=1.+uFlash;
    gl_FragColor=vec4(col,1.);${OUT}}`});
  const mesh=new THREE.Mesh(g,mat);mesh.frustumCulled=false;mesh.userData.step=step;return mesh}

export function makeSkyDome(){
  const m=new THREE.ShaderMaterial({uniforms:U,side:THREE.BackSide,depthWrite:false,depthTest:false,
    vertexShader:'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader:`precision highp float;varying vec3 vD;uniform float uFlash;${SKYFN}void main(){vec3 d=normalize(vD);vec3 c=d.y<.004?hazeC(d):mix(hazeC(d),skyL(d,0.),smoothstep(.004,.03,d.y));gl_FragColor=vec4(c*(1.+uFlash*1.5),1.);${OUT}}`});
  const s=new THREE.Mesh(new THREE.SphereGeometry(10,48,24),m);s.frustumCulled=false;s.renderOrder=-10;return s}

/* ---- 물보라 ---- */
export class Spray{
  constructor(n){this.n=n;this.i=0;this.p=new Float32Array(n*3);this.v=new Float32Array(n*3);this.a=new Float32Array(n*4);this.g=new Float32Array(n);
    const g=new THREE.BufferGeometry();g.setAttribute('position',this.bp=new THREE.BufferAttribute(this.p,3));g.setAttribute('a',this.ba=new THREE.BufferAttribute(this.a,4));this.bp.usage=this.ba.usage=THREE.DynamicDrawUsage;
    this.u={...U,uSc:{value:400}};
    this.mesh=new THREE.Points(g,new THREE.ShaderMaterial({uniforms:this.u,transparent:true,depthWrite:false,
      vertexShader:`attribute vec4 a;uniform float uSc,uOx;varying float vL;varying vec2 vR;varying float vS;void main(){vec3 p=position;p.x-=uOx;vec4 m=viewMatrix*vec4(p,1.);float t=a.x/a.y;vL=t<=0.?0.:smoothstep(0.,.55,t)*smoothstep(1.02,.86,t)*a.w*smoothstep(2.5,8.5,-m.z+(a.z<.6?5.:0.));vS=a.z;float s=a.z*(1.7-t*.7);gl_PointSize=t>0.?min(s*uSc/max(.1,-m.z),420.):0.;vR=vec2(fract(a.y*37.3),fract(a.y*91.7));gl_Position=t>0.?projectionMatrix*m:vec4(2.,2.,2.,1.);}`,
      fragmentShader:`precision highp float;uniform sampler2D uDet;uniform vec3 uAmb,uSunC,uNeon,uGlo;varying float vL;varying vec2 vR;varying float vS;void main(){vec2 c=gl_PointCoord-.5;float r=length(c)*2.;if(r>1.)discard;float n=texture2D(uDet,gl_PointCoord*.17+vR).a;float a=(1.-r)*(1.-r)*1.5*smoothstep(.12,.75,n+(1.-r)*.35);if(vS<.35)a=1.-r*r;
        vec3 col=uAmb*.68+uSunC*.40*(.55+.45*(.5-c.y))+uNeon*.8;gl_FragColor=vec4(col,clamp(a*vL,0.,1.));${OUT}}`}));
    this.mesh.frustumCulled=false;this.mesh.renderOrder=5}
  add(x,y,z,vx,vy,vz,life,size,alpha=.8,grav=9){const i=this.i;this.i=(i+1)%this.n;const j=i*3,k=i*4;this.p[j]=x;this.p[j+1]=y;this.p[j+2]=z;this.v[j]=vx;this.v[j+1]=vy;this.v[j+2]=vz;this.a[k]=life;this.a[k+1]=life*(1+Math.random()*.001);this.a[k+2]=size;this.a[k+3]=alpha;this.g[i]=grav}
  step(dt){for(let i=0;i<this.n;i++){const k=i*4;if(this.a[k]<=0)continue;this.a[k]-=dt;const j=i*3;this.v[j+1]-=this.g[i]*dt;const dr=1-.9*dt;this.v[j]*=dr;this.v[j+2]*=dr;this.p[j]+=this.v[j]*dt;this.p[j+1]+=this.v[j+1]*dt;this.p[j+2]+=this.v[j+2]*dt}this.bp.needsUpdate=this.ba.needsUpdate=true}
  clear(){for(let i=0;i<this.n;i++)this.a[i*4]=0}
}
/* ---- 지형(절벽·빙산·섬) 셰이더: 색은 경사·높이, 안개는 하늘색 ---- */
export function terrainMat(o){
  const u={...U,cR:{value:new THREE.Vector3(...o.rock)},cV:{value:new THREE.Vector3(...o.veg)},cT:{value:new THREE.Vector3(...(o.top||o.veg))},uTop:{value:o.topY??1e5},uSl:{value:o.slope??.55},uHz:{value:o.haze??3200},uDS:{value:o.ds??90}};
  return new THREE.ShaderMaterial({uniforms:u,side:THREE.DoubleSide,
    vertexShader:'varying vec3 vP;varying vec3 vN;varying vec3 vO;void main(){vO=position;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`precision highp float;uniform sampler2D uDet;uniform vec3 uSun,uSunC,uAmb,cR,cV,cT;uniform float uTop,uSl,uHz,uDS,uFlash;varying vec3 vP;varying vec3 vN;varying vec3 vO;${SKYFN}
    void main(){vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 V=vP-cameraPosition;float d=length(V);
      vec4 t=texture2D(uDet,vO.xz/uDS+vO.y/uDS*.7),t2=texture2D(uDet,vec2(vO.x+vO.z,vO.y*.35)/uDS*2.3);N=normalize(N+vec3(t2.r-.5,(t.g-.5)*.4,t2.g-.5)*1.1);
      float s=smoothstep(uSl-.16,uSl+.16,N.y+(t.a-.5)*.45);vec3 c=mix(cR*(.65+.7*t2.a),cV*(.55+.9*t.a),s);c=mix(c,cT,smoothstep(uTop-20.,uTop+30.,vO.y+t.a*40.)*smoothstep(.25,.6,N.y+.15));
      vec3 l=uAmb*(.42+.38*N.y)+uSunC*max(dot(N,uSun),0.)*.95;c*=l;c*=.55+.45*smoothstep(0.,60.,vO.y);
      vec3 hz=hazeC(V/d);c=mix(c,hz,(1.-exp(-d/uHz))*(1.-.35*smoothstep(0.,500.,vO.y)));gl_FragColor=vec4(c*(1.+uFlash),1.);${OUT}}`})}
