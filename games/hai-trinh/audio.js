// Original non-musical game effects. Audio starts only after a user gesture.
// Noise buffers are reused; voices disconnect after their short envelopes finish.
export function createAudio() {
  let context, master, ambience, filter, noise, enabled = false, active = true;
  let ambienceSource, voices = 0;
  function initialize() {
    if (context) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('Trình duyệt không hỗ trợ âm thanh.');
    context = new Audio();
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
    const values = noise.getChannelData(0);
    let smooth = 0;
    for (let i = 0; i < values.length; i++) {
      smooth = (smooth + (Math.random() * 2 - 1) * .06) / 1.06;
      values[i] = smooth * 3.2;
    }
    ambienceSource = context.createBufferSource();
    ambienceSource.buffer = noise;
    ambienceSource.loop = true;
    filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 540;
    ambience = context.createGain();
    ambience.gain.value = .055;
    ambienceSource.connect(filter).connect(ambience).connect(master);
    ambienceSource.start();
  }
  function gate() {
    if (!context) return;
    master.gain.setTargetAtTime(enabled && active ? .38 : 0, context.currentTime, .06);
  }
  return {
    get enabled() { return enabled; },
    async setEnabled(value) {
      if (value) {
        initialize();
        await context.resume();
        if (context.state !== 'running') throw new Error('Chưa thể bật âm thanh.');
      }
      enabled = Boolean(value);
      gate();
      return enabled;
    },
    setActive(value) { active = value; gate(); },
    update(dt, time, weather) {
      if (!context || !enabled || !active) return;
      const storm = typeof weather==='number'?Math.max(0,Math.min(1,weather)):weather==='storm'?1:0;
      ambience.gain.setTargetAtTime((.055+.075*storm) * (.7 + .3 * Math.sin(time * .62)), context.currentTime, .2);
      filter.frequency.setTargetAtTime(540+560*storm, context.currentTime, .3);
    },
    play(kind = 'cannon') {
      if (!context || !enabled || !active || context.state !== 'running' || voices >= 12) return;
      const t = context.currentTime;
      const gain = context.createGain();
      const effectFilter = context.createBiquadFilter();
      let source, duration;
      if (kind === 'treasure') {
        source = context.createOscillator();
        source.type = 'sine';
        source.frequency.setValueAtTime(1450, t);
        source.frequency.exponentialRampToValueAtTime(720, t + .18);
        duration = .19;
        effectFilter.type = 'lowpass'; effectFilter.frequency.value = 1900;
        gain.gain.setValueAtTime(.14, t);
      } else {
        source = context.createBufferSource(); source.buffer = noise;
        duration = kind === 'thunder' ? 1.65 : kind === 'explosion' ? .65 : .26;
        effectFilter.type = 'lowpass';
        effectFilter.frequency.setValueAtTime(kind === 'thunder' ? 220 : kind === 'hit' ? 1600 : 720, t);
        effectFilter.frequency.exponentialRampToValueAtTime(95, t + duration);
        gain.gain.setValueAtTime(kind === 'thunder' ? .34 : kind === 'explosion' ? .9 : .65, t);
      }
      gain.gain.exponentialRampToValueAtTime(.001, t + duration);
      source.connect(effectFilter).connect(gain).connect(master);
      voices++;
      source.onended = () => { source.disconnect(); effectFilter.disconnect(); gain.disconnect(); voices--; };
      source.start(); source.stop(t + duration);
    },
    dispose() {
      if (!context) return;
      ambienceSource.stop(); ambienceSource.disconnect(); filter.disconnect(); ambience.disconnect(); master.disconnect();
      context.close(); context = null; enabled = false;
    },
  };
}
