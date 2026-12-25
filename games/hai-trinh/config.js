export const VERSION = '0.4.0';
export const WORLD_LIMIT = 62;
export const PLAYER_RADIUS = 2.2;
export const ISLANDS = [
  [-25, -15, 8], [22, -23, 10], [-24, 22, 10], [28, 22, 7],
  [0, -43, 6], [1, 40, 5], [-45, 3, 7], [48, 0, 8],
].map(([x, z, r], seed) => ({ x, z, r, seed }));
export const ENEMY_SPAWNS = [[-12, -31], [34, -10], [-35, 8], [12, 32]];
export const TREASURE_SPAWNS = [
  [-10, -10], [10, -12], [4, -30], [-35, -29],
  [39, 8], [13, 13], [-12, 34], [-36, 33],
];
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
