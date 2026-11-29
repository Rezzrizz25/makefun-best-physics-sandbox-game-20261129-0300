// Tumbleworks sound — synthesized WebAudio only, no audio files, no network.
// Thuds, boings, pops and shatters, generated with oscillators + noise.
export class SoundBank {
  constructor() { this.ctx = null; this.enabled = true; this.unlocked = false; }
  ensure() {
    // Never create an AudioContext before a user gesture: headless runs and
    // screenshot mode would otherwise log autoplay warnings on every impact.
    if (!this.unlocked) return null;
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  unlock() { this.unlocked = true; this.ensure(); }
  tone(freq, dur, type, vol, slideTo) {
    const ctx = this.ensure(); if (!ctx || !this.enabled) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  }
  noise(dur, vol, filterFreq) {
    const ctx = this.ensure(); if (!ctx || !this.enabled) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(ctx.destination); src.start();
  }
  // power is the impact strength from the physics engine.
  impact(power, material) {
    if (power < 1200) return;
    const v = Math.min(0.5, power / 9000);
    if (material === 'rubber') this.tone(180, 0.18, 'sine', v, 420);       // boing
    else if (material === 'glass') this.noise(0.12, v * 0.8, 5200);        // tinkle
    else if (material === 'steel') this.tone(220, 0.12, 'square', v * 0.35, 140); // clank
    else this.tone(90, 0.14, 'sine', v, 45);                                // thud
    if (power > 6000) this.noise(0.08, v * 0.5, 900);
  }
  pop() { this.tone(520, 0.09, 'sine', 0.25, 900); }
  shatter() { this.noise(0.3, 0.5, 6500); this.tone(1400, 0.2, 'triangle', 0.15, 500); }
  boom() {
    this.noise(0.6, 0.9, 420);
    this.tone(60, 0.7, 'sine', 0.7, 28);
    this.tone(38, 0.9, 'sine', 0.5, 24);
  }
  click() { this.tone(700, 0.05, 'square', 0.12, 500); }
}
