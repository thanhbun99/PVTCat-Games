// Shared geometry rules: rendering, placement and tests use the same world data.
export const VERSION='0.2.0';
export const SAVE_KEY='pvtcat.thanh-lang.v2';
export const LIMIT=180;
export const TYPES={
 house:{name:'Nh\u00e0 d\u00e2n',w:6,d:8,h:6,cost:[60,0]},
 tower:{name:'Th\u00e1p g\u00e1c',w:4.4,d:4.4,h:8,cost:[80,40]},
 wall:{name:'T\u01b0\u1eddng g\u1ed7',w:4,d:.65,h:3,cost:[15,0]},
 hall:{name:'Nh\u00e0 l\u00e0ng',w:9,d:11,h:7,cost:[0,0]}
};
export const START=[
 {type:'hall',x:-13,z:-13,a:.10,v:0},
 {type:'house',x:3,z:-13,a:-.12,v:1},
 {type:'house',x:16,z:-10,a:.25,v:2},
 {type:'house',x:-19,z:9,a:2.9,v:3},
 {type:'house',x:6,z:13,a:3.22,v:0},
 {type:'house',x:23,z:8,a:1.75,v:1},
 {type:'tower',x:-29,z:-19,a:0,v:0},
 ...Array.from({length:5},(_,i)=>({type:'wall',x:-27+4*i,z:-26,a:0,v:0}))
];
export const FIELDS=[{x:27,z:26,w:12,d:16,a:.05},{x:-26,z:26,w:12,d:15,a:-.10}];
export function roadCurve(points){const out=[];for(let i=0;i<points.length-1;i++){const p0=points[Math.max(0,i-1)],p1=points[i],p2=points[i+1],p3=points[Math.min(points.length-1,i+2)];for(let j=0;j<14;j++){const t=j/14;out.push([0,1].map(k=>.5*((2*p1[k])+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t*t+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t*t*t)));}}out.push(points.at(-1));return out;}
export const ROADS=[{width:3.1,p:roadCurve([[-57,-7],[-28,-3],[-9,0],[6,1],[25,0],[54,14]])},{width:2.4,p:roadCurve([[-3,-48],[-2,-28],[-5,-8],[-7,2],[-3,18],[1,44]])}];
export function height(x,z){const f=Math.max(0,Math.min(1,(Math.hypot(x,z)-56)/35));return f*(2.1*Math.sin(x*.041)+1.2*Math.cos(z*.066)+.75*Math.sin((x+z)*.105));}
export function segmentDistance(x,z,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);}
export function roadDistance(x,z){let d=Infinity;for(const road of ROADS)for(let i=1;i<road.p.length;i++)d=Math.min(d,segmentDistance(x,z,road.p[i-1],road.p[i])-road.width/2);return d;}
export function corners(o,pad=0){const t=TYPES[o.type]||o,c=Math.cos(o.a||0),s=Math.sin(o.a||0),w=t.w/2+pad,d=t.d/2+pad;return [[-w,-d],[w,-d],[w,d],[-w,d]].map(([x,z])=>[o.x+c*x+s*z,o.z-s*x+c*z]);}
export function overlaps(a,b,pad=.22){const A=corners(a,pad),B=corners(b,pad);for(const P of [A,B])for(let i=0;i<2;i++){const dx=P[i+1][0]-P[i][0],dz=P[i+1][1]-P[i][1],axis=[-dz,dx],ap=A.map(p=>p[0]*axis[0]+p[1]*axis[1]),bp=B.map(p=>p[0]*axis[0]+p[1]*axis[1]);if(Math.max(...ap)<=Math.min(...bp)||Math.max(...bp)<=Math.min(...ap))return false;}return true;}
export function roadBlocked(o){const C=corners(o,.25),t=TYPES[o.type],c=Math.cos(o.a),s=Math.sin(o.a);for(const p of C)if(roadDistance(...p)<.1)return true;for(const road of ROADS)for(const p of road.p){const dx=p[0]-o.x,dz=p[1]-o.z,lx=c*dx-s*dz,lz=s*dx+c*dz;if(Math.abs(lx)<t.w/2+road.width/2&&Math.abs(lz)<t.d/2+road.width/2)return true;}return false;}
export function placementReason(o,objects,trees,resources){if(!TYPES[o.type]||o.type==='hall')return 'Lo\u1ea1i c\u00f4ng tr\u00ecnh kh\u00f4ng h\u1ee3p l\u1ec7';if(![o.x,o.z,o.a].every(Number.isFinite))return 'V\u1ecb tr\u00ed kh\u00f4ng h\u1ee3p l\u1ec7';const t=TYPES[o.type];if(objects.length>=LIMIT)return '\u0110\u00e3 \u0111\u1ea1t gi\u1edbi h\u1ea1n b\u1ea3n th\u1eed nghi\u1ec7m';if(corners(o,.4).some(p=>Math.abs(p[0])>39||Math.abs(p[1])>38))return 'Ngo\u00e0i khu \u0111\u1ea5t x\u00e2y d\u1ef1ng';if(resources[0]<t.cost[0]||resources[1]<t.cost[1])return 'Kh\u00f4ng \u0111\u1ee7 t\u00e0i nguy\u00ean';if(objects.some(b=>overlaps(o,b)))return 'V\u01b0\u1edbng c\u00f4ng tr\u00ecnh';if(roadBlocked(o))return 'C\u1ea7n ch\u1eeba l\u1ed1i \u0111i';if(FIELDS.some(f=>overlaps(o,f,.45))||overlaps(o,{x:-7,z:5,w:3.6,d:3.6,a:0},.2))return 'V\u01b0\u1edbng ru\u1ed9ng ho\u1eb7c gi\u1ebfng';for(const tree of trees){const dx=tree.x-o.x,dz=tree.z-o.z,c=Math.cos(o.a),s=Math.sin(o.a);if(Math.abs(c*dx-s*dz)<t.w/2+1.4&&Math.abs(s*dx+c*dz)<t.d/2+1.4)return 'V\u01b0\u1edbng c\u00e2y';}return '';}
export function initialState(){return {version:2,resources:[500,300],built:[]};}
export function validateSave(raw,trees=[]){if(!raw||raw.version!==2||!Array.isArray(raw.resources)||raw.resources.length!==2||raw.resources.some(v=>!Number.isFinite(v)||v<0||v>100000)||!Array.isArray(raw.built)||raw.built.length>LIMIT-START.length)throw Error('Invalid save');const s=initialState(),all=START.slice();for(const b of raw.built){if(!b||!Number.isInteger(b.v)||b.v<0||b.v>3||placementReason(b,all,trees,[Infinity,Infinity]))throw Error('Invalid building');const o={type:b.type,x:b.x,z:b.z,a:b.a,v:b.v};s.built.push(o);all.push(o);}const spent=s.built.reduce((a,b)=>a.map((v,i)=>v+TYPES[b.type].cost[i]),[0,0]);if(spent[0]>500||spent[1]>300||raw.resources.some((v,i)=>v!==[500,300][i]-spent[i]))throw Error('Invalid budget');s.resources=raw.resources.slice();return s;}
export function random(seed=731){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}

// RAF timestamps can precede work completed during a long initialization frame.
export function frameDelta(now,previous){return Math.min(.05,Math.max(0,(now-previous)/1000));}
