// look.js — painted textures with matching bump maps, materials, skies, and the camera-style finishing pass (glow, light shafts, colour grade).
import * as THREE from 'three';
import {rng,clamp,lerp} from './kit.js';

/* ---------- tileable noise ---------- */
function noiseField(n,cells,seed){const R=rng(seed),g=new Float32Array(cells*cells);for(let i=0;i<g.length;i++)g[i]=R();const o=new Float32Array(n*n);
  for(let y=0;y<n;y++){const fy=y*cells/n,y0=fy|0,ty=fy-y0,sy=ty*ty*(3-2*ty),a=y0*cells,b=((y0+1)%cells)*cells;for(let x=0;x<n;x++){const fx=x*cells/n,x0=fx|0,tx=fx-x0,sx=tx*tx*(3-2*tx),x1=(x0+1)%cells;const p=g[a+x0]+(g[a+x1]-g[a+x0])*sx,q=g[b+x0]+(g[b+x1]-g[b+x0])*sx;o[y*n+x]=p+(q-p)*sy}}return o}
function fbm(n,cells,oct,seed){const o=new Float32Array(n*n);let a=.5,t=0;for(let k=0;k<oct&&cells<=n;k++){const f=noiseField(n,cells,seed+k*17);for(let i=0;i<o.length;i++)o[i]+=f[i]*a;t+=a;a*=.5;cells*=2}for(let i=0;i<o.length;i++)o[i]/=t;return o}
// fn(x,y,i) returns [brightness, height, roughness, r?,g?,b?] for every pixel
function surface(n,fn,bump=2,aniso=8){
  const c=[0,1,2].map(()=>{const e=document.createElement('canvas');e.width=e.height=n;return e}),x=c.map(e=>e.getContext('2d')),d=x.map(e=>e.createImageData(n,n)),H=new Float32Array(n*n);
  for(let j=0,i=0;j<n;j++)for(let k=0;k<n;k++,i++){const v=fn(k,j,i),q=i*4,b=v[0]*255;H[i]=v[1];d[0].data[q]=b*(v[3]??1);d[0].data[q+1]=b*(v[4]??1);d[0].data[q+2]=b*(v[5]??1);d[0].data[q+3]=255;d[2].data[q]=255;d[2].data[q+1]=v[2]*255;d[2].data[q+2]=(v[6]??1)*255;d[2].data[q+3]=255}
  for(let j=0,i=0;j<n;j++)for(let k=0;k<n;k++,i++){const l=H[j*n+(k+n-1)%n],r=H[j*n+(k+1)%n],u=H[((j+n-1)%n)*n+k],w=H[((j+1)%n)*n+k];const nx=(l-r)*bump*n/256,ny=(w-u)*bump*n/256,L=Math.hypot(nx,ny,1),q=i*4;d[1].data[q]=(nx/L*.5+.5)*255;d[1].data[q+1]=(ny/L*.5+.5)*255;d[1].data[q+2]=(1/L*.5+.5)*255;d[1].data[q+3]=255}
  return c.map((e,i)=>{x[i].putImageData(d[i],0,0);const t=new THREE.CanvasTexture(e);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=aniso;if(!i)t.colorSpace=THREE.SRGBColorSpace;return t});
}
const seam=(v,n,w)=>{const m=((v%n)+n)%n;return Math.min(m,n-m)<w?1-Math.min(m,n-m)/w:0};
const S=512,cache={};
const PAINT={
  plaster(){const a=fbm(S,8,5,3),b=fbm(S,64,3,9);return surface(S,(x,y,i)=>[.86+a[i]*.16-(b[i]>.72?.05:0),a[i]*2+b[i]*.8,.78+b[i]*.18],1.6)},
  plain(){const a=fbm(S,32,4,5);return surface(S,(x,y,i)=>[.95+a[i]*.06,a[i]*.5,.5+a[i]*.25],.7)},
  wood(){const a=fbm(S,4,5,21),b=noiseField(S,128,8),k=fbm(S,8,3,77);const N=4,w=S/N;return surface(S,(x,y,i)=>{const pl=(y/w)|0,sh=((pl*197)%S),xx=(x+sh)%S,f=a[(y*S+((xx>>2)))%(S*S)],gr=.5+.5*Math.sin((y+f*70+Math.sin(xx/S*6.283)*4)*.55+pl*9),e=seam(y,w,3),j=seam(xx+pl*170,S,2.5);const tone=[.86,.97,.79,.92][pl];const v=tone*(.8+gr*.14+b[i]*.07+k[i]*.1)*(1-.42*Math.max(e,j));return[clamp(v,0,1),gr*.4+b[i]*.3-Math.max(e,j)*2.4,.6+gr*.2+b[i]*.1]},1.5)},
  brick(){const a=fbm(S,16,4,4),b=noiseField(S,128,6);const bh=64,bw=128;const R=rng(5),t=[...Array(64)].map(()=>R());return surface(S,(x,y,i)=>{const r=(y/bh)|0,ox=x+(r%2)*bw/2,c=((ox%S)/bw)|0,e=Math.max(seam(y+a[i]*6,bh,6),seam(ox+a[i]*6,bw,6)),m=e>.25;const v=m?.66+b[i]*.14:.62+t[(r*7+c*3)%64]*.3+a[i]*.16;return[clamp(v,0,1),m?0:2.4+a[i]*2.4+b[i]*.5,.82+b[i]*.12,m?1:1,m?.98:.95,m?.95:.92]},1.7)},
  stone(){const a=fbm(S,8,6,14),b=noiseField(S,128,3);const R=rng(8),t=[...Array(64)].map(()=>R());const bh=128;return surface(S,(x,y,i)=>{const r=(y/bh)|0,bw=[170.67,128,256,170.67][r],ox=x+[0,60,30,90][r],c=((ox%S)/bw)|0,e=Math.max(seam(y+a[i]*18,bh,9),seam(ox+a[i]*18,bw,9)),m=e>.2;return[clamp(m?.5+a[i]*.2:.66+t[r*5+c]*.22+(a[i]-.5)*.36+b[i]*.05,0,1),m?0:3+a[i]*5+b[i]*.5,.84+b[i]*.12]},1.4)},
  concrete(){const a=fbm(S,4,6,31),b=noiseField(S,256,12),c=fbm(S,16,4,2);return surface(S,(x,y,i)=>{const cr=Math.abs(a[i]-.5)<.006?1:0,j=Math.max(seam(x,S/2,3),seam(y,S/2,3));return[clamp(.74+a[i]*.26+(b[i]-.5)*.08-cr*.1-j*.16,0,1),c[i]*1.2+b[i]*.5-cr-j*2,.8+b[i]*.15-(c[i]>.6?.15:0)]},1.3)},
  metal(){const a=fbm(S,8,5,41),s=noiseField(S,256,4);const R=rng(3),sc=[...Array(26)].map(()=>[R()*S,R()*S,R()*3.14,20+R()*80]);const k=new Float32Array(S*S);for(const[q,w,g,l]of sc)for(let t=0;t<l;t++){const X=(q+Math.cos(g)*t)&511,Y=(w+Math.sin(g)*t)&511;k[Y*S+X]=1}
    return surface(S,(x,y,i)=>{const st=s[(y*S+(x>>4))%(S*S)];const ru=a[i]>.66?(a[i]-.66)*4:0;return[clamp(.84+st*.1+a[i]*.08+k[i]*.1-ru*.4,0,1),st*.25-k[i]*.9+ru,clamp(.3+a[i]*.22+ru*.5+k[i]*.1,0,1),1,1-ru*.25,1-ru*.45,1-ru*.7]},.8)},
  sheet(){const a=fbm(S,8,5,51),b=noiseField(S,128,9);return surface(S,(x,y,i)=>{const w=Math.sin(x/S*Math.PI*2*16),ru=a[i]>.62?(a[i]-.62)*3.4:0;return[clamp(.8+w*.1+b[i]*.06-ru*.45,0,1),w*3.4,clamp(.42+a[i]*.2+ru*.5,0,1),1,1-ru*.4,1-ru*.7,.7-ru*.6]},1.1)},
  tile(){const a=fbm(S,8,4,61);const R=rng(9),t=[...Array(64)].map(()=>R());const n=128;return surface(S,(x,y,i)=>{const e=Math.max(seam(x,n,5),seam(y,n,5)),m=e>.1,c=(((y/n)|0)*4+((x/n)|0));return[m?.62:.9+t[c]*.1,m?0:3+a[i]*.6,m?.9:.14+t[c]*.1]},1.2)},
  shingle(){const a=fbm(S,16,4,71),R=rng(12),t=[...Array(64)].map(()=>R());const h=64,w=64;return surface(S,(x,y,i)=>{const r=(y/h)|0,ox=x+(r%2)*32,c=((ox%S)/w)|0,f=(y%h)/h,e=seam(ox,w,4);return[clamp((.6+t[(r*8+c)%64]*.3+a[i]*.14)*(1-e*.45)*(f>.9?.55:1),0,1),(1-f)*0+f*4-e*2+a[i],.85]},1.5)},
  bark(){const a=fbm(S,8,5,81);return surface(S,(x,y,i)=>{const f=Math.abs(Math.sin(x/S*Math.PI*18+a[i]*9));return[.5+f*.35+a[i]*.2,f*4+a[i]*2,.92]},1.4)},
  fabric(){const a=fbm(S,8,3,15);return surface(S,(x,y,i)=>{const w=((x>>2)+(y>>2))%2;return[.86+w*.08+a[i]*.08,w*1.4+a[i],.94]},1)},
  straw(){const s=noiseField(S,256,7),a=fbm(S,8,4,17);return surface(S,(x,y,i)=>{const v=s[(y*S+((x+(a[i]*30|0))>>5))%(S*S)];return[clamp(.55+v*.45+a[i]*.12,0,1),v*4,.95]},1.5)},
  marble(){const a=fbm(S,4,6,19),b=fbm(S,8,5,23),c=noiseField(S,256,3);return surface(S,(x,y,i)=>{const v=Math.pow(1-Math.abs(Math.sin(a[i]*13+b[i]*4)),7),w=Math.pow(1-Math.abs(Math.sin(b[i]*17)),10);return[clamp(.93-v*.34-w*.2+c[i]*.03,0,1),.2,.1+v*.1]},.2)},
  rock(){const a=fbm(S,4,6,37),b=noiseField(S,128,5),c=fbm(S,8,5,91);return surface(S,(x,y,i)=>{const st=.5+.5*Math.sin((y/S*6+a[i]*1.6)*6.283),cr=Math.pow(1-Math.abs(c[i]-.5)*2,14);return[clamp(.66+a[i]*.26+st*.1+(b[i]-.5)*.05-cr*.22,0,1),a[i]*6+st*1.6-cr*3+b[i]*.4,.9]},1.5)},
  snow(){const a=fbm(S,4,5,33),b=noiseField(S,256,5);return surface(S,(x,y,i)=>[clamp(.9+a[i]*.08+b[i]*.03,0,1),a[i]*7+b[i]*.5,.6+b[i]*.3],1.1)},
  turf(){const a=fbm(S,8,4,35),b=noiseField(S,256,5),s=noiseField(S,128,6);return surface(S,(x,y,i)=>{const v=s[(((y>>2)*S)+x)%(S*S)];return[clamp(.55+a[i]*.35+b[i]*.18+v*.12,0,1),v*3+b[i]*2+a[i]*2,.95]},1.3)},
  dirt(){const a=fbm(S,8,6,37),b=noiseField(S,128,5),p=noiseField(S,64,11);return surface(S,(x,y,i)=>{const st=p[i]>.8?(p[i]-.8)*5:0;return[clamp(.6+a[i]*.4+(b[i]-.5)*.1+st*.14,0,1),a[i]*5+b[i]+st*4,.94-st*.2]},1.3)},
  asphalt(){const a=fbm(S,4,5,39),b=noiseField(S,256,5),c=noiseField(S,256,15);return surface(S,(x,y,i)=>[clamp(.62+a[i]*.3+(b[i]-.5)*.22,0,1),b[i]*2+c[i],clamp(.2+a[i]*1.1-.1,.08,.95)],.9)}
};
export const tex=k=>cache[k]||(cache[k]=PAINT[k]());

/* ---------- materials ---------- */
const uTime={value:0};export const shared={uTime};
// lets lamp light that was baked into geometry glow on the surface; optional wind sway
export function lampLit(m,o={}){
  m.onBeforeCompile=s=>{
    s.uniforms.uTime=uTime;if(o.detail)s.uniforms.uDetail={value:o.detail};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 aLight;varying vec3 vLight;uniform float uTime;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvLight=aLight;'+(o.wind?`\n#ifdef USE_INSTANCING\nvec3 ip=instanceMatrix[3].xyz;\n#else\nvec3 ip=vec3(0.);\n#endif\nfloat wv=sin(uTime*1.7+ip.x*.35+ip.z*.5)+.5*sin(uTime*3.9+ip.x*1.3+ip.z);transformed.x+=wv*${o.wind.toFixed(3)}*max(0.,transformed.y);transformed.z+=wv*${(o.wind*.5).toFixed(3)}*max(0.,transformed.y);`:''));
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vLight;'+(o.detail?'uniform sampler2D uDetail;':''))
      .replace('#include <map_fragment>','#include <map_fragment>'+(o.detail?`\n{vec3 dt=texture2D(uDetail,vMapUv*${o.rep.toFixed(2)}).rgb;vec3 d2=texture2D(uDetail,vMapUv.yx*${(o.rep*.23).toFixed(2)}).rgb;diffuseColor.rgb*=dt*mix(vec3(1.),d2,.6)*${(o.lift||1.5).toFixed(2)};}`:''))
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vLight;');
  };
  m.customProgramCacheKey=()=>'L'+(o.wind||0)+(o.detail?'d'+o.rep+'_'+(o.lift||1.5):'');return m;
}
export function makeMats(){
  const mk=(name,t,p={},uv=.25)=>{const o={vertexColors:true,...p};if(t){const[a,b,c]=tex(t);o.map=a;o.normalMap=b;o.roughnessMap=c;if(p.metalness)o.metalnessMap=c;o.roughness=p.roughness??1}const m=lampLit(new THREE.MeshStandardMaterial(o));m.userData.uv=uv;m.name=name;return m};
  const defs={
    plaster:()=>mk('plaster','plaster'),paint:()=>mk('paint','plain',{},.2),gloss:()=>mk('gloss','plain',{roughness:.35},.2),wood:()=>mk('wood','wood',{},.38),brick:()=>mk('brick','brick',{},.42),stone:()=>mk('stone','stone',{},.3),
    concrete:()=>mk('concrete','concrete',{},.2),metal:()=>mk('metal','metal',{metalness:.85,roughness:1},.35),steel:()=>mk('steel','metal',{metalness:1,roughness:.6},.2),sheet:()=>mk('sheet','sheet',{metalness:.6},.32),
    tile:()=>mk('tile','tile',{},.3),shingle:()=>mk('shingle','shingle',{},.4),bark:()=>mk('bark','bark',{},.4),fabric:()=>mk('fabric','fabric',{side:THREE.DoubleSide},.5),straw:()=>mk('straw','straw',{},.4),marble:()=>mk('marble','marble',{},.08),
    snow:()=>mk('snow','snow',{},.15),dirt:()=>mk('dirt','dirt',{},.2),rock:()=>mk('rock','rock',{normalScale:new THREE.Vector2(1.1,1.1)},.11),leaf:()=>mk('leaf','turf',{},.35),asphalt:()=>mk('asphalt','asphalt',{},.2),
    glass:()=>{const m=lampLit(new THREE.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:.32,roughness:.04,metalness:.1,depthWrite:false}));m.userData={uv:.2,noCast:true};return m},
    ice:()=>{const m=lampLit(new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.12,metalness:0,clearcoat:1,transparent:true,opacity:.86,normalMap:tex('snow')[1]}));m.userData={uv:.2};return m},
    glow:()=>{const m=new THREE.MeshBasicMaterial({vertexColors:true,fog:false});m.userData={uv:.2,glow:true,noCast:true};return m}
  };
  const made={};return new Proxy(made,{get(o,k){if(k in o)return o[k];if(typeof k==='string'&&defs[k])return o[k]=defs[k]()}});
}
// A ground whose colours are hand painted over the arena, with fine detail tiled on top
export function groundMat(painter,detail,size,o={}){
  const n=o.res||2048,c=document.createElement('canvas');c.width=n;c.height=Math.round(n*size[1]/size[0]);const g=c.getContext('2d');
  g.scale(n/size[0],n/size[0]);g.translate(size[0]/2,size[1]/2);painter(g,rng(o.seed||4));
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
  const[a,b,r]=tex(detail),rep=size[0]/(o.tile||5);const nm=b.clone();nm.repeat.set(rep,rep*size[1]/size[0]);nm.needsUpdate=true;
  const p={map:t,normalMap:nm,vertexColors:true,roughness:o.rough??1,metalness:o.metal||0,normalScale:new THREE.Vector2(o.bump||1,o.bump||1)};
  if(o.wet){const rr=r.clone();rr.repeat.set(rep*.3,rep*.3);rr.needsUpdate=true;p.roughnessMap=rr}
  return lampLit(new THREE.MeshStandardMaterial(p),{detail:a,rep,lift:o.lift});
}
export function paintNoise(g,R,n,area,cols,smin,smax,al){for(let i=0;i<n;i++){g.globalAlpha=al*(.4+R()*.6);g.fillStyle=cols[(R()*cols.length)|0];g.beginPath();g.ellipse((R()-.5)*area[0],(R()-.5)*area[1],smin+R()*(smax-smin),(smin+R()*(smax-smin))*.7,R()*3,0,7);g.fill()}g.globalAlpha=1}
export function sign(text,o={}){ // a lit sign face
  const c=document.createElement('canvas');c.width=o.w||512;c.height=o.h||128;const g=c.getContext('2d');if(o.bg){g.fillStyle=o.bg;g.fillRect(0,0,c.width,c.height)}
  if(o.draw)o.draw(g,c.width,c.height);else{g.font=`${o.weight||400} ${o.size||90}px ${o.font||'"Bowlby One","Arial Black",sans-serif'}`;g.textAlign='center';g.textBaseline='middle';g.fillStyle=o.color||'#fff';if(o.neon){g.shadowColor=o.color;g.shadowBlur=18;g.lineWidth=o.neon;g.strokeStyle=o.color;g.lineJoin='round';g.strokeText(text,c.width/2,c.height/2+4);g.shadowBlur=0;g.strokeStyle='#fff';g.lineWidth=o.neon*.35;g.strokeText(text,c.width/2,c.height/2+4)}else g.fillText(text,c.width/2,c.height/2+4)}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
  const m=o.lit?new THREE.MeshBasicMaterial({map:t,transparent:!o.bg,color:new THREE.Color(o.lit,o.lit,o.lit),side:THREE.DoubleSide,fog:false,depthWrite:!!o.bg}):new THREE.MeshStandardMaterial({map:t,transparent:!o.bg,roughness:.7,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2});
  return m;
}

/* ---------- sky ---------- */
export function makeSky(s){
  const col=c=>new THREE.Color(c);
  const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,depthTest:false,fog:false,uniforms:{top:{value:col(s.top)},mid:{value:col(s.mid)},low:{value:col(s.low)},sunC:{value:col(s.sun)},sunD:{value:new THREE.Vector3(...s.dir).normalize()},cloud:{value:new THREE.Vector4(s.cloud??.5,s.stars||0,s.aurora||0,s.disc??1)},cl:{value:col(s.cloudCol||'#ffffff')},cd:{value:col(s.cloudDark||'#93a7bd')},uTime,gain:{value:s.gain||1}},
    vertexShader:'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader:`varying vec3 d;uniform vec3 top,mid,low,sunC,sunD,cl,cd;uniform vec4 cloud;uniform float uTime,gain;
    float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
    void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(low,mid,smoothstep(0.,.22,y));c=mix(c,top,smoothstep(.12,.75,y));
      float s=max(dot(v,sunD),0.);c+=sunC*(pow(s,6.)*.16+pow(s,60.)*.35)*cloud.w;
      if(cloud.y>0.&&v.y>0.){vec2 q=v.xz/(v.y+.35)*42.;vec2 i=floor(q);float r=h(i);vec2 o=vec2(h(i+7.),h(i+13.))*.7+.15;float tw=.6+.4*sin(uTime*2.+r*60.);c+=cloud.y*step(.9,r)*smoothstep(.09*r,0.,length(fract(q)-o))*tw*smoothstep(0.,.25,v.y)*2.;}
      if(cloud.z>0.&&v.y>0.02){vec2 q=v.xz/(v.y+.25);float w=fb(q*.8+uTime*.015);float b=0.;for(int k=0;k<3;k++){float f=float(k);float l=q.y*.7+sin(q.x*1.1+f*2.1+uTime*.05)*.6+w*1.6-1.1+f*.55;b+=exp(-l*l*9.)*(.6+.5*n(vec2(q.x*9.+uTime*.3,f)));}vec3 au=mix(vec3(.08,1.,.5),vec3(.5,.18,1.),smoothstep(.1,.7,v.y));c+=au*b*cloud.z*smoothstep(.02,.25,v.y)*.75;}
      if(cloud.x>0.&&v.y>0.01){vec2 q=v.xz/(v.y+.12)*.62+uTime*.003;float f=fb(q*1.3);float e=smoothstep(1.-cloud.x*.9,1.28-cloud.x*.5,f+.22*fb(q*4.));float li=fb(q*1.3+sunD.xz*.16);vec3 cc=mix(cl,cd,clamp((li-f)*2.2+.55,0.,1.));cc+=sunC*pow(s,5.)*.45*cloud.w;c=mix(c,cc,e*smoothstep(.01,.16,v.y)*.94);}
      c+=sunC*smoothstep(.99935,.9997,s)*18.*cloud.w;
      if(v.y<0.)c=mix(low,low*.55,smoothstep(0.,-.4,v.y));
      gl_FragColor=vec4(c*gain,1.);}`});
  const k=new THREE.Mesh(new THREE.SphereGeometry(1,40,24),m);k.scale.setScalar(100);k.frustumCulled=false;k.renderOrder=-10;return k;
}

/* ---------- finishing pass ---------- */
const FSV='varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Finish{
  constructor(r){
    this.r=r;this.cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));this.quad.frustumCulled=false;this.sc=new THREE.Scene();this.sc.add(this.quad);
    const mk=(f,u)=>new THREE.ShaderMaterial({vertexShader:FSV,fragmentShader:'varying vec2 u;'+f,uniforms:u,depthTest:false,depthWrite:false});
    this.down=mk(`uniform sampler2D t;uniform vec2 px;uniform float first;vec3 g(vec2 o){vec3 c=min(texture2D(t,u+o*px).rgb,vec3(24.));if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.95,2.1,l);}return c;}
      void main(){vec3 c=g(vec2(0))*.25;c+=(g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.125;c+=(g(vec2(-2,0))+g(vec2(2,0))+g(vec2(0,-2))+g(vec2(0,2)))*.0625;gl_FragColor=vec4(c,1.);}`,{t:{value:null},px:{value:new THREE.Vector2()},first:{value:0}});
    this.up=mk(`uniform sampler2D t,b;uniform vec2 px;uniform float k;void main(){vec3 c=texture2D(t,u).rgb*4.;c+=(texture2D(t,u+vec2(px.x,0)).rgb+texture2D(t,u-vec2(px.x,0)).rgb+texture2D(t,u+vec2(0,px.y)).rgb+texture2D(t,u-vec2(0,px.y)).rgb)*2.;c+=texture2D(t,u+px).rgb+texture2D(t,u-px).rgb+texture2D(t,u+vec2(px.x,-px.y)).rgb+texture2D(t,u+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c/16.*k+texture2D(b,u).rgb,1.);}`,{t:{value:null},b:{value:null},px:{value:new THREE.Vector2()},k:{value:1}});
    this.comp=mk(`uniform sampler2D t,b,s;uniform float bloom,expo,sat,con,vig,hurt,time,rays;uniform vec2 sun;uniform vec3 tint;
      vec3 aces(vec3 c){c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*(c/.6);c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}
      void main(){vec3 c=texture2D(t,u).rgb;c+=texture2D(b,u).rgb*bloom;
        if(rays>.001){vec2 d=(sun-u)/18.;vec2 p=u;float w=1.;vec3 r=vec3(0);for(int i=0;i<18;i++){p+=d;r+=texture2D(s,p).rgb*w;w*=.93;}c+=r/18.*rays;}
        vec2 q=u-.5;float r2=dot(q,q);c*=1.-vig*smoothstep(.1,.62,r2);c*=expo*tint;c=aces(c);
        float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat);c=(c-.5)*con+.5;c=mix(c,vec3(.75,.05,.02)*(.4+l),hurt*smoothstep(.05,.45,r2));
        c=max(c,0.);c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
        c+=(fract(sin(dot(u*vec2(1920.,1080.)+time,vec2(12.9898,78.233)))*43758.5453)-.5)*.014;gl_FragColor=vec4(c,1.);}`,
      {t:{value:null},b:{value:null},s:{value:null},bloom:{value:.5},expo:{value:1},sat:{value:1.1},con:{value:1.05},vig:{value:.35},hurt:{value:0},time:{value:0},rays:{value:0},sun:{value:new THREE.Vector2()},tint:{value:new THREE.Color(1,1,1)}});
    this.mips=[];this.on=true;
  }
  size(w,h,samples){
    this.free();const o={type:THREE.HalfFloatType,magFilter:THREE.LinearFilter,minFilter:THREE.LinearFilter,depthBuffer:false,generateMipmaps:false};
    this.main=new THREE.WebGLRenderTarget(w,h,{...o,depthBuffer:true,samples});
    let a=w,b=h;for(let i=0;i<6;i++){a=Math.max(2,a>>1);b=Math.max(2,b>>1);this.mips.push({d:new THREE.WebGLRenderTarget(a,b,o),u:new THREE.WebGLRenderTarget(a,b,o),w:a,h:b})}
  }
  free(){if(this.main)this.main.dispose();for(const m of this.mips){m.d.dispose();m.u.dispose()}this.mips=[]}
  pass(m,t){this.quad.material=m;this.r.setRenderTarget(t);this.r.render(this.sc,this.cam)}
  run(){
    const M=this.mips,d=this.down.uniforms,k=this.up.uniforms;let src=this.main.texture,w=this.main.width,h=this.main.height;
    for(let i=0;i<M.length;i++){d.t.value=src;d.px.value.set(1/w,1/h);d.first.value=i?0:1;this.pass(this.down,M[i].d);src=M[i].d.texture;w=M[i].w;h=M[i].h}
    let up=M[M.length-1].d.texture;for(let i=M.length-2;i>=0;i--){k.t.value=up;k.b.value=M[i].d.texture;k.px.value.set(1/M[i+1].w,1/M[i+1].h);k.k.value=.82;this.pass(this.up,M[i].u);up=M[i].u.texture}
    const c=this.comp.uniforms;c.t.value=this.main.texture;c.b.value=up;c.s.value=M[2].d.texture;this.pass(this.comp,null);
  }
}
