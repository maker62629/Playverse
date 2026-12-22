// All GLSL for the space prototype.
const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
float ridge(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*(1.-abs(vn(p)*2.-1.));p=p*2.1+9.7;a*=.5;}return s;}
vec2 vor(vec3 p){vec3 i=floor(p),f=fract(p);float d=9.,id=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(float(x),float(y),float(z));
    vec3 c=i+g;vec3 r=g+vec3(h31(c),h31(c+31.),h31(c+67.))*.8+.1-f;float q=dot(r,r);if(q<d){d=q;id=h31(c+5.);}}
  return vec2(sqrt(d),id);}
`;

const PLANET_VS = `
varying vec3 vP,vO,vN,vW;varying vec2 vU;
void main(){vP=position;vO=normal;vU=uv;vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;

// One shader draws every kind of world; "k" picks the surface.
const PLANET_FS = `
precision highp float;
uniform mat4 modelMatrix;
uniform float k,pix,s,t,rim;uniform vec3 a,b,c,atm,uL;
varying vec3 vP,vO,vN,vW;varying vec2 vU;
${NOISE}
float seg(vec2 p,vec2 q,vec2 r){vec2 d=r-q;return length(p-q-d*clamp(dot(p-q,d)/dot(d,d),0.,1.));}
void main(){
  mat3 M=mat3(modelMatrix);
  vec3 L=normalize(uL-vW),N=normalize(vN),V=normalize(cameraPosition-vW),p=normalize(vP);
  if(pix>0.){float la=asin(clamp(p.y,-1.,1.)),lo=atan(p.z,p.x);
    la=(floor(la*pix/3.1416)+.5)*3.1416/pix;float m=max(4.,floor(2.*pix*cos(la)));
    lo=(floor(lo/6.2832*m)+.5)*6.2832/m;p=vec3(cos(la)*cos(lo),sin(la),cos(la)*sin(lo));N=normalize(M*p);}
  vec3 Lo=normalize(L*M),q=p+s*3.7,col=a,e=vec3(0.);
  float lat=asin(clamp(p.y,-1.,1.)),lon=atan(p.z,p.x),spec=0.,shade=1.;
  if(k<.5){ // land, sea and cloud
    float h=fbm(q*2.1+fbm(q*3.)*.7),h2=fbm((q+Lo*.035)*2.1+fbm(q*3.)*.7);
    float land=smoothstep(.49,.51,h);
    col=mix(a*(.65+h*.7),mix(b,c,smoothstep(.55,.72,h)),land);
    shade=1.+clamp((h-h2)*9.,-.5,.6)*land;spec=(1.-land)*.55;
    col=mix(col,vec3(.93,.96,1.),smoothstep(1.12,1.25,abs(lat)+h*.25));
    float cl=smoothstep(.52,.72,fbm(q*2.6+vec3(t*.02,0.,t*.01)+fbm(q*4.)*.8));
    col=mix(col,vec3(1.),cl*.8);spec*=1.-cl;
  }else if(k<1.5){ // gas bands and a storm
    float w=fbm(q*vec3(2.,3.,2.)+vec3(t*.015,0.,0.));
    float y=p.y*7.+w*2.4;float f=.5+.5*sin(y*1.9+s);
    col=mix(a,b,f);col=mix(col,c,smoothstep(.62,.95,.5+.5*sin(y*.83+2.+s*2.))*.75);
    col*=.82+.36*fbm(q*vec3(3.,18.,3.)+w*3.);
    vec3 sp=normalize(vec3(.75,-.32,.55));float d=length((p-sp)*vec3(1.,1.9,1.));
    float sw=smoothstep(.34,.2,d);col=mix(col,mix(c,vec3(1.),.35)*(.8+.3*sin(d*60.-t*.6)),sw*.85);
  }else if(k<2.5){ // cracked crust over a molten core
    float r=ridge(q*2.3+fbm(q*2.)*.6),n=fbm(q*5.);
    float cr=smoothstep(.70,.86,r);col=mix(a,b,n)*(.55+n);
    float fl=.75+.25*sin(t*.9+n*14.);e=c*cr*1.5*fl+vec3(1.,.9,.7)*smoothstep(.84,.93,r)*.8*fl;
    float h2=ridge((q+Lo*.03)*2.3+fbm(q*2.)*.6);shade=1.+clamp((h2-r)*3.,-.4,.5);
  }else if(k<3.5){ // snow and ice
    float r=ridge(q*2.7),h2=ridge((q+Lo*.035)*2.7);
    col=mix(b,a,smoothstep(.42,.62,r));col=mix(col,c,smoothstep(.40,.34,r)*.85);
    shade=1.+clamp((r-h2)*5.,-.55,.5);spec=.25;
  }else if(k<4.5){ // circuit board
    vec2 g=vec2(lon*24./6.2832,lat*16./3.1416);vec2 i=floor(g),f=fract(g)-.5;
    float r=h31(vec3(i,s+1.)),w=.07;float tr=0.;
    if(r<.38)tr=step(abs(f.y),w);else if(r<.72)tr=step(abs(f.x),w);else if(r<.86)tr=max(step(abs(f.y),w)*step(f.x,0.),step(abs(f.x),w)*step(f.y,0.));
    float pad=smoothstep(.26,.22,length(f))*step(.86,r);float hole=smoothstep(.1,.13,length(f));
    col=mix(a*(.8+.3*vn(p*20.)),b,max(tr*.7,pad*hole));
    float pu=smoothstep(.9,1.,sin(g.x*.9+g.y*.6-t*1.3));e=c*(tr*(.22+pu*1.4)+pad*hole*.7);
    float chip=step(abs(lat),.24)*step(abs(abs(lon)-1.57),.3);
    if(chip>.5){col=vec3(.05,.07,.09);e=c*step(.86,max(abs(lat)/.24,abs(abs(lon)-1.57)/.3))*.9;}
  }else if(k<5.5){ // city lights
    vec2 g=vec2(lon*54./6.2832,lat*32./3.1416);float n=fbm(q*2.4),r=h31(vec3(floor(g*2.),s));
    vec2 f=fract(g);float st=max(step(.88,f.x),step(.88,f.y));float d=smoothstep(.36,.56,n);
    col=a*(.6+n);float on=step(.5,r)*(1.-st)*d;
    vec3 lc=mix(b,c,step(.72,h31(vec3(floor(g/3.),s+4.))));
    e=lc*on*(.45+r*.7)+b*st*d*.22;e+=c*smoothstep(.02,.0,abs(fract(lat*1.6+.1)-.5))*.35*d;
  }else if(k<6.5){ // quarry terraces and craters
    float h=fbm(q*2.)*9.;float f=fract(h);col=mix(a,b,fract(floor(h)*.37));
    shade=.72+.45*smoothstep(0.,.25,f);col*=.85+.3*fbm(q*9.);
    vec2 v=vor(q*2.2);float r=.2+.16*v.y;float in_=smoothstep(r,r-.05,v.x);
    col=mix(col,a*.45,in_*.8);col=mix(col,c,smoothstep(.05,.0,abs(v.x-r))*.75);
  }else if(k<7.5){ // golf ball
    vec3 d=normalize(p+Lo*.05);float v=vor(p*6.5).x,v2=vor(d*6.5).x;
    col=a;shade=.98+clamp((v2-v)*2.6,-.5,.35)*smoothstep(.55,.35,v);spec=.35;
    float bnd=smoothstep(.075,.055,abs(p.y));col=mix(col,b,bnd);e=b*bnd*.35;
    float gl=smoothstep(.02,.008,abs(abs(p.y)-.13));e+=c*gl*.8;col=mix(col,c,gl);
  }else if(k<8.5){ // donut
    float an=atan(vP.y,vP.x);float ed=-.03+.05*sin(an*9.)+.035*sin(an*5.+1.);
    float gz=smoothstep(ed-.015,ed+.015,vP.z);float n=fbm(vP*9.);
    col=mix(mix(b,b*.6,smoothstep(-.1,-.34,vP.z))*(.85+.3*n),a,gz);
    spec=gz*.5;shade=1.-.25*smoothstep(.05,0.,abs(vP.z-ed))*(1.-gz);
    vec3 g=vP*8.5;vec2 v=vor(g);vec3 i=floor(g);
    
    float bd=9.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 o=i+vec3(float(x),float(y),float(z));vec3 r=o+vec3(h31(o),h31(o+31.),h31(o+67.))*.8+.1-g;vec3 dd=normalize(vec3(h31(o+3.)-.5,h31(o+8.)-.5,.02));float w=length(r-dd*clamp(dot(r,dd),-.3,.3));if(w<bd){bd=w;v.y=h31(o+5.);}}float sp=smoothstep(.15,.11,bd)*gz*step(.1,vP.z);vec3 sc=.55+.45*cos(6.283*(v.y*3.+vec3(0.,.33,.67)));
    col=mix(col,sc,sp);
  }else if(k<9.5){ // blocks
    vec3 g=(vP-vO*.02)*5.;vec3 i=floor(g+.5),f=abs(fract(g+.5)-.5);
    float r=h31(i+s),h=length(i),n=vn(i*.34+6.3);
    vec3 gr=mix(a,a*.82,r);if(vO.y<.5&&abs(vP.y*5.-i.y)<.5&&vP.y*5.-i.y<.12+.12*h31(floor(vP*20.)))gr=b;
    col=h>4.2?gr:mix(b,vec3(.45,.46,.5),step(.66,n));
    if(n<.38&&h>3.4){col=c;spec=.4;}
    vec3 px=floor(vP*20.);col*=.84+.3*h31(px);
    vec3 ff=f*(1.-abs(vO));shade=1.-.28*step(.46,max(ff.x,max(ff.y,ff.z)));
  }else if(k<10.5){ // egg
    vec2 v=vor(q*1.75);float w=.36+.05*sin(atan(p.x,p.z)*7.)+.05*vn(q*8.);
    float yk=smoothstep(.215,.2,v.x),wh=smoothstep(w+.015,w-.015,v.x);
    col=a*(.94+.1*fbm(q*7.));float sk=step(.82,vn(q*26.));col=mix(col,a*.72,sk*.6);
    col=mix(col,vec3(1.),wh);shade=1.-.22*smoothstep(.04,0.,abs(v.x-w))*(1.-wh);
    col=mix(col,mix(b,c,smoothstep(.0,.2,v.x)*.6),yk);spec=.25+yk*.7;
  }else if(k<11.5){ // chrome pinball
    vec3 r=reflect(-V,N);float y=r.y+.12*fbm(r*3.);
    col=mix(vec3(.05,.06,.1),vec3(.75,.82,.9),smoothstep(-.05,.6,y));col=mix(col,vec3(.25,.28,.36),smoothstep(-.02,-.5,y));
    float l1=smoothstep(.045,.01,abs(y-.02)),l2=smoothstep(.03,.0,abs(y+.22)),l3=smoothstep(.03,0.,abs(r.x-.45+.2*y));
    e=a*l1*1.2+b*l2*1.1+c*l3*.8;spec=1.;shade=.8;
  }else if(k<12.5){ // equaliser / candlestick towers
    float nC=28.;float i=floor(lon/6.2832*nC),fx=fract(lon/6.2832*nC);
    float hh=.18+.75*vn(vec3(i*.55,s,t*.35))*vn(vec3(i*.21,s+9.,2.))*1.5;float y=lat*14.;
    float cell=step(.16,fx)*step(fx,.84)*step(.2,fract(y));
    float on=step(abs(floor(y)+.5)/14.,hh*.62)*cell;
    vec3 bc=s>5.?mix(b,c,step(.5,h31(vec3(i,3.,s)))):mix(b,c,smoothstep(0.,.55,abs(lat)));
    col=a*(1.+.25*cell);e=bc*on*.95;
  }else if(k<13.5){ // graph paper with the formula drawn on it
    vec2 u=vP.xy*vec2(vP.z<0.?-1.:1.,1.);vec2 g=abs(fract(u*5.)-.5);
    float gl=smoothstep(.46,.5,max(g.x,g.y)),ax=smoothstep(.02,.008,min(abs(u.x),abs(u.y)));
    float d=9.,dt=9.;
    if(s<.5){d=abs(u.y-(2.1*u.x*u.x-.42))/(1.+abs(4.2*u.x)*.6);dt=min(length(u-vec2(.447,0.)),length(u+vec2(.447,0.)));}
    else if(s<1.5){d=seg(u,vec2(-.5,-.38),vec2(.5,.36));dt=min(min(length(u-vec2(-.5,-.38)),length(u-vec2(.5,.36))),length(u-vec2(0.,-.01)));}
    else if(s<2.5){d=min(seg(u,vec2(-.45,-.4),vec2(.45,-.4)),min(seg(u,vec2(-.45,-.4),vec2(-.45,.5)),seg(u,vec2(.45,-.4),vec2(-.45,.5))));
      vec2 z=abs(u-vec2(-.38,-.33));d=min(d,abs(max(z.x,z.y)-.07)+.012);}
    else if(s<3.5){vec2 z=abs(u-vec2(-.18,-.15));d=abs(max(z.x-.42,z.y-.3));d=min(d,abs(length(u-vec2(.25,.22))-.32));}
    else{d=abs(length(u-vec2(.05,.04))-.52);d=min(d,seg(u,vec2(.05,.04),vec2(.42,.405)));dt=length(u-vec2(.05,.04));}
    col=mix(a*(.85+.3*fbm(q*3.)),b,gl*.5+ax*.6);
    e=c*(smoothstep(.034,.016,d)+smoothstep(.16,.0,d)*.28)+vec3(1.)*smoothstep(.062,.045,dt);e+=b*(gl*.1+ax*.25);
  }else if(k<14.5){ // roulette wheel
    float i=floor(lon/6.2832*18.);col=mix(a,b,mod(i,2.));
    float y=abs(lat);col=mix(col,vec3(.05,.3,.18),step(1.05,y));
    float g=smoothstep(.03,.015,abs(y-.55))+smoothstep(.03,.015,abs(y-1.05))+smoothstep(.46,.485,abs(fract(lon/6.2832*18.)-.5));
    g=max(g,smoothstep(.09,.07,length(vec2((fract(lon/6.2832*18.)-.5)*.35*cos(lat),y-.8))));
    col=mix(col,c,clamp(g,0.,1.));spec=.45;
  }else if(k<15.5){ // riveted plates and rust
    float rw=floor(lat*8./3.1416);vec2 g=vec2(lon*12./6.2832+mod(rw,2.)*.5,lat*8./3.1416);vec2 f=fract(g);float id=h31(vec3(floor(g),s));
    float n=fbm(q*4.);col=mix(a*(.7+.5*id),b*(.6+.6*n),smoothstep(.48,.66,n+id*.12));
    float ed=min(min(f.x,1.-f.x),min(f.y,1.-f.y));shade=mix(.4,1.,smoothstep(.0,.05,ed))+.25*smoothstep(.09,.05,ed)*smoothstep(.03,.05,ed);
    vec2 rv=abs(abs(f-.5)-.38);col=mix(col,a*1.5,smoothstep(.045,.025,length(rv)));
    e=c*step(.9,id)*(smoothstep(.06,.0,ed))*(1.2+.5*sin(t*2.+id*40.));spec=.35;
  }else if(k<16.5){ // hex shield
    vec2 g=vec2(lon*2.6,lat*2.6*1.05)*2.;vec2 r=vec2(1.,1.732),h=r*.5;vec2 A=mod(g,r)-h,B=mod(g-h,r)-h;vec2 G=dot(A,A)<dot(B,B)?A:B;
    vec2 id=g-G;vec2 z=abs(G);float ed=.5-max(dot(z,normalize(vec2(1.,1.732))),z.x);float rr=h31(vec3(floor(id*3.+.5),s));
    col=mix(a,a*1.7,rr);col=mix(col,b,step(.8,rr)*.7);float pu=.5+.5*sin(t*.8+rr*20.);
    e=c*(smoothstep(.07,.02,ed)*.8+step(.9,rr)*pu*.35)+b*step(.8,rr)*.18;
  }else if(k<17.5){col=a;e=a*.3;spec=.4;} // plain paint, for ships and moons
  else{float f=fract(vU.x*16.);col=mix(a,b,step(.5,f));col=mix(col,c,smoothstep(.75,.95,abs(vO.y)));spec=.5;} // snake skin
  float df=dot(N,L),lit=smoothstep(-.18,1.,df);
  if(pix>0.)lit=floor(lit*5.+.5)/5.;
  vec3 o=col*(.055+lit*1.2*shade);
  o+=vec3(1.,.96,.9)*spec*pow(max(dot(N,normalize(L+V)),0.),50.)*step(0.,df)*(pix>0.?0.:1.);
  o+=e*(.62+.38*(1.-lit));
  o+=atm*pow(1.-max(dot(N,V),0.),2.6)*(.1+.9*lit)*rim;
  gl_FragColor=vec4(o,1.);
}`;

const FLAT_VS = `varying vec2 vU;varying vec3 vW;void main(){vU=uv*2.-1.;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;

const HALO_FS = `precision highp float;varying vec2 vU;varying vec3 vW;uniform vec3 atm,uL,uC;uniform float g;
void main(){float r=length(vU)*1.7;float o=max(r-1.,0.);float f=exp(-o*8.)*.55+exp(-o*24.)*.6;f*=smoothstep(1.7,1.25,r);
  vec2 l=normalize(uL.xy-uC.xy+1e-4);float d=dot(normalize(vU+1e-5),l);gl_FragColor=vec4(atm*f*g*(.22+.78*smoothstep(-.8,.8,d)),1.);}`;

const RING_FS = `precision highp float;varying vec2 vU;varying vec3 vW;uniform vec3 a,b,uL,uC;uniform float k,uR,s,r0,r1,t;${NOISE}
void main(){vec2 q=vU*r1;float r=length(q),f=(r-r0)/(r1-r0),an=atan(q.y,q.x);if(f<0.||f>1.)discard;vec3 c;float al;
  if(k<.5){float n=vn(vec3(f*15.,s,1.))*.65+vn(vec3(f*40.,s,4.))*.35;c=mix(a,b,n);al=smoothstep(.18,.6,n)*smoothstep(0.,.06,f)*smoothstep(1.,.9,f);al*=1.-.85*smoothstep(.03,.015,abs(f-.62));}
  else if(k<1.5){c=vec3(.13,.13,.16)*(.8+.4*vn(vec3(q*30.,1.)));al=1.;float kb=step(f,.1)+step(.9,f);c=mix(c,mix(vec3(.92),a,step(.5,fract(an*14.))),kb);
    c=mix(c,vec3(.85),step(abs(f-.5),.025)*step(.5,fract(an*10.)));if(abs(an)<.1){c=vec3(mod(floor(f*8.)+floor(an*40.),2.)*.85+.06);}}
  else if(k<2.5){float n=18.;float ff=fract(an/6.2832*n)-.5;vec2 u=vec2(ff*6.2832*r/n,(f-.5)*(r1-r0));float d=length(u);if(d>.15)discard;
    float i=mod(floor(an/6.2832*n),3.);c=i<.5?a:i<1.5?b:vec3(.9);c=mix(c,vec3(1.),step(.1,d)*step(d,.13)*step(.5,fract(atan(u.y,u.x)*1.4)));al=1.;}
  else{float n=vn(vec3(floor(f*7.),s,1.));vec2 u=fract(vec2(f*7.,an*18.));if(n<.35)discard;c=mix(a,b,n)*(step(.12,u.x)*step(.12,u.y));al=.9*step(.12,u.x)*step(.12,u.y);}
  vec3 L=normalize(uL-vW),o=vW-uC;float h=dot(o,L);float d2=dot(o,o)-h*h;float sh=h<0.?smoothstep(uR*.92,uR*1.06,sqrt(max(d2,0.))):1.;
  gl_FragColor=vec4(c*(.12+.95*sh),al);}`;

const STAR_FS = `precision highp float;varying vec3 vP,vN,vW;varying vec3 vO;varying vec2 vU;uniform vec3 a;uniform float t;${NOISE}
void main(){vec3 p=normalize(vP);float n=fbm(p*5.+vec3(0.,t*.05,0.)),m=ridge(p*9.-t*.04);float v=max(dot(normalize(vN),normalize(cameraPosition-vW)),0.);
  vec3 c=mix(a*.75,vec3(1.,.98,.93),smoothstep(.25,.95,v*.75+n*.5));c*=.82+.35*m;gl_FragColor=vec4(c+a*pow(1.-v,2.)*.6,1.);}`;

const CORONA_FS = `precision highp float;varying vec2 vU;uniform vec3 a;uniform float t;${NOISE}
void main(){float r=length(vU)*5.;vec2 d=normalize(vU+1e-5);float n=fbm(vec3(d*2.2,t*.06+r*.12));float o=max(r-1.,0.);
  float g=exp(-o*2.6)*.75+exp(-o*.95)*.26*(.35+n*1.4);g*=smoothstep(5.,3.,r);gl_FragColor=vec4(mix(a,vec3(1.),exp(-o*6.)*.6)*g,1.);}`;

const HOLE_FS = `precision highp float;varying vec2 vU;uniform float t;${NOISE}
vec3 heat(float x){return mix(vec3(.75,.08,.32),mix(vec3(1.,.42,.25),vec3(1.,.93,.82),smoothstep(.55,1.,x)),smoothstep(.1,.6,x));}
void main(){vec2 u=vU*4.6;float c0=cos(.3),s0=sin(.3);u=mat2(c0,-s0,s0,c0)*u;float r=length(u);
  vec3 c=vec3(0.);float al=smoothstep(1.03,.99,r);
  float an=atan(u.y,u.x);float dop=.62+.5*(-u.x/max(r,.4));
  float n1=fbm(vec3(cos(an-t*.5)*2.,sin(an-t*.5)*2.,r*5.));
  float arc=smoothstep(1.03,1.16,r)*smoothstep(2.05,1.25,r)*(.35+.65*smoothstep(-.5,.7,u.y/r));c+=heat(n1*1.25*arc)*arc*1.1*dop;
  c+=vec3(1.,.9,.8)*exp(-abs(r-1.05)*34.)*.95;
  vec2 q=vec2(u.x,u.y/.2);float R=length(q);float ph=atan(q.y,q.x);float n=fbm(vec3(cos(ph-t*1.6/R)*R*1.3,sin(ph-t*1.6/R)*R*1.3,2.))*.6+vn(vec3(R*11.,1.,s0))*.5;
  float dk=smoothstep(1.35,1.75,R)*smoothstep(4.3,1.9,R);dk*=u.y>0.?smoothstep(1.,1.05,r):1.;
  vec3 dc=heat(clamp(n*1.5*dk+.15,0.,1.))*dk*(.35+n)*1.5*dop;c=c*(1.-dk*.7)+dc;al=max(al*(1.-dk),dk*.6);
  c+=vec3(.8,.2,.35)*exp(-max(r-1.,0.)*1.5)*.16*smoothstep(4.6,3.,r)*step(1.,r);
  gl_FragColor=vec4(c,al);}`;

const NEB_FS = `precision highp float;varying vec2 vU;uniform vec3 a,b;uniform float s,asp,g;${NOISE}
void main(){vec3 p=vec3(vU.x*asp,vU.y,s)*1.25;vec3 w=vec3(fbm(p*1.3+s),fbm(p*1.3+7.),fbm(p*1.1+13.));float n=fbm(p*1.4+w*1.9),m=fbm(p*2.6-w*1.5+4.),d=ridge(p*1.7+w*1.2);
  float x=smoothstep(.42,.86,n);vec3 c=a*x*.95+b*smoothstep(.46,.8,m)*(x*.9+.12)+mix(a,b,w.x)*.09;c*=1.-.72*smoothstep(.55,.86,d);
  c+=vec3(1.,.95,.9)*pow(x*smoothstep(.5,.8,m),3.)*.22;c*=g;c+=vec3(.012,.016,.032);gl_FragColor=vec4(max(c,0.),1.);}`;

const GAL_VS = `attribute float sz;attribute vec3 col;varying vec3 vC;uniform float t,px;
void main(){vC=col;vec3 p=position;float r=length(p.xy);float an=t*.9/(6.+r*.35);float c=cos(an),s=sin(an);p.xy=mat2(c,s,-s,c)*p.xy;
  vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(sz*px/-m.z,1.4,420.);}`;
const DOT_FS = `precision mediump float;varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float f=max(1.-d,0.);gl_FragColor=vec4(vC*f*f*1.5,1.);}`;
const SKY_VS = `attribute float sz;attribute vec3 col;varying vec3 vC;uniform float t,px;
void main(){vC=col*(.72+.28*sin(t*(.6+fract(sz*7.)*1.6)+position.x));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=sz*px;}`;
const WARP_VS = `attribute float e;attribute float sd;varying float vA;uniform float t,len;
void main(){vec3 p=position;p.z=-260.+mod(p.z+t*(150.+sd*130.),255.);p.z-=e*len*(.5+sd);vA=(1.-e)*smoothstep(-260.,-120.,p.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`;
const WARP_FS = `precision mediump float;varying float vA;uniform float o;uniform vec3 a;void main(){gl_FragColor=vec4(mix(a,vec3(1.),.55)*vA*o,1.);}`;
