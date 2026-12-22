// kit.js — maths, collision world, bot navigation, and the map builder that bakes soft shadows and lamp light into geometry.
import * as THREE from 'three';
export const clamp=(v,a,b)=>v<a?a:v>b?b:v;
export const lerp=(a,b,t)=>a+(b-a)*t;
export const rand=(a,b)=>a+Math.random()*(b-a);
export const pick=a=>a[(Math.random()*a.length)|0];
export const gauss=()=>(Math.random()+Math.random()+Math.random()-1.5)/1.5;
export const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
export function angDiff(a,b){let d=(b-a)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return d}
export function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* ---------- geometry ---------- */
// A box with softly rounded edges, cut into a grid so baked lighting has points to land on.
export function softBox(w,h,d,b=.05,cell=1.3){
  b=Math.min(b,w*.45,h*.45,d*.45);
  const half=[w/2,h/2,d/2],pos=[],nor=[],idx=[];
  const line=H=>{const inner=H-b,n=clamp(Math.ceil(inner*2/cell),1,16),a=[-H];for(let i=0;i<=n;i++)a.push(-inner+inner*2*i/n);a.push(H);return a};
  const L=[line(half[0]),line(half[1]),line(half[2])];
  for(let ax=0;ax<3;ax++)for(const sg of[-1,1]){
    const u=(ax+1)%3,v=(ax+2)%3,U=L[u],V=L[v],base=pos.length/3;
    for(const pv of V)for(const pu of U){
      const p=[0,0,0];p[ax]=sg*half[ax];p[u]=pu;p[v]=pv;
      const q=p.map((c,i)=>clamp(c,-(half[i]-b),half[i]-b)),dir=p.map((c,i)=>c-q[i]),l=Math.hypot(...dir)||1;
      for(let i=0;i<3;i++){pos.push(q[i]+dir[i]/l*b);nor.push(dir[i]/l)}
    }
    const nu=U.length;
    for(let j=0;j<V.length-1;j++)for(let i=0;i<nu-1;i++){const a=base+j*nu+i,c=a+1,e=a+nu,f=e+1;sg>0?idx.push(a,c,f,a,f,e):idx.push(a,f,c,a,e,f)}
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setIndex(idx);
  return g;
}
export function blob(r,detail,amp,seed){
  const g=new THREE.IcosahedronGeometry(r,detail),p=g.attributes.position,R=rng(seed),k=[R()*9,R()*9,R()*9];
  const n=g.attributes.normal,v=new THREE.Vector3();
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).normalize();const f=1+amp*(Math.sin(v.x*4+k[0])*Math.sin(v.y*5+k[1])*Math.sin(v.z*4+k[2])+.5*Math.sin(v.x*9+k[1])*Math.sin(v.z*8+k[0]));n.setXYZ(i,v.x,v.y,v.z);p.setXYZ(i,v.x*r*f,v.y*r*f,v.z*r*f)}
  return g;
}
const _v=new THREE.Vector3(),_n=new THREE.Vector3(),_m=new THREE.Matrix4(),_q=new THREE.Quaternion(),_eu=new THREE.Euler(),_nm=new THREE.Matrix3(),_c=new THREE.Color();
const ONE=new THREE.Vector3(1,1,1);

/* ---------- collision ---------- */
export const RAD=.42,EH=1.7,STEP=.6,GRAV=24,JUMP=8.8;
const _po={nx:0,nz:0,d:0};
function pushOut(p,x,z,r){
  if(x+r<p.bx0||x-r>p.bx1||z+r<p.bz0||z-r>p.bz1)return false;
  const dx=x-p.x,dz=z-p.z;
  if(p.t===1){const d=Math.hypot(dx,dz);if(d>=p.r+r)return false;_po.d=p.r+r-d;if(d>1e-5){_po.nx=dx/d;_po.nz=dz/d}else{_po.nx=1;_po.nz=0}return true}
  const lx=p.c*dx-p.s*dz,lz=p.s*dx+p.c*dz,cx=clamp(lx,-p.hx,p.hx),cz=clamp(lz,-p.hz,p.hz);
  let ex=lx-cx,ez=lz-cz,d2=ex*ex+ez*ez,nx,nz,dep;
  if(d2>=r*r&&d2>0)return false;
  if(d2>1e-10){const d=Math.sqrt(d2);nx=ex/d;nz=ez/d;dep=r-d}
  else{const px=p.hx-Math.abs(lx),pz=p.hz-Math.abs(lz);if(px<pz){nx=lx<0?-1:1;nz=0;dep=px+r}else{nx=0;nz=lz<0?-1:1;dep=pz+r}}
  _po.nx=p.c*nx+p.s*nz;_po.nz=-p.s*nx+p.c*nz;_po.d=dep;return true;
}
function topAt(p,x,z){
  if(p.t!==2)return p.y1;
  const lz=p.s*(x-p.x)+p.c*(z-p.z);return lerp(p.y0,p.y1,clamp((lz+p.hz)/(2*p.hz),0,1));
}
// normal of the last thing a ray hit
export const rayInfo={x:0,y:1,z:0,prim:null};
function rayPrim(p,ox,oy,oz,dx,dy,dz,max,want){
  let t0=0,t1=max,ax=-1,sg=0;
  let lx=ox-p.x,lz=oz-p.z,vx=dx,vz=dz;
  if(p.t===1){
    const a=vx*vx+vz*vz,b=lx*vx+lz*vz,c=lx*lx+lz*lz-p.r*p.r;
    if(a<1e-12){if(c>0)return Infinity}
    else{const q=b*b-a*c;if(q<0)return Infinity;const s=Math.sqrt(q),n=(-b-s)/a,f=(-b+s)/a;if(n>t0){t0=n;ax=3}if(f<t1)t1=f;if(t0>t1)return Infinity}
  }else{
    const c=p.c,s=p.s,a=c*lx-s*lz,b=s*lx+c*lz,e=c*vx-s*vz,f=s*vx+c*vz;lx=a;lz=b;vx=e;vz=f;
    if(Math.abs(vx)<1e-9){if(lx<-p.hx||lx>p.hx)return Infinity}else{let n=(-p.hx-lx)/vx,g=(p.hx-lx)/vx,k=-1;if(n>g){const t=n;n=g;g=t;k=1}if(n>t0){t0=n;ax=0;sg=k}if(g<t1)t1=g;if(t0>t1)return Infinity}
    if(Math.abs(vz)<1e-9){if(lz<-p.hz||lz>p.hz)return Infinity}else{let n=(-p.hz-lz)/vz,g=(p.hz-lz)/vz,k=-1;if(n>g){const t=n;n=g;g=t;k=1}if(n>t0){t0=n;ax=2;sg=k}if(g<t1)t1=g;if(t0>t1)return Infinity}
  }
  if(Math.abs(dy)<1e-9){if(oy<p.y0||oy>p.y1)return Infinity}else{let n=(p.y0-oy)/dy,g=(p.y1-oy)/dy,k=-1;if(n>g){const t=n;n=g;g=t;k=1}if(n>t0){t0=n;ax=1;sg=k}if(g<t1)t1=g;if(t0>t1)return Infinity}
  if(p.t===2){
    const sl=(p.y1-p.y0)/(2*p.hz),dist=oy-p.y0-(lz+p.hz)*sl,v=dy-vz*sl;
    if(Math.abs(v)<1e-9){if(dist>0)return Infinity}else{const t=-dist/v;if(v<0){if(t>t0){t0=t;ax=4}}else if(t<t1)t1=t;if(t0>t1)return Infinity}
  }
  if(want){
    if(ax===1){want.x=0;want.y=sg;want.z=0}
    else if(ax===3){want.x=(ox+dx*t0-p.x)/p.r;want.y=0;want.z=(oz+dz*t0-p.z)/p.r}
    else if(ax===4){const sl=(p.y1-p.y0)/(2*p.hz),l=Math.hypot(1,sl);want.x=-p.s*sl/l;want.y=1/l;want.z=-p.c*sl/l}
    else if(ax===0){want.x=p.c*sg;want.y=0;want.z=-p.s*sg}
    else if(ax===2){want.x=p.s*sg;want.y=0;want.z=p.c*sg}
    else{want.x=-dx;want.y=-dy;want.z=-dz}
  }
  return t0;
}

export class World{
  constructor(scene,mats,opt={}){
    this.scene=scene;this.mats=mats;this.prims=[];this.batch=new Map();this.lamps=[];this.pads=[];this.updaters=[];this.objects=[];this.veils=[];
    this.root=new THREE.Group();scene.add(this.root);
    this.bx=opt.bx||34;this.bz=opt.bz||34;this.void=!!opt.void;this.R=rng(opt.seed||5);
  }
  /* --- colliders --- */
  prim(p){
    if(p.t===1){p.bx0=p.x-p.r;p.bx1=p.x+p.r;p.bz0=p.z-p.r;p.bz1=p.z+p.r}
    else{const yaw=p.yaw||0;p.c=Math.cos(yaw);p.s=Math.sin(yaw);const ex=Math.abs(p.c)*p.hx+Math.abs(p.s)*p.hz,ez=Math.abs(p.s)*p.hx+Math.abs(p.c)*p.hz;p.bx0=p.x-ex;p.bx1=p.x+ex;p.bz0=p.z-ez;p.bz1=p.z+ez}
    this.prims.push(p);return p;
  }
  solid(x,y,z,w,h,d,yaw=0){return this.prim({t:0,x,z,y0:y,y1:y+h,hx:w/2,hz:d/2,yaw})}
  /* --- visible pieces --- */
  geo(g,mat,o={}){
    const M=this.mats[mat];if(!M)throw new Error('no material '+mat);
    const key=o.far?mat+'|far':mat;let b=this.batch.get(key);if(!b){b={M,far:!!o.far,pos:[],nor:[],uv:[],col:[],idx:[],glow:M.userData.glow};this.batch.set(key,b)}
    const P=g.attributes.position,N=g.attributes.normal,UV=o.keepUV&&g.attributes.uv,sc=(o.uv||1)*(M.userData.uv||.5);
    const p=o.p||[0,0,0],r=o.r||[0,0,0],s=o.s||1;
    _m.compose(_v.set(p[0],p[1],p[2]),_q.setFromEuler(_eu.set(r[0],r[1],r[2],'YXZ')),typeof s==='number'?_n.setScalar(s):_n.set(s[0],s[1],s[2]));
    _nm.getNormalMatrix(_m);
    _c.set(o.color??0xffffff);const kk=o.gain||1,vary=1+(this.R()-.5)*(o.vary??.08);
    const off=this.R()*7,ofv=o.flush?0:this.R()*7;const GC=g.attributes.color;
    const sx=typeof s==='number'?s:s[0],sy=typeof s==='number'?s:s[1],sz=typeof s==='number'?s:s[2],I=g.index,cnt=I?I.count:P.count,seen=[new Map(),new Map(),new Map()];
    // each triangle picks one flat projection, so textures never smear around curves
    const at=(i,ax)=>{const m=seen[ax];let k=m.get(i);if(k!==undefined)return k;k=b.pos.length/3;m.set(i,k);const x=P.getX(i),y=P.getY(i),z=P.getZ(i);
      if(UV)b.uv.push(UV.getX(i),UV.getY(i));else{const X=x*sx,Y=y*sy,Z=z*sz;let u=ax===0?Z:X,v=ax===1?Z:Y;if(o.rot){const t=u;u=v;v=t}b.uv.push(u*sc+off,v*sc+ofv)}
      _v.set(x,y,z).applyMatrix4(_m);_n.set(N.getX(i),N.getY(i),N.getZ(i)).applyMatrix3(_nm).normalize();b.pos.push(_v.x,_v.y,_v.z);b.nor.push(_n.x,_n.y,_n.z);
      const f=kk*vary;if(GC)b.col.push(_c.r*f*GC.getX(i),_c.g*f*GC.getY(i),_c.b*f*GC.getZ(i));else b.col.push(_c.r*f,_c.g*f,_c.b*f);return k};
    for(let q=0;q<cnt;q+=3){const i=I?I.getX(q):q,j=I?I.getX(q+1):q+1,l=I?I.getX(q+2):q+2;const ux=P.getX(j)-P.getX(i),uy=P.getY(j)-P.getY(i),uz=P.getZ(j)-P.getZ(i),wx=P.getX(l)-P.getX(i),wy=P.getY(l)-P.getY(i),wz=P.getZ(l)-P.getZ(i);
      const X=Math.abs(uy*wz-uz*wy),Y=Math.abs(uz*wx-ux*wz),Z=Math.abs(ux*wy-uy*wx),ax=Y>=X&&Y>=Z?1:X>=Z?0:2;b.idx.push(at(i,ax),at(j,ax),at(l,ax))}
    g.dispose();
  }
  // y is the bottom of the box
  box(x,y,z,w,h,d,mat,o={}){
    const yaw=o.yaw||0;this.geo(softBox(w,h,d,o.b??.05,o.cell),mat,{...o,p:[x,y+h/2,z],r:[o.rx||0,yaw,o.rz||0]});
    if(o.solid!==false&&!o.far&&!o.rx&&!o.rz)this.solid(x,y,z,w,h,d,yaw);
  }
  cyl(x,y,z,r,h,mat,o={}){
    const g=new THREE.CylinderGeometry(o.r2??r,r,h,o.seg||22,Math.max(1,Math.ceil(h/1.4)),!!o.open);
    this.geo(g,mat,{...o,p:[x,y+h/2,z],r:[o.rx||0,o.yaw||0,o.rz||0]});
    if(o.solid!==false&&!o.far&&!o.rx&&!o.rz)this.prim({t:1,x,z,y0:y,y1:y+h,r:o.sr??Math.max(r,o.r2??r)});
  }
  ball(x,y,z,r,mat,o={}){this.geo(new THREE.SphereGeometry(r,o.seg||20,o.seg2||14,0,Math.PI*2,0,o.cap||Math.PI),mat,{...o,p:[x,y,z],r:[o.rx||0,o.yaw||0,o.rz||0]})}
  torus(x,y,z,r,t,mat,o={}){this.geo(new THREE.TorusGeometry(r,t,o.seg2||8,o.seg||26,o.arc||Math.PI*2),mat,{...o,p:[x,y,z],r:[o.rx??Math.PI/2,o.yaw||0,o.rz||0]})}
  // flat shape pulled into 3D. pts are [x,y]; depth runs along local z
  slab(x,y,z,pts,depth,mat,o={}){
    const sh=new THREE.Shape(pts.map(p=>new THREE.Vector2(p[0],p[1])));const b=o.b??.04;
    const g=new THREE.ExtrudeGeometry(sh,{depth:Math.max(.01,depth-2*b),bevelEnabled:b>0,bevelSize:b,bevelThickness:b,bevelSegments:2,curveSegments:10});
    g.translate(0,0,-depth/2+b);this.geo(g,mat,{...o,p:[x,y,z],r:[o.rx||0,o.yaw||0,o.rz||0]});
  }
  // walkable slope, low end at local -z, high end at local +z
  slope(x,y,z,w,len,h,yaw){return this.prim({t:2,x,z,y0:y,y1:y+h,hx:w/2,hz:len/2,yaw})}
  ramp(x,y,z,w,len,h,mat,o={}){
    const yaw=o.yaw||0;this.slope(x,y,z,w,len,h,yaw);
    if(o.thin){const a=Math.atan2(h,len),L=Math.hypot(h,len);this.geo(softBox(w,o.thin,L,.03),mat,{...o,p:[x,y+h/2-o.thin/2*Math.cos(a),z],r:[-a,yaw,0]})}
    else{const g=new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-len/2,0),new THREE.Vector2(len/2,0),new THREE.Vector2(len/2,h)]),{depth:w,bevelEnabled:false});g.translate(0,0,-w/2);g.rotateY(-Math.PI/2);this.geo(g,mat,{...o,p:[x,y,z],r:[0,yaw,0]})}
  }
  stairs(x,y,z,w,len,h,mat,o={}){
    const yaw=o.yaw||0,n=Math.max(2,Math.round(h/.28)),c=Math.cos(yaw),s=Math.sin(yaw);this.slope(x,y,z,w,len,h,yaw);
    for(let i=0;i<n;i++){const lz=-len/2+(i+.5)*len/n,top=h*(i+1)/n,th=o.open?.12:top;this.box(x+s*lz,y+top-th,z+c*lz,w,th,len/n+(o.open?.06:0),mat,{...o,yaw,solid:false,b:.025})}
    if(o.open)for(const q of[-1,1]){const a=Math.atan2(h,len),L=Math.hypot(h,len);const lx=q*(w/2-.06);this.geo(softBox(.1,.3,L,.02),mat,{...o,p:[x+c*lx,y+h/2-.12,z-s*lx],r:[-a,yaw,0]})}
  }
  // straight wall between two points, with door and window holes
  wall(x0,z0,x1,z1,y,h,t,mat,o={}){
    const dx=x1-x0,dz=z1-z0,L=Math.hypot(dx,dz),ux=dx/L,uz=dz/L,yaw=Math.atan2(-dz,dx);
    const put=(a,b,lo,hi)=>{if(b-a<.02||hi-lo<.02)return;const m=(a+b)/2;this.box(x0+ux*m,y+lo,z0+uz*m,b-a,hi-lo,t,mat,{b:.03,...o,yaw,solid:true})};
    let cur=0;const hs=(o.holes||[]).slice().sort((a,b)=>a.at-b.at);
    for(const k of hs){const a=k.at-k.w/2,b=k.at+k.w/2,lo=k.y0||0,hi=Math.min(h,k.y1||2.4);put(cur,a,0,h);put(a,b,0,lo);put(a,b,hi,h);cur=b;
      if(o.trim){const T=o.trimMat||'wood',tt=t+.14,q={color:o.trim,yaw,solid:false,b:.03};
        this.box(x0+ux*a,y+lo,z0+uz*a,.16,hi-lo,tt,T,q);this.box(x0+ux*b,y+lo,z0+uz*b,.16,hi-lo,tt,T,q);
        this.box(x0+ux*k.at,y+hi-.02,z0+uz*k.at,k.w+.34,.18,tt+.06,T,q);if(lo>0)this.box(x0+ux*k.at,y+lo-.1,z0+uz*k.at,k.w+.4,.13,tt+.16,T,q)}
    }
    put(cur,L,0,h);
  }
  rail(x0,z0,x1,z1,y,mat,o={}){
    const dx=x1-x0,dz=z1-z0,L=Math.hypot(dx,dz),yaw=Math.atan2(-dz,dx),h=o.h||.95,n=Math.max(1,Math.round(L/(o.gap||1.6)));
    for(let i=0;i<=n;i++)this.box(x0+dx*i/n,y,z0+dz*i/n,o.t||.1,h,o.t||.1,mat,{...o,yaw,solid:false,b:.02});
    for(const f of o.bars||[.55,.97])this.box((x0+x1)/2,y+h*f-.04,(z0+z1)/2,L,.09,.07,mat,{...o,yaw,solid:false,b:.02});
    if(o.solid!==false)this.solid((x0+x1)/2,y,(z0+z1)/2,L,h,.12,yaw);
  }
  lamp(x,y,z,color,power=3,radius=9){if(this.def.night){power*=1.3;radius*=1.3}const c=new THREE.Color(color);this.lamps.push({x,y,z,r:c.r*power,g:c.g*power,b:c.b*power,rad:radius})}
  pad(x,y,z,r,vy,vx=0,vz=0){this.pads.push({x,y,z,r,vy,vx,vz})}
  add(o){this.root.add(o);return o}
  instanced(parts,list,o={}){ // parts: [[geometry, material]], list: [x,y,z,scale,yaw,tint?]
    for(const[g,m]of parts){const im=new THREE.InstancedMesh(g,m,list.length);const c=new THREE.Color();
      list.forEach((q,i)=>{_m.compose(_v.set(q[0],q[1],q[2]),_q.setFromEuler(_eu.set(0,q[4]||0,0)),_n.setScalar(q[3]));im.setMatrixAt(i,_m);im.setColorAt(i,c.setScalar(q[5]||1))});
      im.castShadow=o.cast!==false;im.receiveShadow=true;im.frustumCulled=false;this.add(im);}
  }
  /* --- queries --- */
  ground(x,z){return this.void&&(Math.abs(x)>this.bx||Math.abs(z)>this.bz)?-Infinity:0}
  floor(x,z,maxY,r=.22){let y=this.ground(x,z);if(y>maxY)y=-Infinity;for(const p of this.prims){if(x+r<p.bx0||x-r>p.bx1||z+r<p.bz0||z-r>p.bz1)continue;const t=topAt(p,x,z);if(t>y&&t<=maxY&&pushOut(p,x,z,r))y=t}return y}
  free(x,y,z,r=RAD,h=EH,step=STEP){for(const p of this.prims)if(p.y0<y+h&&topAt(p,x,z)>y+step&&pushOut(p,x,z,r))return false;return true}
  ray(o,d,max,info){
    let best=max,bp=null;
    if(d.y<-1e-7&&o.y>0){const t=-o.y/d.y;if(t<best){const x=o.x+d.x*t,z=o.z+d.z*t;if(this.ground(x,z)===0){best=t;if(info){info.x=0;info.y=1;info.z=0;info.prim=null}}}}
    for(const p of this.prims){const t=rayPrim(p,o.x,o.y,o.z,d.x,d.y,d.z,best,null);if(t<best){best=t;bp=p}}
    if(bp&&info){rayPrim(bp,o.x,o.y,o.z,d.x,d.y,d.z,max,info);info.prim=bp}
    return best;
  }
  move(e,dt){
    const H=e.height||EH,was=e.onGround;e.vel.y-=GRAV*dt;
    const n=Math.max(1,Math.ceil(Math.hypot(e.vel.x,e.vel.z)*dt/.22));
    const step=was?STEP:.38;
    for(let k=0;k<n;k++){
      e.pos.x+=e.vel.x*dt/n;e.pos.z+=e.vel.z*dt/n;
      for(let it=0;it<3;it++){let hit=false;
        for(const p of this.prims){
          if(p.y0>=e.pos.y+H||p.y1<=e.pos.y+step||!pushOut(p,e.pos.x,e.pos.z,RAD))continue;
          const nx=_po.nx,nz=_po.nz,dd=_po.d;if(topAt(p,e.pos.x,e.pos.z)<=e.pos.y+step)continue;
          e.pos.x+=nx*(dd+1e-4);e.pos.z+=nz*(dd+1e-4);const vn=e.vel.x*nx+e.vel.z*nz;if(vn<0){e.vel.x-=nx*vn;e.vel.z-=nz*vn}hit=true;
        }
        if(!hit)break}
      if(!this.void){e.pos.x=clamp(e.pos.x,-this.bx+RAD,this.bx-RAD);e.pos.z=clamp(e.pos.z,-this.bz+RAD,this.bz-RAD)}
      if(was&&e.vel.y<=0){const f=this.floor(e.pos.x,e.pos.z,e.pos.y+STEP);if(f>e.pos.y)e.pos.y=f}
    }
    e.onGround=false;
    const f=this.floor(e.pos.x,e.pos.z,e.pos.y+step);let ny=e.pos.y+e.vel.y*dt;
    if(e.vel.y<=0&&(ny<=f||(was&&f>e.pos.y-.5))){if(!was)e.landV=-e.vel.y;ny=f;e.vel.y=0;e.onGround=true}
    else if(e.vel.y>0){for(const p of this.prims)if(p.y0>=e.pos.y+H-.12&&ny+H>p.y0&&pushOut(p,e.pos.x,e.pos.z,RAD*.8)){ny=p.y0-H-.001;e.vel.y=0}}
    e.pos.y=ny;e.airT=e.onGround?0:(e.airT||0)+dt;
    if(e.onGround)for(const p of this.pads)if(Math.abs(e.pos.y-p.y)<.7&&Math.hypot(e.pos.x-p.x,e.pos.z-p.z)<p.r){e.vel.y=p.vy;if(p.vx||p.vz){e.vel.x=p.vx;e.vel.z=p.vz}e.onGround=false;e.airT=1;e.padT=.7;e.bounced=true;break}
  }
  /* --- bake & build --- */
  light(px,py,pz,nx,ny,nz,near,out){ // lamp light arriving at a point
    for(const l of this.lamps){let dx=l.x-px,dy=l.y-py,dz=l.z-pz;const d=Math.hypot(dx,dy,dz);if(d>l.rad)continue;dx/=d;dy/=d;dz/=d;
      const nl=nx*dx+ny*dy+nz*dz;if(nl<=-.2)continue;const f=1-d/l.rad;let k=(Math.max(0,nl)*.85+.15)*f*f/(1+d*d*.12);if(k<.004)continue;
      let vis=1;for(const p of near)if(rayPrim(p,px,py,pz,dx,dy,dz,d-.25,null)<d-.25){vis=.12;break}
      out[0]+=l.r*k*vis;out[1]+=l.g*k*vis;out[2]+=l.b*k*vis}
  }
  bake(pos,nor,col,glow){
    const n=pos.length/3,lit=new Float32Array(n*3),o=[0,0,0],D=World.dirs,cell=this.grid||(this.grid=this.makeGrid());const hasLamps=this.lamps.length>0;
    for(let i=0;i<n;i++){
      const nx=nor[i*3],ny=nor[i*3+1],nz=nor[i*3+2],px=pos[i*3]+nx*.07,py=pos[i*3+1]+ny*.07,pz=pos[i*3+2]+nz*.07;
      const near=cell(px,pz);if(!near)continue;
      let occ=0,w=0;const inside=py<.02&&ny<.5;
      for(const q of D){const dt=q[0]*nx+q[1]*ny+q[2]*nz;if(dt<.15)continue;w+=dt;let t=2.6;if(q[1]<0&&py>0){const g=-py/q[1];if(g<t)t=g}
        for(const p of near){const h=rayPrim(p,px,py,pz,q[0],q[1],q[2],t,null);if(h<t){t=h;if(t<=0)break}}
        occ+=dt*(1-t/2.6)}
      const ao=inside?.4:1-.72*Math.pow(occ/(w||1),.8);col[i*3]*=ao;col[i*3+1]*=ao;col[i*3+2]*=ao;
      if(hasLamps&&!glow){o[0]=o[1]=o[2]=0;this.light(px,py,pz,nx,ny,nz,near,o);lit[i*3]=o[0];lit[i*3+1]=o[1];lit[i*3+2]=o[2]}
    }
    return lit;
  }
  makeGrid(){const S=3,R=2.7,m=new Map();for(const p of this.prims){for(let a=Math.floor((p.bx0-R)/S);a<=Math.floor((p.bx1+R)/S);a++)for(let b=Math.floor((p.bz0-R)/S);b<=Math.floor((p.bz1+R)/S);b++){const k=a*4096+b;let l=m.get(k);if(!l)m.set(k,l=[]);l.push(p)}}
    const none=[];return(x,z)=>Math.abs(x)>this.bx+14||Math.abs(z)>this.bz+14?null:m.get(Math.floor(x/S)*4096+Math.floor(z/S))||none}
  finish(){
    for(const[name,b]of this.batch){
      const M=b.M,g=new THREE.BufferGeometry(),lit=b.glow||b.far?null:this.bake(b.pos,b.nor,b.col,false);
      g.setAttribute('position',new THREE.Float32BufferAttribute(b.pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(b.nor,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(b.col,3));
      if(lit)g.setAttribute('aLight',new THREE.BufferAttribute(lit,3));
      g.setIndex(b.idx);const m=new THREE.Mesh(g,M);m.castShadow=!M.userData.noCast&&!b.far;m.receiveShadow=!b.glow&&!b.far;m.frustumCulled=false;this.add(m);
    }
    this.batch.clear();
  }
  groundMesh(mat,size,seg,holeFn){
    const g=new THREE.PlaneGeometry(size[0],size[1],Math.round(size[0]/seg),Math.round(size[1]/seg));g.rotateX(-Math.PI/2);
    const n=g.attributes.position.count,col=new Float32Array(n*3).fill(1),lit=this.bake(g.attributes.position.array,g.attributes.normal.array,col,false);
    g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('aLight',new THREE.BufferAttribute(lit,3));
    const m=new THREE.Mesh(g,mat);m.receiveShadow=true;this.add(m);return m;
  }
  lampAt(x,y,z,out){out[0]=out[1]=out[2]=0;const near=this.grid?this.grid(x,z)||[]:[];for(const l of this.lamps){const dx=l.x-x,dy=l.y-y,dz=l.z-z,d=Math.hypot(dx,dy,dz);if(d>l.rad)continue;const f=1-d/l.rad,k=.6*f*f/(1+d*d*.12);let v=1;for(const p of near)if(rayPrim(p,x,y,z,dx/d,dy/d,dz/d,d-.3,null)<d-.3){v=.15;break}out[0]+=l.r*k*v;out[1]+=l.g*k*v;out[2]+=l.b*k*v}return out}
  dispose(){this.scene.remove(this.root);this.root.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.isInstancedMesh)o.dispose()})}
}
World.dirs=(()=>{const a=[],n=26,g=Math.PI*(3-Math.sqrt(5));for(let i=0;i<n;i++){const y=1-(i+.5)/n*2,r=Math.sqrt(1-y*y);a.push([Math.cos(g*i)*r,y,Math.sin(g*i)*r])}return a})();

/* ---------- navigation ---------- */
export class Nav{
  constructor(w){
    this.w=w;const nx=this.nx=Math.floor(w.bx)*2+1,nz=this.nz=Math.floor(w.bz)*2+1;this.ox=-Math.floor(w.bx);this.oz=-Math.floor(w.bz);
    const X=[],Y=[],Z=[],cells=this.cells=new Array(nx*nz);
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
      const x=this.ox+i,z=this.oz+j,L=cells[j*nx+i]=[];if(Math.abs(x)>w.bx-.6||Math.abs(z)>w.bz-.6)continue;
      const hs=[0];for(const p of w.prims)if(pushOut(p,x,z,.02))hs.push(topAt(p,x,z));hs.sort((a,b)=>a-b);let last=-9;
      for(const h of hs){if(h-last<.25)continue;if(!w.free(x,h,z,.46,EH,STEP*.9))continue;last=h;L.push(X.length);X.push(x);Y.push(h);Z.push(z)}
    }
    const N=X.length;this.X=X;this.Y=Y;this.Z=Z;this.adj=[];
    for(let a=0;a<N;a++){const out=[],i=X[a]-this.ox,j=Z[a]-this.oz;
      for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){if(!di&&!dj)continue;const ii=i+di,jj=j+dj;if(ii<0||jj<0||ii>=nx||jj>=nz)continue;
        for(const b of cells[jj*nx+ii]){const dy=Y[b]-Y[a];if(dy>1.4||dy<-7)continue;const mx=(X[a]+X[b])/2,mz=(Z[a]+Z[b])/2;
          if(!w.free(mx,Math.max(Y[a],Y[b]),mz,.4,EH,.65))continue;
          if(dy>.62&&di&&dj)continue;
          out.push(b,Math.hypot(di,dj)+(dy>.62?2.5:dy<-1?1:0))}}
      this.adj.push(out)}
    // keep only the biggest region that can be reached from open ground
    let best=null;const seen=new Uint8Array(N);
    for(let s=0;s<N;s++){if(seen[s]||Y[s]>.1)continue;const q=[s],set=new Uint8Array(N);set[s]=1;seen[s]=1;for(let k=0;k<q.length;k++){const A=this.adj[q[k]];for(let i=0;i<A.length;i+=2)if(!set[A[i]]){set[A[i]]=1;seen[A[i]]=1;q.push(A[i])}}if(!best||q.length>best.length)best=q;if(best.length>N*.6)break}
    this.nodes=best||[];this.ok=new Uint8Array(N);for(const a of this.nodes)this.ok[a]=1;
    this.g=new Float32Array(N);this.from=new Int32Array(N);this.stamp=new Int32Array(N);this.done=new Int32Array(N);this.tick=0;
    this.high=this.nodes.filter(a=>Y[a]>1.8);
    // spawns: spread out, on open floor with some room around
    const open=this.nodes.filter(a=>this.adj[a].length>=14&&Y[a]<4);const sp=[];if(open.length){sp.push(open[(open.length*.1)|0]);while(sp.length<Math.min(20,open.length)){let bd=-1,bn=0;for(const a of open){let d=1e9;for(const s of sp)d=Math.min(d,Math.hypot(X[a]-X[s],Z[a]-Z[s]));if(d>bd){bd=d;bn=a}}sp.push(bn)}}
    this.spawns=sp.map(a=>[X[a],Y[a],Z[a]]);
  }
  nearest(x,y,z){let b=-1,bd=1e9;const i0=Math.round(x)-this.ox,j0=Math.round(z)-this.oz;for(let r=0;r<5&&b<0;r++)for(let j=j0-r;j<=j0+r;j++)for(let i=i0-r;i<=i0+r;i++){if(i<0||j<0||i>=this.nx||j>=this.nz)continue;for(const a of this.cells[j*this.nx+i]){if(!this.ok[a])continue;const d=Math.hypot(this.X[a]-x,(this.Y[a]-y)*2.5,this.Z[a]-z);if(d<bd){bd=d;b=a}}}return b}
  path(a,b){
    if(a<0||b<0)return null;const T=++this.tick,{X,Y,Z,g,from,stamp,done,adj}=this,H=[],F=[];
    const push=(n,f)=>{let i=H.length;H.push(n);F.push(f);while(i){const p=(i-1)>>1;if(F[p]<=f)break;H[i]=H[p];F[i]=F[p];i=p}H[i]=n;F[i]=f};
    const pop=()=>{const r=H[0],n=H.pop(),f=F.pop();const L=H.length;if(L){let i=0;for(;;){let c=2*i+1;if(c>=L)break;if(c+1<L&&F[c+1]<F[c])c++;if(F[c]>=f)break;H[i]=H[c];F[i]=F[c];i=c}H[i]=n;F[i]=f}return r};
    const h=n=>Math.hypot(X[n]-X[b],Z[n]-Z[b])+Math.abs(Y[n]-Y[b])*.5;
    g[a]=0;stamp[a]=T;from[a]=-1;push(a,h(a));let it=0;
    while(H.length&&it++<5000){const n=pop();if(n===b){const o=[];for(let c=b;c>=0;c=from[c])o.push(c);return o.reverse()}if(done[n]===T)continue;done[n]=T;const A=adj[n];
      for(let i=0;i<A.length;i+=2){const m=A[i],ng=g[n]+A[i+1];if(stamp[m]!==T||ng<g[m]-1e-4){g[m]=ng;stamp[m]=T;from[m]=n;push(m,ng+h(m))}}}
    return null;
  }
  clear(x0,y0,z0,x1,y1,z1){if(Math.abs(y1-y0)>.4)return false;const d=Math.hypot(x1-x0,z1-z0),n=Math.ceil(d/.45);for(let i=1;i<=n;i++){const t=i/n,x=lerp(x0,x1,t),z=lerp(z0,z1,t),y=lerp(y0,y1,t);if(!this.w.free(x,y,z,.46,EH,.45))return false;if(this.w.floor(x,z,y+.6)<y-.6)return false}return true}
}
