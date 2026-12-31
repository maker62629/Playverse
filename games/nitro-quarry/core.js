/* Nitro Quarry core: physics, the 200 tracks, hazards and the autopilot. No drawing here, so it also runs in Node. */
(()=>{
'use strict';

/* ================= Tunables ================= */
const G0 = 1150;           // base gravity px/s²
const WR = 15, HR = 11;    // wheel radius, helmet radius
const MAX_SPEED = 870, DRIVE = 1150, BRAKE = 1900;
const REV_SPEED = 240, REV_ACC = 700;
const AIR_ALPHA = 32, GROUND_ALPHA = 15, MAX_W = 8.8;
const BOOST_SPEED = 1320, BOOST_ACC = 3400;
const SPRING_V = 1000, LOOP_GRIP = 520, WALL_SPEED = 960;
const STEP = 1/120, SUB = 4, ITER = 4;   // fixed-rate physics: same result at any frame rate
const FLIP_BONUS = 1, GHOST_EVERY = 8;
const LAYOUT = [{x:0,y:0,m:1.2},{x:64,y:0,m:1.2},{x:28,y:-54,m:1}];
const DEEP = 4200, CELL = 160;
const CONS = [[0,1],[0,2],[1,2]].map(([a,b]) => [a,b,Math.hypot(LAYOUT[a].x-LAYOUT[b].x, LAYOUT[a].y-LAYOUT[b].y)]);
let BK = {top:1,drive:1,spin:1,gain:1,tank:1};   // current bike's stats
const NITRO_ACC = 1900, NITRO_AIR = 1750, NITRO_TOP = 1240, NITRO_USE = 0.62;
let GRAV = G0, TRAC = 1;   // zone rules: low gravity, ice

/* ================= Track builder ================= */
class Builder {
  constructor(){ this.x=0; this.y=0; this.cur=[[-560,-1400],[-480,-1400],[-480,0],[0,0]]; this.polys=[]; this.planks=[]; this.crumbles=[]; this.loops=[]; this.objs=[]; this.fans=[]; this.portals=[]; }
  pt(x,y){ this.x=x; this.y=y; this.cur.push([x,y]); return this; }
  flat(dx){ return this.pt(this.x+dx, this.y); }
  line(dx,dy){ return this.pt(this.x+dx, this.y+dy); }
  ease(dx,dy,kind,n){
    n = n || Math.max(6, Math.round(Math.hypot(dx,dy)/20));
    const x0=this.x, y0=this.y;
    for(let i=1;i<=n;i++){ const t=i/n;
      const e = kind==='in' ? t*t : kind==='out' ? 1-(1-t)*(1-t) : (1-Math.cos(Math.PI*t))/2;
      this.pt(x0+dx*t, y0+dy*e); }
    return this;
  }
  ramp(dx,h){ return this.ease(dx,-h,'in'); }
  land(dx,h){ return this.ease(dx,h,'out'); }
  slope(dx,dy){ return this.ease(dx,dy,'s'); }
  hill(dx,h){ const n=Math.max(8,Math.round(dx/22)), x0=this.x, y0=this.y;
    for(let i=1;i<=n;i++){ const t=i/n; this.pt(x0+dx*t, y0-h*Math.sin(Math.PI*t)); } return this; }
  drop(dy){ return this.pt(this.x, this.y+dy); }
  gap(dx,dy=0){ const x=this.x, y=this.y; this.cur.push([x,DEEP]); this.polys.push(this.cur);
    this.x=x+dx; this.y=y+dy; this.cur=[[this.x,DEEP],[this.x,this.y]]; return this; }
  loop(R){ this.loops.push({cx:this.x+R+40, cy:this.y-R+7, R, state:0}); return this.flat(2*R+80); }
  obj(type,dx,o){ this.objs.push(Object.assign({type, x:this.x+(dx||0), y:this.y, ref:this.y}, o||{})); return this; }
  sign(dx,text){ return this.obj('sign',dx,{text,snap:true}); }
  tnt(dx){ return this.obj('tnt',dx,{snap:true}); }
  boost(dx){ return this.obj('boost',dx,{snap:true}); }
  spring(dx){ return this.obj('spring',dx,{snap:true}); }
  cp(dx){ return this.obj('cp',dx,{snap:true}); }
  saw(dx,dy,r,move){ return this.obj('haz',dx,{kind:'saw',y:this.y+dy,r:r||40,move:move||null}); }
  pend(dx,o){ o=o||{}; return this.obj('haz',dx,{kind:'pend',snap:true,piv:o.piv||330,amp:o.amp||1,period:o.period||2.4,ph:o.ph||0,r:o.r||34}); }
  arm(dx,o){ o=o||{}; return this.obj('haz',dx,{kind:'arm',snap:true,hub:o.hub||150,len:o.len||120,r:o.r||36,w:o.w||2.4,ph:o.ph||0}); }
  laser(dx,o){ o=o||{}; return this.obj('laser',dx,{snap:true,h:o.h||240,on:o.on||1.1,off:o.off||1.3,ph:o.ph||0}); }
  spikes(dx,w){ return this.obj('spikes',dx,{snap:true,w:w||160}); }
  wall(dx,h){ return this.obj('wall',dx,{snap:true,h:h||150}); }
  plank(x1,y1,x2,y2){ this.planks.push([x1,y1,x2,y2]); return this; }
  crumble(x1,y1,x2,y2){ this.crumbles.push([x1,y1,x2,y2]); return this; }
  fan(x,y,w,h,pow){ this.fans.push({x,y,w,h,pow}); return this; }
  portal(ax,ay,bx,by){ this.portals.push({ax,ay,bx,by}); return this; }
  end(){ this.flat(280); this.obj('finish',0,{snap:true}); this.flat(900);
    this.pt(this.x,-1400).pt(this.x+80,-1400); this.polys.push(this.cur); this.cur=null; return this; }
}

/* ================= Hand-built tracks 1–8 ================= */
const LEVELS = [
 { name:'First Gear', stars:[11.5,16], build(b){
   b.sign(170,'Hold ↑ or W to ride').flat(480)
    .hill(360,42).flat(200)
    .sign(70,'← → to lean').flat(240)
    .ramp(240,80).gap(240,60).land(380,90).flat(240)
    .sign(90,'Land a flip: −1 second').cp(260).flat(420)
    .hill(300,40).hill(340,70).flat(220)
    .ramp(280,120).gap(320,120).land(460,110).flat(300)
    .slope(520,-170).flat(220).slope(380,170).flat(200)
    .cp(80).flat(260)
    .hill(260,36).hill(260,52).hill(260,36).flat(200)
    .ramp(260,110).gap(360,90).land(520,130).flat(260)
    .end();
 }},
 { name:'Dune Run', stars:[13.5,18.5], build(b){
   b.flat(420).hill(300,60).hill(300,80).hill(260,50).flat(180)
    .sign(60,'TNT goes boom').flat(220)
    .ramp(200,60).land(160,60).tnt(140).tnt(178).flat(360)
    .cp(100).flat(280)
    .ramp(260,100).gap(300,40).tnt(24).tnt(60).land(420,100).flat(240)
    .hill(380,90).flat(160)
    .ramp(220,80).drop(150).tnt(70).tnt(110).tnt(150).flat(240).slope(180,-70).flat(320)
    .cp(80).flat(200)
    .hill(280,50).hill(280,70).flat(140)
    .ramp(300,130).gap(380,100).tnt(30).land(700,140).flat(240)
    .hill(300,60).flat(420).ramp(200,60).land(160,60).tnt(140).tnt(176).flat(300)
    .end();
 }},
 { name:'Loop Lane', stars:[11.5,16], build(b){
   b.flat(380).sign(120,'Hit the arrows for nitro').boost(320).flat(200)
    .loop(120).flat(320)
    .ramp(240,90).gap(260,50).land(380,90).flat(240)
    .cp(100).flat(240)
    .boost(130).flat(220).loop(135).flat(260)
    .hill(300,60).flat(260)
    .boost(150).flat(220).ramp(240,110).gap(520,60).land(500,130).flat(300)
    .cp(80).flat(200)
    .hill(280,50).flat(120).boost(80).flat(160).loop(150).flat(140).ramp(220,80).gap(280,40).land(380,90).flat(200)
    .end();
 }},
 { name:'Sawmill', stars:[12.5,17.5], build(b){
   b.flat(480)
    .ramp(200,70).land(160,70).flat(60).saw(220,12,54).flat(560)
    .sign(80,'Time the blade').cp(240).flat(320)
    .saw(330,-125,46,{ay:118,period:2.4}).flat(700)
    .hill(320,60).flat(200)
    .ramp(260,100).gap(380,40).saw(-190,-40,44).land(420,90).flat(280)
    .cp(80).flat(240)
    .ramp(180,60).land(140,60).flat(40).saw(200,14,50).saw(330,14,50).flat(540)
    .saw(300,-120,44,{ay:112,period:1.9,ph:1.4}).saw(620,-120,44,{ay:112,period:1.9,ph:0}).flat(900)
    .cp(60).flat(220)
    .sign(-40,'Too fast over the crest? Ouch').saw(180,-250,44).hill(360,90).flat(200)
    .ramp(240,90).gap(340,30).saw(-170,40,46).land(400,90).flat(300)
    .end();
 }},
 { name:'High Drop', stars:[14,19], build(b){
   b.flat(400).slope(700,-260).flat(220)
    .ramp(160,40).gap(260,140).land(700,320).flat(320)
    .cp(100).flat(240)
    .sign(-80,'Springs launch you up').spring(150).flat(450).drop(-170).flat(320)
    .slope(500,-200).flat(200)
    .ramp(180,60).gap(300,180).land(1400,500).flat(320)
    .cp(100).flat(260)
    .spring(140).flat(440).drop(-170).flat(200).boost(100).flat(220)
    .ramp(200,70).gap(420,120).land(800,260).flat(300)
    .cp(80).flat(200).slope(600,-280).flat(160)
    .ramp(170,60).gap(320,200).tnt(30).land(1200,460).flat(300)
    .end();
 }},
 { name:'Girder Garden', stars:[13.5,18.5], build(b){
   b.flat(520).ramp(170,55);
   let x0=b.x, y0=b.y;
   b.plank(x0+380,y0+60,x0+700,y0+60).plank(x0+700,y0+60,x0+760,y0+32)
    .plank(x0+1020,y0+40,x0+1480,y0+40).plank(x0+1480,y0+40,x0+1540,y0+12)
    .saw(1250,-95,40,{ay:80,period:2.2});
   b.gap(1700,40).flat(300).cp(100).flat(260);
   x0=b.x; y0=b.y;
   b.plank(x0+150,y0+90,x0+520,y0+90).plank(x0+640,y0+180,x0+1000,y0+180).plank(x0+1100,y0+260,x0+1460,y0+260);
   b.gap(1500,300).flat(320)
    .cp(80).flat(200).ramp(220,70);
   x0=b.x; y0=b.y;
   b.plank(x0+420,y0+30,x0+760,y0+30).plank(x0+760,y0+30,x0+820,y0+2)
    .plank(x0+1080,y0-10,x0+1300,y0-10).plank(x0+1300,y0-10,x0+1500,y0+80)
    .saw(950,90,40);
   b.gap(1500,80).flat(300)
    .cp(80).flat(420).ramp(200,70);
   x0=b.x; y0=b.y;
   b.plank(x0+560,y0+40,x0+900,y0+40).plank(x0+900,y0+40,x0+960,y0+10)
    .saw(380,80,40);
   b.gap(1400,60).land(400,80).flat(260)
    .end();
 }},
 { name:'Twin Loops', stars:[14,19], build(b){
   b.flat(420).boost(300).flat(200)
    .loop(115).boost(80).flat(160).loop(130).flat(300)
    .cp(100).flat(260)
    .ramp(240,100).gap(340,30).tnt(30).tnt(66).land(400,80).flat(220)
    .boost(80).flat(160).loop(145).flat(220)
    .hill(320,80).flat(80).saw(160,-150,44).flat(320)
    .cp(60).flat(220)
    .boost(80).flat(180).loop(120).flat(200).ramp(200,70).land(160,70).tnt(120).tnt(160).flat(380)
    .cp(60).flat(160).boost(60).flat(160).loop(125).boost(40).flat(120).loop(140).flat(160)
    .ramp(240,100).gap(360,60).saw(-180,10,44).land(420,100).flat(260)
    .end();
 }},
 { name:'Nitro Rush', stars:[16,22], build(b){
   b.flat(420).boost(260).flat(200).loop(125).flat(240)
    .ramp(220,80).gap(300,60).saw(-150,-50,44).land(420,100).flat(240)
    .cp(80).flat(200)
    .slope(600,-240).flat(160)
    .ramp(160,50).gap(280,160).tnt(40).land(1000,400).flat(260)
    .cp(100).flat(220)
    .saw(300,-125,46,{ay:118,period:2.1}).flat(620)
    .spring(100).flat(420).drop(-160).flat(260).ramp(160,50);
   const x0=b.x, y0=b.y;
   b.plank(x0+380,y0+50,x0+760,y0+50).plank(x0+760,y0+50,x0+820,y0+22)
    .plank(x0+1080,y0+60,x0+1460,y0+60);
   b.gap(1600,120).flat(260)
    .cp(80).flat(200)
    .boost(60).flat(200).loop(140).boost(60).flat(160).loop(120).flat(240)
    .ramp(260,110).gap(420,60).tnt(30).tnt(66).tnt(102).land(500,120).flat(300)
    .end();
 }},
];
LEVELS.forEach(L=>{ L.zone=0; });

/* ================= Zones (20 tracks each) ================= */
const ZONES = [
 {name:'The Quarry Circuit', rule:'Kickers, loops, TNT and saw blades', amb:null, fav:{},
  pal:{sky:['#090d22','#1d1534','#47223f','#1a1126'],star:0.7,far:'#1f1838',mid:'#150f27',ground:'#1d1424',band:'#33203e',band2:'#7a3a1f',lip:'#ffb12e',dust:'#b8865a',moon:'#f6e2bf',glow:'255,214,160',lamp:'255,177,46',crater:true,ambC:'#ffd27a'}},
 {name:'Red Mesa', rule:'New: wrecking balls and spike strips', amb:'dust', fav:{pendulum:2,pendulumPair:1.4,spikeHop:1.8,spikeGap:1.5}, intro:['pendulum','spikeHop'],
  pal:{sky:['#24133a','#7a2e4a','#d8673f','#f3b066'],star:0.18,far:'#9a4438',mid:'#66242c',ground:'#3d1a1d',band:'#5e2a26',band2:'#b24b2a',lip:'#ffe0a8',dust:'#e3a273',moon:'#ffd27a',glow:'255,190,110',lamp:'255,214,150',crater:false,ambC:'#ffd9a8'}},
 {name:'Iron Foundry', rule:'New: saw arms, crumbling bridges, smash walls', amb:'embers', fav:{sawArm:2,crumbleBridge:1.8,smashWall:1.8,crumbleStairs:1.4}, intro:['sawArm','crumbleBridge','smashWall'],
  pal:{sky:['#07080c','#14161d','#2e1d17','#120d0c'],star:0.25,far:'#1d1f27',mid:'#121319',ground:'#17181d',band:'#2b2d35',band2:'#8f3012',lip:'#ff6a22',dust:'#6d5d55',moon:'#ff8a3d',glow:'255,110,40',lamp:'255,100,30',crater:false,ambC:'#ff8a3d'}},
 {name:'Frostbite Pass', rule:'Ice: less grip and slow braking', ice:true, amb:'snow', fav:{kicker:1.5,cliffDrop:1.4,bigDrop:1.5,pendulum:1.2}, tip:'Ice! Less grip, brake early',
  pal:{sky:['#081430','#14305c','#3c6d9c','#0d1a35'],star:0.8,far:'#2b4a74',mid:'#1a3154',ground:'#172840',band:'#2c4566',band2:'#78a9d2',lip:'#eef8ff',dust:'#dcecff',moon:'#eaf5ff',glow:'190,225,255',lamp:'160,220,255',crater:true,ambC:'#ffffff'}},
 {name:'Neon Yard', rule:'New: laser gates and portals', amb:'sparks', fav:{laser:2.2,laserPair:1.5,portalWall:1.6,portalPit:1.6}, intro:['laser','portalWall'],
  pal:{sky:['#05030c','#150a26','#2c0f3d','#08040f'],star:0.5,far:'#1c1032',mid:'#110822',ground:'#0f0919',band:'#26133c',band2:'#86209a',lip:'#ff47d6',dust:'#b04ad0',moon:'#2fd6ff',glow:'47,214,255',lamp:'255,71,214',crater:false,ambC:'#ff47d6'}},
 {name:'Jungle Ruins', rule:'New: updraft fans', amb:'spores', fav:{fanLift:2.2,fanSpikes:1.8,pendulum:1.4,crumbleBridge:1.3}, intro:['fanLift','fanSpikes'],
  pal:{sky:['#06140f','#0f2b20','#2d4a2a','#0b1a12'],star:0.35,far:'#1d3a26',mid:'#12271a',ground:'#1a2416',band:'#2c3b22',band2:'#5d7a2a',lip:'#d6f05a',dust:'#8c9a5a',moon:'#e9f7b0',glow:'220,240,150',lamp:'190,255,120',crater:false,ambC:'#d6f05a'}},
 {name:'Harbor Docks', rule:'Girders, swinging cargo and crumbling piers', amb:'rain', fav:{girderPair:2,girderStairs:2,girderSaw:2,girderSingle:2,crumbleBridge:2,crumbleStairs:2,pendulum:1.6,pendulumPair:1.4},
  pal:{sky:['#06121a','#0e2a36','#285260','#0a1820'],star:0.3,far:'#183743',mid:'#0f2530',ground:'#162228',band:'#23363e',band2:'#a3502c',lip:'#5ff2e0',dust:'#7c8d92',moon:'#ffe3b0',glow:'255,227,176',lamp:'255,200,120',crater:true,ambC:'#9fe6ff'}},
 {name:'Toxic Works', rule:'Spikes, lasers and TNT everywhere', amb:'spores', fav:{spikeHop:2,spikeGap:2,laser:1.8,laserPair:1.8,hopTnt:1.8,tntLanding:1.8,dipTnt:1.8,fanSpikes:1.6},
  pal:{sky:['#0a0c06','#1a1f0b','#3a4210','#0d1006'],star:0.2,far:'#262c10',mid:'#181c0a',ground:'#14170c',band:'#252b12',band2:'#5c6b0f',lip:'#b8ff2e',dust:'#7b8a3a',moon:'#d4ff6a',glow:'184,255,46',lamp:'184,255,46',crater:false,ambC:'#b8ff2e'}},
 {name:'Lunar Base', rule:'Low gravity: huge air, easy flips', grav:0.55, ban:['girderSingle','loopJump'], amb:null, fav:{kicker:1.6,boostJump:1.6,bigDrop:1.4,cliffDrop:1.4,portalPit:1.4}, tip:'Low gravity! Big air, easy flips',
  pal:{sky:['#000000','#05060c','#10131f','#05060a'],star:1,far:'#1f222c',mid:'#15171f',ground:'#2a2d36',band:'#3b3f4a',band2:'#7d8496',lip:'#e8ecf5',dust:'#9aa1b0',moon:'#4aa3ff',glow:'74,163,255',lamp:'230,236,245',crater:false,planet:true,ambC:'#ffffff'}},
 {name:'Nitro Grand Prix', rule:'Every obstacle, flat out', amb:'embers', fav:{},
  pal:{sky:['#0d0618','#2a0f3a','#5a1f4f','#120820'],star:0.6,far:'#2b1238',mid:'#1c0b27',ground:'#1a0f24',band:'#2f1840',band2:'#c48a12',lip:'#ffd34a',dust:'#c9a36a',moon:'#fff2c2',glow:'255,242,194',lamp:'255,211,74',crater:true,ambC:'#ffd34a'}},
];
let PAL = ZONES[0].pal;
const zoneIdx = i => Math.min(ZONES.length-1, Math.floor(i/20));
const zoneOf = i => ZONES[zoneIdx(i)];

/* ================= Section library for generated tracks ================= */
function rng(seed){ let a=seed>>>0; return ()=>{ a=(a+0x6D2B79F5)>>>0; let t=a; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; }; }
const RR=(r,a,b)=>a+r()*(b-a);
const PICK=(r,arr)=>arr[Math.floor(r()*arr.length)];
const KICKS=[[240,80,240,60,380,90],[280,120,320,120,460,110],[260,110,360,90,520,130],[260,100,300,40,420,100],[240,90,260,50,380,90],[220,80,300,60,420,100]];
const SEC = {
  hills:{z:0,w:1,f:(b,r,d)=>{ const n=2+Math.floor(r()*2); b.flat(160); for(let i=0;i<n;i++) b.hill(RR(r,240,340),RR(r,30,55+25*d)); b.flat(220); }},
  kicker:{z:0,w:1.4,f:(b,r)=>{ const k=PICK(r,KICKS); b.flat(260).ramp(k[0],k[1]).gap(k[2],k[3]).land(k[4],k[5]).flat(260); }},
  hopTnt:{z:0,w:1,f:b=>{ b.flat(420).ramp(200,60).land(160,60).tnt(140).tnt(176).flat(320); }},
  tntLanding:{z:0,w:1,f:b=>{ b.flat(300).ramp(260,100).gap(300,40).tnt(24).tnt(60).land(420,100).flat(240); }},
  loop:{z:0,w:1,f:(b,r)=>{ b.flat(260).boost(120).flat(220).loop(Math.round(RR(r,115,140))).flat(260); }},
  dipTnt:{z:0,w:.8,f:b=>{ b.flat(300).ramp(220,80).drop(150).tnt(70).tnt(110).tnt(150).flat(240).slope(180,-70).flat(320); }},
  sawHop:{z:0,w:1,f:b=>{ b.flat(420).ramp(200,70).land(160,70).flat(60).saw(220,12,54).flat(560); }},
  gapSaw:{z:0,w:1,f:b=>{ b.flat(300).ramp(260,100).gap(380,40).saw(-190,-40,44).land(420,90).flat(280); }},
  spring:{z:0,w:.8,f:b=>{ b.flat(220).spring(150).flat(450).drop(-170).flat(320); }},
  cliffDrop:{z:0,w:.8,f:b=>{ b.flat(240).ramp(160,40).gap(260,140).land(700,320).flat(320); }},
  boostJump:{z:0,w:1,f:b=>{ b.flat(220).boost(150).flat(220).ramp(240,110).gap(520,60).land(500,130).flat(300); }},
  movingSaw:{z:0,w:.9,f:(b,r)=>{ b.flat(200).saw(330,-125,46,{ay:118,period:RR(r,2.0,2.5),ph:RR(r,0,6)}).flat(700); }},
  doubleLoop:{z:0,w:.7,f:b=>{ b.flat(280).boost(120).flat(200).loop(115).boost(80).flat(160).loop(130).flat(300); }},
  crestSaw:{z:0,w:.7,f:b=>{ b.flat(240).saw(180,-250,44).hill(360,90).flat(260); }},
  sawPair:{z:0,w:.8,f:b=>{ b.flat(420).ramp(180,60).land(140,60).flat(40).saw(200,14,50).saw(330,14,50).flat(540); }},
  bigDrop:{z:0,w:.6,f:b=>{ b.flat(200).slope(600,-240).flat(160).ramp(160,50).gap(280,160).tnt(40).land(1000,400).flat(300); }},
  girderSingle:{z:0,w:.8,f:b=>{ b.flat(420).ramp(200,70); const x0=b.x,y0=b.y;
    b.plank(x0+560,y0+40,x0+900,y0+40).plank(x0+900,y0+40,x0+960,y0+10).saw(380,80,40); b.gap(1400,60).land(400,80).flat(260); }},
  girderPair:{z:0,w:.6,f:b=>{ b.flat(520).ramp(170,55); const x0=b.x,y0=b.y;
    b.plank(x0+380,y0+60,x0+700,y0+60).plank(x0+700,y0+60,x0+760,y0+32).plank(x0+1020,y0+40,x0+1480,y0+40).plank(x0+1480,y0+40,x0+1540,y0+12)
     .saw(1250,-95,40,{ay:80,period:2.2}); b.gap(1700,40).flat(300); }},
  loopJump:{z:0,w:.7,f:b=>{ b.flat(200).hill(280,50).flat(120).boost(80).flat(160).loop(150).flat(140).ramp(220,80).gap(280,40).land(380,90).flat(240); }},
  twinBlades:{z:1,w:.6,f:(b,r)=>{ const p=RR(r,1.8,2.1); b.flat(200).saw(300,-120,44,{ay:112,period:p,ph:1.4}).saw(620,-120,44,{ay:112,period:p,ph:0}).flat(900); }},
  girderStairs:{z:1,w:.6,f:b=>{ b.flat(300); const x0=b.x,y0=b.y;
    b.plank(x0+150,y0+90,x0+520,y0+90).plank(x0+640,y0+180,x0+1000,y0+180).plank(x0+1100,y0+260,x0+1460,y0+260); b.gap(1500,300).flat(320); }},
  girderSaw:{z:1,w:.6,f:b=>{ b.flat(300).ramp(220,70); const x0=b.x,y0=b.y;
    b.plank(x0+420,y0+30,x0+760,y0+30).plank(x0+760,y0+30,x0+820,y0+2).plank(x0+1080,y0-10,x0+1300,y0-10).plank(x0+1300,y0-10,x0+1500,y0+80).saw(950,90,40);
    b.gap(1500,80).flat(300); }},
  // Red Mesa
  pendulum:{z:1,w:1.2,tip:'Wrecking ball! Wait for the swing',f:(b,r)=>{ b.flat(480).pend(0,{amp:RR(r,.85,1.05),period:RR(r,2.1,2.7),ph:RR(r,0,6.3)}).flat(720); }},
  pendulumPair:{z:1,w:.8,f:(b,r)=>{ const p=RR(r,2.2,2.6), ph=RR(r,0,6.3); b.flat(480).pend(0,{amp:.95,period:p,ph}).flat(420).pend(0,{amp:.95,period:p,ph:ph+RR(r,1.6,2.6)}).flat(720); }},
  spikeHop:{z:1,w:1.1,tip:'Spikes: jump them',f:(b,r)=>{ b.flat(380).ramp(220,75).land(150,75).spikes(30,RR(r,150,220)).flat(460); }},
  spikeGap:{z:1,w:.9,f:b=>{ b.flat(300).ramp(260,100).gap(300,40).spikes(10,150).flat(170).land(380,90).flat(260); }},
  // Iron Foundry
  sawArm:{z:2,w:1.1,tip:'Saw arm: time your pass',f:(b,r)=>{ b.flat(480).arm(0,{w:(r()<.5?-1:1)*RR(r,2.0,2.7),ph:RR(r,0,6.3)}).flat(760); }},
  crumbleBridge:{z:2,w:1,tip:'Wood crumbles: keep moving',f:b=>{ b.flat(420).ramp(200,70); const x0=b.x,y0=b.y;
    b.crumble(x0+240,y0+40,x0+900,y0+40).crumble(x0+900,y0+40,x0+960,y0+8); b.gap(1220,50).land(400,80).flat(260); }},
  crumbleStairs:{z:2,w:.7,f:b=>{ b.flat(300); const x0=b.x,y0=b.y;
    b.crumble(x0+150,y0+90,x0+520,y0+90).crumble(x0+640,y0+180,x0+1000,y0+180).crumble(x0+1100,y0+260,x0+1460,y0+260); b.gap(1500,300).flat(320); }},
  smashWall:{z:2,w:1,tip:'Hit the nitro to smash walls',f:b=>{ b.flat(320).boost(0).flat(240).wall(0,150).flat(520); }},
  // Neon Yard
  laser:{z:4,w:1.2,tip:'Lasers blink: go when they are off',f:(b,r)=>{ b.flat(480).laser(0,{on:RR(r,.8,1.2),off:RR(r,1.0,1.4),ph:RR(r,0,3)}).flat(640); }},
  laserPair:{z:4,w:.8,f:(b,r)=>{ const on=RR(r,.8,1.1), off=RR(r,1.1,1.4), ph=RR(r,0,3); b.flat(480).laser(0,{on,off,ph}).flat(520).laser(0,{on,off,ph:ph+(on+off)*RR(r,.3,.6)}).flat(640); }},
  portalWall:{z:4,w:.9,tip:'Portals teleport you',f:b=>{ b.flat(340); const ax=b.x+120, ay=b.y; b.flat(320).drop(-360).flat(200); const bx=b.x-60, by=b.y; b.flat(520); b.portal(ax,ay,bx,by); }},
  portalPit:{z:4,w:.9,f:(b,r)=>{ b.flat(340); const ax=b.x+120, ay=b.y; b.flat(260).gap(RR(r,700,950),RR(r,-40,40)); const bx=b.x+120, by=b.y; b.flat(560); b.portal(ax,ay,bx,by); }},
  // Jungle Ruins
  fanLift:{z:5,w:1.1,tip:'Fans blow you upward',f:b=>{ b.flat(380); const x0=b.x,y0=b.y; b.gap(560,-150); b.fan(x0+280,y0+300,340,560,3000); b.flat(440); }},
  fanSpikes:{z:5,w:.9,f:b=>{ b.flat(380); const x0=b.x,y0=b.y; b.spikes(150,420); b.fan(x0+230,y0,620,320,3200); b.flat(1100); }},
};
const SEC_KEYS=Object.keys(SEC);
function climb(b,r){ b.flat(120).slope(RR(r,520,700),-RR(r,150,240)).flat(220); }
function descend(b,r){ b.flat(120).slope(RR(r,480,620),RR(r,120,200)).flat(220); }

function genTrack(seed, idx){
  const z=zoneIdx(idx), Z=ZONES[z], d=idx/199, first=(idx%20===0)||idx===8, finale=idx%20===19;
  return b=>{
    const r=rng(seed);
    const pool=SEC_KEYS.filter(k=>SEC[k].z<=z&&!(Z.ban||[]).includes(k));
    const wts=pool.map(k=>SEC[k].w*(Z.fav[k]||1));
    const total=wts.reduce((a,b)=>a+b,0);
    const pick=()=>{ let x=r()*total; for(let i=0;i<pool.length;i++){ x-=wts[i]; if(x<=0) return pool[i]; } return pool[pool.length-1]; };
    const forced=first&&Z.intro?Z.intro.slice():[];
    const n=6+Math.round(d*8)+(finale?2:0);
    let prev=null;
    b.flat(300);
    if(first&&Z.tip) b.sign(220,Z.tip).flat(320);
    for(let i=0;i<n;i++){
      if(b.y>380) climb(b,r); else if(b.y<-650) descend(b,r);
      let k;
      if(forced.length && i%2===0) k=forced.shift();
      else { do { k=pick(); } while(k===prev); }
      if(first && SEC[k].tip && !Z.tip) b.flat(80).sign(120,SEC[k].tip).flat(200);
      SEC[k].f(b,r,d); prev=k;
      if(i%2===1 && i<n-1) b.cp(100).flat(200);
    }
    b.end();
  };
}

const NAMES=[
 ['Gravel Gulch','Blast Pit','Rock Crusher','Shale Slide','Dynamite Dash','Pit Stop','Bedrock','Conveyor Climb','Rubble Run','Dig Site','Hard Hat','Quarry King'],
 ['Sunburn Ridge','Canyon Kick','Mesa Hopper','Rattlesnake Run','Dust Devil','Sandstone Spiral','Buzzard Bluff','Red Rock Rodeo','Coyote Drop','Tumbleweed','Wrecking Ranch','Arroyo','Cactus Crash','Heat Haze','Painted Desert','Butte Bounce','Sidewinder','High Noon','Outlaw Pass','Mesa Mayhem'],
 ['Slag Heap','Rivet Rally','Furnace Flip','Crucible','Molten Mile','Gearbox','Anvil Alley','Smokestack','Piston Pit','Sparkplug','Iron Curtain','Boiler Room','Weld Line','Cogwheel','Steel Mill','Hammer Drop','Pressure Valve','Rust Belt','Blast Furnace','Forge Finale'],
 ['Black Ice','Snowblind','Avalanche','Frost Bite','Glacier Gap','Icicle Alley','Polar Plunge','Whiteout','Permafrost','Cold Snap','Sleet Street','Ice Rink','Snowdrift','Frozen Falls','Blizzard','Tundra Trail','Hailstorm','Ice Breaker','Arctic Arc','Summit Rush'],
 ['Static','Voltage','Hyperdrive','Overclock','Pixel Pit','Laser Lane','Afterglow','Circuit Breaker','Night Shift','Glitch','Synthwave','Bitrate','Wireframe','Arcade Alley','Bandwidth','Firewall','Short Circuit','Phase Shift','Neon Rush','Nitro Overload'],
 ['Temple Steps','Mossy Gap','Canopy','Idol Dash','Monsoon','Rope Bridge','Lost City','Root Rally','Jaguar Jump','Totem Pole','Waterfall','Ancient Arch','Snake Pit','Jungle Gym','Ruin Runner','Overgrowth','Sun Temple','Sacred Well','Emerald Trail','Wild Heart'],
 ['Dockside','Cargo Cranes','Shipping Lane','Barnacle','Low Tide','Pier Pressure','Container Stack','Lighthouse','Anchor Drop','Fog Horn','Gangplank','Tugboat','Riptide','Salt Spray','Harbor Lights','Dry Dock','Crane Swing','Seawall','Port Authority','Full Steam'],
 ['Sludge','Hazmat','Meltdown','Radiation','Acid Rain','Runoff','Spillway','Biohazard','Green Glow','Vat Vault','Mutant Mile','Toxic Tide','Pipe Dream','Chem Lab','Ooze Cruise','Containment','Decay','Isotope','Reactor Run','Core Breach'],
 ['Liftoff','Moonwalk','Crater Hop','Zero G','Lunar Module','Orbit','Space Dust','Tranquility','Moon Rover','Dark Side','Rover Run','Airlock','Satellite','Comet Tail','Gravity Well','Escape Velocity','Star Gazer','Eclipse','Launch Pad','Moonshot'],
 ['Qualifier','Grid Start','Front Row','Chicane','Hairpin','Slipstream','Pit Lane','Fastest Lap','Podium','Photo Finish','Victory Lap','Red Line','Turbo','Throttle Up','Overdrive','Full Throttle','Champion','Legend','Hall of Fame','Nitro Crown'],
];
// [seed, ★★★ time, ★★ time] per generated track — each seed was chosen so the autopilot finishes the track without crashing
const GEN=/*GEN*/[[2048,13.5,20],[10098,10.5,17],[2310,15.5,22],[2441,16,22.5],[18410,13.5,20],[2703,17.5,24],[10753,15.5,22],[2965,19,25.5],[3096,15.5,22],[3227,16.5,23],[3358,16,22.5],[27246,21.5,28],[3620,16,22.5],[3751,14.5,21],[11801,16,22.5],[4013,18,24.5],[12063,15,21.5],[4275,18.5,25],[4406,15,21.5],[4537,20.5,27],[4668,16,22.5],[4799,17.5,24],[4930,14.5,21],[5061,14.5,21],[13111,17.5,24],[5323,16,22.5],[21292,19,25.5],[5585,16.5,23],[5716,15.5,22],[5847,13.5,20],[5978,18.5,25],[6109,27.5,34],[6240,19.5,26],[6371,19,25.5],[22340,18,24.5],[6633,18.5,25],[6764,18.5,25],[6895,18,24.5],[7026,22,28.5],[7157,18,24.5],[7288,24,30.5],[7419,21.5,28],[7550,19.5,26],[7681,24,30.5],[7812,15.5,22],[15862,16.5,23],[8074,19,25.5],[8205,16.5,23],[8336,22.5,29],[8467,18.5,25],[8598,16,22.5],[8729,22.5,29],[8860,20,26.5],[8991,20.5,27],[9122,23,29.5],[9253,21,27.5],[9384,26.5,33],[9515,24,30.5],[9646,23,29.5],[9777,20.5,27],[9908,21.5,28],[17958,21.5,28],[18089,18,24.5],[10301,20,26.5],[10432,22.5,29],[26401,25.5,32],[18613,27.5,34],[10825,24,30.5],[18875,23,29.5],[11087,22.5,29],[11218,24,30.5],[11349,27.5,34],[11480,18.5,25],[19530,18.5,25],[11742,18.5,25],[11873,18,24.5],[12004,21,27.5],[20054,18.5,25],[12266,20,26.5],[12397,23.5,30],[28366,19,25.5],[12659,22.5,29],[12790,17.5,24],[20840,18,24.5],[20971,20,26.5],[13183,19.5,26],[37071,23,29.5],[13445,24.5,31],[13576,19,25.5],[13707,24,30.5],[13838,19.5,26],[13969,27,33.5],[29938,22.5,29],[14231,21.5,28],[14362,27,33.5],[22412,20.5,27],[22543,24,30.5],[22674,23.5,30],[14886,21,27.5],[30855,22,28.5],[15148,24.5,31],[31117,19.5,26],[31248,20,26.5],[15541,20.5,27],[31510,25,31.5],[15803,28,34.5],[47610,25,31.5],[16065,24,30.5],[16196,22.5,29],[16327,23.5,30],[40215,29.5,36],[72022,27.5,34],[24639,27.5,34],[32689,25.5,32],[16982,26.5,33],[25032,25.5,32],[17244,26,32.5],[17375,24,30.5],[17506,24,30.5],[17637,25,31.5],[17768,31.5,38],[17899,26,32.5],[18030,26.5,33],[18161,26.5,33],[26211,24.5,31],[26342,27,33.5],[18554,24,30.5],[18685,23,29.5],[18816,28.5,35],[18947,27.5,34],[19078,30,36.5],[19209,34.5,41],[19340,20.5,27],[19471,23,29.5],[19602,26,32.5],[19733,28.5,35],[19864,25.5,32],[27914,27.5,34],[20126,28,34.5],[20257,27.5,34],[28307,28.5,35],[20519,22.5,29],[28569,27,33.5],[20781,32.5,39],[20912,25,31.5],[21043,26,32.5],[21174,29.5,36],[60900,23,29.5],[29355,30.5,37],[29486,27.5,34],[29617,29,35.5],[29748,33,39.5],[53636,34.5,41],[37929,29,35.5],[53898,28,34.5],[54029,43,49.5],[85836,31.5,38],[78048,31,37.5],[54422,28,34.5],[22877,29,35.5],[62603,27,33.5],[78572,27,33.5],[31189,28,34.5],[55077,29,35.5],[71046,23.5,30],[31582,31.5,38],[126741,35.5,42],[47682,28,34.5],[47813,27,33.5],[230081,29.5,36],[63913,27,33.5],[40287,31.5,38],[40418,27,33.5],[24711,27.5,34],[24842,26.5,33],[32892,27.5,34],[25104,24,30.5],[41073,27.5,34],[33285,28,34.5],[65092,38.5,45],[25628,34.5,41],[33678,30,36.5],[33809,30.5,37],[26021,36.5,43],[41990,40.5,47],[34202,29,35.5],[26414,30.5,37],[26545,32,38.5],[26676,34,40.5],[26807,32.5,39],[26938,29.5,36],[27069,34,40.5]]/*END*/;
for(let i=8;i<200;i++){
  const z=zoneIdx(i), name=NAMES[z][z===0?i-8:i-z*20], g=GEN[i-8]||[i*7919+13,60,80];
  LEVELS.push({name, zone:z, seed:g[0], stars:[g[1],g[2]], build:genTrack(g[0],i)});
}
function setSeed(i,seed){ LEVELS[i].seed=seed; LEVELS[i].build=genTrack(seed,i); }

/* ================= Compile track ================= */
let LV=null;
function hazAt(o,t){
  if(o.kind==='saw'){ const m=o.move; if(!m) return [o.x0,o.y0]; const s=Math.sin(t*2*Math.PI/m.period+(m.ph||0)); return [o.x0+(m.ax||0)*s, o.y0+(m.ay||0)*s]; }
  if(o.kind==='pend'){ const th=o.amp*Math.sin(t*2*Math.PI/o.period+o.ph); return [o.px+o.L*Math.sin(th), o.py+o.L*Math.cos(th)]; }
  const th=o.w*t+o.ph; return [o.hx+o.len*Math.cos(th), o.hy+o.len*Math.sin(th)];
}
function laserPhase(L,t){ const T=L.on+L.off; return ((t+L.ph)%T+T)%T; }
const laserOn=(L,t)=>laserPhase(L,t)<L.on;
const laserWarn=(L,t)=>laserPhase(L,t)>L.on+L.off-0.45;

function compile(b){
  const segs=[];
  const add=(ax,ay,bx,by,t,g)=>{ if(ax===bx&&ay===by) return null; const dx=bx-ax, dy=by-ay;
    const s={ax,ay,bx,by,dx,dy,l2:dx*dx+dy*dy,t,g:g||null,st:0,cr:null,wall:null}; segs.push(s); return s; };
  const polys=b.polys.map(pts=>{
    for(let i=1;i<pts.length;i++) add(pts[i-1][0],pts[i-1][1],pts[i][0],pts[i][1],0);
    let x0=Infinity,x1=-Infinity; for(const p of pts){ x0=Math.min(x0,p[0]); x1=Math.max(x1,p[0]); }
    return {pts,x0,x1};
  });
  for(const p of b.planks) add(p[0],p[1],p[2],p[3],8);
  const crumbles=b.crumbles.map(p=>{ const cr={p,state:0,t:0,fall:0}; const s=add(p[0],p[1],p[2],p[3],8); if(s) s.cr=cr; return cr; });
  for(const L of b.loops){
    const N=72; let prev=null;
    for(let i=0;i<=N;i++){
      const th=Math.PI/2-(i/N)*Math.PI*2, p=[L.cx+L.R*Math.cos(th), L.cy+L.R*Math.sin(th)];
      if(prev){ const k=i-1; add(prev[0],prev[1],p[0],p[1],7,{loop:L, part: k<N/4?'entry':k<3*N/4?'top':'exit'}); }
      prev=p;
    }
  }
  let c0=Infinity,c1=-Infinity;
  for(const s of segs){ c0=Math.min(c0,Math.floor(Math.min(s.ax,s.bx)/CELL)); c1=Math.max(c1,Math.floor(Math.max(s.ax,s.bx)/CELL)); }
  const grid=[]; for(let i=c0;i<=c1;i++) grid.push([]);
  const cellAdd=s=>{ const a=Math.max(0,Math.floor(Math.min(s.ax,s.bx)/CELL)-c0), z=Math.min(grid.length-1,Math.floor(Math.max(s.ax,s.bx)/CELL)-c0); for(let i=a;i<=z;i++) grid[i].push(s); };
  for(const s of segs) cellAdd(s);
  let maxY=-Infinity; for(const s of segs){ if(s.ay<DEEP-1) maxY=Math.max(maxY,s.ay); if(s.by<DEEP-1) maxY=Math.max(maxY,s.by); }
  const LVd={segs,grid,c0,c1,polys,planks:b.planks,crumbles,loops:b.loops,stamp:0,deathY:maxY+650,abyssTop:maxY+40,
    haz:[],timed:[],lasers:[],spikes:[],walls:[],fans:b.fans.map(f=>Object.assign({},f)),portals:b.portals.map(p=>Object.assign({cd:0},p)),
    tnts:[],boosts:[],springs:[],cps:[],signs:[],finish:null};
  for(const f of LVd.fans) LVd.deathY=Math.max(LVd.deathY,f.y+200);
  LV=LVd;
  for(const o of b.objs){
    if(o.snap){ const y=surfaceBelow(o.x, o.ref-260); o.y=isFinite(y)?y:o.ref;
      const ya=surfaceBelow(o.x-14,o.y-30), yb=surfaceBelow(o.x+14,o.y-30); o.ang=(isFinite(ya)&&isFinite(yb))?Math.atan2(yb-ya,28):0; }
    switch(o.type){
      case 'haz':
        if(o.kind==='saw'){ o.x0=o.x; o.y0=o.y; }
        else if(o.kind==='pend'){ o.px=o.x; o.py=o.y-o.piv; o.L=o.piv-o.r-42; }
        else { o.hx=o.x; o.hy=o.y-o.hub; }
        o.timed=o.kind!=='saw'||!!o.move; { const p=hazAt(o,0); o.cx=p[0]; o.cy=p[1]; }
        LVd.haz.push(o); if(o.timed) LVd.timed.push(o); break;
      case 'laser': LVd.lasers.push(o); LVd.timed.push(o); break;
      case 'spikes': LVd.spikes.push(o); break;
      case 'wall': { o.broken=false; o.t=0; const x=o.x, y=o.y, h=o.h, W=34;
        for(const q of [[x,y+20,x,y-h],[x,y-h,x+W,y-h],[x+W,y-h,x+W,y+20]]){ const s=add(q[0],q[1],q[2],q[3],3); s.wall=o; cellAdd(s); }
        LVd.walls.push(o); break; }
      case 'tnt': o.alive=true; LVd.tnts.push(o); break;
      case 'boost': LVd.boosts.push(o); break;
      case 'spring': o.cd=0; LVd.springs.push(o); break;
      case 'cp': o.reached=false; LVd.cps.push(o); break;
      case 'sign': LVd.signs.push(o); break;
      case 'finish': LVd.finish=o; break;
    }
  }
  layNuggets(LVd,b);
  return LVd;
}
// nuggets ride the ground in short rows and arc over gaps; one gem per track floats high over a jump
function layNuggets(L,b){
  const r=rng(Math.round(b.x*7+L.polys.length*131)), out=[]; L.nuggets=out; const end=L.finish?L.finish.x:b.x;
  const near=x=>L.haz.some(h=>Math.abs(h.x-x)<h.r+190)||L.tnts.some(t=>Math.abs(t.x-x)<130)||L.spikes.some(s=>x>s.x-120&&x<s.x+s.w+120)||L.lasers.some(z=>Math.abs(z.x-x)<120)||L.portals.some(p=>x>Math.min(p.ax,p.bx)-90&&x<Math.max(p.ax,p.bx)+90)||L.loops.some(q=>Math.abs(q.cx-x)<q.R+60);
  const arcs=[];
  for(let i=1;i<L.polys.length;i++){ const p=L.polys[i-1].pts,q=L.polys[i].pts, a=p[p.length-2],c=q[1]; if(!a||!c) continue;
    const w=c[0]-a[0]; if(w<180||w>720||L.portals.some(o=>o.ax>a[0]-400&&o.ax<c[0])) continue; arcs.push([a,c,w]); }
  for(const [a,c,w] of arcs) for(let k=1;k<=4;k++){ const t=k/5,x=a[0]+w*t; if(L.haz.some(h=>Math.hypot(h.x-x,h.y-(a[1]-90))<h.r+110)) continue; out.push({x,y:a[1]+(c[1]-a[1])*t*t-55-Math.sin(Math.PI*t)*50}); }
  for(let x=620;x<end-260;x+=340+r()*420) for(let k=0;k<4;k++){ const q=x+k*46; if(near(q)) continue; const y=surfaceBelow(q,-3000); if(!isFinite(y)||Math.abs(surfaceBelow(q+30,-3000)-y)>60) continue; out.push({x:q,y:y-46}); }
  const g=arcs[Math.floor(r()*arcs.length)], gx=g?g[0][0]+g[2]*0.5:end*0.6, gy=g?g[0][1]-265:surfaceBelow(end*0.6,-3000)-250;
  if(isFinite(gy)) out.push({x:gx,y:gy,gem:true});
  L.total=out.filter(n=>!n.gem).length;
}

const QBUF=[];
function query(x, rad){
  QBUF.length=0; const st=++LV.stamp;
  let a=Math.floor((x-rad)/CELL)-LV.c0, z=Math.floor((x+rad)/CELL)-LV.c0;
  if(a<0)a=0; if(z>LV.grid.length-1) z=LV.grid.length-1;
  for(let i=a;i<=z;i++){ const cell=LV.grid[i]; for(let j=0;j<cell.length;j++){ const s=cell[j]; if(s.st!==st){ s.st=st; QBUF.push(s);} } }
  return QBUF;
}
function segOn(s){
  if(s.cr&&s.cr.state===2) return false;
  if(s.wall&&s.wall.broken) return false;
  const g=s.g; if(!g||g.part==='top') return true; return g.part==='entry' ? g.loop.state===0 : g.loop.state===1;
}
function closestOn(s,px,py){ let t=((px-s.ax)*s.dx+(py-s.ay)*s.dy)/s.l2; t=t<0?0:t>1?1:t; return [s.ax+s.dx*t, s.ay+s.dy*t]; }
function surfaceBelow(x, yRef){
  let best=Infinity; const ci=Math.floor(x/CELL)-LV.c0;
  if(ci<0||ci>=LV.grid.length) return best;
  for(const s of LV.grid[ci]){
    if(s.g||s.wall) continue;
    const lo=Math.min(s.ax,s.bx), hi=Math.max(s.ax,s.bx);
    if(x<lo||x>hi||s.ax===s.bx) continue;
    const y=s.ay+(x-s.ax)*s.dy/s.dx - s.t;
    if(y>=yRef && y<best) best=y;
  }
  return best;
}
function touches(x,y,r){
  const list=query(x,r+12);
  for(const s of list){ if(!segOn(s)) continue; const [qx,qy]=closestOn(s,x,y); const rr=r+s.t; if((x-qx)**2+(y-qy)**2<rr*rr) return true; }
  return false;
}

/* ================= Bike state ================= */
const bike={pts:[]};
const S={};
const cam={x:0,y:0,z:1};
const mkC=()=>({hit:false,nx:0,ny:-1,ax:0,ay:0,loop:false});
let EVENTS=null;

function resetState(){
  Object.assign(S,{time:0,clock:0,bonus:0,flips:0,crashed:false,crashT:0,finished:false,finT:0,final:0,cp:null,air:0,rotAcc:0,lastAng:0,w:0,spd:0,
    pendingFlip:null,rag:null,boost:0,started:false,cont:[mkC(),mkC(),mkC()],wheelRot:[0,0],shake:0,nitro:0.35,burn:false,wheelie:0,got:0,gem:false,maxAir:0,deaths:0,lean:0,tuck:0,
    camSnap:true,camShift:null,flash:0,speed:0,sus:{x:0,v:0},rec:[],recN:0,fan:0});
}
function placeBike(x, yRef){
  let y0=surfaceBelow(x,yRef), y1=surfaceBelow(x+64,yRef);
  if(!isFinite(y0)) y0=0; if(!isFinite(y1)) y1=y0;
  const a=Math.atan2(y1-y0,64), c=Math.cos(a), s=Math.sin(a);
  bike.pts=LAYOUT.map(L=>{ const px=x+L.x*c-L.y*s, py=y0-WR-0.5+L.x*s+L.y*c; return {x:px,y:py,ox:px,oy:py,vx:0,vy:0,px:0,py:0,m:L.m}; });
}
function spawn(){
  const x=S.cp?S.cp.x-50:120, ref=S.cp?S.cp.y-200:-200;
  placeBike(x,ref);
  for(const L of LV.loops) L.state=0;
  for(const t of LV.tnts) t.alive=true;
  for(const c of LV.crumbles){ c.state=0; c.t=0; c.fall=0; }
  for(const w of LV.walls){ w.broken=false; w.t=0; }
  for(const p of LV.portals) p.cd=0;
  S.crashed=false; S.crashT=0; S.rag=null; S.air=0; S.rotAcc=0; S.pendingFlip=null; S.w=0; S.boost=0; S.sus.x=0; S.sus.v=0;
  const [R,F]=bike.pts; S.lastAng=Math.atan2(F.y-R.y,F.x-R.x);
  for(const c of S.cont){ c.hit=false; c.nx=0; c.ny=-1; }
  S.camSnap=true;
}
function applyZone(z){ const Z=ZONES[z]; PAL=Z.pal; GRAV=G0*(Z.grav||1); TRAC=Z.ice?0.62:1; }
function loadLevel(idx){
  const b=new Builder(); LEVELS[idx].build(b); compile(b); LV.idx=idx; LV.def=LEVELS[idx]; applyZone(LEVELS[idx].zone);
  resetState(); spawn();
}
function loadCustom(buildFn, z){ const b=new Builder(); buildFn(b); compile(b); LV.idx=-1; LV.def={name:'test',stars:[0,0]}; applyZone(z||0); resetState(); spawn(); }
function com(){ let M=0,x=0,y=0,vx=0,vy=0; for(const p of bike.pts){ M+=p.m; x+=p.x*p.m; y+=p.y*p.m; vx+=p.vx*p.m; vy+=p.vy*p.m; } return {x:x/M,y:y/M,vx:vx/M,vy:vy/M}; }
function frame(){ const R=bike.pts[0],F=bike.pts[1]; let dx=F.x-R.x, dy=F.y-R.y; const l=Math.hypot(dx,dy)||1; dx/=l; dy/=l; return {R,dx,dy,nx:-dy,ny:dx}; }
function toWorld(f,lx,ly){ return {x:f.R.x+f.dx*lx+f.nx*ly, y:f.R.y+f.dy*lx+f.ny*ly}; }

function collide(p,r,rec,isBike){
  const list=query(p.x,r+12);
  for(let i=0;i<list.length;i++){ const s=list[i]; if(!segOn(s)) continue;
    let t=((p.x-s.ax)*s.dx+(p.y-s.ay)*s.dy)/s.l2; t=t<0?0:t>1?1:t;
    const qx=s.ax+s.dx*t, qy=s.ay+s.dy*t, ddx=p.x-qx, ddy=p.y-qy, d2=ddx*ddx+ddy*ddy, rr=r+s.t;
    if(d2<(rr+0.6)*(rr+0.6) && d2>1e-9){
      if(s.wall && isBike && S.spd>WALL_SPEED && !S.crashed){ smash(s.wall); continue; }
      if(s.cr && isBike && s.cr.state===0){ s.cr.state=1; s.cr.t=0; }
      const d=Math.sqrt(d2), nx=ddx/d, ny=ddy/d;
      rec.hit=true; rec.ax+=nx; rec.ay+=ny; if(s.g) rec.loop=true;
      if(d<rr){ p.x+=nx*(rr-d); p.y+=ny*(rr-d); } }
  }
}
function satisfy(a,b,L){ const dx=b.x-a.x, dy=b.y-a.y, d=Math.hypot(dx,dy)||1e-6, wa=1/a.m, wb=1/b.m, k=(d-L)/(d*(wa+wb));
  a.x+=dx*k*wa; a.y+=dy*k*wa; b.x-=dx*k*wb; b.y-=dy*k*wb; }

function physStep(h, inp){
  const P=bike.pts, R=P[0], F=P[1], H=P[2];
  const ctl=!S.crashed && !S.finished;
  const rc=S.cont[0], fc=S.cont[1], hc=S.cont[2];
  let M=0,cx=0,cy=0,vx=0,vy=0;
  for(const p of P){ M+=p.m; cx+=p.x*p.m; cy+=p.y*p.m; vx+=p.vx*p.m; vy+=p.vy*p.m; }
  cx/=M; cy/=M; vx/=M; vy/=M;
  S.spd=Math.hypot(vx,vy);
  let dx=F.x-R.x, dy=F.y-R.y; const dl=Math.hypot(dx,dy)||1; dx/=dl; dy/=dl;
  const grounded=rc.hit||fc.hit;
  let ax=0, ay=GRAV;
  const c=rc.hit?rc:(fc.hit?fc:null);
  if(c){
    let tx=-c.ny, ty=c.nx; if(tx*dx+ty*dy<0){ tx=-tx; ty=-ty; }
    const s=vx*tx+vy*ty; let a=0;
    if(S.finished) a-=s*2.5;
    else if(ctl&&inp.gas){ if(s<MAX_SPEED*BK.top) a+=DRIVE*BK.drive*TRAC*(rc.hit?1:0.4); }
    else if(ctl&&inp.brake){ if(s>20) a-=BRAKE*(TRAC<1?0.42:1); else if(s>-REV_SPEED) a-=REV_ACC*TRAC; }
    else a-=s*(TRAC<1?0.12:0.55);
    if(S.burn){ if(s<NITRO_TOP*BK.top) a+=NITRO_ACC; }
    else if(s>MAX_SPEED*BK.top) a-=(s-MAX_SPEED*BK.top)*1.1;
    for(const bo of LV.boosts){ if(Math.abs(cx-bo.x)<70 && Math.abs(cy-(bo.y-35))<70){ if(s<BOOST_SPEED) a+=BOOST_ACC; S.boost=0.6; } }
    if(c.loop && ctl){ ax-=c.nx*LOOP_GRIP; ay-=c.ny*LOOP_GRIP; }
    ax+=tx*a; ay+=ty*a;
    for(const sp of LV.springs){ if(sp.cd<=0 && s>140 && Math.abs(cx-sp.x)<46 && cy>sp.y-90 && cy<sp.y+10){
      const vn=vx*c.nx+vy*c.ny, dv=SPRING_V-vn; for(const p of P){ p.vx+=c.nx*dv; p.vy+=c.ny*dv; } sp.cd=0.5; ev('spring',sp); } }
  }
  else if(S.burn&&ctl&&S.spd<NITRO_TOP*1.1){ ax+=dx*NITRO_AIR; ay+=dy*NITRO_AIR; }
  if(ctl){
    const dir=inp.left?-1:(inp.right?1:0);
    let num=0,den=0;
    for(const p of P){ const rx=p.x-cx, ry=p.y-cy; num+=p.m*(rx*(p.vy-vy)-ry*(p.vx-vx)); den+=p.m*(rx*rx+ry*ry); }
    const w=num/den; S.w=w; let dw=0;
    if(dir){ const al=(grounded?GROUND_ALPHA:AIR_ALPHA)*BK.spin; if(dir*w<MAX_W*BK.spin) dw=dir*al*h; }
    else if(!grounded) dw=-w*(1-Math.exp(-2.2*h));
    if(dw) for(const p of P){ const rx=p.x-cx, ry=p.y-cy; p.vx+=-ry*dw; p.vy+=rx*dw; }
  }
  for(const f of LV.fans){ if(Math.abs(cx-f.x)>f.w/2+90) continue; const top=f.y-f.h;
    for(const p of P){ if(Math.abs(p.x-f.x)<f.w/2 && p.y>top && p.y<f.y+40){ p.vy-=f.pow*Math.min(1,(p.y-top)/110)*h; S.fan=0.2; } } }
  for(const p of P){ p.vx+=ax*h; p.vy+=ay*h; if(!grounded){ p.vx*=1-0.02*h; } p.px=p.x; p.py=p.y; p.x+=p.vx*h; p.y+=p.vy*h; }
  for(const k of S.cont){ k.hit=false; k.ax=0; k.ay=0; k.loop=false; }
  for(let it=0;it<ITER;it++){
    for(const [a,b,L] of CONS) satisfy(P[a],P[b],L);
    collide(R,WR,rc,true); collide(F,WR,fc,true);
    if(S.crashed) collide(H,HR,hc,false);
  }
  for(const p of P){ p.vx=(p.x-p.px)/h; p.vy=(p.y-p.py)/h; }
  for(const k of S.cont){ if(k.hit){ const l=Math.hypot(k.ax,k.ay)||1; k.nx=k.ax/l; k.ny=k.ay/l; } }
  if(S.crashed && hc.hit){ const vn=H.vx*hc.nx+H.vy*hc.ny; const tx=H.vx-vn*hc.nx, ty=H.vy-vn*hc.ny; H.vx-=tx*0.12; H.vy-=ty*0.12; }

  let mx=0,my=0; for(const p of P){ mx+=p.x*p.m; my+=p.y*p.m; } mx/=M; my/=M;
  for(const L of LV.loops){ const lx=mx-L.cx, ly=my-L.cy;
    if(L.state===0){ if(lx<0&&ly<0&&lx*lx+ly*ly<L.R*L.R) L.state=1; }
    else if(lx>L.R+40||lx<-L.R-90||ly>L.R+80) L.state=0; }

  const ang=Math.atan2(F.y-R.y,F.x-R.x); let da=ang-S.lastAng; if(da>Math.PI) da-=2*Math.PI; if(da<-Math.PI) da+=2*Math.PI; S.lastAng=ang;
  const g2=rc.hit||fc.hit;
  if(!g2){ S.air+=h; S.rotAcc+=da; }
  else { if(S.air>0.22 && ctl){ S.maxAir=Math.max(S.maxAir,S.air); const n=Math.floor((Math.abs(S.rotAcc)+0.55)/(2*Math.PI)); if(n>0) S.pendingFlip={n,back:S.rotAcc<0,t:0.22}; }
    S.air=0; S.rotAcc=0; }

  if(ctl){
    const f=frame(); const hip=toWorld(f,16,-30);
    if(touches(H.x,H.y,HR)||touches(hip.x,hip.y,8)) { crash('head'); return; }
    for(const o of LV.haz){ if(Math.abs(o.cx-mx)>o.r+140) continue;
      for(let i=0;i<4;i++){ const p=i<3?P[i]:hip, rr=o.r+(i<2?WR:i===2?HR:8)-6; if((p.x-o.cx)**2+(p.y-o.cy)**2<rr*rr){ ev('saw',{x:p.x,y:p.y,kind:o.kind}); crash(o.kind); return; } } }
    for(const t of LV.tnts){ if(!t.alive||Math.abs(t.x-mx)>160) continue; const ty=t.y-16;
      for(let i=0;i<3;i++){ const p=P[i], rr=19+(i<2?WR:HR); if((p.x-t.x)**2+(p.y-ty)**2<rr*rr){ explode(t); return; } } }
    for(const sp of LV.spikes){ if(mx<sp.x-140||mx>sp.x+sp.w+140) continue;
      for(let i=0;i<2;i++){ const p=P[i]; if(p.x>sp.x-6&&p.x<sp.x+sp.w+6&&p.y>sp.y-WR-15){ ev('spike',{x:p.x,y:p.y+10}); crash('spike'); return; } } }
    for(const L of LV.lasers){ if(Math.abs(L.x-mx)>150||!laserOn(L,S.clock)) continue;
      const lo=Math.min(R.x,F.x,H.x)-WR, hi=Math.max(R.x,F.x,H.x)+WR;
      if(L.x>lo&&L.x<hi && Math.min(R.y,F.y,H.y)-WR<L.y && Math.max(R.y,F.y,H.y)+WR>L.y-L.h){ ev('laser',{x:L.x,y:(R.y+H.y)/2}); crash('laser'); return; } }
  }
}

function ev(name,data){ if(EVENTS&&EVENTS[name]) EVENTS[name](data); }

function explode(t){
  t.alive=false;
  for(const p of bike.pts){ const dx=p.x-t.x, dy=p.y-(t.y-16), d=Math.hypot(dx,dy)||1; p.vx+=dx/d*520; p.vy+=dy/d*520-380; }
  S.shake=Math.max(S.shake,16); S.flash=1;
  ev('boom',t); crash('tnt');
}
function smash(w){
  w.broken=true; w.t=0;
  for(const p of bike.pts){ p.vx*=0.9; p.vy*=0.9; }
  S.shake=Math.max(S.shake,9); ev('smash',w);
}
function teleport(dx,dy){
  for(const p of bike.pts){ p.x+=dx; p.y+=dy; p.ox+=dx; p.oy+=dy; p.px+=dx; p.py+=dy; }
  S.camShift=[dx,dy];
}
function crash(kind){
  if(S.crashed||S.finished) return;
  S.crashed=true; S.crashT=0; S.deaths++; S.pendingFlip=null; S.shake=Math.max(S.shake,7);
  spawnRagdoll(kind); ev('crash',kind);
}
function riderPose(lean,tuck,sus){
  const l=lean*7, k=tuck||0, s=(sus||0)*0.6;
  return {head:[29+l*1.2+k*7,-57+k*9+s],shoulder:[26+l+k*6,-45+k*7+s],elbow:[40+l*.5+k*2,-38+k*3+s*.7],hand:[50,-37],hip:[17,-31+s*.5],knee:[35-s*.3,-21+s*.3],foot:[29,-8]};
}
function spawnRagdoll(kind){
  const f=frame(), c=com(), pose=riderPose(S.lean,S.tuck,S.sus.x);
  const names=['head','shoulder','hand','hip','knee','foot'];
  const pts=names.map(n=>{ const w=toWorld(f,pose[n][0],pose[n][1]); const jx=(Math.random()-.5)*120, jy=(Math.random()-.5)*120-(kind==='tnt'?260:90);
    return {x:w.x,y:w.y,vx:c.vx*0.9+jx,vy:c.vy*0.9+jy,r:n==='head'?10:6}; });
  const L=(a,b)=>Math.hypot(pose[a][0]-pose[b][0],pose[a][1]-pose[b][1]);
  S.rag={pts,links:[[0,1,L('head','shoulder')],[1,2,L('shoulder','elbow')+L('elbow','hand')],[1,3,L('shoulder','hip')],[3,4,L('hip','knee')],[4,5,L('knee','foot')]]};
}
function stepRagdoll(dt){
  const r=S.rag; if(!r) return; const n=Math.max(1,Math.ceil(dt/(1/180))), h=dt/n;
  for(let k=0;k<n;k++){
    for(const p of r.pts){ p.vy+=GRAV*h; p.px=p.x; p.py=p.y; p.x+=p.vx*h; p.y+=p.vy*h; }
    for(let it=0;it<3;it++){
      for(const [a,b,len] of r.links){ const A=r.pts[a],B=r.pts[b], dx=B.x-A.x, dy=B.y-A.y, d=Math.hypot(dx,dy)||1e-6, k2=(d-len)/d*0.5; A.x+=dx*k2; A.y+=dy*k2; B.x-=dx*k2; B.y-=dy*k2; }
      for(const p of r.pts){ const rec=mkC(); collide(p,p.r,rec,false); p.hit=rec.hit; }
    }
    for(const p of r.pts){ p.vx=(p.x-p.px)/h; p.vy=(p.y-p.py)/h; if(p.hit){ p.vx*=0.985; p.vy*=0.985; } }
  }
}

let popup=()=>{};
function flipName(n,back){ const k=back?'BACKFLIP':'FRONTFLIP'; return n===1?k:n===2?'DOUBLE '+k:n===3?'TRIPLE '+k:n+'× '+k; }

function addNitro(v){ S.nitro=Math.min(BK.tank,S.nitro+v*BK.gain); }

/* ================= Fixed-rate game step ================= */
function stepFixed(inp){
  const dt=STEP;
  S.clock+=dt; if(S.started&&!S.finished) S.time+=dt;
  for(const o of LV.timed){ if(o.type==='haz'){ const p=hazAt(o,S.clock); o.cx=p[0]; o.cy=p[1]; } }
  for(const sp of LV.springs) if(sp.cd>0) sp.cd=Math.max(0,sp.cd-dt);
  for(const cr of LV.crumbles){ if(cr.state===1){ cr.t+=dt; if(cr.t>=0.5){ cr.state=2; cr.fall=0; ev('crumble',cr); } } else if(cr.state===2) cr.fall+=dt; }
  for(const w of LV.walls) if(w.broken) w.t+=dt;
  for(const p of LV.portals) if(p.cd>0) p.cd=Math.max(0,p.cd-dt);
  S.burn=!!inp.nitro&&S.nitro>0&&!S.crashed&&!S.finished;
  if(S.burn){ S.nitro=Math.max(0,S.nitro-NITRO_USE*dt); S.boost=Math.max(S.boost,0.12); }
  const pre=com(), wasAir=!(S.cont[0].hit||S.cont[1].hit), airT=S.air;
  for(const p of bike.pts){ p.ox=p.x; p.oy=p.y; }
  const h=dt/SUB;
  for(let i=0;i<SUB;i++) physStep(h, inp);
  S.boost=Math.max(0,S.boost-dt); S.fan=Math.max(0,S.fan-dt);
  let c=com(); S.speed=Math.hypot(c.vx,c.vy);
  // landing → suspension + feedback
  const grounded=S.cont[0].hit||S.cont[1].hit;
  if(wasAir&&grounded&&airT>0.1){ const k=S.cont[0].hit?S.cont[0]:S.cont[1]; const imp=Math.max(0,-(pre.vx*k.nx+pre.vy*k.ny));
    S.sus.v+=Math.min(imp,1500)*0.09; if(imp>480&&!S.crashed) ev('land',{x:c.x,y:c.y+30,imp}); }
  S.sus.v+=(-300*S.sus.x-18*S.sus.v)*dt; S.sus.x+=S.sus.v*dt;
  if(S.sus.x>12){ S.sus.x=12; if(S.sus.v>0) S.sus.v=0; } if(S.sus.x<-4){ S.sus.x=-4; if(S.sus.v<0) S.sus.v=0; }
  // portals
  if(!S.crashed&&!S.finished) for(const P of LV.portals){ if(P.cd>0) continue; const dx=c.x-P.ax, dy=c.y-(P.ay-46);
    if(dx*dx+dy*dy<54*54){ teleport(P.bx-P.ax,P.by-P.ay); P.cd=0.8; ev('portal',P); c=com(); break; } }
  if(S.pendingFlip){ S.pendingFlip.t-=dt;
    if(S.crashed) S.pendingFlip=null;
    else if(S.pendingFlip.t<=0){ const {n,back}=S.pendingFlip; S.pendingFlip=null; S.bonus+=n*FLIP_BONUS; S.flips+=n; addNitro(0.3*n); popup(flipName(n,back),'−'+(n*FLIP_BONUS)+'s'); ev('flip',n); } }
  if(!S.crashed && !S.finished){
    // wheelies, air time and nuggets fill the nitro tank
    const rear=S.cont[0].hit&&!S.cont[1].hit&&!S.cont[0].loop&&S.speed>160;
    if(rear){ S.wheelie+=dt; S.wheelGrace=0.12; if(S.wheelie>0.35) addNitro(0.2*dt); }
    else if((S.wheelGrace=(S.wheelGrace||0)-dt)<=0){ if(S.wheelie>0.9) ev('wheelie',S.wheelie); S.wheelie=0; }
    if(!grounded) addNitro(0.05*dt);
    for(const n of LV.nuggets){ if(n.got||n.x<c.x-60||n.x>c.x+60) continue; const dy=n.y-c.y; if((n.x-c.x)**2+dy*dy<54*54){ n.got=true;
      if(n.gem){ S.gem=true; addNitro(0.5); } else { S.got++; addNitro(0.02); } ev(n.gem?'gem':'nugget',n); } }
    for(const cp of LV.cps){ if(!cp.reached && c.x>cp.x){ cp.reached=true; S.cp=cp; popup('CHECKPOINT','','#2fd6ff'); ev('cp',cp); } }
    if(LV.finish && c.x>LV.finish.x){ S.finished=true; S.finT=0; S.final=Math.max(0,S.time-S.bonus); ev('finish'); }
    else if(c.y>LV.deathY) crash('fall');
  }
  if(S.crashed){ S.crashT+=dt; if(S.crashT>0.95 || (S.crashT>0.35 && inp.gas)){ spawn(); ev('respawn'); } }
  if(S.finished) S.finT+=dt;
  if(S.started && !S.finished){ if(S.recN%GHOST_EVERY===0){ const R=bike.pts[0],F=bike.pts[1]; S.rec.push(R.x,R.y,Math.atan2(F.y-R.y,F.x-R.x)); } S.recN++; }
  stepRagdoll(dt);
}

/* ================= Autopilot (title-screen demo + track verification) ================= */
function hazZone(o){
  if(o.type==='laser') return [o.x-14,o.x+14];
  if(o.kind==='pend'){ const e=o.L*Math.sin(o.amp)+o.r; return [o.px-e,o.px+e]; }
  if(o.kind==='arm') return [o.hx-o.len-o.r,o.hx+o.len+o.r];
  const e=Math.abs(o.move.ax||0)+o.r; return [o.x0-e,o.x0+e];
}
function hazHits(o,x,gy,T){
  if(o.type==='laser') return Math.abs(o.x-x)<70 && (laserOn(o,T)||laserOn(o,T+0.1)||laserOn(o,T-0.05));
  const p=hazAt(o,T), r=o.r+8;
  const qx=Math.max(x-60,Math.min(p[0],x+62)), qy=Math.max(gy-92,Math.min(p[1],gy+6));
  return (p[0]-qx)**2+(p[1]-qy)**2<r*r;
}
// decide whether to hold back before the next timed hazard (or group of overlapping ones)
function botWait(c){
  const front=c.x+50, back=c.x-50;
  let grp=null, z0=Infinity, z1=-Infinity;
  const zs=LV.timed.map(o=>[o,hazZone(o)]).filter(([o,z])=>z[1]>back).sort((a,b)=>a[1][0]-b[1][0]);
  if(!zs.length || zs[0][1][0]-front>900) return false;
  grp=[]; for(const [o,z] of zs){ if(!grp.length||z[0]<z1+300){ grp.push(o); z0=Math.min(z0,z[0]); z1=Math.max(z1,z[1]); } else break; }
  if(front>=z0-4) return false;                      // already committed: ride through
  const gy=c.y+31, v0=Math.max(0,c.vx), a=DRIVE*TRAC, tm=Math.max(0,(MAX_SPEED-v0)/a);
  let danger=false;
  for(let t=0;t<3;t+=0.03){
    const t1=Math.min(t,tm), x=c.x+v0*t1+0.5*a*t1*t1+Math.max(0,t-tm)*MAX_SPEED;
    if(x-60>z1) break;
    if(x+60<z0) continue;
    for(const o of grp) if(hazHits(o,x,gy,S.clock+t)){ danger=true; break; }
    if(danger) break;
  }
  if(!danger) return false;
  const B=BRAKE*(TRAC<1?0.42:1), stopD=v0*v0/(2*B);
  if(z0-front >= stopD+90) return false;
  for(let x=front;x<z0;x+=36){ const y=surfaceBelow(x,c.y-110); if(!isFinite(y)||y>gy+40) return false; }
  return 'brake';
}
function botInput(){
  const P=bike.pts, R=P[0], F=P[1], c=com();
  const ang=Math.atan2(F.y-R.y,F.x-R.x);
  const grounded=S.cont[0].hit||S.cont[1].hit;
  const inp={gas:true,brake:false,left:false,right:false};
  if(S.crashed) return inp;
  if(!grounded){
    const lx=c.x+c.vx*0.35;
    const y1=surfaceBelow(lx-30,c.y-40), y2=surfaceBelow(lx+30,c.y-40);
    let target=(isFinite(y1)&&isFinite(y2))?Math.atan2(y2-y1,60):0.15;
    target=Math.max(-0.6,Math.min(0.8,target));
    const pred=ang+S.w*0.24;
    if(pred>target+0.07) inp.left=true; else if(pred<target-0.07) inp.right=true;
  } else {
    const k=S.cont[0].hit?S.cont[0]:S.cont[1];
    const slope=Math.atan2(k.nx,-k.ny);
    if(ang-slope<-0.42) inp.right=true;
    if(LV.timed.length){ const w=botWait(c); if(w){ inp.gas=false; inp.brake=w==='brake'&&c.vx>20; } }
  }
  return inp;
}


/* ================= Extra modes ================= */
function runBot(max){ const E=EVENTS,P=popup,K=BK; EVENTS=null; popup=()=>{}; BK={top:1,drive:1,spin:1,gain:1,tank:1}; S.started=true;
  let n=0; const lim=Math.round((max||60)/STEP); while(!S.finished&&S.deaths<2&&n<lim){ stepFixed(botInput()); n++; }
  const out={ok:S.finished&&S.deaths===0,time:S.final||S.time,rec:S.rec.slice()}; EVENTS=E; popup=P; BK=K; return out; }
function dailyTrack(day){ const z=day%10; let best=null;
  for(let k=0;k<8;k++){ const build=genTrack(day*8191+k*131+7,z*20+12); loadCustom(build,z); const r=runBot(50); if(r.ok){ best={build,time:r.time}; break; } }
  if(!best) best={build:LEVELS[z*20+12].build,time:LEVELS[z*20+12].stars[0]};
  return {name:'Daily Dig',zone:z,stars:[Math.ceil(best.time*2+1)/2,Math.ceil(best.time*2+13)/2],build:best.build}; }
function blastTrack(seed){ return b=>{ const r=rng(seed); b.flat(700); let prev=null;
  const ban={girderSingle:1,portalPit:1,portalWall:1,fanSpikes:1,girderSaw:1}, keys=SEC_KEYS.filter(k=>!ban[k]);
  for(let i=0;i<46;i++){ if(b.y>380) climb(b,r); else if(b.y<-650) descend(b,r);
    const cap=i<5?0:i<12?2:9; let k; do{ k=keys[Math.floor(r()*keys.length)]; }while(k===prev||SEC[k].z>cap);
    SEC[k].f(b,r,Math.min(1,i/30)); prev=k; b.cp(60).flat(140); }
  b.end(); }; }
const NQ={LEVELS,ZONES,SEC,NAMES,STEP,WR,HR,S,bike,cam,genTrack,setSeed,zoneIdx,loadLevel,loadCustom,stepFixed,botInput,com,frame,toWorld,riderPose,hazAt,laserOn,laserWarn,surfaceBelow,rng,runBot,dailyTrack,blastTrack,applyZone,flipName,crash,
  get LV(){return LV;},get PAL(){return PAL;},setEvents:e=>{EVENTS=e;},setPopup:f=>{popup=f;},setBike:b=>{BK=b;},get BK(){return BK;}};
if(typeof module==='object'&&module.exports) module.exports=NQ; else window.NQ=NQ;
})();
