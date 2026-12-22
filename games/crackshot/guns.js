// guns.js — every weapon: its stats, its modelled parts, and how those parts move when you fire, cycle and reload.
import * as THREE from 'three';
import {softBox,clamp,lerp,smooth} from './kit.js';
import {tex} from './look.js';

// dmg per pellet · rate = seconds between shots · spread in radians · head = head-shot multiplier · fall = [full damage until, minimum damage at]
export const GUNS=[
 {name:'Whisk AR',kind:'mag',cls:'Assault rifle',desc:'Steady and accurate. Good at any range.',dmg:21,pellets:1,rate:.098,mag:30,reload:1.9,spread:.02,ads:.0035,auto:true,range:160,zoom:1.5,rec:.0125,recX:.005,head:1.6,speed:1,fall:[30,80],pref:18,stats:[6,7,7,6],sy:.128,sz:-.2,L:[.33,-.035],sound:'ar'},
 {name:'Sunny SMG',kind:'mag',cls:'Submachine gun',desc:'Sprays fast, moves fast. Win it up close.',dmg:15,pellets:1,rate:.066,mag:36,reload:1.5,spread:.032,ads:.014,auto:true,range:100,zoom:1.25,rec:.0085,recX:.006,head:1.45,speed:1.1,fall:[13,38],pref:10,stats:[4,10,4,9],sy:.112,sz:-.2,L:[.21,-.075],sound:'smg'},
 {name:'Skillet 12',kind:'pump',cls:'Pump shotgun',desc:'One clean blast up close ends the argument.',dmg:12.5,pellets:10,rate:.86,mag:6,reload:.52,spread:.07,ads:.05,auto:false,range:50,zoom:1.2,rec:.055,recX:.012,head:1.25,speed:1.04,fall:[8,26],pref:6,stats:[10,2,2,7],sy:.098,sz:-.22,L:[.36,-.03],sound:'sg'},
 {name:'Poacher .50',kind:'bolt',cls:'Bolt sniper',desc:'A head shot cracks anyone in one hit.',dmg:88,pellets:1,rate:1.25,mag:5,reload:2.6,spread:.075,ads:0,auto:false,range:300,zoom:4.6,scope:true,rec:.075,recX:.01,head:2,speed:.93,fall:[300,400],pref:34,stats:[10,1,10,4],sy:.135,sz:-.2,L:[.3,-.05],sound:'sr'},
 {name:'Benedict DMR',kind:'mag',cls:'Marksman rifle',desc:'Three aimed taps. Rewards a steady hand.',dmg:38,pellets:1,rate:.21,mag:14,reload:2,spread:.035,ads:.0008,auto:false,range:240,zoom:2.7,scope:true,rec:.024,recX:.006,head:1.75,speed:.98,fall:[80,160],pref:26,stats:[8,4,9,5],sy:.148,sz:-.17,L:[.36,-.035],sound:'dmr'},
 {name:'Boiler LMG',kind:'mag',cls:'Machine gun',desc:'Eighty rounds of pressure. Slow to carry.',dmg:20,pellets:1,rate:.086,mag:80,reload:3.6,spread:.034,ads:.009,auto:true,range:160,zoom:1.4,rec:.0105,recX:.008,head:1.45,speed:.86,fall:[35,90],pref:18,stats:[6,8,7,2],sy:.14,sz:-.2,L:[.36,-.07],sound:'lmg'},
 {name:'Scrambler',kind:'mag',cls:'Burst rifle',desc:'Three-round bursts from a stubby frame.',dmg:23,pellets:1,rate:.36,burst:3,gap:.058,mag:27,reload:1.8,spread:.018,ads:.003,auto:false,range:160,zoom:1.6,rec:.011,recX:.003,head:1.6,speed:1.02,fall:[30,85],pref:19,stats:[7,6,7,7],sy:.135,sz:-.17,L:[.25,-.06],sound:'ar'},
 {name:'Omelauncher',kind:'drum',cls:'Launcher',desc:'Lobs eggs that explode. Mind your own shell.',dmg:95,pellets:1,rate:.75,mag:4,reload:2.7,spread:.015,ads:.004,auto:false,range:90,zoom:1.2,rec:.045,recX:.01,head:1,speed:.93,proj:34,blast:4.6,fall:[99,100],pref:15,stats:[10,3,5,4],sy:.13,sz:-.2,L:[.33,-.07],sound:'gl'},
 {name:'Toaster P9',kind:'mag',cls:'Sidearm',desc:'Light, quick, always there.',dmg:25,pellets:1,rate:.14,mag:15,reload:1.25,spread:.018,ads:.006,auto:false,range:120,zoom:1.3,rec:.02,recX:.006,head:1.5,speed:1.09,fall:[18,50],pref:12,stats:[5,6,5,9],sy:.058,sz:-.34,L:[-.02,-.075],sound:'p9',side:true},
 {name:'Hard Six',kind:'cyl',cls:'Revolver',desc:'Six heavy rounds. Two will do.',dmg:56,pellets:1,rate:.4,mag:6,reload:2,spread:.03,ads:.003,auto:false,range:150,zoom:1.45,rec:.05,recX:.01,head:1.8,speed:1.06,fall:[28,70],pref:16,stats:[8,3,7,8],sy:.074,sz:-.34,L:[-.02,-.075],sound:'rev',side:true}
];
export const SIDE=[8,9];

let MATS=null;
function mats(){
  if(MATS)return MATS;const[a,n,r]=tex('metal'),[pa,pn,pr]=tex('plain'),[wa,wn,wr]=tex('wood');
  return MATS={
    m:new THREE.MeshStandardMaterial({vertexColors:true,normalMap:n,normalScale:new THREE.Vector2(.5,.5),roughnessMap:r,roughness:1.15,metalness:.78}),
    p:new THREE.MeshStandardMaterial({vertexColors:true,map:pa,normalMap:pn,roughnessMap:pr,roughness:1.05,metalness:0}),
    c:new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.32,metalness:.1,clearcoat:.8,clearcoatRoughness:.15}),
    w:new THREE.MeshPhysicalMaterial({vertexColors:true,map:wa,normalMap:wn,roughnessMap:wr,roughness:.7,clearcoat:.35,clearcoatRoughness:.3}),
    s:new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.62,clearcoat:.25,clearcoatRoughness:.5}),
    g:new THREE.MeshBasicMaterial({vertexColors:true,fog:false}),
    l:new THREE.MeshPhysicalMaterial({vertexColors:true,transparent:true,opacity:.16,roughness:.03,metalness:0,depthWrite:false})
  };
}
const BLK=0x5b626e,GUN=0x868f9c,STL=0xc9d1da,DRK=0x2b2e35,BRS=0xe8ab45,POL=0x4a4f5a;
const v2=p=>new THREE.Vector2(p[0],p[1]);
const _c=new THREE.Color();
class Maker{
  constructor(){this.root=new THREE.Group();this.parts={};this.b={};this.cur='body'}
  on(n,f=0,u=0){this.cur=n;if(!this.parts[n]){const g=new THREE.Group();g.position.set(0,u,-f);g.userData={f,u};this.parts[n]=g;this.root.add(g)}return this}
  put(g,mat,color,uv){const k=this.cur+'|'+mat;(this.b[k]||(this.b[k]=[])).push([g,color,uv]);return this}
  // side profile [[forward,up]…] with thickness w
  ex(pts,w,mat,color,o={}){const s=new THREE.Shape(pts.map(v2));if(o.hole)for(const h of o.hole)s.holes.push(new THREE.Path(h.map(v2)));const b=Math.min(o.b??.006,w*.4);const g=new THREE.ExtrudeGeometry(s,{depth:Math.max(.0005,w-2*b),bevelEnabled:true,bevelSize:b*.8,bevelThickness:b,bevelSegments:o.seg||2,curveSegments:6});g.translate(0,0,-w/2+b);g.rotateY(Math.PI/2);g.translate(o.x||0,0,0);return this.put(g,mat,color)}
  tube(f0,f1,u,r,mat,color,o={}){const g=new THREE.CylinderGeometry(o.r2??r,r,Math.abs(f1-f0),o.seg||18,1,!!o.open);g.rotateX(-Math.PI/2);g.translate(o.x||0,u,-(f0+f1)/2);return this.put(g,mat,color)}
  bx(f,u,l,h,w,mat,color,o={}){const g=softBox(w,h,l,o.b??.004,9);if(o.rx)g.rotateX(o.rx);g.translate(o.x||0,u,-f);return this.put(g,mat,color)}
  ring(f,u,r,t,mat,color,o={}){const g=new THREE.TorusGeometry(r,t,8,o.seg||22,o.arc||Math.PI*2);if(o.rz)g.rotateZ(o.rz);if(o.side)g.rotateY(Math.PI/2);if(o.flat)g.rotateX(Math.PI/2);g.translate(o.x||0,u,-f);return this.put(g,mat,color)}
  ball(f,u,r,mat,color,o={}){const g=new THREE.SphereGeometry(r,o.seg||14,10);g.scale(o.sx||1,o.sy||1,o.sz||1);g.translate(o.x||0,u,-f);return this.put(g,mat,color)}
  bolt(f,u,r,x){const g=new THREE.CylinderGeometry(r,r,.004,10);g.rotateZ(Math.PI/2);g.translate(x,u,-f);return this.put(g,'m',STL)}
  rail(f0,f1,u,w=.03){const n=Math.round((f1-f0)/.016);this.bx((f0+f1)/2,u-.003,f1-f0,.008,w*.7,'m',BLK);for(let i=0;i<n;i++)this.bx(f0+(i+.5)*(f1-f0)/n,u+.004,.009,.008,w,'m',BLK,{b:.0015});return this}
  grip(f,u,mat,color,o={}){const l=o.lean??.045,h=o.h||.125;this.ex([[f-.034,u],[f+.03,u],[f+.022,u-.035],[f+.026-l*.35,u-h*.5],[f+.022-l,u-h],[f-.03-l,u-h-.004],[f-.042-l*.5,u-h*.45],[f-.04,u-.03]],.04,mat,color,{b:.012,seg:3});for(let i=0;i<4;i++)this.bx(f-.004-l*(.3+i*.17),u-h*(.35+i*.14),.036,.005,.043,'p',DRK,{b:.001});return this}
  guard(f,u){this.ring(f,u,.032,.0045,'m',BLK,{side:true});return this.ex([[f-.004,u+.032],[f+.006,u+.032],[f+.008,u-.004],[f+.001,u-.014],[f-.002,u-.002]],.009,'m',STL,{b:.002})}
  dot(f,u){ // red-dot sight; glowing point sits on the aiming line u
    this.bx(f,u-.032,.062,.014,.036,'m',BLK);this.bx(f+.012,u-.022,.03,.01,.032,'m',BLK);
    this.ex([[f-.006,u-.03],[f+.026,u-.03],[f+.02,u+.026],[f-.002,u+.026]],.004,'m',BLK,{x:.021,b:.0015});this.ex([[f-.006,u-.03],[f+.026,u-.03],[f+.02,u+.026],[f-.002,u+.026]],.004,'m',BLK,{x:-.021,b:.0015});this.bx(f+.009,u+.026,.022,.005,.046,'m',BLK,{b:.002});
    const g=new THREE.PlaneGeometry(.038,.05);g.translate(0,u-.002,-(f+.01));this.put(g,'l',0x9fd8ff);const d=new THREE.CircleGeometry(.00125,12);d.translate(0,u,-(f+.009));this.put(d,'g',[9,.8,.4]);return this}
  irons(fr,ff,u){this.bx(fr,u-.007,.012,.016,.006,'m',BLK,{x:.008,b:.001});this.bx(fr,u-.007,.012,.016,.006,'m',BLK,{x:-.008,b:.001});this.bx(fr,u-.016,.016,.008,.026,'m',BLK,{b:.001});this.bx(ff,u-.009,.008,.02,.004,'m',BLK,{b:.001});this.ball(ff-.004,u-.001,.0023,'g',[5,2.6,.3]);return this}
  scope(f,u,len,r){this.tube(f-len*.5,f+len*.5,u,r*.62,'m',BLK,{seg:22});this.tube(f+len*.22,f+len*.3,u,r*.62,'m',BLK,{r2:r});this.tube(f+len*.3,f+len*.56,u,r,'m',BLK,{seg:24});this.tube(f-len*.5,f-len*.3,u,r*.86,'m',BLK,{seg:24});this.ring(f+len*.56,u,r*.96,r*.07,'m',GUN);this.ring(f-len*.5,u,r*.8,r*.09,'p',DRK);
    this.tube(f+len*.553,f+len*.556,u,r*.92,'c',0x2a4a8c);this.tube(f-len*.497,f-len*.493,u,r*.76,'c',0x35234d);
    for(const q of[-.2,.14]){this.bx(f+len*q,u-r*.9,.022,r*1.1,.02,'m',GUN);this.ring(f+len*q,u,r*.66,.006,'m',GUN)}
    const k=new THREE.CylinderGeometry(r*.36,r*.36,r*.7,14);k.translate(0,u+r*.8,-f);this.put(k,'m',GUN);const j=new THREE.CylinderGeometry(r*.36,r*.36,r*.7,14);j.rotateZ(Math.PI/2);j.translate(r*.8,u,-f);this.put(j,'m',GUN);return this}
  done(tip,tu,eject){
    const M=mats();
    for(const k in this.b){const[pn,mn]=k.split('|'),pos=[],nor=[],uv=[],col=[],idx=[];const pt=this.parts[pn],oz=-pt.userData.f,oy=pt.userData.u;
      for(const[g,color]of this.b[k]){const P=g.attributes.position,N=g.attributes.normal,base=pos.length/3;Array.isArray(color)?_c.setRGB(...color):_c.set(color);
        for(let i=0;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i),nx=Math.abs(N.getX(i)),ny=Math.abs(N.getY(i)),nz=Math.abs(N.getZ(i));pos.push(x,y-oy,z-oz);nor.push(N.getX(i),N.getY(i),N.getZ(i));if(nx>=ny&&nx>=nz)uv.push(z*3,y*3);else if(ny>=nz)uv.push(z*3,x*3);else uv.push(x*3,y*3);col.push(_c.r,_c.g,_c.b)}
        if(g.index)for(let i=0;i<g.index.count;i++)idx.push(base+g.index.getX(i));else for(let i=0;i<P.count;i++)idx.push(base+i);g.dispose()}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);
      const m=new THREE.Mesh(g,M[mn]);m.castShadow=mn!=='l'&&mn!=='g';pt.add(m);if(mn==='l')m.renderOrder=3}
    const mz=new THREE.Object3D();mz.position.set(0,tu,-tip);this.root.add(mz);const ej=new THREE.Object3D();ej.position.set(.03,eject[1],-eject[0]);this.root.add(ej);
    return{root:this.root,parts:this.parts,muzzle:mz,eject:ej};
  }
}

const BUILD=[
 // 0 Whisk AR — wire-whisk handguard over a fluted barrel
 k=>{const A=0x2f7de0;k.on('body');
  k.ex([[-.1,.0],[-.1,.07],[-.06,.088],[.17,.088],[.19,.07],[.19,.012],[.11,-.002],[.1,-.03],[.045,-.03],[.04,0]],.05,'m',GUN,{b:.007});
  k.ex([[-.09,.02],[-.09,.062],[.14,.062],[.155,.045],[.155,.02]],.056,'c',A,{b:.004});k.bx(.03,.046,.06,.018,.0585,'m',DRK);for(const f of[-.07,.0,.13])k.bolt(f,.03,.005,.029);
  k.tube(.18,.66,.052,.0105,'m',GUN);k.tube(.18,.24,.052,.03,'m',BLK,{r2:.034});k.tube(.24,.255,.052,.036,'c',A);
  for(let i=0;i<8;i++){const a=i/8*6.283+.39,c=new THREE.CatmullRomCurve3([[.024,.25],[.038,.33],[.04,.4],[.03,.47],[.014,.515]].map(([r,f])=>new THREE.Vector3(Math.cos(a)*r,.052+Math.sin(a)*r,-f)));k.put(new THREE.TubeGeometry(c,14,.0034,6),'m',0xdfe6ee)}
  for(const f of[.33,.4,.465])k.ring(f,.052,f===.465?.031:.039,.0035,'m',STL);k.tube(.5,.53,.052,.018,'m',BLK);
  k.tube(.6,.68,.052,.018,'m',BLK);for(let i=0;i<3;i++)k.ring(.615+i*.022,.052,.0175,.004,'m',DRK);
  k.rail(-.08,.17,.095);k.dot(.02,.128);k.grip(-.045,.002,'p',POL);k.guard(.02,-.014);
  k.tube(-.24,-.1,.048,.016,'m',BLK);k.ex([[-.34,.085],[-.22,.085],[-.17,.066],[-.17,.03],[-.24,.02],[-.29,-.05],[-.34,-.05]],.036,'p',POL,{b:.01,hole:[[[-.315,.045],[-.25,.05],[-.25,.03],[-.29,-.012],[-.315,-.012]]]});k.bx(-.345,.017,.014,.14,.04,'p',DRK,{b:.005});
  k.on('mag',.075,-.02);k.ex([[.048,.0],[.1,.0],[.108,-.06],[.13,-.125],[.08,-.14],[.056,-.07]],.026,'p',0x33404f,{b:.005});for(let i=0;i<4;i++)k.bx(.08+i*.006,-.045-i*.022,.05,.006,.03,'c',A,{b:.001,rx:-.12-i*.05});k.bx(.107,-.136,.058,.014,.032,'p',DRK,{rx:-.28});
  k.on('slide');k.bx(-.075,.076,.03,.008,.06,'m',STL);return k.done(.69,.052,[.04,.055])},
 // 1 Sunny SMG
 k=>{const A=0xffb01f;k.on('body');
  k.ex([[-.1,.012],[-.1,.066],[-.08,.078],[.13,.078],[.15,.062],[.15,.02],[.05,.012]],.052,'c',A,{b:.01,seg:3});k.ex([[-.05,-.004],[-.05,.016],[.06,.016],[.06,-.02],[.02,-.02],[.01,-.004]],.042,'p',POL);
  k.bx(.025,.052,.07,.02,.0545,'m',DRK);k.bx(-.055,.03,.06,.006,.0545,'p',0xfff3d8);k.bx(.1,.03,.06,.006,.0545,'p',0xfff3d8);
  k.tube(.14,.3,.05,.024,'m',BLK,{seg:16});for(let i=0;i<4;i++)for(const s of[-1,1])k.bx(.17+i*.03,.05,.014,.014,.004,'m',DRK,{x:s*.0235});k.tube(.3,.33,.05,.016,'m',STL);k.ring(.3,.05,.022,.004,'c',A);
  k.ball(.045,.05,.013,'c',0xff7d12,{x:.027,sx:.3});k.ring(.045,.05,.016,.003,'p',0xfff3d8,{x:.028,side:true});
  k.rail(-.07,.12,.084);k.dot(.0,.112);k.grip(-.04,.0,'p',POL,{lean:.03,h:.115});k.guard(.018,-.018);
  k.ex([[.17,.028],[.235,.028],[.228,-.05],[.2,-.062],[.182,-.05]],.032,'p',POL,{b:.009});
  k.tube(-.27,-.1,.058,.006,'m',STL,{x:.017});k.tube(-.27,-.1,.058,.006,'m',STL,{x:-.017});k.ex([[-.285,.075],[-.262,.075],[-.262,-.04],[-.285,-.045]],.05,'p',DRK,{b:.007});
  k.on('mag',.08,-.01);k.ex([[.062,.015],[.098,.015],[.104,-.17],[.066,-.17]],.024,'m',BLK,{b:.004});for(let i=0;i<5;i++)k.bx(.084,-.05-i*.024,.014,.008,.0255,'m',BRS,{b:.001});k.bx(.085,-.172,.046,.012,.03,'p',DRK);
  k.on('slide');k.bx(.09,.064,.022,.012,.074,'m',STL);return k.done(.335,.05,[.03,.055])},
 // 2 Skillet 12
 k=>{const W=0x9c5a28;k.on('body');
  k.ex([[-.1,.0],[-.115,.04],[-.09,.066],[.13,.066],[.15,.05],[.15,.004],[.06,-.012],[-.04,-.012]],.05,'m',0x6a717c,{b:.01,seg:3});
  k.bx(.03,.034,.085,.022,.0515,'m',DRK);k.ex([[-.02,-.006],[.13,-.006],[.13,.012],[-.02,.012]],.052,'m',BRS,{b:.003});k.ring(-.055,.03,.013,.003,'m',BRS,{side:true,x:.026});k.ring(-.055,.03,.013,.003,'m',BRS,{side:true,x:-.026});
  k.tube(.14,.68,.046,.0155,'m',GUN,{seg:20});k.tube(.14,.6,.014,.013,'m',GUN);k.tube(.6,.62,.014,.0155,'m',STL);k.bx(.57,.03,.02,.05,.022,'m',BLK);k.tube(.68,.695,.046,.0185,'m',BLK);
  for(let i=0;i<9;i++)k.bx(.17+i*.05,.066,.028,.004,.012,'m',BLK,{b:.001});k.bx(.4,.0645,.5,.003,.008,'m',BLK,{b:.001});k.ball(.675,.0725,.0038,'m',BRS);k.bx(-.05,.07,.02,.008,.02,'m',BLK);
  k.ex([[-.08,.055],[-.11,.055],[-.17,.03],[-.37,.022],[-.385,.005],[-.375,-.1],[-.345,-.1],[-.2,-.045],[-.14,-.055],[-.115,-.09],[-.085,-.085],[-.07,-.02]],.042,'w',W,{b:.014,seg:4});k.bx(-.386,-.04,.014,.125,.042,'p',DRK,{b:.005});
  for(let i=0;i<4;i++){k.tube(-.27+i*.03,-.248+i*.03,-.01,.009,'c',0xd23b22,{x:.024});k.tube(-.275+i*.03,-.27+i*.03,-.01,.0095,'m',BRS,{x:.024})}k.bx(-.225,-.01,.125,.012,.05,'p',DRK);k.guard(.0,-.026);
  k.on('pump',.36,.014);k.ex([[.27,.036],[.45,.036],[.46,.015],[.445,-.02],[.275,-.02],[.26,.012]],.05,'w',W,{b:.012,seg:3});for(let i=0;i<7;i++)k.bx(.29+i*.022,.004,.006,.034,.053,'p',0x4c2a12,{b:.002});
  k.on('mag');return k.done(.7,.046,[.03,.04])},
 // 3 Poacher .50
 k=>{const G=0x3f7f5a;k.on('body');
  k.ex([[-.12,.03],[-.12,.062],[.2,.062],[.2,.03]],.046,'m',GUN,{b:.01});k.ex([[-.36,.055],[-.35,.075],[-.2,.075],[-.15,.05],[-.12,.036],[.34,.034],[.36,.022],[.33,-.012],[.06,-.02],[.045,-.012],[-.03,-.012],[-.06,-.1],[-.105,-.1],[-.11,-.03],[-.16,-.03],[-.33,-.075],[-.36,-.07]],.048,'c',G,{b:.013,seg:3,hole:[[[-.3,.04],[-.2,.04],[-.17,.01],[-.2,-.005],[-.3,-.03]]]});
  k.bx(-.366,-.006,.016,.14,.046,'p',DRK,{b:.006});k.ex([[-.33,.077],[-.2,.077],[-.21,.092],[-.32,.092]],.036,'p',DRK,{b:.006});
  k.tube(.19,.32,.05,.021,'m',BLK,{r2:.0165});k.tube(.32,.84,.05,.0135,'m',GUN);for(let i=0;i<6;i++){const a=i/6*6.283;k.bx(.52,.05+Math.sin(a)*.0135,.26,.004,.004,'m',DRK,{x:Math.cos(a)*.0135,b:.001})}
  k.ex([[.83,.03],[.92,.032],[.92,.068],[.83,.07]],.042,'m',BLK,{b:.004});for(let i=0;i<3;i++)k.bx(.85+i*.024,.05,.011,.022,.045,'m',DRK);
  k.rail(-.08,.14,.068);k.scope(.03,.135,.32,.036);k.guard(-.0,-.03);k.bx(.07,.05,.07,.016,.049,'m',DRK);
  for(const s of[-1,1]){k.tube(.3,.31,.012,.008,'m',BLK,{x:s*.026});const g=new THREE.CylinderGeometry(.006,.006,.2,8);g.rotateX(Math.PI/2+.12);g.translate(s*.03,-.0,-.41);k.put(g,'m',BLK)}
  k.on('mag',.1,-.02);k.ex([[.065,-.005],[.145,-.005],[.14,-.07],[.07,-.065]],.034,'m',BLK,{b:.005});k.bx(.105,-.07,.08,.01,.038,'p',DRK);
  k.on('slide',-.06,.048);k.tube(-.13,.02,.048,.011,'m',STL);const h=new THREE.CylinderGeometry(.0055,.0055,.06,8);h.rotateZ(Math.PI/2-.5);h.translate(.045,.036,.07);k.put(h,'m',STL);k.ball(-.07,.02,.0125,'p',DRK,{x:.075});return k.done(.925,.05,[.07,.055])},
 // 4 Benedict DMR
 k=>{const A=0xf3ead6,B=0xe2562f;k.on('body');
  k.ex([[-.11,.0],[-.11,.075],[-.07,.09],[.2,.09],[.22,.07],[.22,.01],[.12,-.004],[.05,-.03],[.04,0]],.05,'c',A,{b:.008,seg:3});k.bx(.05,.056,.08,.018,.0535,'m',DRK);k.ex([[-.1,.012],[.21,.012],[.21,.026],[-.1,.026]],.0535,'c',B,{b:.002});
  k.ex([[.21,.018],[.52,.026],[.53,.05],[.52,.078],[.21,.086]],.048,'c',A,{b:.01,seg:3});for(let i=0;i<5;i++)for(const s of[-1,1])k.ex([[.25+i*.052,.04],[.28+i*.052,.04],[.29+i*.052,.066],[.26+i*.052,.066]],.005,'p',DRK,{x:s*.0235,b:.001});
  k.tube(.5,.8,.052,.011,'m',GUN);k.tube(.76,.86,.052,.0175,'m',BLK);for(let i=0;i<4;i++)k.bx(.775+i*.02,.052,.008,.04,.02,'m',DRK,{b:.002});k.ring(.6,.052,.013,.005,'m',B);
  k.rail(-.08,.5,.097);k.scope(.04,.148,.21,.031);k.grip(-.045,.002,'p',POL);k.guard(.02,-.014);
  k.ex([[-.36,.08],[-.13,.08],[-.1,.06],[-.1,.02],[-.18,.01],[-.26,-.055],[-.36,-.055]],.042,'c',A,{b:.011,seg:3,hole:[[[-.3,.045],[-.2,.045],[-.2,.03],[-.265,-.015],[-.3,-.015]]]});k.bx(-.367,.012,.016,.14,.044,'p',DRK,{b:.006});k.ex([[-.31,.082],[-.17,.082],[-.18,.098],[-.3,.098]],.034,'p',DRK,{b:.005});
  k.on('mag',.085,-.02);k.ex([[.05,0],[.12,0],[.128,-.105],[.06,-.11]],.03,'m',BLK,{b:.005});k.bx(.094,-.11,.076,.012,.036,'c',B);
  k.on('slide');k.bx(-.09,.08,.03,.008,.066,'m',STL);return k.done(.87,.052,[.05,.06])},
 // 5 Boiler LMG — copper boiler jacket and a drum box
 k=>{const C=0xc97b45;k.on('body');
  k.ex([[-.12,.0],[-.12,.084],[-.08,.1],[.2,.1],[.23,.08],[.23,.0],[.1,-.012]],.064,'m',GUN,{b:.009});k.ex([[-.1,.106],[.17,.106],[.15,.118],[-.08,.118]],.05,'m',BLK,{b:.004});for(const f of[-.09,-.02,.19])for(const u of[.02,.08])k.bolt(f,u,.006,.034);
  k.tube(.22,.52,.05,.036,'m',C,{seg:24});for(let i=0;i<6;i++)k.ring(.24+i*.05,.05,.0365,.0045,'m',i%2?BRS:0x9b5930);for(let i=0;i<5;i++)for(let a=0;a<6;a++){const t=a*1.047+.3;k.ball(.265+i*.05,.05+Math.sin(t)*.036,.004,'m',DRK,{x:Math.cos(t)*.036})}
  k.tube(.52,.74,.05,.0145,'m',GUN);k.tube(.72,.8,.05,.021,'m',BLK,{r2:.026});k.tube(.52,.54,.05,.036,'m',BRS,{r2:.024});
  const g=new THREE.CylinderGeometry(.026,.026,.012,20);g.rotateZ(Math.PI/2);g.translate(.036,.056,-.12);k.put(g,'m',BRS);const h=new THREE.CylinderGeometry(.021,.021,.014,20);h.rotateZ(Math.PI/2);h.translate(.037,.056,-.12);k.put(h,'c',0xf7f1e2);k.bx(.125,.06,.003,.018,.004,'c',0xd22a1a,{x:.0445,rx:.6,b:.0005});
  k.ex([[-.01,.12],[.0,.165],[.11,.165],[.12,.12],[.105,.12],[.1,.153],[.012,.153],[.005,.12]],.012,'m',BLK,{b:.003,x:-.04});k.dot(-.04,.14);
  k.grip(-.05,0,'p',POL);k.guard(.015,-.016);k.ex([[-.37,.085],[-.12,.085],[-.12,.015],[-.22,.0],[-.3,-.06],[-.37,-.06]],.05,'p',POL,{b:.012,seg:3});k.bx(-.377,.013,.016,.15,.05,'p',DRK,{b:.006});
  k.ex([[.33,.012],[.39,.012],[.385,-.085],[.345,-.085]],.032,'p',POL,{b:.01});
  k.on('mag',.1,-.04);k.ex([[.03,-.004],[.17,-.004],[.175,-.125],[.03,-.125]],.085,'m',0x5e6b3c,{b:.01,x:-.012});k.bx(.1,-.06,.1,.05,.088,'c',0xf2c12c,{x:-.012,b:.002});for(let i=0;i<6;i++)k.tube(.095,.14,.012+i*.012,.0055,'m',BRS,{x:-.05+i*.003-Math.sin(i*.6)*.012});
  k.on('slide');k.bx(.03,.05,.035,.014,.1,'m',STL);return k.done(.81,.05,[.05,.06])},
 // 6 Scrambler — bullpup burst rifle
 k=>{const A=0x20b8a5;k.on('body');
  k.ex([[-.3,-.06],[-.3,.078],[-.26,.09],[.16,.09],[.27,.066],[.3,.036],[.28,.008],[.1,-.004],[.06,.004],[.03,-.004],[-.08,-.004],[-.1,-.04],[-.12,-.062]],.054,'c',A,{b:.014,seg:4});k.ex([[-.29,-.05],[-.29,.02],[-.12,.02],[-.09,-.0],[-.115,-.052]],.0585,'p',POL,{b:.005});
  k.ex([[.05,.03],[.25,.03],[.255,.046],[.2,.066],[.05,.066]],.0585,'p',POL,{b:.004});for(let i=0;i<4;i++)k.bx(.09+i*.04,.048,.018,.012,.06,'m',DRK,{b:.002});k.bx(-.16,.056,.08,.022,.057,'m',DRK);
  k.tube(.28,.44,.044,.012,'m',GUN);k.tube(.42,.5,.044,.019,'m',BLK,{seg:6});k.ring(.3,.044,.018,.005,'m',STL);k.bx(-.306,.01,.014,.14,.05,'p',DRK,{b:.005});
  k.ex([[-.08,.092],[-.07,.112],[.18,.112],[.2,.092],[.185,.092],[.17,.102],[-.055,.102],[-.065,.092]],.022,'m',BLK,{b:.003});k.dot(.03,.144);k.bx(.05,.0735,.0,.0,.0,'m',BLK);
  k.grip(.01,.0,'p',POL,{lean:.035,h:.115});k.guard(.07,-.012);k.ex([[.18,.012],[.26,.018],[.235,-.055],[.205,-.055]],.03,'p',POL,{b:.009});for(let i=0;i<3;i++)k.bx(-.25+i*.02,.075,.01,.006,.056,'g',[.25,2.4,2],{b:.001});
  k.on('mag',-.2,-.06);k.ex([[-.235,-.04],[-.17,-.04],[-.155,-.13],[-.222,-.135]],.028,'m',BLK,{b:.005});k.bx(-.19,-.135,.074,.012,.034,'c',A);
  k.on('slide');k.bx(-.03,.08,.03,.008,.064,'m',STL);return k.done(.505,.044,[-.16,.056])},
 // 7 Omelauncher — egg-carton drum launcher
 k=>{const A=0xe4482f;k.on('body');
  k.ex([[-.1,.0],[-.1,.066],[-.07,.082],[.04,.082],[.05,.07],[.05,-.0]],.054,'m',GUN,{b:.009});k.ex([[-.1,.02],[-.1,.05],[.045,.05],[.045,.02]],.06,'c',A,{b:.004});
  k.tube(.22,.56,.052,.04,'m',GUN,{seg:26,open:true});k.tube(.225,.555,.052,.034,'p',DRK,{seg:26,open:true});k.tube(.22,.28,.052,.047,'c',A,{seg:26});k.tube(.53,.57,.052,.047,'c',A,{seg:26,open:true});k.ring(.57,.052,.0405,.007,'c',A);k.ring(.4,.052,.041,.004,'m',STL);k.tube(.52,.525,.052,.034,'p',0x08090a);
  k.bx(.13,.128,.2,.016,.022,'m',BLK);k.bx(.045,.1,.02,.06,.03,'m',BLK);k.bx(.22,.1,.02,.06,.03,'m',BLK);k.irons(.03,.24,.152);
  k.grip(-.045,0,'p',POL);k.guard(.02,-.014);k.ex([[-.33,.075],[-.1,.066],[-.1,.02],[-.2,.02],[-.29,-.05],[-.33,-.05]],.044,'w',0x8a5024,{b:.012,seg:3});k.bx(-.337,.012,.016,.135,.046,'p',DRK,{b:.006});
  k.ex([[.31,.012],[.37,.012],[.365,-.085],[.325,-.085]],.032,'p',POL,{b:.01});
  k.on('mag');k.on('cyl',.135,.046);k.tube(.055,.215,.046,.072,'m',0x7d8590,{seg:28});for(let i=0;i<4;i++){const a=i*Math.PI/2+.78,x=Math.cos(a)*.042,u=.046+Math.sin(a)*.042;k.tube(.212,.218,u,.024,'p',0x08090a,{x});k.ball(.216,u,.021,'c',0xfff2dc,{x});k.tube(.052,.058,u,.024,'m',BRS,{x})}for(let i=0;i<8;i++){const a=i*Math.PI/4;k.bx(.135,.046+Math.sin(a)*.072,.09,.008,.008,'m',DRK,{x:Math.cos(a)*.072,b:.002})}
  k.on('slide');return k.done(.58,.052,[.05,.05])},
 // 8 Toaster P9
 k=>{const A=0x8d62d9;k.on('body');k.ex([[-.075,.0],[-.075,.012],[.12,.012],[.12,-.006],[.05,-.01],[-.02,-.01]],.032,'p',POL,{b:.004});k.grip(-.045,.004,'p',POL,{lean:.026,h:.11});k.guard(.015,-.02);k.bx(.09,-.004,.05,.012,.026,'p',DRK);
  k.on('mag',-.05,-.09);k.bx(-.062,-.112,.056,.012,.04,'c',A);k.bx(-.052,-.07,.03,.08,.02,'m',BLK);
  k.on('slide');k.ex([[-.085,.012],[-.085,.036],[-.075,.044],[.115,.044],[.128,.034],[.128,.012]],.034,'m',0xc4cbd4,{b:.006,seg:3});k.bx(.025,.036,.05,.018,.03,'m',DRK);k.tube(.1,.135,.03,.008,'m',DRK);for(let i=0;i<5;i++)k.bx(-.07+i*.009,.028,.004,.024,.036,'m',GUN,{b:.001});k.ex([[-.02,.016],[.115,.016],[.115,.021],[-.02,.021]],.0355,'c',A,{b:.001});k.irons(-.072,.112,.053);return k.done(.14,.03,[.025,.036])},
 // 9 Hard Six
 k=>{const N=0xb9c2cd;k.on('body');k.ex([[-.075,.01],[-.07,.05],[-.04,.062],[.06,.062],[.075,.05],[.075,-.005],[.055,-.016],[-.045,-.016]],.028,'m',N,{b:.006,hole:[[[-.026,.048],[.05,.048],[.05,.0],[-.026,.0]]]});
  k.tube(.07,.29,.04,.0125,'m',N,{seg:20});k.ex([[.07,.0],[.23,.005],[.285,.02],[.285,.034],[.07,.034]],.016,'m',N,{b:.004});k.ex([[.07,.05],[.29,.05],[.29,.06],[.07,.06]],.011,'m',N,{b:.002});for(let i=0;i<4;i++)k.bx(.11+i*.042,.0545,.022,.007,.013,'m',DRK,{b:.001});k.tube(.288,.292,.04,.0085,'p',DRK);k.irons(-.052,.275,.069);
  k.ex([[-.05,.012],[-.02,-.012],[-.035,-.05],[-.062,-.12],[-.112,-.125],[-.118,-.1],[-.085,-.05],[-.08,-.0]],.04,'w',0xb5642a,{b:.013,seg:4});k.ball(-.07,-.06,.007,'m',BRS,{x:.02});k.ball(-.07,-.06,.007,'m',BRS,{x:-.02});k.guard(.012,-.026);k.ex([[-.078,.045],[-.062,.05],[-.075,.078],[-.09,.076]],.01,'m',GUN,{b:.002});
  k.on('mag');k.on('cyl',.012,.024);k.tube(-.024,.048,.024,.0265,'m',GUN,{seg:24});for(let i=0;i<6;i++){const a=i*1.0472;k.bx(.02,.024+Math.sin(a+.52)*.0265,.05,.007,.007,'m',DRK,{x:Math.cos(a+.52)*.0265,b:.002});k.tube(-.027,-.022,.024+Math.sin(a)*.0165,.0068,'m',BRS,{x:Math.cos(a)*.0165})}
  k.on('slide');return k.done(.3,.04,[.01,.04])}
];
const TEMPLATE=[];
// each gun is modelled once, then copied (the copies share the same geometry)
export function buildGun(i){
  let t=TEMPLATE[i];if(!t){t=TEMPLATE[i]=BUILD[i](new Maker());for(const k in t.parts)t.parts[k].name=k;t.muzzle.name='muzzle';t.eject.name='eject'}
  const root=t.root.clone(true),parts={};for(const k in t.parts){parts[k]=root.getObjectByName(k);parts[k].userData={...t.parts[k].userData}}
  return{root,parts,muzzle:root.getObjectByName('muzzle'),eject:root.getObjectByName('eject'),i,def:GUNS[i],spin:0}}

/* cartoon glove; side 1 = right */
export function glove(color,side){
  const g=new THREE.Group(),m=new THREE.MeshPhysicalMaterial({color,roughness:.6,clearcoat:.3,clearcoatRoughness:.4,sheen:.4});
  const add=(geo,x,y,z,rx=0,ry=0,rz=0)=>{const e=new THREE.Mesh(geo,m);e.position.set(x,y,z);e.rotation.set(rx,ry,rz);e.castShadow=true;g.add(e);return e};
  const p=add(new THREE.SphereGeometry(.042,18,14),side*.012,0,.004);p.scale.set(.72,1.05,1);
  const f=new THREE.CapsuleGeometry(.0125,.034,5,10);
  for(let i=0;i<4;i++){const y=.03-i*.02;add(f,side*.004,y,-.036,0,0,Math.PI/2);add(f,-side*.026,y-.001,-.02,Math.PI/2,side*.35,0)}
  add(new THREE.CapsuleGeometry(.0135,.032,5,10),-side*.012,.045,.004,1.15,0,side*.5);
  const c=new THREE.Mesh(new THREE.TorusGeometry(.03,.012,10,20),new THREE.MeshStandardMaterial({color:0xffb01f,roughness:.6}));c.position.set(side*.014,-.012,.045);c.castShadow=true;g.add(c);
  g.userData.mat=m;return g;
}
const seg=(t,a,b)=>smooth((t-a)/(b-a));
const hump=(t,a,b,c,d)=>seg(t,a,b)-seg(t,c,d);
// t.fire: seconds since the last shot · t.rl: reload progress 0..1 or -1 · returns how far the left hand is pulled off the gun
export function poseGun(g,t,L){
  const P=g.parts,d=g.def,f=t.fire,r=t.rl;let hx=0,hy=0,hz=0,on=0;
  if(P.slide){P.slide.position.z=-P.slide.userData.f;P.slide.rotation.z=0}
  if(P.mag){P.mag.position.set(0,P.mag.userData.u,-P.mag.userData.f);P.mag.rotation.x=0;P.mag.visible=true}
  if(d.kind==='mag'){
    let s=f<.08?Math.sin(clamp(f/.08,0,1)*Math.PI)*.034:0;if(t.empty&&r<0&&d.side)s=.034;
    if(r>=0){const out=seg(r,.1,.26),inn=seg(r,.44,.6);const k=out*(1-inn);P.mag.position.y-=k*.24;P.mag.position.z+=k*.05;P.mag.rotation.x=k*.5;P.mag.visible=!(r>.27&&r<.42);
      s=hump(r,.74,.82,.84,.88)*.045;const m=hump(r,.04,.1,.62,.7);on=m;hy=-k*.24-.05;hz=0;const q=hump(r,.68,.75,.88,.95);if(q>m){on=q;hx=1}}
    P.slide.position.z+=s;
  }else if(d.kind==='pump'){
    const p=hump(f,.2,.33,.4,.52)*.1;P.pump.position.z=-P.pump.userData.f+p;hz=p;if(r>=0){on=hump(r,0,.25,.75,1);hy=-.09+seg(r,.2,.6)*.06;hz=0}else on=0;if(L&&r<0)L.position.z=-d.L[0]+p;
  }else if(d.kind==='bolt'){
    const up=hump(f,.3,.4,.88,.98),bk=hump(f,.42,.56,.68,.84);P.slide.rotation.z=up*.9;P.slide.position.z+=bk*.1;
    if(r>=0){const k=seg(r,.14,.28)*(1-seg(r,.44,.58));P.mag.position.y-=k*.24;P.mag.rotation.x=k*.4;P.mag.visible=!(r>.29&&r<.42);on=hump(r,.06,.13,.6,.68);hy=-k*.24-.05;P.slide.rotation.z=hump(r,.7,.75,.92,.97)*.9;P.slide.position.z+=hump(r,.75,.81,.85,.91)*.1}
  }else if(d.kind==='cyl'||d.kind==='drum'){
    const step=d.kind==='cyl'?Math.PI/3:Math.PI/2;P.cyl.rotation.z=(g.spin-1+seg(f,.05,.22))*step;P.cyl.position.x=0;
    if(r>=0){const o=hump(r,.1,.22,.76,.86),k=d.kind==='cyl'?.05:.1;P.cyl.position.x=-o*k;P.cyl.position.y=P.cyl.userData.u-o*k*.35;P.cyl.rotation.z+=r*9*o;on=hump(r,.06,.14,.84,.94);hy=-.06-Math.abs(Math.sin(r*14))*.05*o;hx=-.6}
    else P.cyl.position.y=P.cyl.userData.u;
  }
  if(L&&d.kind!=='pump'||r>=0&&L){const mf=P.mag&&P.mag.userData.f||0,bz=-d.L[0],by=d.L[1];
    let tx=-.02,ty=(P.mag?P.mag.userData.u:0)-.06+hy,tz=-mf;if(hx===1){tx=-.04;ty=.07;tz=.06+P.slide.position.z}if(hx===-.6){tx=-.08;tz=-P.cyl.userData.f;ty=hy}
    L.position.set(lerp(-.004,tx,on),lerp(by,ty,on),lerp(bz,tz,on))}
}
