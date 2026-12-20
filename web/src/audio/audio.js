// 程序化声音：古筝（Karplus-Strong 拨弦，五声音阶）+ 风声水声 + 报时钟 + 轻响。
export class Audio {
  constructor() {
    this.ctx = null; this.on = false; this.night = false;
  }
  start() {
    if (this.ctx) { this.ctx.resume(); this.on = true; return; }
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(ctx.destination);
    this.music = ctx.createGain(); this.music.gain.value = 0.22; this.music.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.5; this.sfx.connect(this.master);
    // 混响：短噪声卷积
    const ir = ctx.createBuffer(2, ctx.sampleRate * 2.6, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
    this.verb = ctx.createConvolver(); this.verb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.35; this.verb.connect(wet); wet.connect(this.master);
    this.ambience();
    this.on = true;
    this.loop();
  }
  toggle() { if (!this.ctx) { this.start(); return true; } this.on = !this.on; this.master.gain.setTargetAtTime(this.on ? 0.5 : 0, this.ctx.currentTime, 0.3); return this.on; }

  pluck(freq, t, vel = 0.5, dest = this.music) {
    const ctx = this.ctx, sr = ctx.sampleRate, N = Math.round(sr / freq), len = sr * 3.2;
    const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
    const ring = new Float32Array(N);
    for (let i = 0; i < N; i++) ring[i] = (Math.random() * 2 - 1) * (i < N * 0.5 ? 1 : 0.6);
    let idx = 0;
    const damp = this.night ? 0.993 : 0.996;
    for (let i = 0; i < len; i++) {
      const a = ring[idx], b = ring[(idx + 1) % N];
      const v = (a + b) * 0.5 * damp;
      ring[idx] = v; d[i] = a; idx = (idx + 1) % N;
    }
    const src = ctx.createBufferSource(); src.buffer = buf;
    // 轻微滑音（古筝按弦）
    if (Math.random() < 0.25) src.playbackRate.setValueAtTime(1, t + 0.25), src.playbackRate.linearRampToValueAtTime(1.059, t + 0.55);
    const g = ctx.createGain(); g.gain.value = vel;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = this.night ? 1800 : 3200;
    src.connect(lp); lp.connect(g); g.connect(dest); g.connect(this.verb);
    src.start(t);
  }
  loop() {
    // 宫商角徵羽，D 调
    const scale = [293.66, 329.63, 369.99, 440.0, 493.88];
    const notes = [];
    for (const o of [0.5, 1, 2]) for (const f of scale) notes.push(f * o);
    let last = 7;
    const phrase = () => {
      if (!this.ctx) return;
      const t0 = this.ctx.currentTime + 0.1;
      if (this.on) {
        let t = t0;
        const n = 4 + Math.floor(Math.random() * 5);
        for (let i = 0; i < n; i++) {
          last = Math.max(2, Math.min(notes.length - 1, last + Math.round((Math.random() - 0.5) * 4)));
          this.pluck(notes[last], t, 0.35 + Math.random() * 0.25);
          if (Math.random() < 0.3) this.pluck(notes[Math.max(0, last - 5)], t, 0.2);
          t += [0.35, 0.5, 0.7, 1.0][Math.floor(Math.random() * 4)] * (this.night ? 1.4 : 1);
        }
      }
      setTimeout(phrase, (5 + Math.random() * 6) * 1000 * (this.night ? 1.4 : 1));
    };
    setTimeout(phrase, 1500);
  }
  ambience() {
    const ctx = this.ctx, len = ctx.sampleRate * 8;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) { b = b * 0.985 + (Math.random() * 2 - 1) * 0.015; d[i] = b * 6; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.6;
    const g = ctx.createGain(); g.gain.value = 0.05;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 0.03;
    lfo.connect(lg); lg.connect(g.gain); lfo.start();
    src.connect(bp); bp.connect(g); g.connect(this.master); src.start();
  }
  bell() {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    for (const [f, a] of [[196, 0.5], [392.8, 0.22], [589, 0.12], [981, 0.05]]) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * 0.4, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 4);
      o.connect(g); g.connect(this.sfx); g.connect(this.verb); o.start(t); o.stop(t + 4.2);
    }
  }
  chime(v = 0.3) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    this.pluck(880, t, v, this.sfx); this.pluck(1318.5, t + 0.12, v * 0.7, this.sfx);
  }
  setNight(n) { this.night = n; }
}
