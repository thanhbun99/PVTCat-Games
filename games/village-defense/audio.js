// Small synthesized soundscape; no audio downloads or autoplay before a gesture.
export function createAudio(initial, env = globalThis) {
  let settings = { ...initial }, ctx = null, master = null, ambience = null;
  let active = false, ambientSource = null, birdClock = 5, noise = null, supported = true;
  const voices = new Set(), last = new Map();
  function gain() {
    if (!master) return;
    master.gain.setTargetAtTime(settings.sound ? settings.volume : 0, ctx.currentTime, 0.04);
    ambience.gain.setTargetAtTime(active && settings.ambient ? 0.025 : 0, ctx.currentTime, 0.2);
  }
  function initialize() {
    if (ctx) return;
    const Context = env.AudioContext || env.webkitAudioContext;
    if (!Context) { supported = false; return; }
    ctx = new Context(); master = ctx.createGain(); ambience = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    master.connect(compressor); compressor.connect(ctx.destination); ambience.connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0); let smooth = 0;
    for (let i = 0; i < data.length; i++) { smooth = (smooth + (Math.random() * 2 - 1) * 0.02) / 1.02; data[i] = smooth * 3; }
    ambientSource = ctx.createBufferSource(); ambientSource.buffer = noise; ambientSource.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 650;
    ambientSource.connect(filter); filter.connect(ambience); ambientSource.start();
    master.gain.value = 0; ambience.gain.value = 0; gain();
  }
  // Called directly from a click/key event. Failure must not stop the game.
  async function unlock() {
    if (!settings.sound) return true;
    try { initialize(); if (!ctx) return false; await ctx.resume(); gain(); return ctx.state === 'running'; }
    catch { supported = false; return false; }
  }
  function tone(frequency, duration = 0.15, level = 0.12, delay = 0, type = 'sine', end = frequency) {
    if (!ctx || !settings.sound || ctx.state !== 'running' || voices.size >= 12) return;
    const osc = ctx.createOscillator(), envelope = ctx.createGain(), start = ctx.currentTime + delay;
    osc.type = type; osc.frequency.setValueAtTime(frequency, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, end), start + duration);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.001, level), start + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(envelope); envelope.connect(master); voices.add(osc);
    osc.onended = () => { osc.disconnect(); envelope.disconnect(); voices.delete(osc); };
    osc.start(start); osc.stop(start + duration + 0.02);
  }
  function play(name) {
    if (!ctx || !settings.sound || ctx.state !== 'running') return;
    const now = ctx.currentTime, limit = name === 'shot' ? 0.35 : 0.07;
    if (now - (last.get(name) ?? -100) < limit) return; last.set(name, now);
    if (name === 'ui') tone(540, 0.07, 0.035, 0, 'sine', 420);
    else if (name === 'build') { tone(140, 0.14, 0.12, 0, 'triangle', 65); tone(180, 0.12, 0.08, 0.12, 'triangle', 90); }
    else if (name === 'error') tone(140, 0.2, 0.08, 0, 'triangle', 95);
    else if (name === 'shot') tone(950, 0.075, 0.025, 0, 'triangle', 180);
    else if (name === 'wave') [146.83, 146.83, 220].forEach((f, i) => tone(f, 0.65, 0.11, i * 0.4, 'triangle'));
    else if (name === 'won') [261.63, 329.63, 392, 523.25].forEach((f, i) => tone(f, 0.65, 0.1, i * 0.16));
    else if (name === 'lost') [220, 174.61, 130.81].forEach((f, i) => tone(f, 0.7, 0.09, i * 0.22, 'triangle'));
    else if (name === 'saved' || name === 'recruit') { tone(440, 0.14, 0.07); tone(660, 0.2, 0.07, 0.1); }
  }
  function stopVoices() { for (const voice of voices) { try { voice.stop(); } catch { /* Already ended. */ } } voices.clear(); }
  function setActive(value) {
    active = !!value; gain();
    if (!active && ctx) { stopVoices(); ctx.suspend().catch(() => {}); }
    else if (active && ctx && settings.sound) ctx.resume().catch(() => {});
  }
  function configure(next) {
    settings = { ...next }; gain();
    if (!settings.sound) { stopVoices(); ctx?.suspend().catch(() => {}); }
    else if (active && ctx) ctx.resume().catch(() => {});
  }
  function update(dt, raid) {
    if (!active || !settings.sound || !settings.ambient || raid) return;
    birdClock -= dt; if (birdClock <= 0) {
      tone(1800, 0.16, 0.018, 0, 'sine', 2600);
      tone(2400, 0.12, 0.013, 0.21, 'sine', 1700);
      birdClock = 7 + Math.random() * 8;
    }
  }
  return { unlock, play, configure, setActive, update,
    status: () => ({ supported, state: ctx?.state || 'not-started', voices: voices.size }),
    dispose() { stopVoices(); ambientSource?.stop(); ctx?.close().catch(() => {}); ctx = null; } };
}
