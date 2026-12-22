// fx.js — sparks, smoke, shell bits, bullet marks, tracers, and all the sound (made live, no audio files).
import * as THREE from 'three';
import {clamp,lerp,rand,GRAV} from './kit.js';
import {SHARDS} from './eggs.js';

/* ---------- soft sprites ---------- */
export class Puffs{
  constructor(scene,n=900){
    this.n=n;this.i=0;this.p=new Float32Array(n*3);this.c=new Float32Array(n*4);this.s=new Float32Array(n);this.d=[];for(let i=0;i<n;i++)this.d.push({l:0});
    const g=this.g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(this.p,3).setUsage(35048));g.setAttribute('col',new THREE.BufferAttribute(this.c,4).setUsage(35048));g.setAttribute('size',new THREE.BufferAttribute(this.s,1).setUsage(35048));
    this.m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,uniforms:{h:{value:800}},
      vertexShader:'attribute vec4 col;attribute float size;varying vec4 k;uniform float h;void main(){k=col;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(900.,size*h*projectionMatrix[1][1]*.5/max(.1,-v.z));if(size<=0.)gl_Position=vec4(2.,2.,2.,1.);}',
      fragmentShader:'varying vec4 k;void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.1,r);gl_FragColor=vec4(k.rgb*a,k.a*a);}'});
    this.o=new THREE.Points(g,this.m);this.o.frustumCulled=false;this.o.renderOrder=5;scene.add(this.o);
  }
  // o: r,g,b,a (a=0 glows, a=1 solid) l life, s0/s1 size, g gravity, drag
  add(x,y,z,vx,vy,vz,o){const i=this.i=(this.i+1)%this.n,d=this.d[i];this.p[i*3]=x;this.p[i*3+1]=y;this.p[i*3+2]=z;Object.assign(d,{vx,vy,vz,l:o.l,m:o.l,r:o.r,g:o.g,b:o.b,a:o.a??0,s0:o.s0,s1:o.s1??o.s0,gr:o.gr||0,dr:o.dr||0,fi:o.fi||0})}
  tick(dt){for(let i=0;i<this.n;i++){const d=this.d[i];if(d.l<=0){this.s[i]=0;continue}d.l-=dt;const t=1-Math.max(0,d.l)/d.m,k=Math.exp(-d.dr*dt);d.vx*=k;d.vy=d.vy*k-d.gr*dt;d.vz*=k;this.p[i*3]+=d.vx*dt;this.p[i*3+1]+=d.vy*dt;this.p[i*3+2]+=d.vz*dt;const f=(1-t)*(d.fi?Math.min(1,t/d.fi):1);this.c[i*4]=d.r*f;this.c[i*4+1]=d.g*f;this.c[i*4+2]=d.b*f;this.c[i*4+3]=d.a*f;this.s[i]=d.l>0?lerp(d.s0,d.s1,Math.sqrt(t)):0}
    for(const a of['position','col','size'])this.g.attributes[a].needsUpdate=true}
}
const M=new THREE.Matrix4(),Q=new THREE.Quaternion(),P=new THREE.Vector3(),S=new THREE.Vector3(),E=new THREE.Euler(),Z=new THREE.Vector3(0,0,1),C=new THREE.Color(),ZERO=new THREE.Matrix4().makeScale(0,0,0);
/* ---------- tumbling solid bits ---------- */
export class Bits{
  constructor(scene,geo,mat,n){this.n=n;this.i=0;this.o=new THREE.InstancedMesh(geo,mat,n);this.o.frustumCulled=false;this.o.castShadow=true;this.d=[];for(let i=0;i<n;i++){this.d.push({l:0});this.o.setMatrixAt(i,ZERO);this.o.setColorAt(i,C.set('#fff'))}scene.add(this.o);this.dirty=true}
  add(x,y,z,vx,vy,vz,s,life,col,floor,b=.35){const i=this.i=(this.i+1)%this.n;Object.assign(this.d[i],{x,y,z,vx,vy,vz,s,l:life,floor,b,rx:rand(0,6),ry:rand(0,6),wx:rand(-14,14),wy:rand(-14,14)});if(col){this.o.setColorAt(i,C.set(col));this.o.instanceColor.needsUpdate=true}}
  tick(dt){let any=false;for(let i=0;i<this.n;i++){const d=this.d[i];if(d.l<=0){if(!d.off){d.off=true;this.o.setMatrixAt(i,ZERO);any=true}continue}any=true;d.off=false;d.l-=dt;d.vy-=GRAV*.8*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;d.z+=d.vz*dt;if(d.y<d.floor){d.y=d.floor;d.vy=Math.abs(d.vy)>1.2?-d.vy*d.b:0;d.vx*=.6;d.vz*=.6;d.wx*=.5;d.wy*=.5}d.rx+=d.wx*dt;d.ry+=d.wy*dt;const s=d.s*Math.min(1,d.l*3);this.o.setMatrixAt(i,M.compose(P.set(d.x,d.y,d.z),Q.setFromEuler(E.set(d.rx,d.ry,0)),S.setScalar(s)))}if(any)this.o.instanceMatrix.needsUpdate=true}
}
/* ---------- marks left on surfaces ---------- */
export class Marks{
  constructor(scene,map,n,o={}){this.n=n;this.i=0;const g=new THREE.PlaneGeometry(1,1);this.o=new THREE.InstancedMesh(g,new THREE.MeshStandardMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,roughness:o.rough??.9}),n);this.o.frustumCulled=false;this.o.receiveShadow=true;this.o.renderOrder=1;this.clear();scene.add(this.o)}
  add(x,y,z,nx,ny,nz,s){this.i=(this.i+1)%this.n;Q.setFromUnitVectors(Z,P.set(nx,ny,nz));const q=new THREE.Quaternion().setFromAxisAngle(Z,Math.random()*7);Q.multiply(q);this.o.setMatrixAt(this.i,M.compose(P.set(x+nx*.012,y+ny*.012+this.i*.00008,z+nz*.012),Q,S.setScalar(s)));this.o.instanceMatrix.needsUpdate=true}
  clear(){for(let i=0;i<this.n;i++)this.o.setMatrixAt(i,ZERO);this.o.instanceMatrix.needsUpdate=true}
}
export class Tracers{
  constructor(scene,n=60){this.n=n;this.i=0;const g=new THREE.CylinderGeometry(.5,.2,1,5,1);g.rotateX(Math.PI/2);g.translate(0,0,0);this.o=new THREE.InstancedMesh(g,new THREE.MeshBasicMaterial({color:new THREE.Color(5,3,1.1),transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}),n);this.o.frustumCulled=false;this.d=[];for(let i=0;i<n;i++){this.d.push({t:9});this.o.setMatrixAt(i,ZERO)}scene.add(this.o)}
  add(a,b,w=.03){const d=this.d[this.i=(this.i+1)%this.n],L=a.distanceTo(b);if(L<1.5)return;Object.assign(d,{x:a.x,y:a.y,z:a.z,dx:(b.x-a.x)/L,dy:(b.y-a.y)/L,dz:(b.z-a.z)/L,L,t:0,w})}
  tick(dt){for(let i=0;i<this.n;i++){const d=this.d[i];if(d.t>5)continue;const v=260;d.t+=dt;const h=Math.min(d.L,d.t*v),t=Math.max(0,h-Math.min(9,d.L*.6)),l=h-t;if(d.t*v>d.L+9||l<.05){d.t=9;this.o.setMatrixAt(i,ZERO);continue}const m=(h+t)/2;Q.setFromUnitVectors(Z,P.set(d.dx,d.dy,d.dz));this.o.setMatrixAt(i,M.compose(P.set(d.x+d.dx*m,d.y+d.dy*m,d.z+d.dz*m),Q,S.set(d.w,d.w,l)))}this.o.instanceMatrix.needsUpdate=true}
}
function canvas(n,f){const c=document.createElement('canvas');c.width=c.height=n;f(c.getContext('2d'),n);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}
export const holeTex=()=>canvas(64,(g,n)=>{const q=g.createRadialGradient(32,32,2,32,32,30);q.addColorStop(0,'rgba(10,8,6,1)');q.addColorStop(.28,'rgba(16,12,10,.95)');q.addColorStop(.4,'rgba(170,160,145,.55)');q.addColorStop(1,'rgba(60,50,40,0)');g.fillStyle=q;g.fillRect(0,0,64,64)});
export const scorchTex=()=>canvas(256,(g,n)=>{for(let i=0;i<60;i++){const a=i*2.4,r=Math.sqrt(i)*11,q=g.createRadialGradient(128+Math.cos(a)*r,128+Math.sin(a)*r,0,128+Math.cos(a)*r,128+Math.sin(a)*r,34);q.addColorStop(0,`rgba(18,12,9,${.4-i*.005})`);q.addColorStop(1,'rgba(18,12,9,0)');g.fillStyle=q;g.fillRect(0,0,n,n)}});
export const splatTex=()=>canvas(256,(g,n)=>{const b=(R,j,c)=>{g.fillStyle=c;g.beginPath();for(let i=0;i<=40;i++){const a=i/40*6.283,r=R*(1+j*Math.sin(a*5+1)+j*.7*Math.sin(a*9+2)+j*.5*Math.sin(a*13));g.lineTo(128+Math.cos(a)*r,128+Math.sin(a)*r)}g.fill()};b(82,.16,'rgba(255,251,238,.9)');for(let i=0;i<14;i++){const a=i*2.4,r=88+(i*37%30);g.beginPath();g.ellipse(128+Math.cos(a)*r,128+Math.sin(a)*r,4+i%5*1.6,3+i%3,a,0,7);g.fill()}b(47,.1,'#f29a0c');b(41,.1,'#ffb91f');g.fillStyle='rgba(255,244,190,.85)';g.beginPath();g.ellipse(112,110,13,7,-.7,0,7);g.fill()});
export class Dust{ // drifting specks, snow or rain around the camera
  constructor(scene,d,def){const n=d[1];this.n=n;this.R=def.fall?16:20;this.f=def.fall||0;this.rain=def.fall>5;this.w=d[3];const g=new THREE.BufferGeometry(),p=this.p=new Float32Array(n*3*(this.rain?2:1));this.b=new Float32Array(n*3);for(let i=0;i<n*3;i++)this.b[i]=rand(-1,1)*this.R;
    g.setAttribute('position',new THREE.BufferAttribute(p,3));this.o=this.rain?new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:d[0],transparent:true,opacity:.2,depthWrite:false})):new THREE.Points(g,new THREE.PointsMaterial({color:new THREE.Color(d[0]).multiplyScalar(def.fall?1:1.6),size:d[2],transparent:true,opacity:def.fall?.85:.5,depthWrite:false,map:canvas(32,g=>{const q=g.createRadialGradient(16,16,0,16,16,16);q.addColorStop(0,'#fff');q.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=q;g.fillRect(0,0,32,32)})}));this.o.frustumCulled=false;scene.add(this.o)}
  tick(t,c,world){const R=this.R,b=this.b,p=this.p,w=(v,m)=>m+((((v-m+R)%(2*R))+2*R)%(2*R))-R;for(let i=0;i<this.n;i++){const x=w(b[i*3]+t*this.w*(1+(i%5)*.2)+(this.rain?0:Math.sin(t*.7+i)*.4),c.x),y=w(b[i*3+1]-t*(this.f||(i%2?.08:-.06))*(1+(i%7)*.05),c.y),z=w(b[i*3+2]+(this.rain?0:Math.cos(t*.5+i*1.3)*.5),c.z);if(this.rain){const k=i*6;p[k]=x;p[k+1]=y;p[k+2]=z;p[k+3]=x-.01;p[k+4]=y+.5;p[k+5]=z}else{const n=(x-c.x)**2+(y-c.y)**2+(z-c.z)**2<9;p[i*3]=x;p[i*3+1]=n?-99:y;p[i*3+2]=z}}this.o.geometry.attributes.position.needsUpdate=true}
}

/* ================= sound ================= */
let A=null,out,wet,nb,amb=null;export const audio={vol:.7,mute:false,ear:{x:0,y:0,z:0,rx:1,rz:0}};
export function audioOn(){
  if(A){if(A.state==='suspended')A.resume();return}
  try{A=new(window.AudioContext||window.webkitAudioContext)()}catch(e){return}
  const comp=A.createDynamicsCompressor();comp.threshold.value=-16;comp.ratio.value=5;comp.release.value=.15;out=A.createGain();out.gain.value=audio.vol;out.connect(comp);comp.connect(A.destination);
  nb=A.createBuffer(1,A.sampleRate*2,A.sampleRate);const d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const L=A.sampleRate*1.4|0,ir=A.createBuffer(2,L,A.sampleRate);for(let c=0;c<2;c++){const q=ir.getChannelData(c);for(let i=0;i<L;i++)q[i]=(Math.random()*2-1)*Math.pow(1-i/L,3.4)}const cv=A.createConvolver();cv.buffer=ir;wet=A.createGain();wet.gain.value=.32;wet.connect(cv);cv.connect(out);
}
export function setVol(v){audio.vol=v;if(A)out.gain.value=v}
function chain(pos,vol,rev){const g=A.createGain();let v=vol,far=0;if(pos){const e=audio.ear,dx=pos.x-e.x,dy=pos.y-e.y,dz=pos.z-e.z,d=Math.hypot(dx,dy,dz);far=d;v*=1/(1+d*.085);const p=A.createStereoPanner?A.createStereoPanner():null;const f=A.createBiquadFilter();f.type='lowpass';f.frequency.value=Math.max(900,18000/(1+d*.12));g.connect(f);if(p){p.pan.value=clamp((dx*e.rx+dz*e.rz)/(Math.hypot(dx,dz)+.5),-1,1)*.8;f.connect(p);p.connect(out);if(rev)p.connect(wet)}else f.connect(out)}else{g.connect(out);if(rev){const w=A.createGain();w.gain.value=rev;g.connect(w);w.connect(wet)}}return[g,v]}
const ok=()=>A&&!audio.mute&&A.state==='running';
function N(o){const[g,v]=chain(o.p,o.v,o.w);if(v<.004)return;const t=A.currentTime+(o.t||0),s=A.createBufferSource(),f=A.createBiquadFilter();s.buffer=nb;s.playbackRate.value=o.rate||1;f.type=o.k||'lowpass';f.frequency.setValueAtTime(o.f,t);if(o.to)f.frequency.exponentialRampToValueAtTime(o.to,t+o.d);f.Q.value=o.q||.7;s.connect(f);f.connect(g);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+(o.a||.002));g.gain.exponentialRampToValueAtTime(.0001,t+o.d);s.start(t,Math.random()*1.5);s.stop(t+o.d+.05)}
function T(o){const[g,v]=chain(o.p,o.v,o.w);if(v<.004)return;const t=A.currentTime+(o.t||0),s=A.createOscillator();s.type=o.k||'sine';s.frequency.setValueAtTime(o.f,t);if(o.to)s.frequency.exponentialRampToValueAtTime(o.to,t+o.d);s.connect(g);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+(o.a||.003));g.gain.exponentialRampToValueAtTime(.0001,t+o.d);s.start(t);s.stop(t+o.d+.05)}
const G={ar:[.95,1900,420,.13,150,48,.09],smg:[.7,2600,700,.085,190,70,.06],sg:[1.25,1500,140,.3,105,36,.2],sr:[1.35,2400,120,.46,92,30,.3],dmr:[1.1,2200,240,.24,125,40,.16],lmg:[1,1500,320,.15,120,42,.11],gl:[.95,700,140,.2,140,52,.18],p9:[.75,2300,560,.1,210,80,.07],rev:[1.15,1900,200,.26,130,42,.17]};
export const sfx={
  shot(k,p){if(!ok())return;const[v,f,f1,d,b,b1,bd]=G[k],r=rand(.95,1.05);N({k:'lowpass',f:f*r*1.6,to:f1,d,v:v*.75,p,w:.6});N({k:'highpass',f:2600,d:.022,v:v*.5,p});T({k:'triangle',f:b*r,to:b1,d:bd,v:v*.75,p,w:.3});if(!p){N({k:'bandpass',f:4200,q:3,d:.03,v:.11,t:.035})}},
  mech(k){if(!ok())return;const c=(t,f=2400,v=.22)=>{N({k:'bandpass',f,q:4,d:.035,v,t});T({k:'square',f:f*.12,d:.02,v:v*.12,t})};if(k==='pump'){c(.24,1500,.34);c(.42,1900,.34)}else if(k==='bolt'){c(.33,2600);c(.46,1700,.28);c(.74,1900,.28);c(.92,2700)}else if(k==='shell'){c(.12,1300,.26);c(.2,2200,.18)}else if(k==='swap'){c(0,2000,.15);c(.12,1500,.16)}},
  reload(k,d){if(!ok())return;const c=(t,f,v)=>{N({k:'bandpass',f,q:4,d:.045,v,t:t*d});T({k:'square',f:f*.1,d:.025,v:v*.13,t:t*d})};if(k==='cyl'||k==='drum'){c(.14,1700,.24);for(let i=0;i<6;i++)c(.3+i*.07,2700,.12);c(.8,1400,.32)}else{c(.13,1500,.24);c(.28,900,.14);c(.56,1200,.34);c(.75,2300,.22);c(.86,1900,.3)}},
  empty(){if(ok())N({k:'bandpass',f:3200,q:6,d:.03,v:.22})},
  hit(head){if(!ok())return;T({k:'sine',f:head?1900:1250,to:head?2400:1100,d:.06,v:.16});N({k:'highpass',f:3400,d:.02,v:head?.24:.14})},
  kill(){if(!ok())return;[523,784,1046].forEach((f,i)=>T({k:'triangle',f,d:.2,v:.2,t:i*.06,w:.3}))},
  medal(n){if(!ok())return;[659,880,1109,1318].forEach((f,i)=>T({k:'triangle',f:f*Math.pow(1.06,n),d:.24,v:.13,t:.18+i*.07,w:.5}))},
  crack(p){if(!ok())return;for(const t of[0,.025,.06,.1])N({k:'highpass',f:rand(2200,4200),d:.045,v:.6,t,p,w:.3});N({k:'lowpass',f:900,to:200,d:.22,v:.5,t:.04,p});T({k:'sine',f:300,to:90,d:.16,v:.3,t:.05,p})},
  tick(p){if(ok())N({k:'bandpass',f:rand(1400,3800),q:2,d:.03,v:.2,p})},
  hurt(){if(!ok())return;N({k:'highpass',f:2400,d:.04,v:.34});T({k:'sine',f:170,to:70,d:.14,v:.4});N({k:'lowpass',f:600,d:.12,v:.3})},
  boom(p){if(!ok())return;N({k:'lowpass',f:2400,to:60,d:1.1,v:1.7,p,w:.9});N({k:'highpass',f:1800,d:.08,v:.7,p});T({k:'sine',f:100,to:26,d:.8,v:1.2,p})},
  bounce(p){if(ok())T({k:'triangle',f:rand(500,680),d:.05,v:.18,p})},
  step(p,v=1){if(ok())N({k:'lowpass',f:rand(420,620),d:.06,v:.13*v,p})},
  jump(){if(ok())N({k:'bandpass',f:700,to:1200,d:.1,v:.1})},land(v){if(ok())N({k:'lowpass',f:380,d:.12,v:clamp(v*.03,.08,.4)})},slide(){if(ok())N({k:'bandpass',f:900,to:400,d:.45,v:.22,q:.6})},
  pad(p){if(!ok())return;T({k:'sine',f:180,to:760,d:.28,v:.3,p});N({k:'bandpass',f:600,to:2200,d:.2,v:.2,p})},
  pick(k){if(!ok())return;(k==='gold'?[523,659,784,1046,1318]:[660,990]).forEach((f,i)=>T({k:'sine',f,d:.18,v:.18,t:i*.06,w:.3}))},
  toss(p){if(ok())N({k:'bandpass',f:800,to:1600,d:.14,v:.2,p})},ui(){if(ok())T({k:'triangle',f:620,to:740,d:.05,v:.09})},
  beep(f){if(ok())T({k:'triangle',f,d:.16,v:.2,w:.3})},
  end(win){if(!ok())return;(win?[523,659,784,1046,784,1046]:[440,392,330,262]).forEach((f,i)=>{T({k:'triangle',f,d:.4,v:.22,t:i*.14,w:.6});T({k:'sine',f:f/2,d:.4,v:.16,t:i*.14})})}
};
export function ambience(k){if(amb){try{amb.s.stop()}catch(e){}clearInterval(amb.i);amb=null}if(!A||!k)return;const s=A.createBufferSource(),f=A.createBiquadFilter(),g=A.createGain();s.buffer=nb;s.loop=true;f.type=k==='rain'?'highpass':'lowpass';f.frequency.value={rain:2400,wind:420,birds:300,room:140}[k];g.gain.value={rain:.035,wind:.1,birds:.04,room:.05}[k];s.connect(f);f.connect(g);g.connect(out);s.start();
  amb={s,i:setInterval(()=>{if(!ok())return;if(k==='wind')g.gain.linearRampToValueAtTime(rand(.05,.15),A.currentTime+2.4);if(k==='birds'&&Math.random()<.5){const b=rand(2300,3600),n=2+Math.random()*4|0,p={x:audio.ear.x+rand(-20,20),y:8,z:audio.ear.z+rand(-20,20)};for(let i=0;i<n;i++)T({f:b*rand(.9,1.1),to:b*rand(1.1,1.35),d:.09,v:.07,t:i*.13,p})}},2500)}}
export {SHARDS};
