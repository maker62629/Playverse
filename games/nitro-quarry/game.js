/* Nitro Quarry: 3D view, sound, menus and game modes. Physics and tracks live in core.js. */
(()=>{
'use strict';
const N=window.NQ, S=N.S, bike=N.bike, T=THREE, U=1/50;      // U: track pixels -> 3D units
const $=s=>document.querySelector(s), TAU=Math.PI*2;
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const hash=(a,b=0)=>{ const h=Math.sin(a*127.1+b*311.7)*43758.5453; return h-Math.floor(h); };
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt=t=>{ t=Math.max(0,t); const m=Math.floor(t/60), s=t-m*60; return m+':'+(s<10?'0':'')+s.toFixed(2); };

/* ================= Save (same key as the first version, so progress carries over) ================= */
const KEY='nitro-quarry-v2';
let save={best:{},stars:{},cleared:{},gems:{},muted:false,music:true,ghost:true,zone:0,cash:0,bike:'pick',bikes:{pick:1},paint:0,paints:{0:1},blast:0,daily:null,paid:false};
try{ const s=JSON.parse(localStorage.getItem(KEY)||'null'); if(s) Object.assign(save,s); }catch(e){}
const persist=()=>{ try{ localStorage.setItem(KEY,JSON.stringify(save)); }catch(e){} };
const LV=N.LEVELS, totalStars=()=>{ let t=0; for(const k in save.stars) t+=save.stars[k]||0; return t; };
if(!save.paid){ save.cash+=totalStars()*25; save.paid=true; persist(); }      // stars earned before nuggets existed
const unlocked=i=>i===0||!!save.cleared[i-1];
const nextTrack=()=>{ for(let i=0;i<LV.length;i++) if(unlocked(i)&&!save.cleared[i]) return i; return LV.length-1; };

const BIKES=[
 {id:'pick',name:'Pickaxe',cost:0,text:'Tough all-rounder. Goes anywhere.',top:1,drive:1,spin:1,gain:1,tank:1,shape:0},
 {id:'magpie',name:'Magpie',cost:900,text:'Featherweight that flips in a blink.',top:.98,drive:1.05,spin:1.28,gain:1.1,tank:1,shape:1},
 {id:'bull',name:'Bulldog',cost:2400,text:'Huge torque. Climbs like a goat.',top:1.02,drive:1.3,spin:1,gain:1,tank:1.25,shape:2},
 {id:'comet',name:'Comet',cost:5500,text:'Long-legged speed machine.',top:1.12,drive:1.12,spin:1.06,gain:1.15,tank:1.25,shape:1},
 {id:'king',name:'Quarry King',cost:12000,text:'Everything, with a double nitro tank.',top:1.14,drive:1.3,spin:1.2,gain:1.35,tank:2,shape:2},
];
const PAINTS=[['Safety orange',0xff7a1f],['Pool blue',0x1fa8ff],['Lime',0x9be22d],['Hot pink',0xff3f9e],['Bone',0xf4ead6],['Coal',0x2b2b33],['Gold',0xe6b422],['Violet',0x7b4dff]];
const curBike=()=>BIKES.find(b=>b.id===save.bike)||BIKES[0];

/* ================= Renderer ================= */
const cv=$('#cv');
let gl;
const weak=(navigator.hardwareConcurrency||4)<=4||(navigator.deviceMemory||8)<=4; // small school laptops start in light mode
try{ gl=new T.WebGLRenderer({canvas:cv,antialias:!weak&&(window.devicePixelRatio||1)<1.5,powerPreference:'high-performance'}); }
catch(e){ document.body.insertAdjacentHTML('beforeend','<section class="scr mid solid"><div class="pan"><h2>3D graphics are off</h2><p>This game needs WebGL. Try turning on hardware acceleration in your browser settings, or use another browser.</p></div></section>'); return; }
const scene=new T.Scene(), cam=new T.PerspectiveCamera(38,1,.5,220);
scene.fog=new T.Fog(0x222244,24,110);
const hemi=new T.HemisphereLight(0xffffff,0x443355,.75), sun=new T.DirectionalLight(0xffffff,.8); sun.position.set(-6,12,9); scene.add(hemi,sun);
let PR=Math.min(window.devicePixelRatio||1,weak?1:1.5), prMax=PR;
function resize(){ gl.setPixelRatio(PR); gl.setSize(innerWidth,innerHeight,false); cam.aspect=innerWidth/innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize',resize);
// drops resolution on slow machines and raises it again when there is room
const perf={t:0,n:0,good:0};
function watchFps(ms){ if(document.hidden||ms>250) return; perf.t+=ms; if(++perf.n<45) return; const a=perf.t/perf.n; perf.t=perf.n=0;
  if(a>23&&PR>.5){ PR=Math.max(.5,PR-.25); perf.good=0; resize(); } else if(a<17.5&&PR<prMax){ if(++perf.good>8){ PR=Math.min(prMax,PR+.25); perf.good=-20; resize(); } } }

/* ---------- mesh builder: merges coloured pieces into one draw call ---------- */
const _m=new T.Matrix4(), _q=new T.Quaternion(), _e=new T.Euler(), _p=new T.Vector3(), _s=new T.Vector3(), _c=new T.Color(), _n3=new T.Matrix3(), _v=new T.Vector3();
class Mesher{
  constructor(){ this.p=[]; this.n=[]; this.c=[]; }
  add(g,col,x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx){
    if(g.index) g=g.userData.flat||(g.userData.flat=g.toNonIndexed());
    _m.compose(_p.set(x,y,z),_q.setFromEuler(_e.set(rx,ry,rz)),_s.set(sx,sy,sz)); _n3.getNormalMatrix(_m); _c.set(col);
    const P=g.attributes.position,Q=g.attributes.normal;
    for(let i=0;i<P.count;i++){ _v.fromBufferAttribute(P,i).applyMatrix4(_m); this.p.push(_v.x,_v.y,_v.z); _v.fromBufferAttribute(Q,i).applyMatrix3(_n3).normalize(); this.n.push(_v.x,_v.y,_v.z); this.c.push(_c.r,_c.g,_c.b); }
    return this; }
  quad(a,b,c,d,ca,cb=ca,cc=cb,cd=ca){ this.tri(a,b,c,ca,cb,cc); this.tri(a,c,d,ca,cc,cd); }
  tri(a,b,c,ca,cb,cc){ const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
    let x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx; const l=Math.hypot(x,y,z)||1; x/=l;y/=l;z/=l;
    this.p.push(...a,...b,...c); this.n.push(x,y,z,x,y,z,x,y,z); this.c.push(ca.r,ca.g,ca.b,cb.r,cb.g,cb.b,cc.r,cc.g,cc.b); }
  geo(){ const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(this.p,3)); g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3)); g.setAttribute('color',new T.Float32BufferAttribute(this.c,3)); return g; }
  mesh(mat){ return new T.Mesh(this.geo(),mat||LIT); }
}
const LIT=new T.MeshLambertMaterial({vertexColors:true}), LIT2=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}), GLOW=new T.MeshBasicMaterial({vertexColors:true}), GLOWF=new T.MeshBasicMaterial({vertexColors:true,fog:false});
const add=(o)=>new T.MeshBasicMaterial(Object.assign({transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false},o));
const BOX=new T.BoxGeometry(1,1,1), CYL=new T.CylinderGeometry(1,1,1,10), CYL6=new T.CylinderGeometry(1,1,1,6), CONE=new T.ConeGeometry(1,1,7), BALL=new T.IcosahedronGeometry(1,1), ROCK=new T.DodecahedronGeometry(1,0), TOR=new T.TorusGeometry(1,.27,8,20);
const col=(h,k=0,to=0x000000)=>new T.Color(h).lerp(new T.Color(to),k);
function canvasTex(w,h,f){ const c=document.createElement('canvas'); c.width=w; c.height=h; f(c.getContext('2d'),w,h); const t=new T.CanvasTexture(c); return t; }
const softTex=canvasTex(64,64,(x)=>{ const g=x.createRadialGradient(32,32,0,32,32,32); g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(.35,'rgba(255,255,255,.45)'); g.addColorStop(1,'rgba(255,255,255,0)'); x.fillStyle=g; x.fillRect(0,0,64,64); });

/* ================= Scenery ================= */
let world=null, back=null, dyn=[], skyTex=null, stars=null, orb=null, orbGlow=null, curZone=-1;
const FZ=1.0, BZ=-2.5;                        // front and back edge of the track ledge
function drop(o){ if(!o) return; scene.remove(o); o.traverse(m=>{ if(m.geometry&&!m.geometry.userData.keep) m.geometry.dispose(); if(m.material&&m.material.userData.own){ m.material.map&&m.material.map.dispose(); m.material.dispose(); } }); }

function setZone(z){
  const P=N.PAL; document.documentElement.style.setProperty('--lip',P.lip);
  if(z===curZone) return; curZone=z;
  if(skyTex) skyTex.dispose();
  skyTex=canvasTex(4,256,(x,w,h)=>{ const g=x.createLinearGradient(0,0,0,h); [0,.36,.6,1].forEach((s,i)=>g.addColorStop(s,P.sky[i])); x.fillStyle=g; x.fillRect(0,0,w,h); });
  scene.background=skyTex;
  const haze=col(P.sky[2],.25,P.sky[1]); scene.fog.color.copy(haze);
  hemi.color.set(P.moon).lerp(new T.Color(0xffffff),.55); hemi.groundColor.copy(haze); hemi.intensity=1.05; sun.color.set(P.moon).lerp(new T.Color(0xffffff),.35); sun.intensity=.95;
  drop(back); back=new T.Group(); scene.add(back);
  [[-15,3.2,.2],[-30,7.5,.5],[-55,15,.78]].forEach(([zz,h,f],k)=>{ const W=k===2?150:110, m=ridge(z,h,W,col(k?P.far:P.mid,f*.55,haze.getHex()),col(P.lip,.55,P.mid),k);
    for(let i=-1;i<=1;i++){ const o=m.clone(); o.position.z=zz; o.userData={W,i}; back.add(o); } });
  if(!stars){ const p=[]; for(let i=0;i<260;i++){ p.push((hash(i,1)-.5)*330,hash(i,2)*95-8,-190); } const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(p,3)); g.userData.keep=1;
    stars=new T.Points(g,new T.PointsMaterial({color:0xffffff,size:2,sizeAttenuation:false,transparent:true,fog:false})); scene.add(stars);
    orb=new T.Mesh(new T.CircleGeometry(9,36),new T.MeshBasicMaterial({fog:false})); orbGlow=new T.Mesh(new T.PlaneGeometry(74,74),add({map:softTex,opacity:.5})); scene.add(orb,orbGlow); }
  stars.material.opacity=P.star; orb.material.color.set(P.moon); orbGlow.material.color.set(P.moon); orb.scale.setScalar(P.planet?1.9:z===1?1.35:1);
}
function ridge(z,h,W,c,glow,k){
  const M=new Mesher(), dark=c.clone().multiplyScalar(.62), r=N.rng(z*97+k*13+5), y0=-60;
  const slab=(x,w,top,d,tw)=>{ // tapered block
    const a=[x-w/2,y0,0],b=[x+w/2,y0,0],t1=[x-w*tw/2,top,-d*.2],t2=[x+w*tw/2,top,-d*.2],mid=[x+w*.1,top*.92,d*.35],mb=[x+w*.12,y0,d*.5];
    M.quad(a,mb,mid,t1,dark,dark,c,c); M.quad(mb,b,t2,mid,c,c,c,c); M.tri(t1,mid,t2,c,c,c); };
  const G=new Mesher();
  for(let x=-W/2;x<W/2;){
    if(z===2||z===4||z===6||z===7){ const w=lerp(3,7,r())*(1+k*.5), t=h*lerp(.25,1.15,r()); M.add(BOX,c,x+w/2,(t+y0)/2,0,0,0,0,w*.86,t-y0,3);
      if(z!==6&&r()<.5) M.add(CYL6,c,x+w*.5,t+h*.18,0,0,0,0,w*.09,h*.4,w*.09);
      for(let y=0;y<t-1;y+=1.7+k*.7) for(let q=.8;q<w*.86-.6;q+=1.3+k*.4) if(r()<(z===4?.4:.16)) G.add(BOX,glow,x+w*.07+q,y,1.55,0,0,0,.42+k*.12,.55+k*.15,.05); x+=w+r()*2; }
    else { const w=lerp(9,19,r())*(1+k*.4), t=h*lerp(.35,1.1,r()), tw=z===1||z===0?lerp(.5,.8,r()):z===5||z===8?.35:.06; slab(x+w/2,w,t,6,tw); if(z===3) G.tri([x+w/2-w*.12,t*.76,1.2],[x+w/2+w*.12,t*.76,1.2],[x+w/2,t+.2,.2],...[0,0,0].map(()=>col(0xf2f8ff,k*.2,c.getHex()))); x+=w*lerp(.5,.85,r()); }
  }
  const o=new T.Group(); o.add(M.mesh(LIT2)); if(G.p.length) o.add(G.mesh(GLOW)); return o;
}
/* props stand on the ledge behind the track; one small kit per zone */
const PROPS=[
 (M,G,r,P)=>{ if(r<.35){ M.add(CYL6,0x5a4a5f,0,1.6,0,0,0,0,.06,3.2); M.add(BOX,0x6b5a70,.3,3.2,0,0,0,0,.8,.12,.3); G.add(BALL,P.lip,.6,3.05,0,0,0,0,.16); } else if(r<.7) M.add(ROCK,0x3f2d4a,0,.4,0,r*9,r*5,0,.6+r); else { M.add(BOX,0x8a5a2a,0,.45,0,0,r*3,0,.9); M.add(BOX,0x9c6a35,.1,1.25,.1,0,r*7,0,.7); } },
 (M,G,r)=>{ if(r<.5){ const h=1.4+r*2.4; M.add(CYL6,0x4f7a3c,0,h/2,0,0,0,0,.24,h); M.add(CYL6,0x4f7a3c,.45,h*.55,0,0,0,1.57,.14,.7); M.add(CYL6,0x4f7a3c,.75,h*.72,0,0,0,0,.14,h*.4); M.add(CYL6,0x456b35,-.4,h*.4,0,0,0,1.57,.13,.6); M.add(CYL6,0x456b35,-.65,h*.55,0,0,0,0,.13,h*.35); } else M.add(ROCK,r<.75?0x9a4a30:0x7c3528,0,.5,0,r*7,r*3,0,.5+r); },
 (M,G,r,P)=>{ if(r<.4){ M.add(CYL,0x3a3d47,0,2,0,0,0,0,.45,4); M.add(CYL,0x55454a,0,4,0,0,0,0,.55,.25); G.add(CYL,P.lip,0,4.14,0,0,0,0,.4,.05); } else if(r<.75){ for(let i=0;i<3;i++) M.add(CYL,[0x9c3a1a,0x4a4d57,0x7a2c14][i],i*.75-.7,.5,i%2*.5,0,0,0,.34,1); } else { M.add(CYL6,0x60525a,0,.35,0,0,0,1.57,.3,3); G.add(BOX,P.lip,0,.35,.3,0,0,0,.5,.1,.05); } },
 (M,G,r)=>{ if(r<.68){ const k=.8+r; M.add(CYL6,0x4b3a35,0,.4,0,0,0,0,.14*k,.8); for(let i=0;i<3;i++){ M.add(CONE,0x2f6158,0,(1+i*.75)*k,0,0,i,0,(1-i*.24)*k,1.1*k,(1-i*.24)*k); M.add(CONE,0xeaf5ff,0,(1.24+i*.75)*k,0,0,i,0,(.68-i*.18)*k,.68*k,(.68-i*.18)*k); } } else { M.add(CONE,0x9fd8f5,0,.9,0,0,0,.2,.35,2); M.add(CONE,0x7fbfe6,.5,.6,.2,0,0,-.3,.25,1.3); } },
 (M,G,r,P)=>{ const c=[P.lip,0x2fd6ff,0xffe14a][Math.floor(r*9)%3]; if(r<.5){ M.add(BOX,0x241238,0,1.7,0,0,0,0,.5,3.4,.5); G.add(BOX,c,0,1.7,.27,0,0,0,.1,3,.04); } else { M.add(CYL6,0x32204a,0,1.4,0,0,0,0,.07,2.8); G.add(TOR,c,0,3.4,0,0,0,0,.7); } },
 (M,G,r)=>{ if(r<.55){ const h=2+r*3; M.add(CYL6,0x5c4630,0,h/2,0,0,0,.06,.2,h); for(let i=0;i<4;i++) M.add(BALL,[0x2f6b34,0x3d8240,0x276030][i%3],Math.cos(i*2)*.8,h+(i%2)*.5,Math.sin(i*2)*.6,0,0,0,1.05-i*.1,.6); } else { M.add(CYL,0x7d7f66,0,1.1,0,0,0,0,.36,2.2); M.add(BOX,0x8f917a,0,2.25,0,0,0,0,1,.25,1); M.add(BOX,0x6d705a,0,.12,0,0,0,0,1.1,.25,1.1); M.add(BALL,0x3d8240,.2,2.45,.2,0,0,0,.4,.2); } },
 (M,G,r,P)=>{ if(r<.6){ const a=[0xb84a32,0x2f7f8f,0xd19a2f,0x466a8c]; for(let i=0;i<1+Math.floor(r*5);i++){ M.add(BOX,a[(i+Math.floor(r*20))%4],0,.62+i*1.22,0,0,0,0,3,1.18,1.2); } } else { M.add(CYL6,0x5d6b72,0,1.9,0,0,0,0,.07,3.8); G.add(BALL,P.moon,0,3.9,0,0,0,0,.2); } },
 (M,G,r,P)=>{ if(r<.6){ for(let i=0;i<3;i++){ M.add(CYL,i%2?0x4a5320:0x8b8f2a,i*.8-.8,.5,i%2*.4,0,0,0,.35,1); G.add(CYL,P.lip,i*.8-.8,.72,i%2*.4,0,0,0,.36,.12); } } else { M.add(CYL,0x4b5038,0,1.2,0,0,0,0,.8,2.4); G.add(BOX,P.lip,0,1.4,.79,0,0,0,.5,.7,.05); M.add(CYL6,0x5d6340,1.2,2,0,0,0,1.57,.16,1.6); } },
 (M,G,r)=>{ if(r<.35){ M.add(BALL,0xc9d0dc,0,.1,0,0,0,0,1.6,1.3); G.add(BOX,0x7ad8ff,0,.6,1.35,0,0,0,.6,.35,.05); } else if(r<.55){ M.add(CYL6,0x9aa1b0,0,1.5,0,0,0,0,.06,3); M.add(CONE,0xe8ecf5,0,3.1,0,2.4,0,0,.7,.5); G.add(BALL,0xff4a4a,0,3.5,0,0,0,0,.09); } else M.add(ROCK,0x6b7080,0,.3,0,r*8,r*4,0,.4+r*.8); },
 (M,G,r,P)=>{ if(r<.45){ const c=[0xe8433a,0xf4ead6,0x2f7bd9]; for(let i=0;i<4;i++) M.add(CYL,i%2?0xf4ead6:0x22202a,0,.16+i*.3,0,0,0,0,.5,.3); M.add(CYL,0x22202a,1.05,.16,0,0,0,0,.5,.3); } else if(r<.8){ M.add(CYL6,0xb9b2c4,0,2,0,0,0,0,.05,4); G.add(BOX,[P.lip,0xff4f6a,0x4fc3ff][Math.floor(r*30)%3],.6,3.6,0,0,0,0,1.2,.7,.05); } else { M.add(BOX,0x4a3557,0,.8,0,0,0,0,3.4,1.6,1.4); for(let i=0;i<9;i++) G.add(BALL,[0xffd34a,0xff6a5a,0x7ad0ff][i%3],i*.37-1.5,1.75+(i%2)*.16,0,0,0,0,.15); } },
];

/* ---------- the track itself ---------- */
const X=x=>x*U, Y=y=>-y*U;
function buildTrack(){
  const L=N.LV, P=N.PAL, z=curZone; drop(world); world=new T.Group(); scene.add(world); dyn=[];
  const cg=col(P.ground,.2,P.dust), cb=col(P.band,.22,P.dust), cb2=col(P.band2), cl=col(P.lip), ct=col(P.ground,.42,P.dust), cd=col(P.band,.3), ck=col(P.band,.48), cr=col(P.band,.25,P.dust);
  let bot=-Infinity; for(const p of L.polys) for(const q of p.pts) if(q[1]<4100) bot=Math.max(bot,q[1]); bot+=1100;
  const layers=[[0,cl],[5,cg],[34,cb],[80,cg],[150,cb2],[185,cb],[330,cd],[620,cb],[700,cd],[1e5,ck]];
  let M=new Mesher(), G=new Mesher(), chunkX=-1e9;
  const flush=()=>{ if(M.p.length) world.add(M.mesh(LIT2)); if(G.p.length) world.add(G.mesh(GLOW)); M=new Mesher(); G=new Mesher(); };
  for(const p of L.polys){
    const pts=[]; for(let i=0;i<p.pts.length;i++){ const a=p.pts[i]; if(i){ const b=p.pts[i-1], n=Math.floor(Math.abs(a[0]-b[0])/80); for(let k=1;k<=n;k++) pts.push([lerp(b[0],a[0],k/(n+1)),lerp(b[1],a[1],k/(n+1))]); } pts.push(a); }
    let nextProp=pts[0][0]+100;
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1], b=pts[i]; if(a[0]>chunkX+2600){ flush(); chunkX=a[0]; }
      const ay=Math.min(a[1],bot), by=Math.min(b[1],bot), ax=X(a[0]), bx=X(b[0]);
      if(ay>=bot&&by>=bot||a[1]===-1400||b[1]===-1400||a[1]<ay-900) continue;
      const steep=Math.abs(by-ay)>Math.abs(b[0]-a[0])*2.2, tc=steep?cb:ct;
      M.quad([ax,Y(ay),FZ],[bx,Y(by),FZ],[bx,Y(by),BZ],[ax,Y(ay),BZ],tc,tc,cg,cg);
      G.quad([ax,Y(ay)+.012,FZ],[bx,Y(by)+.012,FZ],[bx,Y(by)+.012,FZ-.09],[ax,Y(ay)+.012,FZ-.09],cl);
      if(b[0]>a[0]){
        for(let k=0;k<layers.length-1;k++){ const y0=layers[k][0], y1=layers[k+1][0]; const f=(px,py,d,s)=>[X(px),Y(Math.min(py+d,bot)),FZ+(k+s?hash(px,k+s)*.42*(k+s>1?1:.2):0)];
          (k?M:G).quad(f(a[0],ay,y1,1),f(b[0],by,y1,1),f(b[0],by,y0,0),f(a[0],ay,y0,0),layers[k][1]); }
        // rough ground behind the ledge
        const h=(x,k)=>(hash(Math.round(x),k)-.35)*1.7; const A1=[ax,Y(ay)+h(a[0],3),-4.6],B1=[bx,Y(by)+h(b[0],3),-4.6],A2=[ax,Y(ay)+h(a[0],4)*1.9-.4,-8.5],B2=[bx,Y(by)+h(b[0],4)*1.9-.4,-8.5];
        M.quad([ax,Y(ay),BZ],[bx,Y(by),BZ],B1,A1,cg,cg,cr,cr); M.quad(A1,B1,B2,A2,cr,cr,cd,cd); M.quad(A2,B2,[bx,Y(bot),-9],[ax,Y(bot),-9],cd,cd,ck,ck);
        if(a[0]>=nextProp&&Math.abs(by-ay)<40){ const r=hash(i,z*3+a[0]); const m=new Mesher(), g=new Mesher(); PROPS[z](m,g,r,P); const ox=ax,oy=Y(ay)-.05,oz=-3.1-hash(i,8)*1.1;
          for(const [s,d] of [[m,M],[g,G]]) for(let q=0;q<s.p.length;q+=3){ d.p.push(s.p[q]+ox,s.p[q+1]+oy,s.p[q+2]+oz); d.n.push(s.n[q],s.n[q+1],s.n[q+2]); d.c.push(s.c[q],s.c[q+1],s.c[q+2]); }
          nextProp=a[0]+190+hash(i,9)*420; }
      }
    }
  }
  flush();
  const put=(m,x,y,zz=0)=>{ m.position.set(X(x),Y(y),zz); world.add(m); return m; };
  const beam=(x1,y1,x2,y2,wood)=>{ const m=new Mesher(), len=Math.hypot(x2-x1,y2-y1)*U, c=wood?0xa9713d:0x6f7788; 
    if(wood) for(let i=0,n=Math.ceil(len/.42);i<n;i++) m.add(BOX,i%2?0xa9713d:0x8d5b30,(i+.5)*len/n-len/2,0,-.55,0,0,(hash(i)-.5)*.05,len/n*.9,.2,2.6);
    else { m.add(BOX,c,0,.09,-.55,0,0,0,len,.1,2.4); m.add(BOX,c,0,-.12,-.55,0,0,0,len,.08,2.4); for(let q=.3;q<len;q+=.7) m.add(BOX,0x8c95a6,q-len/2,-.01,.55,0,0,(Math.floor(q/.7)%2?.7:-.7),.07,.34,.07); }
    m.add(BOX,cl.getHex(),0,.155,.63,0,0,0,len,.03,.06);
    const o=m.mesh(); o.position.set(X((x1+x2)/2),Y((y1+y2)/2),0); o.rotation.z=-Math.atan2(y2-y1,x2-x1); world.add(o); return o; };
  for(const p of L.planks){ beam(...p,false); }
  for(const c of L.crumbles){ const o=beam(...c.p,true), y=o.position.y; dyn.push(()=>{ o.position.y=y-(c.state===2?c.fall*c.fall*14:0)+(c.state===1&&!RM?Math.sin(S.clock*70)*.03:0); o.visible=c.state!==2||c.fall<1.2; }); }
  for(const l of L.loops){ const m=new Mesher(), g=new Mesher(), n=48, R=l.R*U, cx=X(l.cx), cy=Y(l.cy); const at=i=>{ const th=-Math.PI/2+i/n*TAU; return [cx+Math.cos(th)*(R+.12),cy+Math.sin(th)*(R+.12),(.5-i/n)*1.5-.4]; };
    for(let i=0;i<n;i++){ const a=at(i),b=at(i+1),w=.75; const c1=i%4<2?col(0xe9e2f0):col(P.lip); m.quad([a[0],a[1],a[2]+w],[b[0],b[1],b[2]+w],[b[0],b[1],b[2]-w],[a[0],a[1],a[2]-w],c1); g.quad([a[0],a[1],a[2]+w],[b[0],b[1],b[2]+w],[cx+(b[0]-cx)*1.035,cy+(b[1]-cy)*1.035,b[2]+w],[cx+(a[0]-cx)*1.035,cy+(a[1]-cy)*1.035,a[2]+w],cl); }
    world.add(m.mesh(LIT2),new T.Mesh(g.geo(),GLOW2)); }
  // hazards
  for(const h of L.haz){
    if(h.kind==='saw'||h.kind==='arm'){ const b=sawMesh(h.r); world.add(b);
      if(h.kind==='saw'&&h.move){ const a=N.hazAt(h,h.move.period*(.25-(h.move.ph||0)/TAU)), c=[2*h.x0-a[0],2*h.y0-a[1]], m=new Mesher(), len=Math.hypot(a[0]-c[0],a[1]-c[1])*U; m.add(BOX,0x3b3644,0,0,-.35,0,0,0,.16,len+.3,.12); const o=put(m.mesh(),h.x0,h.y0); o.rotation.z=Math.atan2(a[0]-c[0],a[1]-c[1]); }
      let arm=null; if(h.kind==='arm'){ const m=new Mesher(); m.add(BOX,0xd8a02a,h.len*U/2,0,-.3,0,0,0,h.len*U,.2,.16); arm=put(m.mesh(),h.hx,h.hy); const p=new Mesher(); p.add(BOX,0x4a4552,0,-h.hub*U/2,-.75,0,0,0,.34,h.hub*U,.34); p.add(CYL,0x77707f,0,0,-.4,1.57,0,0,.26,.7,.26); put(p.mesh(),h.hx,h.hy); }
      dyn.push((t,rt)=>{ const p=N.hazAt(h,t); b.position.set(X(p[0]),Y(p[1]),0); b.rotation.z=-rt*9; if(arm) arm.rotation.z=-(h.w*t+h.ph); }); }
    else { const m=new Mesher(), r=h.r*U; m.add(BALL,0x45414f,0,0,0,0,0,0,r); for(let i=0;i<9;i++){ const a=i*.7,b=i*2.4; m.add(CONE,0xc7c2d2,Math.cos(a)*Math.cos(b)*r,Math.sin(a)*r,Math.cos(a)*Math.sin(b)*r,0,0,-Math.PI/2+Math.atan2(Math.sin(a),Math.cos(a)*Math.cos(b)),.12,.34); }
      const b=m.mesh(); world.add(b); const c=new Mesher(); c.add(CYL6,0x8d8798,0,-.5,0,0,0,0,.05,1); const ch=put(c.mesh(),h.px,h.py); ch.scale.y=h.L*U; const f=new Mesher(); f.add(BOX,0x5b5466,0,0,-1.1,0,0,0,.5,.3,2.6); f.add(BOX,0x4a4456,0,-h.piv*U/2,-2.2,0,0,0,.36,h.piv*U,.36); put(f.mesh(),h.px,h.py);
      dyn.push(t=>{ const p=N.hazAt(h,t); b.position.set(X(p[0]),Y(p[1]),0); ch.rotation.z=Math.atan2(p[0]-h.px,p[1]-h.py); }); }
  }
  for(const l of L.lasers){ const m=new Mesher(), H=l.h*U; m.add(BOX,0x3a3446,0,.12,0,0,0,0,.5,.24,.7); m.add(BOX,0x3a3446,0,H,0,0,0,0,.5,.3,.7); m.add(BOX,0x4c4559,0,H/2,-1,0,0,0,.2,H,.2); m.add(BOX,0x4c4559,0,H,-.6,0,0,0,.2,.2,1); put(m.mesh(),l.x,l.y);
    const b=put(new T.Mesh(BEAM,add({color:0xff2b55})),l.x,l.y), w=put(new T.Mesh(BEAM,add({color:0xffffff})),l.x,l.y); b.material.userData.own=w.material.userData.own=1; b.scale.set(.34,H,1); w.scale.set(.09,H,1);
    dyn.push(t=>{ const on=N.laserOn(l,t), wn=N.laserWarn(l,t); b.visible=on||wn; w.visible=on; b.material.opacity=on?.85:.25+.2*Math.sin(t*40); }); }
  for(const s of L.spikes){ const m=new Mesher(), n=Math.max(3,Math.round(s.w/22)); for(let i=0;i<n;i++) for(let k=0;k<3;k++) m.add(CONE,k?0xb9b3c6:0xf0ecf7,(i+.5)*s.w*U/n,.24,k*-.6+.4,0,0,0,.14,.52); m.add(BOX,0xc2263d,s.w*U/2,.03,-.2,0,0,0,s.w*U,.08,1.9); put(m.mesh(),s.x,s.y); }
  for(const w of L.walls){ const m=new Mesher(), n=Math.round(w.h/38); for(let i=0;i<n;i++) for(let k=0;k<3;k++){ m.add(BOX,(i+k)%2?0xa36a35:0x8a5628,.34,(i+.5)*w.h*U/n,k*-.85+.55,0,0,0,.66,w.h*U/n*.95,.8); m.add(BOX,0xd8a765,0,(i+.5)*w.h*U/n,k*-.85+.55,.78,0,0,.02,.12,.8); } const o=put(m.mesh(),w.x,w.y); dyn.push(()=>{ o.visible=!w.broken; }); }
  for(const t of L.tnts){ const m=new Mesher(); m.add(BOX,0xe2382c,0,.34,0,0,0,0,.66,.66,.66); m.add(BOX,0xfff2dc,0,.34,0,0,0,0,.68,.22,.68); m.add(BOX,0x2b1b1b,0,.34,.345,0,0,0,.42,.1,.01); m.add(CYL6,0x3a2f2f,.1,.74,0,0,0,.4,.025,.2); const o=put(m.mesh(),t.x,t.y); o.rotation.z=-t.ang; const f=put(new T.Sprite(SPARK),t.x+6,t.y-42); f.scale.setScalar(.5); dyn.push((a,rt)=>{ o.visible=f.visible=t.alive; f.scale.setScalar(.35+.2*Math.sin(rt*23+t.x)); }); }
  for(const b of L.boosts){ const g=new Mesher(), m=new Mesher(); m.add(BOX,0x23283a,0,.03,-.2,0,0,0,2.7,.07,1.7); for(let i=0;i<4;i++) for(const s of [1,-1]) g.add(BOX,0x2fd6ff,i*.62-.95,.08,-.2+s*.33,0,s*.75,0,.6,.03,.16); const a=put(m.mesh(),b.x,b.y),o=put(g.mesh(new T.MeshBasicMaterial({vertexColors:true})),b.x,b.y); o.material.userData.own=1; a.rotation.z=o.rotation.z=-b.ang; dyn.push((t,rt)=>{ o.material.color.setScalar(.65+.35*Math.sin(rt*9)); }); }
  for(const s of L.springs){ const m=new Mesher(); for(let i=0;i<4;i++) m.add(TOR,0xc9c4d6,0,.1+i*.1,-.2,1.57,0,0,.4,.4,.3); m.add(BOX,0x3fe07a,0,.5,-.2,0,0,0,1.5,.12,1.5); const o=put(m.mesh(),s.x,s.y); dyn.push(()=>{ o.scale.y=s.cd>0?1+s.cd*2.6:1; }); }
  for(const f of L.fans){ const w=f.w*U,h=f.h*U,m=new Mesher(); m.add(CYL,0x3f4a4d,0,.1,-.5,0,0,0,w*.42,.3,1.4); const b=new Mesher(); for(let i=0;i<4;i++) b.add(BOX,0xd6f05a,Math.cos(i*1.57)*w*.19,0,Math.sin(i*1.57)*.5,.35,-i*1.57,0,w*.36,.06,.34); put(m.mesh(),f.x,f.y); const o=put(b.mesh(),f.x,f.y-16,-.5); const a=put(new T.Mesh(PLANE,add({color:0xd8ffe0,map:windTex.clone(),opacity:.3})),f.x,f.y-f.h/2,-.3); a.material.map.needsUpdate=true; a.material.map.wrapT=T.RepeatWrapping; a.material.userData.own=1; a.scale.set(w,h,1); dyn.push((t,rt)=>{ o.rotation.y=rt*16; a.material.map.offset.y=-rt*1.6%1; }); }
  for(const p of L.portals) for(const [x,y,c] of [[p.ax,p.ay,0x2fd6ff],[p.bx,p.by,0xff8a2a]]){ const o=put(new T.Mesh(TOR,add({color:c,blending:T.NormalBlending})),x,y-46,-.1), d=put(new T.Mesh(DISC,add({color:c,map:softTex,opacity:.7})),x,y-46,-.15); o.material.userData.own=d.material.userData.own=1; o.scale.set(.75,1.15,.6); d.scale.set(1.1,1.6,1); dyn.push((t,rt)=>{ d.rotation.z=rt*2; o.scale.x=.75+.05*Math.sin(rt*6); }); }
  for(const c of L.cps){ const o=gate(1.9,c.reached?0x3fe07a:0xe8e2f2,0x3b3448); put(o,c.x,c.y); const k=o.children[1]; dyn.push(()=>{ k.material.color.setHex(c.reached?0x3fe07a:0xb7aec8); }); }
  if(L.finish){ const m=new Mesher(); for(const zz of [.9,-2.2]) m.add(BOX,0x2b2636,0,2.2,zz,0,0,0,.26,4.4,.26); for(let i=0;i<2;i++) for(let k=0;k<12;k++) m.add(BOX,(i+k)%2?0x17141f:0xfaf6ff,0,3.75+i*.4,.75-k*.255,0,0,0,.1,.4,.255); put(m.mesh(),L.finish.x,L.finish.y); }
  for(const s of L.signs){ const c=canvasTex(512,128,(x)=>{ x.fillStyle='#1c1028'; x.fillRect(0,0,512,128); x.strokeStyle=P.lip; x.lineWidth=10; x.strokeRect(5,5,502,118); x.fillStyle='#fff6e6'; x.font='44px BarlowC,Arial Narrow,sans-serif'; x.textAlign='center'; x.textBaseline='middle'; x.fillText(s.text,256,68,470); }); const m=new T.Mesh(PLANE,new T.MeshBasicMaterial({map:c})); m.material.userData.own=1; m.scale.set(5,1.25,1); put(m,s.x,s.y-120,-2.2); const l=new Mesher(); for(const q of [-1.9,1.9]) l.add(BOX,0x4a3b33,q,1,-2.3,0,0,0,.14,2,.14); put(l.mesh(),s.x,s.y); }
  // nuggets: one instanced mesh, gem on its own
  const ns=L.nuggets.filter(n=>!n.gem), inst=new T.InstancedMesh(NUG,NUGM,ns.length||1); inst.frustumCulled=false; world.add(inst); inst.userData.keep=1;
  dyn.push((t,rt)=>{ const x0=view.x-view.w, x1=view.x+view.w; let k=0; for(const n of ns){ const x=X(n.x); if(n.got||x<x0||x>x1) continue; _m.compose(_p.set(x,Y(n.y)+Math.sin(rt*3+n.x)*.05,0),_q.setFromEuler(_e.set(.3,rt*2.6+n.x,0)),_s.set(.2,.2,.2)); inst.setMatrixAt(k++,_m); } inst.count=k; inst.instanceMatrix.needsUpdate=true; });
  const gm=L.nuggets.find(n=>n.gem); if(gm){ const had=APP.kind==='career'&&save.gems[L.idx]; const o=put(new T.Mesh(GEM,had?GEMOLD:GEMM),gm.x,gm.y), h=put(new T.Mesh(PLANE,add({map:softTex,color:0xff5fd2,opacity:had?.2:.7})),gm.x,gm.y,-.2); h.material.userData.own=1; h.scale.setScalar(2.2); dyn.push((t,rt)=>{ o.visible=h.visible=!gm.got; o.rotation.y=rt*2; }); }
}
const PLANE=new T.PlaneGeometry(1,1), DISC=new T.CircleGeometry(1,24), BEAM=new T.PlaneGeometry(1,1); BEAM.translate(0,.5,0);
const GLOW2=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
const NUG=new T.DodecahedronGeometry(1,0), NUGM=new T.MeshLambertMaterial({color:0xffc22e,emissive:0x8a4a00}), GEM=new T.OctahedronGeometry(.42,0), GEMM=new T.MeshLambertMaterial({color:0xff5fd2,emissive:0x99206f}), GEMOLD=new T.MeshLambertMaterial({color:0x8a7f98,emissive:0x2a2433});
const SPARK=new T.SpriteMaterial({map:softTex,color:0xffd060,blending:T.AdditiveBlending,depthWrite:false,transparent:true});
const windTex=canvasTex(64,128,(x)=>{ for(let i=0;i<14;i++){ const px=hash(i,1)*60, py=hash(i,2)*90; const g=x.createLinearGradient(0,py,0,py+38); g.addColorStop(0,'rgba(255,255,255,0)'); g.addColorStop(.5,'rgba(255,255,255,1)'); g.addColorStop(1,'rgba(255,255,255,0)'); x.fillStyle=g; x.fillRect(px,py,2,38); } });
for(const g of [PLANE,DISC,BEAM,NUG,GEM,TOR,BOX,CYL,CYL6,CONE,BALL,ROCK]) g.userData.keep=1;
const sawCache={};
function sawMesh(r){ let g=sawCache[r]; if(!g){ const s=new T.Shape(), n=16, R=r*U; for(let i=0;i<n;i++){ const a=i/n*TAU,b=(i+.75)/n*TAU; s[i?'lineTo':'moveTo'](Math.cos(a)*R*.82,Math.sin(a)*R*.82); s.lineTo(Math.cos(b)*R*1.06,Math.sin(b)*R*1.06); }
    const e=new T.ExtrudeGeometry(s,{depth:.1,bevelEnabled:false}); e.computeVertexNormals(); const m=new Mesher(); m.add(e,0xd9dce8,0,0,-.05); m.add(CYL,0xc2263d,0,0,0,1.57,0,0,R*.42,.16,R*.42); m.add(BOX,0x8f94a6,R*.6,0,0,0,0,0,R*.3,.05,.13); m.add(BOX,0x8f94a6,-R*.6,0,0,0,0,0,R*.3,.05,.13); g=sawCache[r]=m.geo(); g.userData.keep=1; }
  return new T.Mesh(g,LIT); }
function gate(h,c,post){ const o=new T.Group(), m=new Mesher(); for(const z of [.85,-1.9]) m.add(BOX,post,0,h/2,z,0,0,0,.14,h,.14); o.add(m.mesh()); const g=new T.Mesh(BOX,new T.MeshBasicMaterial({color:c})); g.material.userData.own=1; g.scale.set(.1,.24,2.75); g.position.set(0,h,-.52); o.add(g); return o; }

/* ================= Bike and rider ================= */
let BM=null, GHM=null;
const tyre=new T.TorusGeometry(.245,.065,8,22);
function makeBike(shape,paint,ghost){
  const o=new T.Group(), body=new T.Group(), c=paint; scene.add(o); const mk=0x3a3745, st=0xd5d8e6; o.add(body);
  const mats=ghost?new T.MeshBasicMaterial({color:ghost,transparent:true,opacity:.3,depthWrite:false}):LIT;
  const M=new Mesher(), p=(x,y)=>[x*U,-y*U];
  const bar=(x1,y1,x2,y2,w,d,k,z=0)=>{ const a=p(x1,y1),b=p(x2,y2); M.add(BOX,k,(a[0]+b[0])/2,(a[1]+b[1])/2,z,0,0,Math.atan2(b[1]-a[1],b[0]-a[0]),Math.hypot(b[0]-a[0],b[1]-a[1]),w,d); };
  for(const z of [.09,-.09]){ bar(0,0,26,-8,.05,.04,st,z); bar(64,0,52,-34,.05,.045,st,z); }
  bar(24,-8,42,-12,.24,.2,mk); M.add(CYL,0x6a6d7c,.66,.28,0,1.57,0,0,.11,.26,.11);       // engine
  bar(20,-10,46,-30,.08,.1,c); bar(12,-28,46,-31,.13,shape===2?.26:.2,c); bar(-10,-32,16,-29,.06,.17,c); bar(6,-32,30,-33,.07,.2,mk);
  bar(38,-24,54,-22,.2,.24,c); bar(48,-14,78,-16,.035,.15,c); M.add(BOX,0xfff3c8,1.12,.68,0,0,0,.2,.06,.17,.17);
  bar(50,-37,50,-37.5,.05,.62,mk); bar(-6,-18,22,-12,.09,.09,st,.14);
  if(shape===1){ bar(-20,-38,8,-31,.04,.14,c); } if(shape===2){ bar(16,-20,36,-20,.18,.3,c); bar(-8,-22,18,-16,.09,.09,st,-.14); }
  body.add(new T.Mesh(M.geo(),mats));
  const wheels=[0,1].map(i=>{ const W=new Mesher(); W.add(tyre,0x1c1a22); W.add(TOR,c,0,0,0,0,0,0,.185,.185,.08); for(let k=0;k<5;k++) W.add(BOX,st,0,0,0,0,0,k*Math.PI/5,.36,.018,.02); W.add(CYL6,mk,0,0,0,1.57,0,0,.05,.16,.05); const m=new T.Mesh(W.geo(),mats); m.position.x=i*64*U; o.add(m); return m; });
  // rider: limbs are stretched between joints every frame, so the same parts work as a ragdoll
  const limb=(r,k)=>{ const g=new T.CylinderGeometry(r*.82,r,1,7); g.translate(0,.5,0); const m=new T.Mesh(g,ghost?mats:new T.MeshLambertMaterial({color:k})); scene.add(m); return m; };
  const suit=0x2f3350, R={torso:limb(.15,c),armL:limb(.055,suit),armR:limb(.055,suit),foreL:limb(.05,c),foreR:limb(.05,c),thL:limb(.085,suit),thR:limb(.085,suit),shL:limb(.065,0x1f2233),shR:limb(.065,0x1f2233)};
  const H=new Mesher(); H.add(BALL,0xf4efe4,0,0,0,0,0,0,.215); H.add(BOX,c,-.03,.1,0,0,0,0,.3,.08,.26); H.add(BOX,0x1a1826,.13,.0,0,0,0,0,.16,.12,.28); H.add(BOX,c,.17,-.12,0,0,0,.2,.14,.09,.2); H.add(BOX,c,.17,.13,0,0,0,.25,.2,.03,.26);
  const head=new T.Mesh(H.geo(),mats); scene.add(head);
  return {o,body,wheels,R,head,parts:[o,head,...Object.values(R)],mats,ghost};
}
const UP=new T.Vector3(0,1,0), _a=new T.Vector3(), _b=new T.Vector3();
function setLimb(m,ax,ay,az,bx,by,bz){ _a.set(bx-ax,by-ay,bz-az); const l=_a.length()||1e-4; m.position.set(ax,ay,az); m.quaternion.setFromUnitVectors(UP,_a.multiplyScalar(1/l)); m.scale.set(1,l,1); }
function poseRider(B,J,ang){ // J: joints in 3D xy
  const j=(k,z)=>[J[k][0],J[k][1],z], L=(m,a,za,b,zb)=>setLimb(m,...j(a,za),...j(b,zb));
  L(B.R.torso,'hip',0,'shoulder',0); L(B.R.armL,'shoulder',.17,'elbow',.27); L(B.R.armR,'shoulder',-.17,'elbow',-.27); L(B.R.foreL,'elbow',.27,'hand',.24); L(B.R.foreR,'elbow',-.27,'hand',-.24);
  L(B.R.thL,'hip',.1,'knee',.19); L(B.R.thR,'hip',-.1,'knee',-.19); L(B.R.shL,'knee',.19,'foot',.15); L(B.R.shR,'knee',-.19,'foot',-.15);
  B.head.position.set(J.head[0],J.head[1],0); B.head.rotation.z=ang; }
function poseBike(B,Rx,Ry,ang,lean,tuck,sus,rag){
  const c=Math.cos(ang), s=Math.sin(ang); B.o.position.set(X(Rx),Y(Ry),0); B.o.rotation.z=-ang; B.body.position.y=-sus*.55*U;
  if(rag){ const J={}; ['head','shoulder','hand','hip','knee','foot'].forEach((k,i)=>{ J[k]=[X(rag.pts[i].x),Y(rag.pts[i].y)]; }); J.elbow=[(J.shoulder[0]+J.hand[0])/2,(J.shoulder[1]+J.hand[1])/2]; poseRider(B,J,Math.atan2(J.head[1]-J.hip[1],J.head[0]-J.hip[0])-1.57); return; }
  const P=N.riderPose(lean,tuck,sus), J={}; for(const k in P){ const [lx,ly]=P[k]; J[k]=[X(Rx+c*lx-s*ly),Y(Ry+s*lx+c*ly)]; } poseRider(B,J,-ang+.12-lean*.16); }
function dropBike(B){ if(!B) return; B.parts.forEach(p=>drop(p)); }
function refreshBike(){ dropBike(BM); BM=makeBike(curBike().shape,PAINTS[save.paint][1]); N.setBike(curBike()); }
const shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:softTex,color:0x000000,transparent:true,opacity:.55,depthWrite:false})); shadow.rotation.order='ZXY'; scene.add(shadow);

/* ---------- particles ---------- */
const PN=360, pa=[], pGeo=new T.BufferGeometry(), pPos=new Float32Array(PN*3), pCol=new Float32Array(PN*3), pSz=new Float32Array(PN);
pGeo.setAttribute('position',new T.BufferAttribute(pPos,3)); pGeo.setAttribute('color',new T.BufferAttribute(pCol,3)); pGeo.setAttribute('size',new T.BufferAttribute(pSz,1));
const pMat=new T.ShaderMaterial({uniforms:{map:{value:softTex},k:{value:600}},transparent:true,depthWrite:false,vertexShader:'attribute float size;attribute vec3 color;varying vec3 c;uniform float k;void main(){c=color;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=size*k/-m.z;gl_Position=projectionMatrix*m;}',fragmentShader:'uniform sampler2D map;varying vec3 c;void main(){float a=texture2D(map,gl_PointCoord).a;gl_FragColor=vec4(c,smoothstep(.02,.55,a)*.85);}'});
const pts=new T.Points(pGeo,pMat); pts.frustumCulled=false; scene.add(pts);
function P(x,y,vx,vy,life,size,c,grav=0,drag=1,z=0){ if(pa.length>=PN) pa.shift(); pa.push({x,y,z,vx,vy,vz:(Math.random()-.5)*(Math.abs(vx)+Math.abs(vy))*.35,life,max:life,size,c:new T.Color(c),grav,drag}); }
function stepParts(dt){ let k=0; for(let i=pa.length-1;i>=0;i--){ const p=pa[i]; p.life-=dt; if(p.life<=0){ pa.splice(i,1); continue; } p.vy+=p.grav*dt; const d=Math.exp(-p.drag*dt); p.vx*=d; p.vy*=d; p.vz*=d; p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt; }
  for(const p of pa){ const f=p.life/p.max; pPos[k*3]=X(p.x); pPos[k*3+1]=Y(p.y); pPos[k*3+2]=p.z*U; pCol[k*3]=p.c.r; pCol[k*3+1]=p.c.g; pCol[k*3+2]=p.c.b; pSz[k]=p.size*U*(.3+.7*f)*1.5; k++; }
  pGeo.setDrawRange(0,k); for(const a of ['position','color','size']) pGeo.attributes[a].needsUpdate=true; pMat.uniforms.k.value=cv.height/(2*Math.tan(cam.fov*Math.PI/360)); }

/* weather */
const WN=150, wPos=new Float32Array(WN*3), wGeo=new T.BufferGeometry(); wGeo.setAttribute('position',new T.BufferAttribute(wPos,3));
const wMat=new T.PointsMaterial({size:.12,map:softTex,transparent:true,depthWrite:false,color:0xffffff}), wPts=new T.Points(wGeo,wMat); wPts.frustumCulled=false; scene.add(wPts);
const WS={dust:[-5,-.3,.16],embers:[-1,2.2,.13],snow:[-2,-2.6,.17],sparks:[-.5,1.2,.1],spores:[-.6,.5,.15],rain:[-3,-19,.1]};
function weather(dt,t){ const k=N.ZONES[curZone].amb, w=WS[k]; wPts.visible=!!w&&PR>.55&&!RM; if(!wPts.visible) return; wMat.size=w[2]; wMat.color.set(N.PAL.ambC);
  for(let i=0;i<WN;i++){ const s=.6+hash(i,3)*.8; const bx=(hash(i,1)*44+t*w[0]*s-view.x)%44, by=(hash(i,2)*26+t*w[1]*s-view.y)%26; wPos[i*3]=view.x+((bx+66)%44)-22+Math.sin(t+i)*.3; wPos[i*3+1]=view.y+((by+39)%26)-13; wPos[i*3+2]=hash(i,5)*14-9; } wGeo.attributes.position.needsUpdate=true; }

/* blast wall for Blast Run */
const blast=new T.Group(); blast.visible=false; scene.add(blast);
for(let i=0;i<16;i++){ const s=new T.Sprite(new T.SpriteMaterial({map:softTex,color:[0xff5a1a,0xffb12e,0xff2a1a,0xfff0b0][i%4],blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false})); s.userData={r:hash(i,4),i}; blast.add(s); }
const smoke=new T.Mesh(PLANE,new T.MeshBasicMaterial({color:0x140806,fog:false})); smoke.scale.set(60,60,1); smoke.position.set(-33,0,1.2); blast.add(smoke);

/* ================= Sound ================= */
const A={ctx:null};
function audio(){ if(A.ctx){ if(A.ctx.state==='suspended') A.ctx.resume(); return; }
  try{ const c=A.ctx=new (window.AudioContext||window.webkitAudioContext)(); A.out=c.createDynamicsCompressor(); A.out.connect(c.destination);
    A.e=[['sawtooth',1],['square',.5],['sawtooth',1.51]].map(([t,k],i)=>{ const o=c.createOscillator(), g=c.createGain(); o.type=t; g.gain.value=[.6,.5,.18][i]; o.connect(g); o.k=k; o.g=g; o.start(); return o; });
    A.f=c.createBiquadFilter(); A.f.type='lowpass'; A.f.Q.value=3; A.g=c.createGain(); A.g.gain.value=0; A.e.forEach(o=>o.g.connect(A.f)); A.f.connect(A.g); A.g.connect(A.out);
    const n=c.sampleRate, b=A.nb=c.createBuffer(1,n,n), d=b.getChannelData(0); for(let i=0;i<n;i++) d[i]=Math.random()*2-1;
    const w=c.createBufferSource(); w.buffer=b; w.loop=true; A.wf=c.createBiquadFilter(); A.wf.type='bandpass'; A.wf.frequency.value=900; A.wg=c.createGain(); A.wg.gain.value=0; w.connect(A.wf); A.wf.connect(A.wg); A.wg.connect(A.out); w.start();
    A.mu=c.createGain(); A.mu.gain.value=.5; A.mu.connect(A.out); A.next=c.currentTime+.1; A.step=0; }catch(e){ A.ctx=null; } }
function tone(f,d,type='square',v=.07,to=0,at=0,out=A.out){ if(!A.ctx||save.muted) return; const c=A.ctx,t=(at||c.currentTime),o=c.createOscillator(),g=c.createGain(); o.type=type; o.frequency.setValueAtTime(f,t); if(to) o.frequency.exponentialRampToValueAtTime(to,t+d); g.gain.setValueAtTime(v,t); g.gain.exponentialRampToValueAtTime(.0001,t+d); o.connect(g); g.connect(out); o.start(t); o.stop(t+d+.02); }
function noise(d,v,cut,type='lowpass',at=0,out=A.out){ if(!A.ctx||save.muted) return; const c=A.ctx,t=at||c.currentTime,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain(); s.buffer=A.nb; f.type=type; f.frequency.value=cut; g.gain.setValueAtTime(v,t); g.gain.exponentialRampToValueAtTime(.0001,t+d); s.connect(f); f.connect(g); g.connect(out); s.start(t,Math.random()*.4,d); }
const ROOT=[55,49,41.2,58.3,46.2,51.9,43.7,49,38.9,55], RIFF=[0,0,12,0,3,0,10,0,0,0,12,0,7,5,3,-2];
function music(){ if(!A.ctx||save.muted||!save.music||document.hidden){ if(A.ctx) A.next=A.ctx.currentTime+.05; return; } const c=A.ctx, sp=60/(APP.kind==='blast'?148:128)/4; if(A.next<c.currentTime-.3) A.next=c.currentTime;
  while(A.next<c.currentTime+.15){ const s=A.step%16, bar=Math.floor(A.step/16)%4, t=A.next, f=ROOT[curZone<0?0:curZone]*Math.pow(2,([0,0,-4,-2][bar])/12); const play=APP.scr==='play';
    if(s%4===0) tone(130,.14,'sine',.34,42,t,A.mu); if(play&&s%8===4){ noise(.12,.16,1800,'highpass',t,A.mu); } if(s%2) noise(.03,.05,7000,'highpass',t,A.mu);
    if(s%2===0||s===13) tone(f*Math.pow(2,RIFF[s]/12)*(s%4===2?1:1),sp*1.7,'sawtooth',.085,0,t,A.mu);
    if(play&&[0,3,6,11,14].includes(s)) tone(f*8*Math.pow(2,[0,3,7,10,12][(s+bar*2)%5]/12),.12,'square',.022,0,t,A.mu);
    A.next+=sp; A.step++; } }
function engine(on,inp,dt){ if(!A.ctx) return; const t=A.ctx.currentTime, air=!(S.cont[0].hit||S.cont[1].hit); const tg=.16+(inp.gas?(air?.8:.42):0)+Math.min(S.speed,1400)/1400*.5+(S.burn?.35:0); A.rpm=A.rpm||.2; A.rpm+=(tg-A.rpm)*Math.min(1,dt*(tg>A.rpm?7:3));
  const live=on&&!save.muted&&!S.crashed; A.g.gain.setTargetAtTime(live?(inp.gas?.06:.035):0,t,.06); const f=34+A.rpm*98; A.e.forEach(o=>o.frequency.setTargetAtTime(f*o.k,t,.03)); A.f.frequency.setTargetAtTime(380+f*8,t,.06); A.wg.gain.setTargetAtTime(live?(S.burn?.12:0)+clamp((S.speed-450)/900,0,1)*.05:0,t,.08); A.wf.frequency.setTargetAtTime(S.burn?500:1000,t,.1); }

/* ================= Game events ================= */
const burst=(x,y,n,v,life,size,c,g,up=0)=>{ for(let i=0;i<n;i++){ const a=Math.random()*TAU,q=v*(.3+Math.random()*.7); P(x,y,Math.cos(a)*q,Math.sin(a)*q-up,life*(.6+Math.random()*.6),size*(.6+Math.random()*.8),Array.isArray(c)?c[i%c.length]:c,g,1.2); } };
const EV={
  crash:k=>{ tone(180,.35,'sawtooth',.08,60); noise(.25,.2,1200); if(k==='laser') tone(1400,.3,'sawtooth',.05,180); $('#pop').textContent=''; },
  boom:t=>{ noise(.9,.7,600); tone(70,.6,'sine',.4,28); burst(t.x,t.y-16,50,640,.7,16,['#ffb12e','#ff5a2a','#fff0b0'],500,120); burst(t.x,t.y-20,22,200,1.4,36,'#3a2c33',-60,60); },
  saw:p=>{ noise(.25,.25,4000,'highpass'); burst(p.x,p.y,22,520,.4,6,'#fff3b0',900,150); },
  spike:p=>{ noise(.2,.25,3000); burst(p.x,p.y,14,380,.35,6,'#e9e4ff',900,150); },
  laser:p=>burst(p.x,p.y,20,460,.4,7,'#ff3355',300),
  flip:n=>{ tone(660,.09,'square',.06); setTimeout(()=>tone(990+n*110,.16,'square',.06),80); },
  wheelie:t=>popup('WHEELIE',t.toFixed(1)+'s','#fff6e6'),
  nugget:n=>{ APP.chain=(APP.chainT>0?APP.chain+1:0); APP.chainT=.5; tone(880*Math.pow(2,[0,2,4,7,9,12][Math.min(5,APP.chain)]/12),.09,'triangle',.09); burst(n.x,n.y,5,170,.3,6,'#ffd24a'); },
  gem:n=>{ [880,1108,1318,1760].forEach((f,i)=>setTimeout(()=>tone(f,.2,'triangle',.1),i*70)); burst(n.x,n.y,26,420,.7,9,['#ff5fd2','#ffffff'],200); popup('GEM!','+half a tank','#ff8fe0'); },
  cp:()=>{ tone(520,.1,'triangle',.1); setTimeout(()=>tone(780,.16,'triangle',.1),90); },
  spring:()=>tone(200,.25,'triangle',.14,700),
  land:p=>{ const k=Math.min(1,(p.imp-480)/700); noise(.18,.25+.35*k,260); S.shake=Math.max(S.shake,2+5*k); for(let i=0;i<10+14*k;i++) P(p.x+(Math.random()-.5)*70,p.y,(Math.random()-.5)*300,-40-Math.random()*120,.6,18,N.PAL.dust,180,2.2); },
  smash:w=>{ noise(.5,.5,1600); tone(120,.25,'square',.08,60); for(let i=0;i<34;i++) P(w.x+17,w.y-Math.random()*w.h,200+Math.random()*600,-Math.random()*420,1,14,i%2?'#a36a35':'#6b4220',1200,.6); popup('SMASHED','','#ffb12e'); },
  crumble:()=>noise(.3,.25,1200),
  portal:p=>{ tone(320,.3,'sine',.12,1300); S.flash=Math.max(S.flash,.5); burst(p.bx,p.by-46,24,300,.45,10,'#ff9a3a'); },
  respawn:()=>tone(440,.08,'triangle',.06,660),
  finish:()=>{ [523,659,784,1046].forEach((f,i)=>setTimeout(()=>tone(f,.2,'square',.07),i*110)); const f=N.LV.finish; for(let i=0;i<60;i++) P(f.x+(Math.random()-.5)*200,f.y-190,(Math.random()-.5)*600,-100-Math.random()*420,1.6,10,['#ffb12e','#2fd6ff','#ff5fd2','#9be22d'][i%4],500,1.4); },
};
function popup(t,sub='',c){ const d=document.createElement('div'); d.className='pp'; d.style.color=c||N.PAL.lip; d.textContent=t; if(sub){ const s=document.createElement('small'); s.textContent=sub; d.appendChild(s); } const p=$('#pop'); while(p.children.length>1) p.firstChild.remove(); p.appendChild(d); setTimeout(()=>d.remove(),1250); }

/* ================= Modes ================= */
const APP={scr:'menu',kind:'demo',demo:0,idx:0,chain:0,chainT:0,shown:false,rival:null,wall:0,day:0,daily:null,seed:0}, view={x:0,y:0,w:20};
let GH=null;
const today=()=>{ const d=new Date(); return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5); };
function decodeGhost(str){ try{ const o=JSON.parse(str),b=atob(o.d),u=new Uint8Array(b.length); for(let i=0;i<b.length;i++) u[i]=b.charCodeAt(i); const a=new Int16Array(u.buffer),out=[]; let x=o.x,y=o.y; for(let i=0;i<a.length;i+=3){ x+=a[i]; y+=a[i+1]; out.push(x/2,y/2,a[i+2]/5000); } return out; }catch(e){ return null; } }
function encodeGhost(r){ const n=r.length/3; if(n<2) return null; const a=new Int16Array(n*3); let qx=Math.round(r[0]*2),qy=Math.round(r[1]*2); const h={x:qx,y:qy}; for(let i=0;i<n;i++){ const dx=clamp(Math.round(r[i*3]*2)-qx,-32767,32767),dy=clamp(Math.round(r[i*3+1]*2)-qy,-32767,32767); qx+=dx; qy+=dy; a[i*3]=dx; a[i*3+1]=dy; a[i*3+2]=Math.round(r[i*3+2]*5000); }
  const u=new Uint8Array(a.buffer); let s=''; for(let i=0;i<u.length;i+=4096) s+=String.fromCharCode.apply(null,u.subarray(i,i+4096)); h.d=btoa(s); return JSON.stringify(h); }
function setGhost(rec,mine){ dropBike(GHM); GHM=null; GH=rec&&rec.length>6?{rec,mine}:null; if(GH) GHM=makeBike(0,0x888888,mine?0x7fe6ff:0xff7a6a); }

function begin(kind,idx){
  N.setEvents(null); APP.kind=kind; APP.shown=false; APP.chainT=0; pa.length=0; $('#pop').textContent=''; $('#tip').hidden=true;
  let rec=null, mine=false;
  if(kind==='career'){ APP.idx=idx; let g=null; try{ g=localStorage.getItem('nq-ghost-'+idx); }catch(e){} rec=g&&decodeGhost(g); mine=!!rec; if(!rec){ if(!APP.rival||APP.rival.i!==idx){ N.loadLevel(idx); const r=N.runBot(60); APP.rival={i:idx,rec:r.ok?r.rec:null,time:r.time}; } rec=APP.rival.rec; } N.loadLevel(idx); }
  else if(kind==='demo'){ N.loadLevel([0,24,44,64,84,104,124,144,164,184][APP.demo%10]); S.started=true; }
  else if(kind==='daily'){ const d=today(); if(!APP.daily||APP.day!==d){ APP.daily=N.dailyTrack(d); APP.day=d; APP.dailyRec=null; } N.loadCustom(APP.daily.build,APP.daily.zone); N.LV.def=APP.daily; if(!APP.dailyRec){ APP.dailyRec=N.runBot(60).rec; N.loadCustom(APP.daily.build,APP.daily.zone); N.LV.def=APP.daily; } rec=APP.dailyRec; }
  else if(kind==='blast'){ APP.seed=(Date.now()>>>3)%1e7; const z=Math.floor(Math.random()*10); N.loadCustom(N.blastTrack(APP.seed),z===8?0:z===3?9:z); APP.wall=-900; }
  const z=kind==='career'||kind==='demo'?LV[N.LV.idx].zone:N.ZONES.findIndex(q=>q.pal===N.PAL);
  setZone(z); buildTrack(); setGhost(kind==='demo'||kind==='blast'?null:rec,mine); N.setBike(curBike()); N.setEvents(kind==='demo'?null:EV); N.setPopup(kind==='demo'?()=>{}:popup);
  S.nitro=kind==='demo'?0:.35; acc=0; blast.visible=kind==='blast'; view.w=22; perf.t=perf.n=0;
  if(kind!=='demo'){ audio(); $('#hName').textContent=kind==='career'?(idx+1)+'. '+LV[idx].name:kind==='daily'?'Daily Dig':'Blast Run'; $('#hZone').textContent=kind==='blast'?'Best '+save.blast+' m':N.ZONES[z].name;
    if(kind==='career'){ save.zone=z; const tp=TIPS[idx]; if(tp){ $('#tip').textContent=tp; $('#tip').hidden=false; } }
    show('play'); }
}
const TIPS={0:'Lean back over the jumps to flip. Every flip takes a second off your time and fills your nitro.',1:'Hold Space to burn nitro. In the air it pushes you wherever the bike points.',2:'The pink gem floats high. Point the front wheel up and burn nitro to reach it.',3:'Wheelies fill the nitro tank too. Tap back while you ride.'};
function finishRun(){
  APP.shown=true; let pay=S.got, tag='', rows=[], big, st=0, next='Next track', title;
  if(APP.kind==='career'){ const i=APP.idx,d=LV[i],t=+S.final.toFixed(2),prev=save.best[i],best=prev==null||t<prev; st=t<=d.stars[0]?3:t<=d.stars[1]?2:1; const up=Math.max(0,st-(save.stars[i]||0)); pay+=up*30;
    if(best){ save.best[i]=t; const g=encodeGhost(S.rec); if(g) try{ localStorage.setItem('nq-ghost-'+i,g); }catch(e){} }
    save.stars[i]=Math.max(st,save.stars[i]||0); save.cleared[i]=true; if(S.gem&&!save.gems[i]){ save.gems[i]=1; pay+=60; tag='Gem found: +60 nuggets. '; }
    if(prev==null&&APP.rival&&APP.rival.rec) tag+=t<APP.rival.time?'You beat the rival!':'The rival was '+(t-APP.rival.time).toFixed(2)+'s faster.'; else if(best) tag+='New best time!';
    title=(i+1)+'. '+d.name; big=fmt(t); rows=[['Ride time',fmt(S.time)],['Flips',S.flips+(S.bonus?'  (−'+S.bonus+'s)':'')],['Crashes',S.deaths],['Best',fmt(save.best[i])],['3 stars under',fmt(d.stars[0])]]; if(i>=LV.length-1) next='All tracks'; else if((i+1)%20===0) next='Next zone: '+N.ZONES[N.zoneIdx(i+1)].name; }
  else if(APP.kind==='daily'){ const t=+S.final.toFixed(2),d=today(),d0=save.daily&&save.daily.d===d?save.daily.t:null,best=d0==null||t<d0; st=t<=APP.daily.stars[0]?3:t<=APP.daily.stars[1]?2:1; if(d0==null){ pay=pay*2+100; tag='First finish today: nuggets doubled, +100.'; } else if(best) tag='New best today!'; if(best) save.daily={d,t}; title='Daily Dig'; big=fmt(t); rows=[['Flips',S.flips],['Crashes',S.deaths],['Best today',fmt(save.daily.t)],['3 stars under',fmt(APP.daily.stars[0])]]; next='Ride it again'; }
  else { const m=metres(); pay+=Math.floor(m/20); const best=m>save.blast; if(best) save.blast=m; title=S.finished?'You outran the blast!':'The blast got you'; big=m+' m'; tag=best?'New record!':''; rows=[['Flips',S.flips],['Longest air',S.maxAir.toFixed(1)+'s'],['Record',save.blast+' m']]; next='Run again'; }
  save.cash+=pay; rows.push(['Nuggets','+'+pay]); persist();
  $('#rT').textContent=title; $('#rBig').textContent=big; $('#rTag').textContent=tag; $('#rStars').hidden=!st; $('#rStars').innerHTML=[1,2,3].map(k=>k<=st?'<b>★</b>':'★').join('');
  $('#rRows').innerHTML=rows.map(r=>'<span>'+r[0]+'</span><span>'+r[1]+'</span>').join(''); $('#rNext').textContent=next; show('result'); $('#rNext').focus();
}
const metres=()=>Math.max(0,Math.round((Math.max(APP.far||0,0)-120)/20));

/* ================= Screens ================= */
const SCR=['menu','tracks','garage','pause','result'];
let touch=matchMedia('(pointer: coarse)').matches;
function show(n){ APP.scr=n; for(const s of SCR) $('#'+s).hidden=s!==n; $('#hud').hidden=!(n==='play'||n==='pause'||n==='result'); $('#pop').hidden=n!=='play'; $('#hud').style.opacity=n==='result'?.25:1; $('#touch').hidden=!(touch&&n==='play'); document.body.classList.toggle('has-touch',touch);
  $('#hint').hidden=!(n==='play'&&!S.started); $('#hint').textContent=touch?'Hold GAS to ride':'Hold ↑ or W to ride';
  if(n==='menu'){ const i=nextTrack(), d=save.daily&&save.daily.d===today(); $('#mRideS').textContent='Track '+(i+1)+': '+LV[i].name; $('#mTracksS').textContent=totalStars()+' of 600 stars'; $('#mBlastS').textContent=save.blast?'Outrun the explosion. Best '+save.blast+' m':'Outrun the explosion'; $('#mDailyS').textContent=d?'Today: '+fmt(save.daily.t):'New track today, double nuggets'; $('#mGarageS').textContent=curBike().name+', '+save.cash.toLocaleString()+' nuggets'; }
  if(n==='tracks') drawTracks(); if(n==='garage') drawGarage();
  if(n==='pause'){ $('#pGh').textContent='Ghost: '+(save.ghost?'on':'off'); $('#pMu').textContent='Sound: '+(save.muted?'off':'on'); $('#pMs').textContent='Music: '+(save.music?'on':'off'); $('#pGo').focus(); } }
function drawTracks(){ const z=clamp(save.zone|0,0,9), Z=N.ZONES[z]; $('#tracks').style.setProperty('--z',Z.pal.lip); $('#tkT').textContent=Z.name; $('#tkS').textContent='★ '+totalStars()+' / 600'; $('#rule').textContent=Z.rule;
  const zs=$('#zones'); zs.textContent=''; N.ZONES.forEach((q,i)=>{ let s=0; for(let k=i*20;k<i*20+20;k++) s+=save.stars[k]||0; const b=document.createElement('button'); b.className='zn'; b.style.setProperty('--z',q.pal.lip); b.setAttribute('role','tab'); b.setAttribute('aria-selected',i===z); b.disabled=!unlocked(i*20); b.innerHTML=q.name+'<small>'+(b.disabled?'Locked':'★ '+s+' / 60')+'</small>'; b.onclick=()=>{ save.zone=i; persist(); drawTracks(); }; zs.appendChild(b); if(i===z) setTimeout(()=>b.scrollIntoView({block:'nearest',inline:'center'}),0); });
  const g=$('#grid'); g.textContent=''; const nx=nextTrack(); for(let i=z*20;i<z*20+20;i++){ const b=document.createElement('button'), s=save.stars[i]||0; b.className='tk'+(save.cleared[i]?' done':'')+(i===nx&&!save.cleared[i]?' next':''); b.disabled=!unlocked(i); b.innerHTML='<b>'+(i+1)+'</b>'+LV[i].name+'<br><span class="st">'+'★'.repeat(s)+'<span style="opacity:.25">'+'★'.repeat(3-s)+'</span></span><span class="bt">'+(save.best[i]!=null?fmt(save.best[i]):'')+'</span>'+(save.gems[i]?'<i class="gemd" title="Gem found"></i>':''); b.onclick=()=>begin('career',i); g.appendChild(b); } }
function drawGarage(){ $('#gW').textContent=save.cash.toLocaleString(); const g=$('#bikes'); g.textContent='';
  for(const b of BIKES){ const own=save.bikes[b.id], e=document.createElement('button'), bar=(n,v)=>'<span class="bar">'+n+'<i style="--w:'+clamp((v-.7)/.65*100,8,100)+'%"></i></span>'; e.className='bk'+(save.bike===b.id?' on':''); e.disabled=!own&&save.cash<b.cost; e.innerHTML='<h3>'+b.name+'</h3><p>'+b.text+'</p>'+bar('Speed',b.top*1.08)+bar('Power',b.drive)+bar('Flips',b.spin)+bar('Nitro',.6+b.gain*b.tank*.28)+'<div class="pr">'+(save.bike===b.id?'Riding':own?'Ride this':b.cost.toLocaleString()+' nuggets')+'</div>';
    e.onclick=()=>{ audio(); if(!own){ save.cash-=b.cost; save.bikes[b.id]=1; [523,784,1046].forEach((f,i)=>setTimeout(()=>tone(f,.15),i*80)); } save.bike=b.id; persist(); refreshBike(); drawGarage(); }; g.appendChild(e); }
  const p=$('#paints'); p.textContent=''; PAINTS.forEach(([n,c],i)=>{ const own=save.paints[i], e=document.createElement('button'); e.className='sw'+(save.paint===i?' on':'')+(own?'':' lock'); e.style.background='#'+c.toString(16).padStart(6,'0'); e.title=e.ariaLabel=n+(own?'':', 250 nuggets'); e.disabled=!own&&save.cash<250; e.onclick=()=>{ if(!own){ save.cash-=250; save.paints[i]=1; } save.paint=i; persist(); refreshBike(); drawGarage(); }; p.appendChild(e); }); p.insertAdjacentHTML('beforeend','<span style="color:var(--mut)">New paint: 250 nuggets</span>'); }
const toMenu=()=>{ blast.visible=false; begin('demo'); show('menu'); };
$('#mRide').onclick=()=>begin('career',nextTrack()); $('#mTracks').onclick=()=>show('tracks'); $('#mBlast').onclick=()=>begin('blast'); $('#mDaily').onclick=()=>begin('daily'); $('#mGarage').onclick=()=>show('garage');
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>show(b.dataset.go));
const restart=()=>begin(APP.kind,APP.idx), pause=()=>{ if(APP.scr==='play'&&!S.finished&&!APP.shown) show('pause'); }, resume=()=>{ show('play'); last=performance.now(); };
$('#bRe').onclick=$('#pRe').onclick=$('#rRetry').onclick=restart; $('#bPa').onclick=pause; $('#pGo').onclick=resume; $('#pQ').onclick=$('#rMenu').onclick=toMenu;
$('#rNext').onclick=()=>{ if(APP.kind!=='career') return restart(); if(APP.idx>=LV.length-1){ toMenu(); show('tracks'); } else begin('career',APP.idx+1); };
const tog=k=>{ save[k]=!save[k]; persist(); if(APP.scr==='pause') show('pause'); };
$('#pGh').onclick=()=>tog('ghost'); $('#pMu').onclick=()=>tog('muted'); $('#pMs').onclick=()=>tog('music');

/* ================= Input ================= */
const KM={ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',Space:'nitro',ShiftLeft:'nitro',ShiftRight:'nitro',KeyN:'nitro'}, K={}, TK={};
addEventListener('keydown',e=>{ if(e.ctrlKey||e.metaKey||e.altKey) return; const k=KM[e.code]; if(k&&APP.scr==='play'){ K[k]=true; e.preventDefault(); audio(); }
  if(e.repeat) return; if(e.code==='Escape'||e.code==='KeyP'){ if(APP.scr==='play') pause(); else if(APP.scr==='pause') resume(); else if(APP.scr==='tracks'||APP.scr==='garage') show('menu'); else if(APP.scr==='result') toMenu(); }
  if(e.code==='KeyR'&&['play','pause','result'].includes(APP.scr)) restart(); if(e.code==='KeyM') tog('muted'); if(e.code==='KeyG') tog('ghost'); });
addEventListener('keyup',e=>{ const k=KM[e.code]; if(k) K[k]=false; });
const clearKeys=()=>{ for(const k in K) K[k]=false; for(const k in TK) TK[k]=false; document.querySelectorAll('.pad').forEach(p=>p.classList.remove('on')); };
addEventListener('blur',()=>{ clearKeys(); pause(); }); document.addEventListener('visibilitychange',()=>{ if(document.hidden){ clearKeys(); pause(); } });
addEventListener('touchstart',()=>{ if(!touch){ touch=true; show(APP.scr); } },{passive:true});
document.querySelectorAll('.pad').forEach(p=>{ const k=p.dataset.k, on=e=>{ e.preventDefault(); try{ p.setPointerCapture(e.pointerId); }catch(_){} TK[k]=true; p.classList.add('on'); audio(); }, off=()=>{ TK[k]=false; p.classList.remove('on'); }; p.addEventListener('pointerdown',on); for(const n of ['pointerup','pointercancel','lostpointercapture']) p.addEventListener(n,off); });
addEventListener('contextmenu',e=>e.preventDefault());

/* ================= Frame ================= */
let acc=0,last=performance.now(),rt=0,camX=0,camY=0,camZ=1,spin=[0,0],hudT=0; const NO={};
function step(dt){
  let inp=NO; const demo=APP.kind==='demo';
  if(!demo&&!S.finished&&APP.scr==='play'){ inp={gas:K.gas||TK.gas,brake:K.brake||TK.brake,left:K.left||TK.left,right:K.right||TK.right,nitro:K.nitro||TK.nitro}; if(window.__nqBot){ inp=N.botInput(); inp.nitro=window.__nqBot>1&&S.nitro>.3; }
    if(!S.started){ if(inp.gas||inp.brake||inp.left||inp.right||inp.nitro){ S.started=true; $('#hint').hidden=true; } else inp=NO; } if(S.started&&S.time>5) $('#tip').hidden=true; }
  acc+=dt; let n=0; while(acc>=N.STEP&&n<12){ const i=demo?N.botInput():inp; if(demo) inp=i; N.stepFixed(i); acc-=N.STEP; n++; } if(n>=12) acc=0;
  const c=N.com(), f=N.frame(), al=c.vx*f.dx+c.vy*f.dy;
  const lt=S.crashed?0:inp.left?-1:inp.right?1:0; S.lean+=(lt-S.lean)*Math.min(1,dt*10); S.tuck+=((!S.crashed&&(S.burn||S.speed>980)?1:0)-S.tuck)*Math.min(1,dt*6);
  spin[0]-=(S.cont[0].hit?al:inp.gas&&!S.crashed?900:al*.7)*dt/N.WR; spin[1]-=al*dt/N.WR;
  const R=bike.pts[0]; if(S.cont[0].hit&&Math.abs(al)>120&&Math.random()<dt*40) P(R.x-8,R.y+12,-al*.15+(Math.random()-.5)*40,-40-Math.random()*70,.55,15,N.PAL.dust,150,2);
  if(S.boost>0&&!S.crashed){ const e=N.toWorld(f,-8,-18); for(let i=0;i<2;i++) P(e.x,e.y,-f.dx*420+c.vx*.6+(Math.random()-.5)*70,-f.dy*420+c.vy*.6+(Math.random()-.5)*70,.26,i?22:13,i?'#2f9bff':'#e6fbff',0,3); }
  APP.chainT-=dt; S.shake*=Math.exp(-6*dt); S.flash*=Math.exp(-7*dt);
  APP.far=S.camSnap&&S.time<.1?c.x:Math.max(APP.far||0,c.x);
  if(APP.kind==='blast'&&S.started&&!APP.shown){ const v=Math.min(760,430+S.time*3.6); APP.wall=Math.max(APP.wall+v*dt,c.x-1250); if(c.x<APP.wall-10&&!S.finished){ if(!S.crashed) N.crash('tnt'); S.flash=1; noise(1,.7,400); finishRun(); } }
  if(demo){ if((S.finished&&S.finT>1.5)||S.deaths>2||S.time>45){ APP.demo++; begin('demo'); } } else if(S.finished&&S.finT>1.2&&!APP.shown) finishRun();
  return inp;
}
function draw(dt){
  const al=acc/N.STEP, I=bike.pts.map(p=>[p.ox+(p.x-p.ox)*al,p.oy+(p.y-p.oy)*al]), M=bike.pts.reduce((s,p)=>s+p.m,0), ix=I.reduce((s,p,i)=>s+p[0]*bike.pts[i].m,0)/M, iy=I.reduce((s,p,i)=>s+p[1]*bike.pts[i].m,0)/M, c=N.com(), gar=APP.scr==='garage';
  const tx=X(ix+clamp(c.vx*.34,-240,340)), ty=Y(iy+clamp(c.vy*.2,-140,200)-34), zt=1+.24*clamp((S.speed-520)/800,0,1)+(S.cont[0].hit||S.cont[1].hit?0:.06)+(S.burn?.08:0);
  if(S.camShift){ camX+=X(S.camShift[0]); camY+=Y(S.camShift[1]); S.camShift=null; }
  if(S.camSnap){ camX=tx; camY=ty; camZ=zt; S.camSnap=false; } else { const k=1-Math.exp(-4.6*dt); camX+=(tx-camX)*k; camY+=(ty-camY)*k; camZ+=(zt-camZ)*(1-Math.exp(-1.7*dt)); }
  const th=Math.tan(cam.fov*Math.PI/360), need=Math.max(11.4,15.5/cam.aspect), D=need/2/th*camZ, sh=RM?0:S.shake*.016, off=APP.scr==='menu'?-.17*need*cam.aspect:.09*need*cam.aspect*camZ;
  if(gar){ const g=N.surfaceBelow(ix,iy-90), a=rt*.5; cam.position.set(X(ix)+Math.sin(a)*4.6,Y(isFinite(g)?g:iy)+1.35,Math.cos(a)*2+3.6); cam.lookAt(X(ix),Y(isFinite(g)?g:iy)-.35,0); }
  else { const x=camX+off, y=camY; cam.position.set(x-1.6+(Math.random()-.5)*sh,y+D*.17+(Math.random()-.5)*sh,D*.985); cam.lookAt(x,y-.1,0); }
  view.x=camX+off; view.y=camY; view.w=need*cam.aspect*camZ*.62+3;
  back.children.forEach(o=>{ const w=o.userData.W; o.position.x=(Math.round(view.x/w)+o.userData.i)*w; o.position.y=camY*.82-7+o.position.z*.05; });
  stars.position.set(cam.position.x,cam.position.y,0); orb.position.set(cam.position.x+66,cam.position.y+30,-170); orbGlow.position.copy(orb.position).setZ(-171);
  for(const f of dyn) f(S.clock+al*N.STEP,rt);
  const ang=Math.atan2(I[1][1]-I[0][1],I[1][0]-I[0][0]); poseBike(BM,I[0][0],I[0][1],ang,S.lean,S.tuck,S.sus.x,S.rag); BM.wheels[0].rotation.z=spin[0]; BM.wheels[1].rotation.z=spin[1];
  const sy=N.surfaceBelow(ix,iy-20); shadow.visible=isFinite(sy)&&sy-iy<520; if(shadow.visible){ const y2=N.surfaceBelow(ix+20,iy-40), k=1-clamp((sy-iy)/520,0,1); shadow.position.set(X(ix),Y(sy)+.03,-.1); shadow.rotation.set(-Math.PI/2,0,0); shadow.rotation.order='ZXY'; shadow.rotation.z=isFinite(y2)?-Math.atan2(y2-sy,20):0; shadow.scale.set(2.2,1.1,1); shadow.material.opacity=.6*k; }
  if(GHM){ const on=save.ghost&&S.started&&!S.finished, k=(S.time+al*N.STEP)*15, i=Math.floor(k), r=GH.rec, v=on&&i*3+5<r.length; for(const p of GHM.parts) p.visible=v; if(v){ const u=k-i,a=i*3; let d=r[a+5]-r[a+2]; if(d>Math.PI) d-=TAU; if(d<-Math.PI) d+=TAU; const jump=Math.abs(r[a+3]-r[a])>200; poseBike(GHM,jump?r[a]:lerp(r[a],r[a+3],u),jump?r[a+1]:lerp(r[a+1],r[a+4],u),r[a+2]+d*u,0,0,0); GHM.wheels[0].rotation.z=GHM.wheels[1].rotation.z=spin[1]; } }
  if(blast.visible){ blast.position.set(X(APP.wall),camY,0); for(const s of blast.children){ if(!s.isSprite) continue; const u=s.userData, q=(rt*(.6+u.r)+u.i*.37)%1; s.position.set(-1.8+q*1.6+Math.sin(rt*5+u.i)*.4,(u.i/15-.5)*24,1.4+u.r); s.scale.setScalar(5+q*4); s.material.opacity=.9*(1-q*.7); } }
  stepParts(dt); weather(dt,rt); gl.render(scene,cam);
}
let hs='';
function hud(){ if(APP.scr!=='play') return; const L=N.LV, c=bike.pts[0].x; $('#time').textContent=APP.kind==='blast'?metres()+' m':fmt(S.time-S.bonus);
  const s=APP.kind==='blast'?'':'★★★ '+fmt(L.def.stars[0])+(S.bonus?'  flips −'+S.bonus+'s':''); if(s!==hs) $('#sub').textContent=hs=s; $('#nugN').textContent=S.got+(S.gem?' + gem':'');
  const e=L.finish?L.finish.x:1; $('#prog i').style.width=clamp(c/e*100,0,100)+'%'; const u=$('#prog u'); if(APP.kind==='blast') u.style.left=clamp(APP.wall/e*100,0,100)+'%'; else if(GH&&save.ghost){ const i=Math.min(Math.floor(S.time*15)*3,GH.rec.length-3); u.style.left=clamp(GH.rec[i]/e*100,0,99.4)+'%'; } u.hidden=!(APP.kind==='blast'||(GH&&save.ghost));
  const tk=curBike().tank; $('#tank i').style.width=S.nitro/tk*100+'%'; $('#tank').classList.toggle('hot',S.nitro/tk>.3); $('#burn').style.opacity=S.burn&&!RM?1:0; $('#flash').style.opacity=RM?0:S.flash*.4; $('#heat').style.opacity=APP.kind==='blast'?clamp(1-(c-APP.wall)/900,0,1):0; }
function tick(now){ requestAnimationFrame(tick); let ms=now-last; last=now; watchFps(ms); const dt=clamp(ms/1000,0,.1); const run=APP.scr!=='pause'; rt+=run?dt:0; let inp=NO; if(run) inp=step(dt); draw(run?dt:0); hud(); engine(APP.scr==='play',inp,dt); music(); }

resize(); refreshBike(); begin('demo'); show('menu');
window.__NQ={APP,S,save,begin,show,finishRun,scene,gl};
(document.fonts?document.fonts.load('40px BarlowC').catch(()=>{}):Promise.resolve()).then(()=>{ if(APP.kind==='demo') buildTrack(); });
requestAnimationFrame(tick);
})();
