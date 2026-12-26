export const VERSION = '0.7.0';
export const WORLD_LIMIT = 112;
export const PLAYER_RADIUS = 2.2;
export const ISLANDS = [
  [-25, -15, 8], [22, -23, 10], [-24, 22, 10], [28, 22, 7],
  [0, -43, 6], [1, 40, 5], [-45, 3, 7], [48, 0, 8],
  [-83,-78,12],[-35,-88,9],[17,-87,13],[73,-80,10],
  [88,-32,13],[83,18,11],[81,76,13],[30,83,10],
  [-24,88,12],[-79,76,10],[-87,23,11],[-84,-26,9],
].map(([x, z, r], seed) => ({ x, z, r, seed }));
export const ENEMY_SPAWNS = [[-12, -31], [34, -10], [-35, 8], [12, 32],[-62,-67],[49,-66],[64,53],[-54,62]];
export const TREASURE_SPAWNS = [
  [-10, -10], [10, -12], [4, -30], [-35, -29],
  [38, 9], [13, 13], [-12, 34], [-36, 33],
  [-64,-94],[-8,-104],[49,-94],[101,-62],
  [101,48],[55,96],[-53,97],[-101,52],
];
export const TREASURE_COUNT=TREASURE_SPAWNS.length;
export const PORT_SEEDS=Object.freeze([0,3,5,9,13,16,19]);
export const PORTS=Object.freeze(ISLANDS.filter(i=>PORT_SEEDS.includes(i.seed)).map(i=>Object.freeze({
  id:i.seed,name:['Bến Gió','Bến San Hô','Bến Dừa','Bến Cối Xay','Bến Ngọc','Bến Vịnh','Bến Hoàng Hôn'][PORT_SEEDS.indexOf(i.seed)],
  x:i.x,z:i.z+coastlineRadius(i,Math.PI/2)+2.25
})));
export function nearestPort(x,z){
  let nearest=null,best=6.7;
  for(const p of PORTS){const distance=Math.hypot(x-p.x,z-p.z);if(distance<best){best=distance;nearest=p;}}
  return nearest;
}
export function repairOffer(port,hp,speed,used){
  if(!port)return {ok:false,reason:'far',amount:0};
  if(used.has(port.id))return {ok:false,reason:'used',amount:0};
  if(Math.abs(speed)>1.2)return {ok:false,reason:'moving',amount:0};
  if(hp>=100)return {ok:false,reason:'full',amount:0};
  return {ok:true,reason:'ready',amount:Math.min(35,100-hp)};
}
export const WEATHER_LABELS = {
  dawn: 'Bình minh', day: 'Trời nắng', sunset: 'Hoàng hôn', night: 'Ban đêm', storm: 'Mưa giông',
};
export function coastlineRadius(island, angle) {
  return island.r * (1 + .11 * Math.sin(angle * 3 + island.seed)
    + .06 * Math.cos(angle * 5 - island.seed));
}
// Used by movement, projectiles and navigation so terrain and collision agree.
export function isBlocked(x, z, radius = 0, obstacles = []) {
  if (Math.abs(x) + radius > WORLD_LIMIT || Math.abs(z) + radius > WORLD_LIMIT) return true;
  for (const island of ISLANDS) {
    const dx = x - island.x, dz = z - island.z;
    if (Math.hypot(dx, dz) < coastlineRadius(island, Math.atan2(dz, dx)) + radius) return true;
  }
  return obstacles.some(o => Math.hypot(x - o.x, z - o.z) < o.r + radius);
}
export function clamp(value, lo, hi) { return Math.min(hi, Math.max(lo, value)); }
export function angleDelta(target, current) {
  return Math.atan2(Math.sin(target - current), Math.cos(target - current));
}
export function seededRandom(seed = 12345) {
  return () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };
}
