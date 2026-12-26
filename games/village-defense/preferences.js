// Render budgets are independent of game rules and save schema v2.
export const RELEASE = '0.5.3';
export const SAVE_KEY = 'pvtcat.thanh-lang.save.v2';
export const PREFS_KEY = 'pvtcat.thanh-lang.settings.v2';
export const PROFILES = Object.freeze({
  low: Object.freeze({ dpr: 1, pixels: 1440000, shadow: 0, grass: 0, anisotropy: 2, fps: 30 }),
  medium: Object.freeze({ dpr: 1.25, pixels: 2304000, shadow: 1024, grass: 0.45, anisotropy: 4, fps: 60 }),
  high: Object.freeze({ dpr: 1.75, pixels: 3686400, shadow: 2048, grass: 1, anisotropy: 8, fps: 60 })
});
export function normalizePreferences(value) {
  const p = value && typeof value === 'object' ? value : {};
  return {
    quality: Object.hasOwn(PROFILES, p.quality) ? p.quality : 'medium',
    sound: p.sound !== false,
    ambient: p.ambient !== false,
    volume: Number.isFinite(p.volume) ? Math.min(1, Math.max(0, p.volume)) : 0.35
  };
}
export function readPreferences(storage) {
  try { return normalizePreferences(JSON.parse(storage.getItem(PREFS_KEY))); }
  catch { return normalizePreferences(null); }
}
export function pixelRatio(profile, width, height, dpr = 1) {
  const p = PROFILES[profile] || PROFILES.medium;
  return Math.min(Math.max(0.1, dpr), p.dpr, Math.sqrt(p.pixels / Math.max(1, width * height)));
}
export function summary(state) {
  return { wave: state.wave, people: state.people, guards: state.guards.length,
    buildings: state.buildings.filter(b => b.p >= 1).length,
    minutes: Math.floor(state.time / 60) };
}
