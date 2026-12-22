// eggs.js — the egg fighters: shell, face, hats, gloves, and the pieces they break into.
import * as THREE from 'three';
import {rng,pick,rand,clamp,lerp} from './kit.js';
import {shared} from './look.js';
import {buildGun,glove,GUNS} from './guns.js';

export const SHELLS=[['Classic','#fff1d9'],['Brown','#d99a62'],['Robin','#8fd3e0'],['Rose','#f3a9a6'],['Mint','#a9dcae'],['Coal','#43464f'],['Golden','#f7b92c'],['Lilac','#c3a6ea']];
export const PATTERNS=['Plain','Speckled','Stripes','Zigzag','Camo','Dots','Fried'];
export const HATS=['None','Beanie','Cap','Top hat','Chef','Helmet','Cowboy','Crown','Headset','Party','Viking'];
export const TRIM=['#e2432d','#2f7de0','#2ba06a','#ffb01f','#8d62d9','#23262c','#f27fb2','#20b8a5'];

const PR=[];for(let i=0;i<=40;i++){const th=i/40*Math.PI;PR.push(new THREE.Vector2(Math.max(1e-4,.52*Math.sin(th)*(1+.13*Math.cos(th))),.85-.85*Math.cos(th)))}
const EGG=new THREE.LatheGeometry(PR,40);
export const shellR=y=>{const c=clamp((.85-y)/.85,-1,1);return .52*Math.sqrt(1-c*c)*(1+.13*c)};

/* a crack map: brighter lines show first as an egg loses shell */
const crackTex=(()=>{const n=1024,c=document.createElement('canvas');c.width=n;c.height=n/2;const g=c.getContext('2d'),R=rng(21);g.fillStyle='#000';g.fillRect(0,0,n,n/2);
  const line=(x,y,a,l,v,w,dep)=>{let px=x,py=y;for(let i=0;i<l;i++){a+=(R()-.5)*1.5;const nx=px+Math.cos(a)*15,ny=py+Math.sin(a)*13;g.strokeStyle=`rgb(${v},${v},${v})`;g.lineWidth=Math.max(1.2,w*(1-i/l*.7));g.beginPath();g.moveTo(px,py);g.lineTo(nx,ny);g.stroke();px=nx;py=ny;v=Math.max(24,v-7);if(dep&&R()<.35)line(px,py,a+(R()<.5?1:-1)*(.7+R()*.6),l*.5|0,Math.max(24,v-25),w*.6,dep-1)}};
  for(const[v,k]of[[250,3],[205,4],[150,6],[95,8]])for(let i=0;i<k;i++){const x=R()*n,y=n*.12+R()*n*.26;for(let j=0;j<3;j++)line(x,y,R()*6.28,8+R()*7|0,v,4,2)}
  const t=new THREE.CanvasTexture(c);t.wrapS=THREE.RepeatWrapping;t.anisotropy=4;return t})();
const pat={};
export function pattern(name,base,trim){
  const key=name+base+trim;if(pat[key])return pat[key];
  const c=document.createElement('canvas');c.width=512;c.height=256;const g=c.getContext('2d'),R=rng(name.length*7+3);g.fillStyle=base;g.fillRect(0,0,512,256);
  const wrap=f=>{for(const o of[-512,0,512]){g.save();g.translate(o,0);f();g.restore()}};
  for(let i=0;i<260;i++){g.fillStyle=`rgba(90,50,20,${R()*.05})`;g.fillRect(R()*512,R()*256,1+R()*2,1+R()*2)}
  g.fillStyle=trim;g.strokeStyle=trim;
  if(name==='Speckled')for(let i=0;i<240;i++){g.globalAlpha=.4+R()*.5;const x=R()*512,y=R()*256,r=.8+Math.pow(R(),3)*5;wrap(()=>{g.beginPath();g.ellipse(x,y,r,r*.8,0,0,7);g.fill()})}
  if(name==='Stripes'){g.fillRect(0,84,512,17);g.fillRect(0,112,512,9);g.fillRect(0,186,512,26)}
  if(name==='Zigzag'){g.lineWidth=11;g.lineJoin='miter';for(const y of[92,196]){g.beginPath();for(let i=0;i<=32;i++)g.lineTo(i*16,y+(i%2?11:-11));g.stroke()}}
  if(name==='Camo')for(let k=0;k<3;k++){g.fillStyle=[trim,'#6b6a4c','#a89a6e'][k];g.globalAlpha=.75;for(let i=0;i<14;i++){const x=R()*512,y=R()*256,q=[...Array(9)].map(()=>12+R()*22);wrap(()=>{g.beginPath();q.forEach((r,j)=>{const a=j/9*6.283;g.lineTo(x+Math.cos(a)*r*1.4,y+Math.sin(a)*r)});g.fill()})}}
  if(name==='Dots')for(let j=0;j<6;j++)for(let i=0;i<12;i++){g.beginPath();g.ellipse(i*42.67+(j%2)*21,34+j*38,9,8,0,0,7);g.fill()}
  if(name==='Fried')for(const[x,y]of[[60,70],[190,190],[330,86],[440,200],[250,40]]){g.fillStyle='#fffdf4';const q=[...Array(10)].map(()=>28+R()*9);wrap(()=>{g.beginPath();q.forEach((r,j)=>{const a=j/10*6.283;g.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r)});g.closePath();g.fill()});g.fillStyle='#ffab12';g.beginPath();g.arc(x,y,13,0,7);g.fill();g.fillStyle='rgba(255,255,255,.7)';g.beginPath();g.arc(x-4,y-5,3,0,7);g.fill()}
  g.globalAlpha=1;const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;t.anisotropy=8;return pat[key]=t;
}
function shellMat(look){
  const m=new THREE.MeshPhysicalMaterial({map:pattern(look.pattern,look.shell,look.trim),roughness:.42,clearcoat:.55,clearcoatRoughness:.22});
  m.userData.u={crack:{value:0},hit:{value:0},lamp:{value:new THREE.Color(0,0,0)},shield:{value:0}};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,{uCrack:m.userData.u.crack,uHit:m.userData.u.hit,uLamp:m.userData.u.lamp,uShield:m.userData.u.shield,uCT:{value:crackTex},uTime:shared.uTime});
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uCrack,uHit,uShield,uTime;uniform vec3 uLamp;uniform sampler2D uCT;')
      .replace('#include <map_fragment>','#include <map_fragment>\nfloat ck=texture2D(uCT,vMapUv).r;float cv=smoothstep(1.02-uCrack,1.06-uCrack,ck)*step(.01,uCrack);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.045,.02),cv*.92);')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\nfloat fr=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.5);totalEmissiveRadiance+=diffuseColor.rgb*uLamp+vec3(1.,.18,.08)*uHit*(.35+fr)+vec3(1.,.72,.15)*uShield*fr*(1.4+.6*sin(uTime*9.));')};
  m.customProgramCacheKey=()=>'shell';return m;
}
const std=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.75,...o});
export function hat(name,color){
  const g=new THREE.Group(),A=(geo,mat,x,y,z,rx=0,ry=0,rz=0,sc)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);if(sc)m.scale.set(...sc);m.castShadow=true;g.add(m);return m};
  const m=std(color),w=std('#f7f2e8'),b=std('#23262c'),T=(r,t,y,mt,s=30)=>A(new THREE.TorusGeometry(r,t,10,s),mt,0,y,0,Math.PI/2),dome=(r,y,mt,sy=1,o)=>A(new THREE.SphereGeometry(r,28,14,0,Math.PI*2,0,Math.PI/2),mt,0,y,0,0,0,0,[1,sy,1]);
  if(name==='Beanie'){dome(.375,1.33,m,1.12);T(.365,.055,1.34,w);for(let i=0;i<24;i++){const a=i/24*6.283;A(new THREE.CapsuleGeometry(.018,.07,3,6),w,Math.cos(a)*.41,1.34,Math.sin(a)*.41)}A(new THREE.IcosahedronGeometry(.095,2),w,0,1.8,0)}
  else if(name==='Cap'){dome(.37,1.36,m,.98);const p=A(new THREE.CylinderGeometry(.3,.3,.028,28,1,false,Math.PI/2,Math.PI),m,0,1.385,-.24,-.12,0,0,[1,1,1.05]);A(new THREE.SphereGeometry(.03,10,8),w,0,1.725,0);T(.366,.014,1.375,w)}
  else if(name==='Top hat'){A(new THREE.CylinderGeometry(.27,.24,.46,32),b,0,1.86,0);A(new THREE.CylinderGeometry(.43,.43,.03,36),b,0,1.63,0);A(new THREE.CylinderGeometry(.252,.247,.09,32),m,0,1.69,0);T(.43,.016,1.63,b)}
  else if(name==='Chef'){A(new THREE.CylinderGeometry(.275,.29,.25,30),w,0,1.68,0);for(let i=0;i<8;i++){const a=i/8*6.283;A(new THREE.SphereGeometry(.15,14,10),w,Math.cos(a)*.17,1.89,Math.sin(a)*.17)}A(new THREE.SphereGeometry(.22,16,12),w,0,1.95,0);T(.293,.018,1.58,m)}
  else if(name==='Helmet'){const h=std(color,{roughness:.5,metalness:.15});dome(.415,1.3,h,1.05);T(.415,.022,1.305,b);A(new THREE.BoxGeometry(.1,.07,.05),b,0,1.48,-.4);A(new THREE.BoxGeometry(.03,.14,.2),b,.4,1.4,0);A(new THREE.BoxGeometry(.03,.14,.2),b,-.4,1.4,0);const s=A(new THREE.TorusGeometry(.47,.012,6,30,Math.PI),b,0,1.3,0,0,0,Math.PI);s.scale.set(1,.55,1)}
  else if(name==='Cowboy'){const h=std(color,{roughness:.9});const br=new THREE.CylinderGeometry(.56,.56,.026,40,3),p=br.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+Math.pow(Math.abs(p.getX(i))/.56,2)*.17-Math.pow(Math.abs(p.getZ(i))/.56,2)*.05);br.computeVertexNormals();A(br,h,0,1.55,0);const cr=new THREE.CylinderGeometry(.22,.3,.3,30,4),q=cr.attributes.position;for(let i=0;i<q.count;i++)if(q.getY(i)>.07)q.setY(i,q.getY(i)-.07*Math.exp(-Math.pow(q.getX(i)/.07,2)));cr.computeVertexNormals();A(cr,h,0,1.7,0);A(new THREE.CylinderGeometry(.297,.305,.05,30),b,0,1.59,0);A(new THREE.BoxGeometry(.05,.05,.02),std('#f3c545',{metalness:.9,roughness:.3}),0,1.59,-.305)}
  else if(name==='Crown'){const h=std('#ffc531',{metalness:1,roughness:.22});A(new THREE.CylinderGeometry(.31,.285,.13,32,1,true),std('#ffc531',{metalness:1,roughness:.22,side:THREE.DoubleSide}),0,1.63,0);T(.288,.022,1.575,h);for(let i=0;i<7;i++){const a=i/7*6.283;A(new THREE.ConeGeometry(.066,.17,4),h,Math.cos(a)*.305,1.77,Math.sin(a)*.305,0,-a);A(new THREE.SphereGeometry(.03,12,8),std(i%2?color:'#ffffff',{roughness:.15,metalness:.2}),Math.cos(a)*.31,1.87,Math.sin(a)*.31)}}
  else if(name==='Headset'){const t=A(new THREE.TorusGeometry(.465,.032,10,36,Math.PI),b,0,1.24,0);t.scale.y=1.12;for(const s of[-1,1]){A(new THREE.CylinderGeometry(.13,.13,.1,24),b,s*.47,1.2,0,0,0,Math.PI/2);A(new THREE.CylinderGeometry(.09,.09,.02,24),m,s*.525,1.2,0,0,0,Math.PI/2)}}
  else if(name==='Party'){A(new THREE.ConeGeometry(.24,.6,28),m,0,1.93,0);for(let i=0;i<10;i++){const a=i*2.4,y=1.7+i*.04,r=.24*(1-(y-1.63)/.6)+.004;A(new THREE.SphereGeometry(.026,8,6),i%2?w:std('#ffb01f'),Math.cos(a)*r,y,Math.sin(a)*r)}A(new THREE.IcosahedronGeometry(.075,1),w,0,2.24,0)}
  else if(name==='Viking'){const h=std('#a9b2bd',{metalness:.9,roughness:.35}),y=std('#d99a36',{metalness:.9,roughness:.3});dome(.395,1.32,h,1.15);T(.395,.036,1.33,y);const r=A(new THREE.TorusGeometry(.39,.026,8,30,Math.PI),y,0,1.32,0,0,Math.PI/2,0);r.scale.y=1.17;for(const s of[-1,1])for(let i=0;i<6;i++)A(new THREE.CylinderGeometry(.075-i*.013,.088-i*.013,.09,12),w,s*(.42+i*.055-i*i*.003),1.48+i*i*.018,0,0,0,-s*(1.15-i*.2))}
  return g;
}
const EYEW=new THREE.MeshPhysicalMaterial({color:'#ffffff',roughness:.12,clearcoat:1}),EYEB=new THREE.MeshPhysicalMaterial({color:'#160d08',roughness:.08,clearcoat:1}),GL=new THREE.MeshBasicMaterial({color:'#ffffff'}),BR=new THREE.MeshStandardMaterial({color:'#3a2417',roughness:.8});
const eW=new THREE.SphereGeometry(.115,22,16),eB=new THREE.SphereGeometry(.066,18,14),eG=new THREE.SphereGeometry(.02,8,6),bG=new THREE.CapsuleGeometry(.024,.13,4,10);
export const randomLook=()=>({shell:pick(SHELLS)[1],pattern:pick(PATTERNS),hat:pick(HATS.slice(1)),trim:pick(TRIM),mood:rand(-.15,.5)});

export class EggModel{
  constructor(look){
    this.look=look;const g=this.root=new THREE.Group(),b=this.body=new THREE.Group();g.add(b);
    this.mat=shellMat(look);const e=new THREE.Mesh(EGG,this.mat);e.castShadow=e.receiveShadow=true;b.add(e);
    this.eyes=[];const mood=look.mood??.25;
    for(const s of[-1,1]){const k=new THREE.Group();k.position.set(s*.168,1.1,-.436);k.rotation.y=-s*.34;k.rotation.x=.12;const w=new THREE.Mesh(eW,EYEW);w.scale.set(1.02,1.34,.42);const p=new THREE.Mesh(eB,EYEB);p.position.set(-s*.022,-.01,-.036);p.scale.set(1.05,1.4,.3);const q=new THREE.Mesh(eG,GL);q.position.set(.012,.035,-.058);k.add(w,p,q);b.add(k);this.eyes.push(k);
      const br=new THREE.Mesh(bG,BR);br.position.set(s*.175,1.29,-.4);br.rotation.set(.35,-s*.4,Math.PI/2+s*mood);b.add(br)}
    b.add(hat(look.hat,look.trim));
    this.aim=new THREE.Group();this.aim.position.set(0,.86,0);b.add(this.aim);
    this.gr=glove(look.glove||'#f7f0e2',1);this.gl=glove(look.glove||'#f7f0e2',-1);this.gr.scale.setScalar(1.5);this.gl.scale.setScalar(1.5);
    this.hold=new THREE.Group();this.hold.position.set(.36,-.08,-.5);this.hold.scale.setScalar(1.42);this.aim.add(this.hold);this.hold.add(this.gr,this.gl);this.gun=null;this.gi=-1;this.blink=rand(1,5);this.cache={};
  }
  setGun(i){
    if(this.gi===i)return;if(this.gun)this.gun.root.visible=false;
    let n=this.cache[i];if(!n){n=this.cache[i]=buildGun(i);this.hold.add(n.root)}n.root.visible=true;this.gun=n;this.gi=i;
    const d=GUNS[i];this.gr.position.set(.005,-.055,.045);this.gr.rotation.set(.25,0,0);this.gl.position.set(-.004,d.L[1],-d.L[0]);this.gl.rotation.set(-.2,.2,.9);
  }
  tick(dt,look){this.blink-=dt;const c=this.blink<.12?.08:1;for(const e of this.eyes)e.scale.y=c;if(this.blink<0)this.blink=rand(1.5,6)}
  dispose(){this.root.removeFromParent();for(const k in this.cache)this.cache[k].root.removeFromParent();this.root.traverse(o=>{if(o.geometry&&o.geometry!==EGG&&![eW,eB,eG,bG].includes(o.geometry))o.geometry.dispose()});this.mat.dispose()}
}
// curved bits of shell for when an egg finally goes
export const SHARDS=[0,1,2].map(k=>{const R=rng(40+k),n=6,s=new THREE.BufferGeometry(),p=[0,0,.05],idx=[];for(let i=0;i<n;i++){const a=i/n*6.283,r=.13+R()*.12;p.push(Math.cos(a)*r,Math.sin(a)*r,.05-r*r*1.4);idx.push(0,1+i,1+(i+1)%n)}s.setAttribute('position',new THREE.Float32BufferAttribute(p,3));s.setIndex(idx);s.computeVertexNormals();return s});
