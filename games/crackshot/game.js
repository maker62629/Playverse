// game.js — rules, fighters, bots, controls, HUD, menus and the main loop.
import * as THREE from 'three';
import {clamp,lerp,rand,pick,gauss,smooth,angDiff,rng,EH,GRAV,JUMP,STEP,rayInfo} from './kit.js';
import {makeMats,makeSky,Finish,shared} from './look.js';
import {MAPS,buildMap} from './maps.js';
import {GUNS,SIDE,buildGun,poseGun,glove} from './guns.js';
import {EggModel,SHELLS,PATTERNS,HATS,TRIM,SHARDS,randomLook} from './eggs.js';
import {Puffs,Bits,Marks,Tracers,Dust,holeTex,scorchTex,splatTex,sfx,audio,audioOn,setVol,ambience} from './fx.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TOUCH=matchMedia('(pointer:coarse)').matches&&!matchMedia('(pointer:fine)').matches;

/* ---------- settings ---------- */
const S=Object.assign({name:'Sunny',map:'farm',mode:'ffa',bots:7,diff:1,target:20,sens:1,ads:.8,fov:84,vol:.7,quality:'auto',gun:0,side:8,shell:SHELLS[0][1],pattern:'Plain',hat:'Beanie',trim:TRIM[0]},(()=>{try{return JSON.parse(localStorage.getItem('crackshot')||'{}')}catch(e){return{}}})());
const save=()=>{try{localStorage.setItem('crackshot',JSON.stringify(S))}catch(e){}};
if(!MAPS.some(m=>m.id===S.map))S.map='farm';if(!GUNS[S.gun]||GUNS[S.gun].side)S.gun=0;if(!SIDE.includes(S.side))S.side=8;
const MODES={ffa:['Free for all','Every egg for itself'],team:['Fried vs Boiled','Two teams, shared score'],gun:['Full carton','A new gun every kill. Finish all ten']};
const LADDER=[1,0,6,2,4,5,7,3,9,8];
const DIFF=[{n:'Soft-boiled',react:.8,aim:.085,turn:3.4,head:.04,burst:[3,6],rest:[.45,.9],dmg:.6},{n:'Medium',react:.42,aim:.048,turn:5.6,head:.16,burst:[4,9],rest:[.25,.55],dmg:.8},{n:'Hard-boiled',react:.23,aim:.026,turn:9,head:.34,burst:[7,14],rest:[.12,.3],dmg:1}];
const NAMES=['Benedict','Yolko','Shelly','Frittata','Huevo','Coddles','Sir Poach','Quiche','Eggbert','Over Easy','Deviled Dan','Albumen','Shakshuka','Nog','Humpty','Omar Lette'];
const STREAK={2:'Double crack',3:'Triple scramble',4:'Quad souffle',5:'Omelette maker',7:'Hard-boiled',10:'Unbreakable'};
const TEAM=[{n:'Fried',c:'#ffb01f'},{n:'Boiled',c:'#5cc3ff'}];

/* ---------- renderer ---------- */
const canvas=$('#c');let R;
try{R=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})}catch(e){$('#boot').innerHTML='<p class="fail">Crackshot needs 3D graphics (WebGL), and this browser has it turned off or blocked. Try opening it in Chrome, Edge or Safari.</p>';throw e}
R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;R.shadowMap.autoUpdate=false;R.autoClear=false;R.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene(),vmScene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(S.fov,1,.06,600),vmCam=new THREE.PerspectiveCamera(56,1,.012,12);cam.rotation.order='YXZ';
const sun=new THREE.DirectionalLight('#fff',3),hemi=new THREE.HemisphereLight('#fff','#888',1),vSun=new THREE.DirectionalLight('#fff',3),vHemi=new THREE.HemisphereLight('#fff','#888',1),vLamp=new THREE.AmbientLight('#000',1);
sun.castShadow=true;scene.add(sun,sun.target,hemi);vmScene.add(vSun,vSun.target,vHemi,vLamp);
const flash=new THREE.PointLight('#ffc46a',0,11,1.8),boomL=new THREE.PointLight('#ff9a3c',0,24,1.5),vFlash=new THREE.PointLight('#ffc46a',0,3,1.6);scene.add(flash,boomL);vmScene.add(vFlash);
const finish=new Finish(R),mats=makeMats(),pm=new THREE.PMREMGenerator(R);
const puffs=new Puffs(scene),shards=new Bits(scene,SHARDS[0],new THREE.MeshPhysicalMaterial({side:THREE.DoubleSide,roughness:.4,clearcoat:.5}),120),yolk=new Bits(scene,new THREE.SphereGeometry(.07,10,8),new THREE.MeshPhysicalMaterial({color:'#ffb01a',roughness:.12,clearcoat:1}),110),brass=new Bits(scene,new THREE.CylinderGeometry(.011,.011,.045,8),new THREE.MeshStandardMaterial({color:'#e0a040',metalness:1,roughness:.3}),60),chips=new Bits(scene,new THREE.TetrahedronGeometry(.05),new THREE.MeshStandardMaterial({color:'#b8a88c',roughness:1}),90);
const holes=new Marks(scene,holeTex(),120),splats=new Marks(scene,splatTex(),40,{rough:.18}),scorch=new Marks(scene,scorchTex(),20),tracers=new Tracers(scene);
let Q={tier:2,dpr:1.5,post:true},scaleDyn=1;
function setQuality(){
  const t=S.quality==='auto'?(TOUCH?1:2):{low:0,medium:1,high:2}[S.quality];Q=[{tier:0,dpr:1,post:false,sh:1024},{tier:1,dpr:1.35,post:true,sh:2048},{tier:2,dpr:1.75,post:true,sh:4096}][t];scaleDyn=1;
  if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}sun.shadow.mapSize.set(Q.sh,Q.sh);R.toneMapping=Q.post?THREE.NoToneMapping:THREE.ACESFilmicToneMapping;resize()}
function resize(){const w=innerWidth,h=innerHeight,p=Math.min(devicePixelRatio||1,Q.dpr)*scaleDyn;R.setPixelRatio(p);R.setSize(w,h,false);cam.aspect=vmCam.aspect=w/h;cam.updateProjectionMatrix();vmCam.updateProjectionMatrix();if(Q.post)finish.size(Math.round(w*p),Math.round(h*p),4);puffs.m.uniforms.h.value=h*p;document.body.classList.toggle('tall',h>w)}
addEventListener('resize',resize);

/* ---------- map loading ---------- */
let W=null,def=null,sky=null,envRT=null,dust=null,mini=null,picks=[];
async function loadMap(id){
  if(W&&def.id===id)return;const L=$('#load');L.hidden=false;const d=MAPS.find(m=>m.id===id);$('#loadName').textContent=d.name;await new Promise(r=>setTimeout(r,60));
  if(W){W.dispose();sky.removeFromParent();if(dust)dust.o.removeFromParent()}
  for(const m of[holes,splats,scorch])m.clear();def=d;
  sky=makeSky(d.sky);scene.add(sky);scene.fog=new THREE.Fog(d.fog[0],d.fog[1],d.fog[2]);
  W=buildMap(d,scene,mats,{lite:Q.tier===0,time:shared.uTime});
  const es=new THREE.Scene();es.add(makeSky({...d.sky,disc:Math.min(1,d.sky.disc??1)}));
  if(d.id==='kitchen'||d.night)for(const[x,y,z,c,k]of d.id==='kitchen'?[[4,5,-6,'#d8ecff',5],[-6,8,2,'#ffe0b0',5],[6,8,4,'#ffe0b0',4]]:d.id==='city'?[[8,2,0,'#ff3d8b',5],[-8,2,0,'#2de2ff',5],[0,3,8,'#ffc02e',4],[0,2,-8,'#a06bff',5]]:[[7,5,3,'#ffb870',4],[-6,6,-4,'#9fd8ff',5]]){const b=new THREE.Mesh(new THREE.SphereGeometry(1.1,12,8),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(k)}));b.position.set(x,y,z);b.scale.y=1.5;es.add(b)}
  if(envRT)envRT.dispose();envRT=pm.fromScene(es,.03,.1,200);scene.environment=vmScene.environment=envRT.texture;scene.environmentIntensity=d.env;vmScene.environmentIntensity=d.env*1.7+.25;
  const dir=V(...d.sky.dir).normalize();sun.color.set(d.sun[0]);sun.intensity=d.sun[1];sun.position.copy(dir).multiplyScalar(95);const s=sun.shadow,e=Math.hypot(d.bx,d.bz)+4;Object.assign(s.camera,{left:-e,right:e,top:e,bottom:-e,near:20,far:180});s.camera.updateProjectionMatrix();s.bias=-.0004;s.normalBias=.045;s.radius=2.4;
  hemi.color.set(d.hemi[0]);hemi.groundColor.set(d.hemi[1]);hemi.intensity=d.hemi[2];vSun.color.copy(sun.color);vSun.position.copy(dir);vHemi.color.copy(hemi.color);vHemi.groundColor.copy(hemi.groundColor);
  const u=finish.comp.uniforms;u.expo.value=d.expo;u.sat.value=d.sat;u.bloom.value=d.bloom;R.toneMappingExposure=d.expo*.75;
  dust=new Dust(scene,Q.tier?d.motes:[d.motes[0],d.motes[1]>>1,d.motes[2],d.motes[3]],d);makeMini();placePicks();R.shadowMap.needsUpdate=true;
  try{R.compile(scene,cam)}catch(e){}
  for(let i=0;i<GUNS.length;i++)buildGun(i);placeHero();L.hidden=true;
}
function makeMini(){const k=5,c=document.createElement('canvas'),w=def.bx*2,h=def.bz*2;c.width=w*k;c.height=h*k;const g=c.getContext('2d');g.fillStyle='rgba(255,246,227,.16)';g.fillRect(0,0,c.width,c.height);g.scale(k,k);g.translate(def.bx,def.bz);
  for(const p of W.prims.slice().sort((a,b)=>a.y1-b.y1)){if(p.y1<.7||p.y0>6||p.hx*p.hz>1200)continue;g.save();g.translate(p.x,p.z);g.fillStyle=p.y0>2.2?'rgba(255,246,227,.28)':p.t===2?'rgba(255,200,90,.5)':`rgba(255,246,227,${clamp(.34+p.y1*.07,.3,.8)})`;if(p.t===1){g.beginPath();g.arc(0,0,p.r,0,7);g.fill()}else{g.rotate(-p.yaw||0);g.fillRect(-p.hx,-p.hz,p.hx*2,p.hz*2)}g.restore()}mini=c}

/* ---------- pickups ---------- */
const PK={patch:{c:'#ff5a48',n:'Shell patched',t:18},nades:{c:'#7ed957',n:'Grenades topped up',t:22},gold:{c:'#ffc02e',n:'Golden yolk: double damage',t:45}};
function pickMesh(k){const g=new THREE.Group(),m=new THREE.MeshPhysicalMaterial({color:PK[k].c,roughness:.25,clearcoat:1,metalness:k==='gold'?.7:0,emissive:PK[k].c,emissiveIntensity:.35});
  if(k==='patch'){const w=new THREE.MeshPhysicalMaterial({color:'#fffaf0',roughness:.3,clearcoat:.8});const b=new THREE.Mesh(new THREE.BoxGeometry(.56,.42,.3),w);g.add(b);for(const[a,c]of[[.3,.09],[.09,.3]])for(const z of[-.155,.155]){const q=new THREE.Mesh(new THREE.BoxGeometry(a,c,.02),m);q.position.z=z;g.add(q)}}
  else if(k==='nades'){for(const s of[-1,0,1]){const e=new THREE.Mesh(new THREE.SphereGeometry(.14,16,12),m);e.scale.y=1.25;e.position.set(s*.25,s?0:.1,0);g.add(e)}}
  else{const w=new THREE.Mesh(new THREE.SphereGeometry(.42,24,16),new THREE.MeshPhysicalMaterial({color:'#fffdf4',roughness:.2,clearcoat:1}));w.scale.set(1,.22,1);const y=new THREE.Mesh(new THREE.SphereGeometry(.23,20,14),m);y.position.y=.08;g.add(w,y);g.rotation.x=.4}
  const r=new THREE.Mesh(new THREE.RingGeometry(.5,.58,36),new THREE.MeshBasicMaterial({color:new THREE.Color(PK[k].c).multiplyScalar(1.8),transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false}));r.rotation.x=-Math.PI/2;g.traverse(o=>o.castShadow=true);const h=new THREE.Group();h.add(g,r);h.userData={g,r};return h}
function placePicks(){for(const p of picks)p.m.removeFromParent();picks=[];const n=W.nav,add=(k,a)=>{const m=pickMesh(k);m.position.set(n.X[a],n.Y[a]+.05,n.Z[a]);W.add(m);picks.push({k,a,x:n.X[a],y:n.Y[a],z:n.Z[a],m,t:0})};
  const hi=n.high.length>20?n.high:n.nodes;let best=hi[0],bs=1e9;for(const a of hi){if(n.adj[a].length<10)continue;const d=Math.hypot(n.X[a],n.Z[a])-n.Y[a]*1.5;if(d<bs){bs=d;best=a}}add('gold',best);
  const got=[best];for(let i=0;i<6;i++){let bd=-1,b=0;for(let j=0;j<n.nodes.length;j+=3){const a=n.nodes[j];if(n.adj[a].length<14)continue;let d=1e9;for(const q of got)d=Math.min(d,Math.hypot(n.X[a]-n.X[q],n.Z[a]-n.Z[q],(n.Y[a]-n.Y[q])*2));d=Math.min(d,28-Math.max(Math.abs(n.X[a]),Math.abs(n.Z[a]))+8);if(d>bd){bd=d;b=a}}got.push(b);add(i%3===2?'nades':'patch',b)}}
function tickPicks(dt,t){for(const p of picks){if(p.t>0){p.t-=dt;p.m.visible=p.t<=0;continue}const g=p.m.userData.g;g.position.y=.55+Math.sin(t*2+p.x)*.09;g.rotation.y=t*1.4;
  for(const e of F){if(!e.alive||Math.abs(e.pos.y-p.y)>1.4||Math.hypot(e.pos.x-p.x,e.pos.z-p.z)>.95)continue;if(p.k==='patch'&&e.hp>=100||p.k==='nades'&&e.nades>=4)continue;if(p.k==='patch')e.hp=Math.min(100,e.hp+60);else if(p.k==='nades')e.nades=Math.min(4,e.nades+2);else e.gold=12;p.t=PK[p.k].t;p.m.visible=false;if(e===me){sfx.pick(p.k);toast(PK[p.k].n);nadeIcons()}break}}}

/* ---------- fighters ---------- */
let F=[],me=null,state='menu',time=0,left=0,over=0,mode='ffa',teamScore=[0,0],count=0;const nadesL=[];
const lampBuf=[0,0,0];
class Fighter{
  constructor(name,look,bot,team){Object.assign(this,{name,look,bot,team,pos:V(),vel:V(),yaw:0,pitch:0,kp:0,ky:0,hp:100,alive:false,kills:0,deaths:0,streak:0,rung:0,guns:[0,8],slot:0,ammo:[0,0],cool:0,rl:-1,rlT:0,fireT:9,burst:0,burstT:0,nades:2,nadeCool:0,guard:0,hurtT:-99,gold:0,onGround:false,airT:0,adsT:0,crouch:false,height:EH,slide:0,swapT:0,walk:0,ready:true,squash:0,squashV:0,seenT:0,shotT:-9,lag:0});
    this.model=bot?new EggModel(look):null;if(bot){scene.add(this.model.root);this.tag=tag(name,team!=null?TEAM[team].c:'#fff6e3');this.model.root.add(this.tag);Object.assign(this,{think:rand(0,.2),tgt:null,los:false,seen:0,err:[0,0],et:[0,0],errT:0,str:1,strT:0,path:null,pi:0,goalT:0,memT:-99,mem:V(),stuck:0,lp:V(),wait:0,shots:5,back:0,noise:0})}}
  get g(){return GUNS[this.guns[this.slot]]}get gi(){return this.guns[this.slot]}
  eye(v){return v.set(this.pos.x,this.pos.y+(this.crouch?.95:1.4),this.pos.z)}
  dispose(){if(this.model)this.model.dispose();if(this.tag){this.tag.material.map.dispose();this.tag.material.dispose()}}
}
function tag(t,c){const k=document.createElement('canvas');k.width=256;k.height=56;const g=k.getContext('2d');g.font='700 32px Rubik,"Segoe UI",sans-serif';g.textAlign='center';g.textBaseline='middle';g.lineWidth=8;g.lineJoin='round';g.strokeStyle='rgba(24,14,8,.85)';g.strokeText(t,128,29);g.fillStyle=c;g.fillText(t,128,29);const x=new THREE.CanvasTexture(k);x.colorSpace=THREE.SRGBColorSpace;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:x,transparent:true,depthWrite:false,fog:false}));s.scale.set(1.5,.33,1);s.position.y=2.45;return s}
const foe=(a,b)=>a!==b&&(a.team==null||a.team!==b.team);
function spawnAt(e){let best=W.nav.spawns[0],bs=-1e9;for(const s of W.nav.spawns){let m=60;for(const o of F)if(o!==e&&o.alive){const d=Math.hypot(o.pos.x-s[0],o.pos.z-s[2]);if(foe(e,o))m=Math.min(m,d);else if(d<2)m=0}const v=m+rand(0,14);if(v>bs){bs=v;best=s}}return best}
function spawn(e){
  const s=spawnAt(e);e.pos.set(s[0],s[1]+.02,s[2]);e.vel.set(0,0,0);e.yaw=Math.atan2(s[0],s[2]);e.pitch=0;e.kp=e.ky=0;
  if(mode==='gun')e.guns=[LADDER[Math.min(e.rung,9)],LADDER[Math.min(e.rung,9)]];else if(e.bot)e.guns=[pick([0,0,1,1,2,3,4,5,6,7]),pick(SIDE)];else e.guns=[S.gun,S.side];
  Object.assign(e,{hp:100,alive:true,slot:0,ammo:e.guns.map(i=>GUNS[i].mag),cool:.3,rl:-1,fireT:9,burst:0,nades:2,guard:1.8,hurtT:-99,gold:0,crouch:false,height:EH,slide:0,adsT:0,swapT:0,onGround:true});
  if(e.bot){e.model.root.visible=true;e.model.setGun(e.gi);e.tgt=null;e.path=null;e.memT=-99;e.model.mat.userData.u.crack.value=0;e.lp.copy(e.pos)}else{me.lag=0;nadeIcons();setVM()}
}

/* ---------- shooting ---------- */
const o1=V(),d1=V(),h1=V(),m1=V(),t1=V(),t2=V();
const dirOf=(y,p,v)=>{const c=Math.cos(p);return v.set(-Math.sin(y)*c,Math.sin(p),-Math.cos(y)*c)};
function rayEgg(o,d,e){const k=e.crouch?.7:1,cy=e.pos.y+.85*k,rx=.5,ry=.87*k,ox=(o.x-e.pos.x)/rx,oy=(o.y-cy)/ry,oz=(o.z-e.pos.z)/rx,dx=d.x/rx,dy=d.y/ry,dz=d.z/rx,a=dx*dx+dy*dy+dz*dz,b=ox*dx+oy*dy+oz*dz,c=ox*ox+oy*oy+oz*oz-1,q=b*b-a*c;if(q<0)return Infinity;const t=(-b-Math.sqrt(q))/a;return t<0?Infinity:t}
function traceEgg(o,d,max,who){let t=max,e=null;for(const f of F){if(f===who||!f.alive)continue;const q=rayEgg(o,d,f);if(q<t){t=q;e=f}}return[t,e]}
function reload(e){if(!e.alive||e.rl>=0||e.burst>0||e.ammo[e.slot]>=e.g.mag)return;e.rl=0;e.rlT=e.g.reload;if(e===me){if(e.g.kind==='pump')sfx.mech('shell');else sfx.reload(e.g.kind,e.g.reload)}}
function fire(e){
  const g=e.g;if(!e.alive||e.cool>0||e.swapT>0||over)return false;
  if(e.rl>=0){if(g.kind==='pump'&&e.ammo[e.slot]>0)e.rl=-1;else return false}
  if(e.ammo[e.slot]<=0){if(e===me)sfx.empty();e.cool=.2;reload(e);return false}
  e.cool=g.rate;if(g.burst){e.burst=g.burst-1;e.burstT=g.gap}round(e);return true}
function round(e){
  const g=e.g,pl=e===me;e.ammo[e.slot]--;e.fireT=0;e.guard=0;e.shotT=time;
  const ads=e.bot?(e.aiming?1:0):smooth(e.adsT),sp=Math.hypot(e.vel.x,e.vel.z);const spread=lerp(g.spread,g.ads,ads)*(e.crouch?.75:1)+sp/7*.014*(1-ads*.6)*(g.pellets>1?.4:1)+(e.onGround?0:.022);
  e.eye(o1);const Y=e.yaw+e.ky,Pp=e.pitch+e.kp;muzzle(e,m1);
  if(g.proj){dirOf(Y+gauss()*spread,Pp+.03+gauss()*spread,d1);const p=o1.clone().addScaledVector(d1,.5);nadesL.push({p,v:d1.clone().multiplyScalar(g.proj),e,gun:e.gi,fuse:4,hit:true,m:shellMesh(true)})}
  else for(let i=0;i<g.pellets;i++){const r=spread*Math.sqrt(Math.random()),a=Math.random()*6.283;dirOf(Y+Math.cos(a)*r,Pp+Math.sin(a)*r,d1);
    let t=W.ray(o1,d1,g.range,rayInfo);const nx=rayInfo.x,ny=rayInfo.y,nz=rayInfo.z;const[te,f]=traceEgg(o1,d1,t,e);t=te;h1.copy(o1).addScaledVector(d1,t);if(g.pellets===1||i%3===0)tracers.add(m1,h1,g.scope?.05:.028);
    if(f){const head=h1.y-f.pos.y>(f.crouch?.85:1.18);let dm=g.dmg*lerp(1,.35,clamp((t-g.fall[0])/(g.fall[1]-g.fall[0]),0,1));if(head)dm*=g.head;if(e.gold>0)dm*=2;if(e.bot&&f===me)dm*=DIFF[S.diff].dmg;hitFx(h1,d1);hurt(f,dm,e,head,e.gi)}
    else if(t<g.range-.01)wallFx(h1,nx,ny,nz)}
  sfx.shot(g.sound,pl?null:e.pos);for(const b of F)if(b.bot&&b!==e&&foe(b,e)&&b.pos.distanceTo(e.pos)<26&&time-b.memT>2){b.mem.copy(e.pos);b.memT=time-1;b.noise=time}
  flash.position.copy(m1);flash.intensity=g.sound==='sr'||g.sound==='sg'?30:16;
  puffs.add(m1.x,m1.y,m1.z,d1.x*2,d1.y*2+.4,d1.z*2,{l:.5,r:.35,g:.34,b:.33,a:.35,s0:.08,s1:.55,dr:3});if(!pl){puffs.add(m1.x,m1.y,m1.z,0,0,0,{l:.06,r:7,g:3.6,b:1.1,s0:.55,s1:.3})}
  if(pl){const k=lerp(1,.62,ads)*(e.crouch?.8:1);e.kp+=g.rec*k;e.ky+=(Math.random()-.5)*2*g.recX*k;vm.kick=1;vm.gun.spin++;if(g.kind==='pump'||g.kind==='bolt')sfx.mech(g.kind);shake=Math.max(shake,g.rec*.5);vm.fl=.045;vm.fr=Math.random()*6;if(g.kind!=='cyl'&&g.kind!=='drum'){const r=t1.set(Math.cos(e.yaw),0,-Math.sin(e.yaw));brass.add(m1.x-d1.x*.45+r.x*.05,m1.y+.02,m1.z-d1.z*.45+r.z*.05,r.x*rand(1.6,2.6)+e.vel.x,rand(1.6,2.8),r.z*rand(1.6,2.6)+e.vel.z,g.pellets>1?1.8:1,2,g.pellets>1?'#d23b22':'#e0a040',e.pos.y+.02)}}
}
function muzzle(e,v){if(e.bot){e.model.gun.muzzle.getWorldPosition(v);return v}const a=smooth(e.adsT);cam.getWorldDirection(t1);t2.set(1,0,0).applyQuaternion(cam.quaternion);v.copy(cam.position).addScaledVector(t1,.75).addScaledVector(t2,.17*(1-a));v.y-=.11*(1-a)+.03;return v}
function wallFx(p,nx,ny,nz){holes.add(p.x,p.y,p.z,nx,ny,nz,rand(.1,.15));for(let i=0;i<3;i++)chips.add(p.x+nx*.05,p.y+ny*.05,p.z+nz*.05,nx*2+rand(-1.6,1.6),ny*2+rand(.4,2.6),nz*2+rand(-1.6,1.6),rand(.4,1),.8,null,Math.max(0,W.floor(p.x+nx*.2,p.z+nz*.2,p.y+.1)));puffs.add(p.x+nx*.08,p.y+ny*.08,p.z+nz*.08,nx*.9,ny*.9+.35,nz*.9,{l:.7,r:.32,g:.29,b:.25,a:.42,s0:.1,s1:.75,dr:2.4});for(let i=0;i<3;i++)puffs.add(p.x,p.y,p.z,nx*4+rand(-2.4,2.4),ny*4+rand(-1,3),nz*4+rand(-2.4,2.4),{l:.16,r:5,g:2.6,b:.7,s0:.05,s1:.015,gr:9});if(Math.random()<.4)sfx.tick(p)}
function hitFx(p,d){for(let i=0;i<4;i++)yolk.add(p.x,p.y,p.z,-d.x*2+rand(-2,2),rand(.5,3),-d.z*2+rand(-2,2),rand(.25,.6),.7,'#ffffff',Math.max(-20,W.floor(p.x,p.z,p.y)));for(let i=0;i<3;i++)shards.add(p.x,p.y,p.z,-d.x*2+rand(-2,2),rand(1,3),-d.z*2+rand(-2,2),rand(.2,.4),.8,'#fff1d9',Math.max(-20,W.floor(p.x,p.z,p.y)));puffs.add(p.x,p.y,p.z,0,.3,0,{l:.25,r:1.1,g:.85,b:.4,a:.5,s0:.12,s1:.5})}
function hurt(f,dm,by,head,gun){
  if(!f.alive||f.guard>0||over||by&&by!==f&&!foe(by,f))return;f.hp-=dm;f.hurtT=time;f.flash=.14;
  if(f===me){sfx.hurt();hud.hurt=1;shake=Math.max(shake,.05);if(by&&by!==me)dmgArc(by)}else if(f.bot&&by){f.lastBy=by;f.lastT=time;if(!f.los){f.mem.copy(by.pos);f.memT=time}}
  if(by===me&&f!==me){hitMark(f.hp<=0,head);sfx.hit(head);dmgNum(f,Math.round(dm),head)}
  if(f.hp<=0)die(f,by,head,gun)}
function die(f,by,head,gun){
  f.alive=false;f.hp=0;f.deaths++;f.streak=0;f.burst=0;const c=f.look.shell,fl=f.pos.y+.03;for(let i=0;i<20;i++)shards.add(f.pos.x+rand(-.3,.3),f.pos.y+rand(.3,1.5),f.pos.z+rand(-.3,.3),rand(-4,4),rand(2,7),rand(-4,4),rand(.7,1.5),rand(2,3.6),c,fl);for(let i=0;i<14;i++)yolk.add(f.pos.x,f.pos.y+.8,f.pos.z,rand(-3.4,3.4),rand(1.5,6),rand(-3.4,3.4),rand(.5,1.4),rand(.9,1.8),'#ffffff',fl);yolk.add(f.pos.x,f.pos.y+.7,f.pos.z,rand(-1.4,1.4),3.5,rand(-1.4,1.4),4.2,4,'#ffffff',f.pos.y+.24,.55);
  for(let i=0;i<8;i++)puffs.add(f.pos.x,f.pos.y+.8,f.pos.z,rand(-2,2),rand(.4,2.4),rand(-2,2),{l:.6,r:1,g:.86,b:.58,a:.55,s0:.3,s1:1.3,dr:3});if(f.onGround)splats.add(f.pos.x,f.pos.y,f.pos.z,0,1,0,rand(1.7,2.3));sfx.crack(f===me?null:f.pos);
  if(by&&by!==f){by.kills++;by.streak++;if(by.team!=null)teamScore[by.team]++;if(mode==='gun'){by.rung++;if(by.rung<10){const i=LADDER[by.rung];by.guns=[i,i];by.slot=0;by.ammo=[GUNS[i].mag,GUNS[i].mag];by.rl=-1;by.burst=0;by.swapT=.35;if(by.bot)by.model.setGun(i);else{setVM();sfx.mech('swap')}}}}
  feed(by,f,gun,head);
  if(f===me){deathCam.copy(cam.position);killer=by&&by!==me?by:null;deadT=0;me.adsT=0;mouse.l=mouse.r=false;$('#dead').hidden=false;$('#deadBy').textContent=killer?`Cracked by ${by.name}`:gun===-2?'You fell off the counter':'You cracked yourself';$('#deadHow').textContent=killer?`${gun<0?'Grenade':GUNS[gun].name}${head?', head shot':''}. They have ${Math.max(1,Math.ceil(by.hp))} shell left.`:gun===-2?'Long way down for an egg.':'It happens to the best eggs.';drawLoad()}
  else{f.respawn=rand(2.2,3.6);f.model.root.visible=false}
  if(by===me&&f!==me){sfx.kill();toast(`Cracked ${f.name}`,head?'Head shot':STREAK[me.streak]||'');if(STREAK[me.streak]){sfx.medal(Math.min(8,me.streak));if(head)toast(`Cracked ${f.name}`,STREAK[me.streak])}}
  checkWin()}
function checkWin(){if(over||state!=='play')return;const lead=mode==='team'?Math.max(...teamScore)>=S.target*2:mode==='gun'?F.some(e=>e.rung>=10):F.some(e=>e.kills>=S.target);if(lead)over=1.8}

/* ---------- grenades ---------- */
const nadeGeo=new THREE.SphereGeometry(.12,18,14);nadeGeo.scale(1,1.25,1);
function shellMesh(l){const g=new THREE.Group(),b=new THREE.Mesh(nadeGeo,new THREE.MeshPhysicalMaterial({color:l?'#fff1d9':'#5f8f3e',roughness:.35,clearcoat:.8}));b.castShadow=true;g.add(b);const r=new THREE.Mesh(new THREE.TorusGeometry(.12,.02,8,24),new THREE.MeshStandardMaterial({color:'#ffb01f',emissive:'#ff7a10',emissiveIntensity:1.4}));r.rotation.x=Math.PI/2;g.add(r);scene.add(g);return g}
function toss(e,up=0){if(!e.alive||e.nades<=0||e.nadeCool>0)return;e.nades--;e.nadeCool=.7;e.guard=0;const p=e.eye(V()),d=dirOf(e.yaw,e.pitch+.13+up,V());p.addScaledVector(d,.45);nadesL.push({p,v:d.multiplyScalar(18).add(V(e.vel.x*.5,1.8,e.vel.z*.5)),e,gun:-1,fuse:2,m:shellMesh(false)});sfx.toss(e===me?null:e.pos);if(e===me){vm.toss=.4;nadeIcons()}}
function tickNades(dt){for(let i=nadesL.length-1;i>=0;i--){const n=nadesL[i];n.fuse-=dt;n.v.y-=(n.hit?13:GRAV*.9)*dt;let rem=dt,boom=n.fuse<=0;
  for(let k=0;k<3&&rem>1e-5&&!boom;k++){const sp=n.v.length();if(sp<.05)break;d1.copy(n.v).divideScalar(sp);const L=sp*rem+.12;let t=W.ray(n.p,d1,L,rayInfo);if(n.hit){const[te,f]=traceEgg(n.p,d1,t,n.e);if(f){n.p.addScaledVector(d1,te);n.on=f;boom=true;break}}
    if(t<L){n.p.addScaledVector(d1,Math.max(0,t-.12));if(n.hit){boom=true;break}const vn=n.v.x*rayInfo.x+n.v.y*rayInfo.y+n.v.z*rayInfo.z;if(-vn>2)sfx.bounce(n.p);n.v.x-=1.45*vn*rayInfo.x;n.v.y-=1.45*vn*rayInfo.y;n.v.z-=1.45*vn*rayInfo.z;n.v.multiplyScalar(.74);rem-=Math.max(0,t-.12)/sp+1e-4}else{n.p.addScaledVector(d1,sp*rem);rem=0}}
  n.m.position.copy(n.p);n.m.rotation.x+=dt*8;n.m.rotation.z+=dt*5;if(n.hit||Math.random()<.5)puffs.add(n.p.x,n.p.y,n.p.z,0,.2,0,{l:.4,r:.4,g:.38,b:.35,a:.3,s0:.1,s1:.35});
  if(n.p.y<-14){n.m.removeFromParent();nadesL.splice(i,1)}else if(boom){n.m.removeFromParent();nadesL.splice(i,1);explode(n)}}}
function explode(n){const c=n.p,g=n.gun>=0?GUNS[n.gun]:null,Rr=g?g.blast:6,D=g?g.dmg:125;sfx.boom(c);boomL.position.copy(c).y+=.6;boomL.intensity=90;
  puffs.add(c.x,c.y+.3,c.z,0,0,0,{l:.12,r:9,g:6,b:2.6,s0:2,s1:4.5});for(let i=0;i<18;i++){const a=rand(0,6.28),v=rand(2,8);puffs.add(c.x,c.y+.2,c.z,Math.cos(a)*v,rand(.5,6),Math.sin(a)*v,{l:rand(.25,.55),r:5,g:rand(1.4,2.6),b:.35,s0:rand(.6,1.1),s1:rand(1.2,2.2),dr:4})}for(let i=0;i<14;i++){const a=rand(0,6.28),v=rand(.5,3.4);puffs.add(c.x,c.y+.3,c.z,Math.cos(a)*v,rand(.8,3),Math.sin(a)*v,{l:rand(1.1,2.2),r:.12,g:.11,b:.105,a:.6,s0:.8,s1:rand(2,3.4),dr:2.2,fi:.12})}for(let i=0;i<18;i++){const a=rand(0,6.28),v=rand(4,13);puffs.add(c.x,c.y+.2,c.z,Math.cos(a)*v,rand(2,9),Math.sin(a)*v,{l:rand(.3,.7),r:6,g:3,b:.7,s0:.07,s1:.02,gr:14})}
  const fl=W.floor(c.x,c.z,c.y+.4);if(fl>-5&&c.y-fl<1)scorch.add(c.x,fl,c.z,0,1,0,Rr*.75);for(let i=0;i<12;i++)chips.add(c.x,c.y+.1,c.z,rand(-6,6),rand(2,9),rand(-6,6),rand(.8,2),1.6,null,Math.max(-9,fl));
  o1.set(c.x,c.y+.25,c.z);for(const f of F){if(!f.alive)continue;h1.set(f.pos.x,f.pos.y+.8,f.pos.z);const d=n.on===f?0:o1.distanceTo(h1);if(d>Rr)continue;d1.copy(h1).sub(o1).normalize();if(d>1&&W.ray(o1,d1,d)<d-.5)continue;if(f!==n.e&&!foe(n.e,f))continue;let q=D*Math.pow(1-d/Rr,.8);if(f===n.e)q*=.5;else if(n.e.gold>0)q*=2;if(n.e.bot&&f===me)q*=DIFF[S.diff].dmg;const k=(1-d/Rr)*9;f.vel.x+=d1.x*k;f.vel.z+=d1.z*k;f.vel.y+=k*.6;f.onGround=false;hurt(f,q,n.e,false,n.gun)}
  shake=Math.max(shake,clamp(1-cam.position.distanceTo(c)/22,0,1)*.4)}

/* ---------- movement ---------- */
function drive(e,mx,mz,want,dt){ // mx,mz: wanted direction
  const l=Math.hypot(mx,mz);if(l>1){mx/=l;mz/=l}const k=1-Math.exp(-(e.onGround?(e.slide>0?1.2:13):e.padT>0?.3:2.6)*dt);
  if(e.slide<=0||!e.onGround){e.vel.x+=(mx*want-e.vel.x)*k;e.vel.z+=(mz*want-e.vel.z)*k}else{e.vel.x*=1-1.1*dt;e.vel.z*=1-1.1*dt}
  const was=e.onGround;e.landV=0;W.move(e,dt);e.padT=Math.max(0,(e.padT||0)-dt);
  if(e.bounced){e.bounced=false;sfx.pad(e===me?null:e.pos)}
  if(!was&&e.onGround&&e.landV>4){e.squashV-=e.landV*.35;if(e===me){sfx.land(e.landV);vm.drop=Math.min(1,e.landV*.05)}}
  const sp=Math.hypot(e.vel.x,e.vel.z);if(e.onGround&&e.slide<=0){const a=e.walk;e.walk+=sp*dt*1.35;if((a/Math.PI|0)!==(e.walk/Math.PI|0)&&sp>2&&!e.crouch)sfx.step(e===me?null:e.pos,e===me?.7:1.4)}
  if(e.pos.y<-9&&e.alive){const by=e.hurtT>time-5&&e.lastHit||null;die(e,by&&by!==e?by:null,false,-2)}}
function clock(e,dt){e.cool=Math.max(0,e.cool-dt);e.fireT+=dt;e.guard=Math.max(0,e.guard-dt);e.nadeCool=Math.max(0,e.nadeCool-dt);e.swapT=Math.max(0,e.swapT-dt);e.gold=Math.max(0,e.gold-dt);e.flash=Math.max(0,(e.flash||0)-dt);
  if(e.burst>0&&e.alive){e.burstT-=dt;if(e.burstT<=0){if(e.ammo[e.slot]>0){e.burst--;e.burstT+=e.g.gap;round(e)}else e.burst=0}}
  if(e.rl>=0){e.rl+=dt/e.rlT;if(e.rl>=1){if(e.g.kind==='pump'){e.ammo[e.slot]++;if(e.ammo[e.slot]<e.g.mag){e.rl=0;if(e===me)sfx.mech('shell')}else{e.rl=-1;e.fireT=0;if(e===me)sfx.mech('pump')}}else{e.ammo[e.slot]=e.g.mag;e.rl=-1}}}
  if(e.alive&&time-e.hurtT>5&&e.hp<100)e.hp=Math.min(100,e.hp+13*dt)}
function swap(e,to){if(!e.alive||mode==='gun')return;const n=to??1-e.slot;if(n===e.slot)return;e.slot=n;e.rl=-1;e.burst=0;e.swapT=.34;e.fireT=9;if(e===me){sfx.mech('swap');setVM()}else e.model.setGun(e.gi)}

/* ---------- player ---------- */
const keys={},mouse={l:false,r:false},touch={mx:0,my:0,fire:false,ads:false,jump:false,duck:false};
function play(e,dt){
  let fx=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+touch.mx,fz=(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0)+touch.my;const l=Math.hypot(fx,fz);if(l>1){fx/=l;fz/=l}
  const s=Math.sin(e.yaw),c=Math.cos(e.yaw),mx=c*fx+s*fz,mz=-s*fx+c*fz,fire_=mouse.l||touch.fire,aim=mouse.r||touch.ads,duck=keys.KeyC||keys.ControlLeft||touch.duck;
  const run=(keys.ShiftLeft||keys.ShiftRight||(TOUCH&&l>.92))&&fz<-.4&&!aim&&!fire_&&e.onGround&&!e.crouch;const sp=Math.hypot(e.vel.x,e.vel.z);
  if(duck&&!e.duckWas&&sp>7&&e.onGround){e.slide=.75;const k=11.4/sp;e.vel.x*=k;e.vel.z*=k;sfx.slide()}e.duckWas=duck;e.slide=Math.max(0,e.slide-dt);if(!duck||sp<4)e.slide=0;
  const wantC=duck||e.slide>0;if(wantC){e.crouch=true;e.height=1.18}else if(e.crouch&&W.free(e.pos.x,e.pos.y,e.pos.z,.4,EH,STEP)){e.crouch=false;e.height=EH}
  e.run=lerp(e.run||0,run&&sp>6?1:0,1-Math.exp(-10*dt));const g=e.g;const want=(run?8.7:e.crouch?3.5:6.5)*g.speed*(e.adsT>.4?.62:1);
  if((keys.Space||touch.jump)&&(e.onGround||e.airT<.09)&&e.vel.y<=.01&&!e.jumped){e.vel.y=JUMP;e.onGround=false;e.airT=1;e.jumped=true;e.slide=0;e.crouch=false;e.height=EH;e.squashV+=2;sfx.jump()}if(!(keys.Space||touch.jump))e.jumped=false;
  const py=e.pos.y;drive(e,mx,mz,want,dt);if(e.onGround&&e.alive){const d=e.pos.y-py;if(Math.abs(d)<.65&&Math.abs(d)>.03)e.lag-=d}e.lag*=Math.exp(-13*dt);
  e.adsT=clamp(e.adsT+(aim&&e.rl<0&&e.swapT<=0?1:-1)*dt*(g.scope?4.6:g.side?9:6.6),0,1);
  if(!fire_)e.ready=true;if(fire_&&(g.auto||g.burst||e.ready)&&e.run<.5){if(fire(e))e.ready=false;else if(!g.auto&&e.cool<=0)e.ready=false}
  const rec=1-Math.exp(-(e.fireT<g.rate*1.4?2.2:9)*dt);e.kp-=e.kp*rec;e.ky-=e.ky*rec;
  if(e.ammo[e.slot]===0&&e.fireT>.28&&e.rl<0&&e.alive)reload(e)}

/* ---------- bots ---------- */
function veiled(a,b){for(const v of W.veils){let t0=0,t1=1;const o=[a.x,a.y,a.z],d=[b.x-a.x,b.y-a.y,b.z-a.z];let ok=true;for(let i=0;i<3;i++){if(Math.abs(d[i])<1e-6){if(o[i]<v[i]||o[i]>v[i+3]){ok=false;break}continue}let n=(v[i]-o[i])/d[i],f=(v[i+3]-o[i])/d[i];if(n>f)[n,f]=[f,n];t0=Math.max(t0,n);t1=Math.min(t1,f);if(t0>t1){ok=false;break}}if(ok&&(t1-t0)*Math.hypot(...d)>1.6)return true}return false}
function sees(a,b){a.eye(o1);for(const h of b.crouch?[.7]:[1.35,.7]){h1.set(b.pos.x,b.pos.y+h,b.pos.z);const d=o1.distanceTo(h1);d1.copy(h1).sub(o1).divideScalar(d);if(W.ray(o1,d1,d)>=d-.05&&!veiled(o1,h1))return true}return false}
function setPath(b,n){const a=W.nav.nearest(b.pos.x,b.pos.y,b.pos.z);b.path=W.nav.path(a,n);b.pi=1;b.goalT=time}
function hide(b,from){const N=W.nav;let best=-1,bs=-1e9;for(let i=0;i<14;i++){const a=pick(N.nodes),d=Math.hypot(N.X[a]-b.pos.x,N.Z[a]-b.pos.z);if(d>15||d<3)continue;o1.set(N.X[a],N.Y[a]+1.2,N.Z[a]);h1.set(from.x,from.y+1.3,from.z);const D=o1.distanceTo(h1);d1.copy(h1).sub(o1).divideScalar(D);const cov=W.ray(o1,d1,D)<D-.5,s=(cov?14:0)-d+Math.min(D,16)*.5;if(s>bs){bs=s;best=a}}if(best>=0)setPath(b,best)}
function brain(b,dt){
  const D=DIFF[S.diff],g=b.g,N=W.nav;b.think-=dt;
  if(b.think<=0){b.think=rand(.1,.19);let best=null,bs=1e9;for(const o of F){if(!o.alive||!foe(b,o))continue;const dx=o.pos.x-b.pos.x,dz=o.pos.z-b.pos.z,d=Math.hypot(dx,dz);if(d>g.range*.7)continue;const hot=o===b.lastBy&&time-(b.lastT||-9)<2.5;if(!hot&&d>5&&Math.abs(angDiff(b.yaw,Math.atan2(-dx,-dz)))>1.15)continue;const s=d-(o===b.tgt?7:0)-(hot?10:0);if(s>=bs)continue;if(sees(b,o)){bs=s;best=o}}
    if(best!==b.tgt){b.tgt=best;b.seen=0}b.los=!!best;if(best){b.mem.copy(best.pos);b.memT=time}}
  let mx=0,mz=0,sp=6.3*g.speed;const t=b.tgt,fight=t&&t.alive&&b.los;b.aiming=false;
  const empty=b.ammo[b.slot]===0,weak=b.hp<34;
  if(fight){b.seen+=dt;const tx=t.pos.x-b.pos.x,tz=t.pos.z-b.pos.z,d=Math.hypot(tx,tz)||1,cr=t.crouch?.72:1,ty=t.pos.y+(b.goHead?1.38:.88)*cr-(b.pos.y+1.4);
    let ay=Math.atan2(-tx,-tz),ap=Math.atan2(ty,d);if(g.proj){ap+=.03+d*.0048;ty;ap-=d<14?.05:0}
    b.errT-=dt;if(b.errT<=0){b.errT=rand(.22,.5);const mv=Math.hypot(t.vel.x,t.vel.z)/7,m=D.aim*(1+mv*.9)*(1+Math.max(0,1.2-b.seen)*1.2)*(g.scope?.75:1);b.et=[gauss()*m,gauss()*m*.7];b.goHead=Math.random()<D.head}
    for(const i of[0,1])b.err[i]+=(b.et[i]-b.err[i])*Math.min(1,5*dt);const k=1-Math.exp(-D.turn*1.5*dt);b.yaw+=angDiff(b.yaw,ay+b.err[0])*k;b.pitch+=(ap+b.err[1]-b.pitch)*k;b.aiming=d>9;
    b.wait-=dt;if(b.seen>D.react*(g.scope?1.35:1)&&b.wait<=0&&Math.abs(angDiff(b.yaw,ay))<(d<6?.22:.09)&&d<(g.pellets>1?17:200)){if(fire(b)){if(g.auto){if(--b.shots<=0){b.shots=rand(...D.burst)|0;b.wait=rand(...D.rest)}}else b.wait=rand(.04,.24)+(g.scope?rand(.1,.5):0)}}
    if(b.ammo[b.slot]===0&&b.slot===0&&d<14&&mode!=='gun'&&b.ammo[1]>0)swap(b,1);
    if((weak||b.rl>=0)&&time>b.back){b.back=time+rand(1.6,2.6);hide(b,t.pos)}
    if(!(b.path&&time<b.back)){b.path=null;const ux=tx/d,uz=tz/d,rad=d>g.pref+4?1:d<g.pref-4?-.8:0;b.strT-=dt;if(b.strT<=0){b.strT=rand(.45,1.3);b.str=Math.random()<.5?-1:1;b.duck=Math.random()<.18&&d>10}mx=ux*rad-uz*b.str;mz=uz*rad+ux*b.str;sp*=b.aiming?.72:.95;
      const l=Math.hypot(mx,mz)||1,px=b.pos.x+mx/l*1.1,pz=b.pos.z+mz/l*1.1;if(b.onGround&&(W.floor(px,pz,b.pos.y+1.5)<b.pos.y-1.3||!W.free(px,b.pos.y,pz,.42,EH,1.45))){b.str*=-1;b.strT=rand(.4,.8);mx=-mx;mz=-mz;const qx=b.pos.x+mx/l,qz=b.pos.z+mz/l;if(W.floor(qx,qz,b.pos.y+1.5)<b.pos.y-1.3)mx=mz=0}
      if(b.onGround&&!b.duck&&Math.random()<dt*.5)jump(b)}
    if(b.nades>0&&d>8&&d<22&&Math.random()<dt*.09)toss(b,clamp(d*.011,0,.28));
  }else{b.seen=0;b.duck=false;if(b.rl<0&&b.ammo[b.slot]<g.mag*.6&&time-b.shotT>1)reload(b);if(b.slot===1&&b.rl<0&&time-b.shotT>1.5){swap(b,0);if(b.ammo[0]===0)reload(b)}
    if(!b.path||b.pi>=b.path.length||time-b.goalT>14){let n=-1;if(b.hp<60){let bd=26;for(const p of picks)if(p.k==='patch'&&p.t<=0){const d=Math.hypot(p.x-b.pos.x,p.z-b.pos.z);if(d<bd){bd=d;n=p.a}}}if(n<0&&time-b.memT<6&&!weak){n=N.nearest(b.mem.x,b.mem.y,b.mem.z);b.memT=-99}
      if(n<0){const r=Math.random();const gp=picks[0];if(r<.14&&gp&&gp.t<=0)n=gp.a;else if(r<.5){const o=pick(F);if(foe(b,o)&&o.alive)n=N.nearest(o.pos.x+rand(-6,6),o.pos.y,o.pos.z+rand(-6,6))}else if(r<.82&&N.high.length)n=pick(N.high)}if(n<0)n=pick(N.nodes);setPath(b,n);if(!b.path)b.goalT=time-13}
    const look=time-b.memT<2.5?Math.atan2(-(b.mem.x-b.pos.x),-(b.mem.z-b.pos.z)):sp&&Math.hypot(b.vel.x,b.vel.z)>1?Math.atan2(-b.vel.x,-b.vel.z):b.yaw;b.yaw+=angDiff(b.yaw,look+Math.sin(time*.9+b.pos.x)*.25)*(1-Math.exp(-5*dt));b.pitch*=1-2*dt}
  if(b.path&&b.pi<b.path.length){const p=b.path,X=N.X,Y=N.Y,Z=N.Z;b.la=(b.la||0)-dt;if(b.la<=0){b.la=.22;for(let j=Math.min(p.length-1,b.pi+5);j>b.pi;j--){if(N.clear(b.pos.x,b.pos.y,b.pos.z,X[p[j]],Y[p[j]],Z[p[j]])){b.pi=j;break}}}
    const n=p[b.pi],dx=X[n]-b.pos.x,dz=Z[n]-b.pos.z,d=Math.hypot(dx,dz);mx=dx/(d||1);mz=dz/(d||1);const up=Y[n]-b.pos.y;if(up>.55&&d<1.35&&b.onGround)jump(b);if(d<.42&&Math.abs(up)<.9||d<.2)b.pi++;if(d<.8&&Math.abs(up)<.3&&b.pi<p.length-1)b.pi++;if(up>.62||Math.abs(N.Y[p[b.pi]]??0-b.pos.y)>.6)sp*=.85;
    b.stuck+=dt;if(b.stuck>.6){if(Math.hypot(b.pos.x-b.lp.x,b.pos.z-b.lp.z)<.35){if(b.onGround)jump(b);if(++b.sn>1){b.path=null;b.sn=0;b.memT=-99}}else b.sn=0;b.lp.copy(b.pos);b.stuck=0}}
  else if(b.path&&b.pi>=b.path.length&&fight)b.path=null;
  for(const o of F)if(o!==b&&o.alive){const dx=b.pos.x-o.pos.x,dz=b.pos.z-o.pos.z,d=Math.hypot(dx,dz);if(d<1&&d>.01&&Math.abs(o.pos.y-b.pos.y)<1.4){mx+=dx/d*(1-d);mz+=dz/d*(1-d)}}
  b.crouch=!!b.duck&&b.onGround;b.height=b.crouch?1.18:EH;drive(b,mx,mz,b.crouch?2.6:sp,dt)}
function jump(b){b.vel.y=JUMP;b.onGround=false;b.airT=1;b.squashV+=2}

/* ---------- viewmodel ---------- */
const vm={root:new THREE.Group(),hold:new THREE.Group(),cache:{},gun:null,kick:0,fl:0,fr:0,drop:0,toss:0,sx:0,sy:0,swX:0,swY:0};vmScene.add(vm.root);vm.root.add(vm.hold);
vm.r=glove('#f7f0e2',1);vm.l=glove('#f7f0e2',-1);vm.hold.add(vm.r,vm.l);
const flashM=new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,uniforms:{k:{value:0},s:{value:0}},vertexShader:'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 u;uniform float k,s;void main(){float r=length(u),a=atan(u.y,u.x);float f=.42+.34*abs(sin(a*2.5+s))+.16*sin(a*7.+s*3.);float m=smoothstep(f,f*.15,r);float c=smoothstep(.34,0.,r);gl_FragColor=vec4((vec3(5.,2.1,.5)*m+vec3(9.,7.,4.)*c)*k,1.);}'});
vm.f=new THREE.Mesh(new THREE.PlaneGeometry(.34,.34),flashM);vm.f.renderOrder=9;
function setVM(){const i=me.gi;if(vm.gun)vm.gun.root.visible=false;let g=vm.cache[i];if(!g){g=vm.cache[i]=buildGun(i);g.root.traverse(o=>{o.frustumCulled=false});vm.hold.add(g.root)}g.root.visible=true;vm.gun=g;g.muzzle.add(vm.f);const d=GUNS[i];vm.f.scale.setScalar(d.sound==='sg'||d.sound==='sr'||d.sound==='gl'?1.5:d.sound==='smg'||d.side?.7:1);vm.r.position.set(.006,-.055,.045);vm.r.rotation.set(.25,0,0);vm.l.rotation.set(-.2,.25,d.side?.5:.95);hud.gun='';$('#cross').dataset.k=d.pellets>1?'sg':'';
  vm.r.userData.mat.color.set('#f7f0e2')}
let shake=0,sunVis=1,sunChk=0;const deathCam=V();let killer=null,deadT=0;
function tickVM(dt,t){
  const e=me,show=e&&e.alive&&(state==='play'||state==='pause');vm.root.visible=!!show;if(!show){$('#scope').hidden=true;return}
  const g=e.g,a=smooth(e.adsT),sc=g.scope&&a>.88;$('#scope').hidden=!sc;$('#scope').dataset.k=g.zoom>4?'x':'';vm.root.visible=!sc;
  vm.kick*=Math.exp(-15*dt);vm.drop*=Math.exp(-8*dt);vm.toss=Math.max(0,vm.toss-dt);vm.fl-=dt;flashM.uniforms.k.value=vm.fl>0?1:0;flashM.uniforms.s.value=vm.fr;vm.f.visible=vm.fl>0;
  vm.swX+=(clamp(vm.sx*.0016,-.05,.05)-vm.swX)*(1-Math.exp(-12*dt));vm.swY+=(clamp(vm.sy*.0016,-.05,.05)-vm.swY)*(1-Math.exp(-12*dt));vm.sx=vm.sy=0;
  const sp=Math.hypot(e.vel.x,e.vel.z),m=clamp(sp/6.5,0,1.3)*(e.onGround&&e.slide<=0?1:.15)*(1-a*.88),r=e.run||0,w=e.walk;const br=Math.sin(t*1.6)*.0022*(1-a*.8);
  let x=lerp(g.side?.13:.145,0,a),y=lerp(g.side?-.15:-.17,-g.sy,a),z=lerp(g.side?-.43:-.4,g.sz-(g.side?0:.03),a);
  x+=Math.cos(w)*.011*m+vm.swX*(1-a*.7);y+=-Math.abs(Math.sin(w))*.013*m+br-vm.drop*.07+vm.swY*(1-a*.7);z+=vm.kick*(.035+g.rec*.7)*(1-a*.35);
  let rx=vm.kick*(.03+g.rec*1.5)*(1-a*.75),ry=vm.swX*1.3*(1-a)+(1-a)*.045,rz=-Math.cos(w)*.013*m-vm.swX*1.6*(1-a*.6);
  if(r>.01){x-=r*.02;y-=r*.05;rx-=r*.3;ry+=r*.55;rz+=r*.16;y+=Math.sin(w*2)*.012*r}
  if(e.slide>0){rz+=.25;y-=.02}if(e.crouch&&a<.5)rz+=.05;
  if(e.rl>=0){const q=smooth(Math.min(1,e.rl*7))*smooth(Math.min(1,(1-e.rl)*7)),k=g.kind==='pump'?1:q;rz+=k*(g.side?-.2:-.42);rx+=k*.2;y+=k*.03;x-=k*.03}
  if(e.swapT>0){const q=e.swapT/.34;y-=q*q*.26;rx-=q*.7}if(vm.toss>0){const q=Math.sin(vm.toss/.4*Math.PI);y-=q*.12;rz+=q*.4}
  vm.hold.position.set(x,y,z);vm.hold.rotation.set(rx,ry,rz);vm.l.visible=vm.toss<=0;
  vm.l.position.set(-.004,g.L[1],-g.L[0]);poseGun(vm.gun,{fire:e.fireT,rl:e.rl,empty:e.ammo[e.slot]===0},vm.l);
  vm.root.position.copy(cam.position);vm.root.quaternion.copy(cam.quaternion);vmCam.position.copy(cam.position);vmCam.quaternion.copy(cam.quaternion);vmCam.fov=lerp(56,g.side?44:42,a);vmCam.updateProjectionMatrix();
  vSun.position.copy(sun.position).multiplyScalar(.01).add(cam.position);vSun.target.position.copy(cam.position);vSun.target.updateMatrixWorld();
  sunChk-=dt;if(sunChk<=0){sunChk=.12;d1.copy(sun.position).normalize();vm.sunT=W.ray(cam.position,d1,40)<40?.06:1;W.lampAt(cam.position.x,cam.position.y,cam.position.z,lampBuf);vm.lt=[...lampBuf]}sunVis+=(vm.sunT-sunVis)*(1-Math.exp(-9*dt));vSun.intensity=sun.intensity*sunVis;vHemi.intensity=hemi.intensity*(.55+.45*sunVis);vLamp.color.setRGB(Math.min(1.1,vm.lt[0]*.8),Math.min(1.1,vm.lt[1]*.8),Math.min(1.1,vm.lt[2]*.8));
  if(vm.fl>0){vm.gun.muzzle.getWorldPosition(vFlash.position);vFlash.intensity=1.6}else vFlash.intensity=0}

/* ---------- egg animation ---------- */
function pose(e,dt,t){
  const m=e.model,r=m.root;if(!e.alive){return}e.squashV+=(-e.squash*190-e.squashV*13)*dt;e.squash+=e.squashV*dt;const sp=Math.hypot(e.vel.x,e.vel.z),k=clamp(sp/6,0,1);const hop=e.onGround?Math.abs(Math.sin(e.walk*1.15))*.1*k:0,sq=clamp(1+e.squash,.62,1.35)*(e.ck=lerp(e.ck||1,e.crouch?.7:1,1-Math.exp(-14*dt)));
  r.position.set(e.pos.x,e.pos.y+hop,e.pos.z);r.rotation.y=e.yaw;const s=Math.sin(e.yaw),c=Math.cos(e.yaw),fw=-(e.vel.x*s+e.vel.z*c),sd=e.vel.x*c-e.vel.z*s;m.body.rotation.x+=(-fw*.022-m.body.rotation.x)*(1-Math.exp(-9*dt));m.body.rotation.z+=(-sd*.02+Math.sin(e.walk*1.15)*.07*k-m.body.rotation.z)*(1-Math.exp(-12*dt));m.body.scale.set(1/Math.sqrt(sq),sq,1/Math.sqrt(sq));
  m.aim.rotation.x=e.pitch-m.body.rotation.x*.7;const kk=Math.exp(-e.fireT*13);m.hold.position.z=-.5+kk*.1;m.hold.rotation.x=kk*.14+(e.rl>=0?-.5:0);m.hold.rotation.z=e.rl>=0?.35:0;m.gl.position.set(-.004,e.g.L[1],-e.g.L[0]);poseGun(m.gun,{fire:e.fireT,rl:e.rl,empty:false},m.gl);
  const u=m.mat.userData.u;u.crack.value+=(clamp(1-e.hp/100,0,1)*.95-u.crack.value)*(1-Math.exp(-12*dt));u.hit.value=Math.max(0,(e.flash||0)/.14);u.shield.value=e.guard>0?1:e.gold>0?1.3:0;e.lt=(e.lt||0)-dt;if(e.lt<=0){e.lt=.18;W.lampAt(e.pos.x,e.pos.y+1.1,e.pos.z,lampBuf);u.lamp.value.setRGB(...lampBuf)}
  m.tick(dt);if(e.tag){const d=cam.position.distanceTo(e.pos),q=clamp(d*.075,.75,2.2);e.tag.scale.set(1.5*q,.33*q,1);e.tag.position.y=2.35+q*.16;e.tag.visible=d<45}}

/* ---------- hero egg on the menu ---------- */
let hero=null;const heroSpot={farm:[3.2,0,13.5,2.75],kitchen:[-2,0,7.4,2.5],gulch:[6.5,0,2.4,1.35],arctic:[-5.5,0,12,2.6],city:[8.6,0,2.2,1.2]};let heroYaw=0;
function placeHero(){if(!hero)newHero();const h=heroSpot[def.id];hero.root.position.set(h[0],Math.max(0,W.floor(h[0],h[2],1)),h[2]);W.lampAt(h[0],1.2,h[2],lampBuf);hero.mat.userData.u.lamp.value.setRGB(...lampBuf)}
function newHero(){if(hero)hero.dispose();hero=new EggModel({shell:S.shell,pattern:S.pattern,hat:S.hat,trim:S.trim,mood:.35});scene.add(hero.root);hero.setGun(tab==='guns'&&sideOpen?S.side:S.gun);if(W)placeHero();hero.root.visible=state==='menu'}
function menuCam(dt,t){const h=heroSpot[def.id],tall=innerHeight>innerWidth,a=h[3]+Math.sin(t*.16)*.09,gunView=tab==='guns',D=tall?(gunView?5:6):(gunView?2.7:3.3),bx=Math.sin(a),bz=Math.cos(a),y=hero.root.position.y;
  const px=h[0]+bx*D,pz=h[2]+bz*D;const rx=bz,rz=-bx,off=tall?0:-D*.36*Math.min(1,innerWidth/innerHeight/1.6);cam.position.lerp(t1.set(px,y+(tall?1.7:1.55),pz),menuCam.set?1-Math.exp(-6*dt):1);const lx=h[0]+rx*off,lz=h[2]+rz*off;t2.set(lx,y+(tall?-D*.1:1.0),lz);menuCam.at=menuCam.set?menuCam.at.lerp(t2,1-Math.exp(-6*dt)):t2.clone();menuCam.set=true;cam.lookAt(menuCam.at);if(cam.fov!==46){cam.fov=46;cam.updateProjectionMatrix()}
  hero.root.rotation.y=a+Math.PI+heroYaw+(gunView?-.95:-.42);hero.body.scale.set(1-Math.sin(t*2)*.008,1+Math.sin(t*2)*.012,1-Math.sin(t*2)*.008);hero.aim.rotation.x=.02+Math.sin(t*1.3)*.02;hero.tick(dt)}

/* ---------- HUD ---------- */
const hud={hurt:0,gun:'',c:{}};const put=(id,v)=>{if(hud.c[id]!==v){hud.c[id]=v;$(id).textContent=v}};
function nadeIcons(){$('#nades').innerHTML=Array.from({length:Math.max(2,me.nades)},(_,i)=>`<i class="${i<me.nades?'':'off'}"></i>`).join('')}
function hitMark(k,h){const e=$('#hit');e.className='';void e.offsetWidth;e.className='on'+(k?' k':h?' h':'')}
function dmgArc(by){const a=Math.atan2(by.pos.x-me.pos.x,by.pos.z-me.pos.z),el=document.createElement('i');el.style.transform=`rotate(${me.yaw-a+Math.PI}rad)`;$('#arcs').append(el);setTimeout(()=>el.remove(),900)}
const nums=[];function dmgNum(f,n,h){let q=nums.find(x=>x.f===f&&time-x.t<.35);if(q){q.n+=n;q.t=time;q.h=q.h||h;q.e.textContent=q.n}else{const e=document.createElement('b');$('#nums').append(e);q={f,n,h,t:time,e,p:V(f.pos.x,f.pos.y+1.9,f.pos.z),dx:rand(-22,22)};e.textContent=n;nums.push(q)}q.e.className=q.h?'h':''}
function feed(k,v,g,h){const f=$('#feed'),d=document.createElement('div'),nm=e=>`<span style="color:${e===me?'#ffc22e':e.team!=null?TEAM[e.team].c:'#fff6e3'}">${esc(e.name)}</span>`;d.className=(k===me||v===me)?'me':'';d.innerHTML=k&&k!==v?`${nm(k)}<em>${g===-1?'Grenade':g===-2?'Shove':GUNS[g].name}${h?' ✕ head':''}</em>${nm(v)}`:`${nm(v)}<em>${g===-2?'fell':'self-cracked'}</em>`;f.prepend(d);while(f.children.length>5)f.lastChild.remove();setTimeout(()=>d.remove(),5200)}
let toastT;function toast(a,b=''){const t=$('#toast');t.innerHTML=`<b>${esc(a)}</b>${b?`<span>${esc(b)}</span>`:''}`;t.classList.remove('on');void t.offsetWidth;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),1700)}
const rank=()=>F.slice().sort((a,b)=>mode==='gun'?b.rung-a.rung||a.deaths-b.deaths:b.kills-a.kills||a.deaths-b.deaths);
function board(){const r=rank();const row=(e,i)=>`<tr class="${e===me?'me':''}"><td>${i+1}</td><td>${e.team!=null?`<i style="background:${TEAM[e.team].c}"></i>`:''}${esc(e.name)}</td>${mode==='gun'?`<td>${Math.min(10,e.rung)}/10</td>`:''}<td>${e.kills}</td><td>${e.deaths}</td></tr>`;return`<table><thead><tr><th></th><th>Egg</th>${mode==='gun'?'<th>Gun</th>':''}<th>Cracks</th><th>Deaths</th></tr></thead><tbody>${r.map(row).join('')}</tbody></table>`}
const mctx=$('#map').getContext('2d');
function drawMini(){const c=$('#map'),n=c.width,h=n/2,z=n/46;mctx.clearRect(0,0,n,n);mctx.save();mctx.beginPath();mctx.arc(h,h,h-2,0,7);mctx.fillStyle='rgba(28,18,12,.62)';mctx.fill();mctx.clip();mctx.translate(h,h);mctx.rotate(me.yaw);mctx.scale(z,z);mctx.translate(-me.pos.x,-me.pos.z);mctx.drawImage(mini,-def.bx,-def.bz,def.bx*2,def.bz*2);
  for(const p of picks)if(p.t<=0){mctx.fillStyle=PK[p.k].c;mctx.beginPath();mctx.arc(p.x,p.z,p.k==='gold'?1.1:.7,0,7);mctx.fill()}
  for(const e of F)if(e!==me&&e.alive){const ally=!foe(me,e),a=ally?1:clamp(1.6-(time-e.shotT),0,1);if(a<=0)continue;mctx.globalAlpha=a;mctx.fillStyle=ally?TEAM[e.team].c:'#ff4a32';mctx.beginPath();mctx.arc(e.pos.x,e.pos.z,1.05,0,7);mctx.fill()}mctx.globalAlpha=1;mctx.restore();mctx.fillStyle='#ffc22e';mctx.strokeStyle='#1d120b';mctx.lineWidth=3;mctx.beginPath();mctx.moveTo(h,h-10);mctx.lineTo(h+7,h+7);mctx.lineTo(h,h+3);mctx.lineTo(h-7,h+7);mctx.closePath();mctx.stroke();mctx.fill()}
let hudT=0;
function tickHUD(dt){
  const e=me,g=e.g,hp=Math.ceil(e.hp);put('#hp',hp);$('#hpBar').style.setProperty('--v',hp/100);$('#vital').classList.toggle('low',hp<35);put('#an',e.ammo[e.slot]);put('#am',g.mag);$('#ammo').classList.toggle('low',e.ammo[e.slot]<=g.mag*.25);if(hud.gun!==g.name){hud.gun=g.name;$('#gname').textContent=g.name;$('#other').textContent=mode==='gun'?(e.rung<9?`Next: ${GUNS[LADDER[e.rung+1]].name}`:'Last gun!'):GUNS[e.guns[1-e.slot]].name}
  const rl=$('#rl');rl.style.opacity=e.rl>=0?1:0;rl.style.setProperty('--v',Math.max(0,e.rl));$('#gold').hidden=e.gold<=0;if(e.gold>0)$('#gold').style.setProperty('--v',e.gold/12);
  const a=smooth(e.adsT),sp=Math.hypot(e.vel.x,e.vel.z),s=lerp(g.spread,g.ads,a)*(e.crouch?.75:1)+sp/7*.014+(e.onGround?0:.022)+e.kp*.25,px=Math.tan(s)*innerHeight/2/Math.tan(cam.fov*Math.PI/360);const x=$('#cross');x.style.setProperty('--g',(3+px).toFixed(1)+'px');x.style.opacity=!e.alive||a>.6||e.run>.6?0:1;
  hud.hurt=Math.max(0,hud.hurt-dt*1.7);finish.comp.uniforms.hurt.value=clamp(hud.hurt*.7+(e.alive?clamp((38-hp)/60,0,.5):.35),0,1);$('#cracks').style.opacity=e.alive?clamp((66-hp)/60,0,.9):0;
  for(let i=nums.length-1;i>=0;i--){const q=nums[i],k=(time-q.t)/.9;if(k>1){q.e.remove();nums.splice(i,1);continue}t1.copy(q.p);t1.y+=k*.5;t1.project(cam);q.e.style.opacity=t1.z>1?0:1-k*k;q.e.style.transform=`translate(${(t1.x*.5+.5)*innerWidth+q.dx}px,${(-t1.y*.5+.5)*innerHeight-k*22}px) translate(-50%,-50%)`}
  drawMini();hudT-=dt;if(hudT>0)return;hudT=.2;const s2=Math.max(0,Math.ceil(left));put('#clock',`${s2/60|0}:${String(s2%60).padStart(2,'0')}`);const r=rank(),i=r.indexOf(e);
  if(mode==='team'){$('#score').innerHTML=`<span style="color:${TEAM[0].c}">Fried ${teamScore[0]}</span><small>first to ${S.target*2}</small><span style="color:${TEAM[1].c}">${teamScore[1]} Boiled</span>`}
  else if(mode==='gun')$('#score').innerHTML=`<span>Gun ${Math.min(10,e.rung+1)} of 10</span><small>${i?`${esc(r[0].name)} is on ${Math.min(10,r[0].rung+1)}`:'you lead'}</small>`;
  else $('#score').innerHTML=`<span>${e.kills}</span><small>${i?`${i+1}${['th','st','nd','rd'][i+1<4?i+1:0]} place, ${esc(r[0].name)} leads with ${r[0].kills}`:'you lead'}, first to ${S.target}</small>`;
  if(!$('#board').hidden)$('#board').innerHTML=board();
}
{const r=rng(42);let p='';for(const[x0,y0]of[[0,18],[100,30],[26,0],[78,100],[0,80],[100,84],[64,0],[36,100]]){let x=x0,y=y0;const tx=50+(r()-.5)*40,ty=50+(r()-.5)*40,q=[[x,y]];for(let i=0;i<7;i++){x+=(tx-x)*.18+(r()-.5)*8;y+=(ty-y)*.18+(r()-.5)*8;q.push([x,y]);if(r()<.45){let a=x,b=y;const w=[[a,b]];for(let j=0;j<3;j++){a+=(r()-.5)*10;b+=(r()-.5)*10;w.push([a,b])}p+=`<polyline points="${w.map(v=>v.map(n=>n.toFixed(1))).join(' ')}"/>`}}p+=`<polyline points="${q.map(v=>v.map(n=>n.toFixed(1))).join(' ')}"/>`}$('#cracks').innerHTML=`<g class="d">${p}</g><g class="l">${p}</g>`}

/* ---------- match flow ---------- */
function clearMatch(){for(const e of F)e.dispose();F=[];me=null;for(const n of nadesL)n.m.removeFromParent();nadesL.length=0;for(const q of nums)q.e.remove();nums.length=0;$('#feed').innerHTML='';for(const m of[holes,splats,scorch])m.clear()}
async function start(){
  audioOn();setVol(S.vol);save();if(document.activeElement)document.activeElement.blur();await loadMap(S.map);clearMatch();mode=S.mode;teamScore=[0,0];over=0;time=0;left=mode==='gun'?600:480;count=TOUCH?1.5:2.2;
  me=new Fighter(S.name||'Sunny',{shell:S.shell,pattern:S.pattern,hat:S.hat,trim:S.trim},false,mode==='team'?0:null);F.push(me);const nm=NAMES.slice().sort(()=>Math.random()-.5);const n=mode==='team'?S.bots|1:S.bots;
  for(let i=0;i<n;i++){const t=mode==='team'?(i%2?0:1):null,L=randomLook();if(t!=null)L.trim=TEAM[t].c;F.push(new Fighter(nm[i],L,true,t))}
  for(const e of F)if(e!==me)spawn(e);spawn(me);for(const p of picks){p.t=0;p.m.visible=true}hero.root.visible=false;state='play';menuCam.set=false;
  $('#menu').hidden=$('#over').hidden=$('#dead').hidden=$('#pause').hidden=true;$('#hud').hidden=false;$('#touch').hidden=!TOUCH;document.body.classList.add('ingame');ambience(def.amb);lock();if(TOUCH&&document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});toast(MODES[mode][0],mode==='team'?`First to ${S.target*2}`:mode==='gun'?'Crack an egg to get the next gun':`First to ${S.target} cracks`)}
function finishMatch(){state='over';if(document.pointerLockElement)document.exitPointerLock();const r=rank();const win=mode==='team'?teamScore[0]>teamScore[1]:r[0]===me;sfx.end(win);$('#hud').hidden=$('#touch').hidden=$('#dead').hidden=true;$('#winT').textContent=mode==='team'?(teamScore[0]===teamScore[1]?'Dead heat':win?'Fried wins':'Boiled wins'):win?'You win':`${r[0].name} wins`;$('#winS').textContent=mode==='team'?`${teamScore[0]} to ${teamScore[1]}`:win?'Shell intact, more or less.':`You came ${r.indexOf(me)+1} of ${r.length}.`;$('#winB').innerHTML=board();$('#over').hidden=false;document.body.classList.remove('ingame')}
function toMenu(){clearMatch();state='menu';$('#over').hidden=$('#pause').hidden=$('#hud').hidden=$('#touch').hidden=$('#dead').hidden=true;$('#menu').hidden=false;document.body.classList.remove('ingame');finish.comp.uniforms.hurt.value=0;if(document.pointerLockElement)document.exitPointerLock();newHero();ambience(null);drawAll()}
function respawnMe(){if(state!=='play'||me.alive||deadT<1.1)return;$('#dead').hidden=true;spawn(me);if(!TOUCH&&!locked)lock()}
function pause(){if(state!=='play')return;state='pause';mouse.l=mouse.r=false;for(const k in keys)keys[k]=false;$('#pause').hidden=false;drawSettings('#pauseSet')}
function resume(){if(state!=='pause')return;audioOn();$('#pause').hidden=true;state='play';if(!TOUCH)lock()}

/* ---------- input ---------- */
let locked=false,noLock=false,lockAt=0,unlockAt=-9999;
function lock(){if(TOUCH)return;if(!canvas.requestPointerLock){noLock=true;return}try{const p=canvas.requestPointerLock();if(p&&p.catch)p.catch(failLock)}catch(e){failLock()}}
function failLock(){if(performance.now()-unlockAt<1600){if(state==='play'){pause();$('#pauseHint').textContent='The browser needs a second before it can grab the mouse again. Press Resume once more.'}return}noLock=true;if(state==='play')toast('Mouse lock is blocked here','Hold and drag to look')}
document.addEventListener('pointerlockchange',()=>{locked=document.pointerLockElement===canvas;if(locked){lockAt=performance.now();noLock=false}else{unlockAt=performance.now();if(state==='play'&&!TOUCH)pause()}});
const typing=e=>e.target&&/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)&&e.target.type!=='range';
addEventListener('keydown',e=>{if(typing(e))return;const r=e.repeat;if(state==='play'){if(/^(Space|Tab|Arrow|Key[QGRCF]|Digit)/.test(e.code)||e.ctrlKey&&e.code!=='KeyR')e.preventDefault();keys[e.code]=true;if(r)return;
  if(!me.alive){const n=/^Digit(\d)$/.exec(e.code);if(n&&+n[1]>=1&&+n[1]<=8){S.gun=+n[1]-1;save();drawLoad();sfx.ui()}else if(e.code==='Space'||e.code==='Enter')respawnMe();return}
  if(e.code==='KeyR')reload(me);else if(e.code==='KeyQ')swap(me);else if(e.code==='Digit1')swap(me,0);else if(e.code==='Digit2')swap(me,1);else if(e.code==='KeyG'||e.code==='KeyF')toss(me);else if(e.code==='Tab')$('#board').hidden=false,hudT=0;else if((e.code==='Escape'||e.code==='KeyP')&&!locked)pause()}
  else if(state==='pause'&&e.code==='Escape'&&!r&&performance.now()-unlockAt>400)resume()});
addEventListener('keyup',e=>{keys[e.code]=false;if(e.code==='Tab')$('#board').hidden=true});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;mouse.l=mouse.r=false;if(state==='play'&&noLock)pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
canvas.addEventListener('mousedown',e=>{if(TOUCH||state!=='play')return;audioOn();if(!me.alive){respawnMe();return}if(!locked&&!noLock){lock();return}if(e.button===0){mouse.l=true;me.ready=true}if(e.button===2)mouse.r=true});
addEventListener('mouseup',e=>{if(e.button===0)mouse.l=false;if(e.button===2)mouse.r=false});addEventListener('contextmenu',e=>{if(state!=='menu')e.preventDefault()});
function look(dx,dy,k){if(!me||!me.alive)return;const z=Math.tan(cam.fov*Math.PI/360)/Math.tan(S.fov*Math.PI/360),q=k*S.sens*z*lerp(1,S.ads,me.adsT);me.yaw-=dx*q;me.pitch=clamp(me.pitch-dy*q,-1.5,1.5);vm.sx+=dx;vm.sy+=dy}
addEventListener('mousemove',e=>{if(TOUCH||state!=='play'||!(locked||noLock&&(e.buttons||true)))return;if(Math.abs(e.movementX)>240||Math.abs(e.movementY)>240||performance.now()-lockAt<70)return;look(e.movementX,e.movementY,.0021)});
addEventListener('wheel',e=>{if(state==='play'&&me.alive&&Math.abs(e.deltaY)>4&&me.swapT<=0)swap(me)},{passive:true});
/* touch: left thumb moves, right thumb looks, buttons do the rest */
if(TOUCH){const T=$('#touch'),st=$('#stick'),kn=$('#stick i'),ids={};
  const setStick=(x,y)=>{const R0=52,l=Math.hypot(x,y),k=l>R0?R0/l:1;kn.style.transform=`translate(${x*k}px,${y*k}px)`;touch.mx=x*k/R0;touch.my=y*k/R0};
  T.addEventListener('touchstart',e=>{e.preventDefault();audioOn();for(const t of e.changedTouches){const b=t.target.closest('button');if(b){const a=b.dataset.a;b.classList.add('on');ids[t.identifier]={a,x:t.clientX,y:t.clientY,b,look:a==='fire'||a==='ads'};if(a==='fire'){touch.fire=true;me.ready=true}else if(a==='ads'){touch.ads=!touch.ads;b.classList.toggle('hold',touch.ads)}else if(a==='jump')touch.jump=true;else if(a==='duck')touch.duck=true;else if(a==='rl')reload(me);else if(a==='nade')toss(me);else if(a==='swap')swap(me);else if(a==='pause')pause();continue}
    if(t.clientX<innerWidth*.42){ids[t.identifier]={a:'move',x:t.clientX,y:t.clientY};st.style.left=t.clientX+'px';st.style.top=t.clientY+'px';st.classList.add('on')}else ids[t.identifier]={a:'look',x:t.clientX,y:t.clientY,look:true}}},{passive:false});
  T.addEventListener('touchmove',e=>{e.preventDefault();for(const t of e.changedTouches){const d=ids[t.identifier];if(!d)continue;const dx=t.clientX-d.x,dy=t.clientY-d.y;if(d.a==='move')setStick(dx,dy);else if(d.look){look(dx,dy,.0052);d.x=t.clientX;d.y=t.clientY}}},{passive:false});
  const end=e=>{for(const t of e.changedTouches){const d=ids[t.identifier];if(!d)continue;delete ids[t.identifier];if(d.b)d.b.classList.remove('on');if(d.a==='move'){setStick(0,0);st.classList.remove('on')}else if(d.a==='fire')touch.fire=false;else if(d.a==='jump')touch.jump=false;else if(d.a==='duck')touch.duck=false}};T.addEventListener('touchend',end);T.addEventListener('touchcancel',end)}
function assist(dt){ // gentle slow-down and pull for thumbs only
  if(!TOUCH||!me.alive)return;me.eye(o1);let best=null,ba=.12;for(const f of F){if(!f.alive||!foe(me,f))continue;const dx=f.pos.x-me.pos.x,dz=f.pos.z-me.pos.z,d=Math.hypot(dx,dz);if(d>38)continue;const y=angDiff(me.yaw,Math.atan2(-dx,-dz)),p=Math.atan2(f.pos.y+.95-o1.y,d)-me.pitch,a=Math.hypot(y,p);if(a<ba&&sees(me,f)){ba=a;best=[y,p]}}if(best){const k=1-Math.exp(-(touch.fire||touch.ads?5.5:2)*dt);me.yaw+=best[0]*k;me.pitch+=best[1]*k}}

/* ---------- menu ---------- */
let tab='play',sideOpen=false;
const bars=g=>['Damage','Fire rate','Range','Mobility'].map((l,i)=>`<span>${l}<i style="--v:${g.stats[i]*10}%"></i></span>`).join('');
function drawPlay(){$('#maps').innerHTML=MAPS.map(m=>`<button data-map="${m.id}" aria-pressed="${m.id===S.map}"><img src="thumbs/${m.id}.jpg" alt="" onerror="this.remove()"><b>${m.name}</b><small>${m.tag}</small></button>`).join('');$('#modes').innerHTML=Object.entries(MODES).map(([k,v])=>`<button data-mode="${k}" aria-pressed="${k===S.mode}"><b>${v[0]}</b><small>${v[1]}</small></button>`).join('');$('#diff').innerHTML=DIFF.map((d,i)=>`<button data-diff="${i}" aria-pressed="${i===S.diff}">${d.n}</button>`).join('');$('#bots').value=S.bots;$('#botsO').textContent=S.bots;$('#target').innerHTML=[10,20,30].map(n=>`<button data-target="${n}" aria-pressed="${n===S.target}">${n}</button>`).join('');$('#targetW').hidden=S.mode==='gun'}
function drawGuns(){const row=i=>{const g=GUNS[i],on=g.side?S.side===i:S.gun===i;return`<button data-gun="${i}" aria-pressed="${on}"><b>${g.name}</b><small>${g.cls}</small></button>`};$('#prim').innerHTML=GUNS.map((g,i)=>g.side?'':row(i)).join('');$('#sides').innerHTML=SIDE.map(row).join('');const g=GUNS[sideOpen?S.side:S.gun];$('#gunInfo').innerHTML=`<h3>${g.name}</h3><p>${g.desc}</p><div class="bars">${bars(g)}</div><p class="facts">${g.pellets>1?`${g.pellets} × ${g.dmg}`:g.dmg} damage, ${g.mag} rounds, ${g.kind==='pump'?'loads one shell at a time':g.reload+' s reload'}</p>`}
function drawEgg(){$('#name').value=S.name;const sw=(l,k)=>l.map(([n,c])=>`<button data-${k}="${c}" aria-pressed="${S[k]===c}" aria-label="${n}" style="--c:${c}"></button>`).join('');$('#shells').innerHTML=sw(SHELLS,'shell');$('#trims').innerHTML=sw(TRIM.map((c,i)=>['Accent '+(i+1),c]),'trim');$('#pats').innerHTML=PATTERNS.map(p=>`<button data-pattern="${p}" aria-pressed="${S.pattern===p}">${p}</button>`).join('');$('#hats').innerHTML=HATS.map(p=>`<button data-hat="${p}" aria-pressed="${S.hat===p}">${p}</button>`).join('')}
const SET=[['sens','Look speed',.2,3,.05,v=>v.toFixed(2)],['ads','Look speed when aiming',.2,1.5,.05,v=>v.toFixed(2)],['fov','Field of view',65,110,1,v=>v+'°'],['vol','Volume',0,1,.05,v=>Math.round(v*100)+'%']];
function drawSettings(id){const p=id.slice(1);$(id).innerHTML=SET.map(([k,l,a,b,s,f])=>`<label for="${p}-${k}">${l}<output>${f(S[k])}</output><input id="${p}-${k}" type="range" min="${a}" max="${b}" step="${s}" value="${S[k]}" data-set="${k}"></label>`).join('')+`<div class="lab">Graphics<div class="seg">${['auto','low','medium','high'].map(q=>`<button data-quality="${q}" aria-pressed="${S.quality===q}">${q[0].toUpperCase()+q.slice(1)}</button>`).join('')}</div></div>`}
function drawLoad(){$('#deadGuns').innerHTML=mode==='gun'?'':GUNS.slice(0,8).map((g,i)=>`<button data-dgun="${i}" aria-pressed="${S.gun===i}"><kbd>${i+1}</kbd>${g.name}</button>`).join('')}
function drawAll(){drawPlay();drawGuns();drawEgg();drawSettings('#set');$$('[data-tab]').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===tab));$$('.pane').forEach(p=>p.hidden=p.id!=='p-'+tab)}
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;audioOn();if(!b.closest('#touch'))sfx.ui();
  if(d.tab){tab=d.tab;sideOpen=false;hero.setGun(S.gun);drawAll();$('.panes').scrollTop=0}else if(d.map){if(S.map===d.map)return;S.map=d.map;save();drawPlay();await loadMap(d.map)}else if(d.mode){S.mode=d.mode;save();drawPlay()}else if(d.diff){S.diff=+d.diff;save();drawPlay()}else if(d.target){S.target=+d.target;save();drawPlay()}
  else if(d.gun){const i=+d.gun;sideOpen=GUNS[i].side||false;if(sideOpen)S.side=i;else S.gun=i;save();hero.setGun(i);drawGuns()}else if(d.dgun){S.gun=+d.dgun;save();drawLoad()}
  else if(d.shell||d.trim||d.pattern||d.hat){for(const k of['shell','trim','pattern','hat'])if(d[k])S[k]=d[k];save();newHero();drawEgg()}else if(d.quality){S.quality=d.quality;save();setQuality();drawSettings('#set');if(!$('#pause').hidden)drawSettings('#pauseSet')}
  else if(b.id==='go'||b.id==='again')start();else if(b.id==='resume')resume();else if(b.id==='quit'||b.id==='home')toMenu();else if(b.id==='hatch')respawnMe()});
document.addEventListener('input',e=>{const k=e.target.dataset.set;if(k){S[k]=+e.target.value;const f=SET.find(s=>s[0]===k)[5];e.target.parentNode.querySelector('output').textContent=f(S[k]);if(k==='vol')setVol(S.vol);save()}else if(e.target.id==='bots'){S.bots=+e.target.value;$('#botsO').textContent=S.bots;save()}else if(e.target.id==='name'){S.name=e.target.value.trim().slice(0,14)||'Sunny';save()}});
{let dx=null;canvas.addEventListener('pointerdown',e=>{if(state==='menu')dx=e.clientX});addEventListener('pointermove',e=>{if(dx!=null&&state==='menu'){heroYaw+=(e.clientX-dx)*.01;dx=e.clientX}});addEventListener('pointerup',()=>dx=null)}

/* ---------- loop ---------- */
function step(dt){
  time+=dt;if(count>0){count-=dt}
  if(state==='play'){left-=dt;if(left<=0&&!over)over=.01;if(over>0){over-=dt;if(over<=0){finishMatch();return}}}
  if(!me.alive){deadT+=dt;$('#hatch').disabled=deadT<1.1}
  assist(dt);for(const e of F){clock(e,dt);if(!e.alive){if(e.bot&&(e.respawn-=dt)<=0)spawn(e);continue}if(e===me)play(e,dt);else brain(e,dt)}
  tickNades(dt)}
function camera(dt){const e=me;if(e.alive){e.eyeH=lerp(e.eyeH||1.4,e.crouch?.95:1.4,1-Math.exp(-14*dt));const sp=clamp(Math.hypot(e.vel.x,e.vel.z)/6.5,0,1.3)*(e.onGround&&e.slide<=0?1:0)*(1-e.adsT*.85);cam.position.set(e.pos.x,e.pos.y+e.eyeH+e.lag+Math.abs(Math.sin(e.walk))*.035*sp-vm.drop*.12,e.pos.z);cam.rotation.set(e.pitch+e.kp,e.yaw+e.ky,Math.cos(e.walk)*.003*sp+(e.slide>0?.04:0));const z=lerp(1,e.g.zoom,smooth(e.adsT)),f=2*Math.atan(Math.tan(S.fov*Math.PI/360)/z)*180/Math.PI+(e.run||0)*4;const h=innerHeight>innerWidth?1.12:1;if(Math.abs(cam.fov-f*h)>.02){cam.fov=f*h;cam.updateProjectionMatrix()}}
  else{const k=killer&&killer.alive?killer:null;t2.copy(k?k.pos:me.pos);t2.y+=1;t1.copy(me.pos).sub(t2);t1.y=0;if(t1.lengthSq()<.5)t1.set(Math.sin(me.yaw),0,Math.cos(me.yaw));t1.normalize().multiplyScalar(k?2.6:3.6).add(me.pos);t1.y=Math.max(-3,me.pos.y)+2.5;o1.set(me.pos.x,Math.max(-3,me.pos.y)+1.2,me.pos.z);d1.copy(t1).sub(o1);{const L=d1.length();d1.divideScalar(L);const h=W.ray(o1,d1,L+.3);if(h<L+.3)t1.copy(o1).addScaledVector(d1,Math.max(.1,h-.35))}cam.position.lerp(t1,1-Math.exp(-2.6*dt));const q=cam.quaternion.clone();cam.up.set(0,1,0);cam.lookAt(t2);const to=cam.quaternion.clone();cam.quaternion.copy(q).slerp(to,1-Math.exp(-5*dt));if(cam.fov!==S.fov){cam.fov=S.fov;cam.updateProjectionMatrix()}}
  if(shake>.001){shake*=Math.exp(-7*dt);cam.position.x+=rand(-1,1)*shake*.35;cam.position.y+=rand(-1,1)*shake*.35;cam.rotation.z+=rand(-1,1)*shake*.06}}
const sv=V();let frameN=0;
function draw(){
  const tier=Q.tier;if(frameN%(tier===2?2:3)===0)R.shadowMap.needsUpdate=true;frameN++;
  if(Q.post){R.setRenderTarget(finish.main);R.clear();R.render(scene,cam);if(vm.root.visible&&state!=='menu'){R.clearDepth();R.render(vmScene,vmCam)}
    const u=finish.comp.uniforms;u.time.value=time%10;let r=0;if(def.rays){sv.copy(sun.position).multiplyScalar(3).add(cam.position).project(cam);cam.getWorldDirection(t1);const f=t1.dot(t2.copy(sun.position).normalize());if(f>.1){r=def.rays*smooth((f-.1)/.6);u.sun.value.set(sv.x*.5+.5,sv.y*.5+.5)}}u.rays.value=r;finish.run()}
  else{R.setRenderTarget(null);R.clear();R.render(scene,cam);if(vm.root.visible&&state!=='menu'){R.clearDepth();R.render(vmScene,vmCam)}}}
let clockT=0;
function tick(dt){
  clockT+=dt;shared.uTime.value=clockT;
  if(state==='play'){const n=Math.ceil(dt/.0168);for(let i=0;i<n&&state==='play';i++)step(dt/n)}
  if(W){for(const f of W.updaters)f(clockT,dt);const live=state!=='pause';if(live){puffs.tick(dt);for(const b of[shards,yolk,brass,chips])b.tick(dt);tracers.tick(dt)}
    flash.intensity*=Math.exp(-38*dt);boomL.intensity*=Math.exp(-9*dt);
    if(state==='menu'){menuCam(dt,clockT);vm.root.visible=false}else if(me){if(state!=='over')camera(state==='pause'?0:dt);for(const e of F)if(e.bot)pose(e,state==='pause'?0:dt,clockT);if(state!=='over')tickVM(state==='pause'?0:dt,clockT);else vm.root.visible=false;if(state==='play')tickHUD(dt)}
    tickPicks(state==='play'?dt:0,clockT);dust.tick(clockT,cam.position);cam.updateMatrixWorld();const e=audio.ear;e.x=cam.position.x;e.y=cam.position.y;e.z=cam.position.z;e.rx=cam.matrixWorld.elements[0];e.rz=cam.matrixWorld.elements[2]}}
let last=0,acc=0,fr=0;
function loop(now){requestAnimationFrame(loop);const raw=(now-last)/1000;last=now;if(!W||document.hidden)return;tick(clamp(raw,.001,.05));draw();
  if(raw<.3){acc+=raw;if(++fr>=80){const ms=acc/fr*1000;acc=fr=0;if(S.quality==='auto'&&state==='play'){if(ms>23&&scaleDyn>.56){scaleDyn*=.84;resize()}else if(ms>30&&Q.tier>0){Q=[{tier:0,dpr:1,post:false,sh:1024},{tier:1,dpr:1.2,post:true,sh:2048}][Q.tier-1];if(!Q.post)R.toneMapping=THREE.ACESFilmicToneMapping;scaleDyn=.8;if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}sun.shadow.mapSize.set(Q.sh,Q.sh);resize()}}}}}
document.body.classList.toggle('touch',TOUCH);setQuality();drawAll();
const ready=document.fonts?Promise.race([Promise.all(['400 40px "Bowlby One"','700 30px Rubik','400 40px Rye'].map(f=>document.fonts.load(f).catch(()=>0))),new Promise(r=>setTimeout(r,2500))]):Promise.resolve();
ready.then(()=>loadMap(S.map)).then(()=>{$('#boot').remove();if(!window.__hold){requestAnimationFrame(t=>{last=t;loop(t)})}window.__ready=true}).catch(e=>{console.error(e);const b=$('#boot');if(b)b.innerHTML='<p class="fail">Something stopped the game from loading. Reload the page to try again.</p>'});
// hooks used by automated play-tests
window.__cs={THREE,S,MAPS,GUNS,F:()=>F,me:()=>me,W:()=>W,cam,R,scene,vm,tick,draw,step,start,loadMap,toMenu,setQuality,state:()=>state,keys,mouse,spawn,die,explode,picks:()=>picks,swap,setTab:t=>{tab=t;drawAll()},setGun(i){me.guns=[i,8];me.slot=0;me.ammo=[GUNS[i].mag,15];me.rl=-1;setVM()}};
