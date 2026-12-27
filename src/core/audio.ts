type Tone = [wave: OscillatorType, from: number, to: number, dur: number, vol: number, delay?: number];
interface Sfx { t?: Tone[]; n?: [cut: number, end: number, dur: number, vol: number, delay?: number][]; gap?: number }

/** Every sound is synthesised here, so the game ships with no audio files. */
const S: Record<string, Sfx> = {
  gun_zip: { t: [['square', 880, 190, 0.09, 0.16]], n: [[4000, 800, 0.05, 0.16]] }, gun_buzz: { t: [['square', 620, 170, 0.055, 0.12]], n: [[5000, 1500, 0.04, 0.14]] },
  gun_honk: { t: [['sawtooth', 260, 60, 0.2, 0.26]], n: [[2600, 250, 0.22, 0.42]] }, gun_volt: { t: [['sawtooth', 760, 140, 0.08, 0.14]], n: [[4200, 900, 0.06, 0.18]] },
  gun_bounce: { t: [['sine', 1100, 300, 0.13, 0.26], ['triangle', 1650, 500, 0.08, 0.1]] }, gun_long: { t: [['sawtooth', 1800, 90, 0.32, 0.2], ['sine', 160, 50, 0.3, 0.32]], n: [[6000, 500, 0.2, 0.24]] },
  gun_party: { t: [['triangle', 190, 480, 0.24, 0.26]], n: [[1200, 3200, 0.26, 0.24]] }, gun_storm: { t: [['square', 520, 210, 0.045, 0.1]], n: [[5200, 1600, 0.035, 0.13]] },
  foeShot: { t: [['square', 420, 130, 0.09, 0.08]], gap: 0.05 }, foeOrb: { t: [['sine', 340, 620, 0.16, 0.13]], gap: 0.06 }, lob: { t: [['triangle', 260, 620, 0.22, 0.14]], gap: 0.08 },
  swing: { n: [[900, 4200, 0.13, 0.26]] }, swing2: { n: [[350, 1600, 0.26, 0.36]] }, hitMelee: { t: [['square', 210, 60, 0.13, 0.24]], n: [[3500, 500, 0.1, 0.34]] }, parry: { t: [['triangle', 1500, 2600, 0.2, 0.24], ['sine', 2200, 3100, 0.26, 0.14, 0.04]] },
  kunai: { n: [[2600, 7000, 0.09, 0.2]], t: [['triangle', 1800, 900, 0.07, 0.1]] }, clink: { t: [['triangle', 3100, 2400, 0.09, 0.1]] }, throw: { n: [[700, 2600, 0.16, 0.2]] },
  hit: { t: [['square', 1500, 1100, 0.035, 0.07]], gap: 0.03 }, crit: { t: [['square', 1900, 2500, 0.07, 0.1]], gap: 0.04 }, block: { t: [['triangle', 700, 520, 0.09, 0.16]], gap: 0.06 }, shatter: { n: [[6000, 1200, 0.35, 0.36]], t: [['triangle', 2400, 700, 0.3, 0.14]] },
  boom: { t: [['sine', 150, 32, 0.5, 0.5]], n: [[1800, 90, 0.5, 0.5]], gap: 0.05 }, pop: { t: [['sine', 260, 70, 0.2, 0.3]], n: [[2600, 300, 0.18, 0.26]], gap: 0.05 }, slam: { t: [['sine', 110, 28, 0.45, 0.5]], n: [[700, 80, 0.32, 0.4]] }, beam: { t: [['sawtooth', 90, 140, 0.7, 0.16]] }, zap: { t: [['sawtooth', 2100, 300, 0.12, 0.11]], gap: 0.05 }, freeze: { t: [['sine', 1500, 2700, 0.24, 0.12]], n: [[8000, 4000, 0.2, 0.1]], gap: 0.08 },
  koHuman: { t: [['square', 520, 120, 0.2, 0.15]], n: [[2200, 400, 0.14, 0.2]], gap: 0.04 }, koMonster: { t: [['sawtooth', 300, 70, 0.24, 0.16], ['sine', 700, 180, 0.18, 0.13]], gap: 0.04 }, spawn: { t: [['sine', 180, 720, 0.24, 0.1]], gap: 0.1 }, roar: { t: [['sawtooth', 130, 52, 0.9, 0.34], ['square', 92, 44, 0.9, 0.16]], n: [[700, 160, 0.8, 0.26]] },
  hop: { t: [['sine', 240, 480, 0.09, 0.05]], gap: 0.12 }, bark: { t: [['sawtooth', 420, 210, 0.12, 0.13]] }, fuse: { t: [['square', 900, 1800, 0.5, 0.08]] }, charge: { t: [['sawtooth', 160, 900, 0.7, 0.12]] }, blink: { t: [['sine', 1500, 200, 0.24, 0.18]] },
  jump: { t: [['sine', 300, 560, 0.1, 0.12]] }, jump2: { t: [['sine', 440, 860, 0.12, 0.14]] }, land: { n: [[500, 120, 0.1, 0.2]] }, dash: { n: [[700, 5200, 0.17, 0.26]] }, pad: { t: [['sine', 260, 1300, 0.32, 0.24]] }, step: { n: [[420, 200, 0.045, 0.05]] },
  reload: { t: [['square', 340, 260, 0.05, 0.08], ['square', 460, 380, 0.05, 0.08, 0.14]] }, reloaded: { t: [['square', 620, 940, 0.07, 0.1]] }, swap: { t: [['square', 520, 700, 0.05, 0.07]] }, nope: { t: [['square', 190, 150, 0.13, 0.12]] },
  coin: { t: [['square', 1180, 1180, 0.04, 0.05], ['square', 1760, 1760, 0.08, 0.05, 0.04]], gap: 0.035 }, pick: { t: [['triangle', 700, 1050, 0.11, 0.18]] }, armor: { t: [['triangle', 500, 750, 0.14, 0.2]] }, heal: { t: [['sine', 520, 780, 0.15, 0.2], ['sine', 780, 1170, 0.18, 0.18, 0.09]] }, buy: { t: [['square', 880, 880, 0.06, 0.1], ['square', 1320, 1320, 0.14, 0.1, 0.07]] },
  epic: { t: [['triangle', 523, 523, 0.1, 0.2], ['triangle', 659, 659, 0.1, 0.2, 0.08], ['triangle', 784, 784, 0.1, 0.2, 0.16], ['triangle', 1047, 1047, 0.32, 0.22, 0.24]] }, chest: { t: [['triangle', 392, 392, 0.1, 0.18], ['triangle', 587, 587, 0.1, 0.18, 0.09], ['triangle', 784, 784, 0.26, 0.2, 0.18]] }, secret: { t: [['sine', 660, 660, 0.12, 0.2], ['sine', 880, 880, 0.12, 0.2, 0.1], ['sine', 1175, 1175, 0.12, 0.2, 0.2], ['sine', 1760, 1760, 0.4, 0.2, 0.3]] },
  lock: { t: [['sawtooth', 220, 110, 0.28, 0.18]] }, clear: { t: [['triangle', 523, 523, 0.1, 0.18], ['triangle', 784, 784, 0.24, 0.2, 0.1]] }, portal: { t: [['sine', 220, 1500, 0.8, 0.26]] }, die: { t: [['sawtooth', 440, 55, 1.1, 0.26]] }, ui: { t: [['square', 660, 660, 0.03, 0.05]] }, ok: { t: [['square', 660, 990, 0.08, 0.09]] },
};
const SCALE = [0, 3, 5, 7, 10], ROOTS = [0, 0, -4, -2];

export class Audio {
  private c: AudioContext | null = null; private sfx!: GainNode; private mus!: GainNode; private noise!: AudioBuffer; private last = new Map<string, number>();
  private next = 0; private step = 0; /** 0 calm, 1 fight, 2 boss */ mood = 0; private key = 110; private seed = 1; vol = { sfx: 0.8, music: 0.5 };
  start() {
    if (this.c) { if (this.c.state === 'suspended') void this.c.resume(); return; }
    try { this.c = new AudioContext(); } catch { return; }
    const c = this.c, comp = c.createDynamicsCompressor(); comp.connect(c.destination); this.sfx = c.createGain(); this.mus = c.createGain(); this.sfx.connect(comp); this.mus.connect(comp); this.setVol();
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.next = c.currentTime + 0.1;
  }
  setVol() { if (this.c) { this.sfx.gain.value = this.vol.sfx; this.mus.gain.value = this.vol.music * 0.55; } }
  song(n: number) { this.key = 98 * Math.pow(2, ((n * 5) % 12) / 12 - 0.4); this.seed = n * 7 + 3; }
  play(name: string, vol = 1) {
    const s = S[name], c = this.c; if (!s || !c || vol < 0.03) return;
    const now = c.currentTime; if (now - (this.last.get(name) ?? -1) < (s.gap ?? 0.02)) return; this.last.set(name, now);
    const v = 0.94 + Math.random() * 0.12;
    for (const [w, a, b, d, g, dl = 0] of s.t ?? []) this.tone(this.sfx, w, a * v, b * v, now + dl, d, g * vol);
    for (const [a, b, d, g, dl = 0] of s.n ?? []) this.hiss(this.sfx, a * v, b, now + dl, d, g * vol);
  }
  private tone(out: AudioNode, w: OscillatorType, a: number, b: number, t: number, d: number, g: number) { const o = this.c!.createOscillator(), e = this.c!.createGain(); o.type = w; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, b), t + d); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(e).connect(out); o.start(t); o.stop(t + d + 0.02); }
  private hiss(out: AudioNode, a: number, b: number, t: number, d: number, g: number) { const o = this.c!.createBufferSource(), f = this.c!.createBiquadFilter(), e = this.c!.createGain(); o.buffer = this.noise; f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, b), t + d); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(f).connect(e).connect(out); o.start(t, Math.random() * 0.5); o.stop(t + d + 0.02); }
  /** Schedules the synthwave loop a little ahead of time. Drums and lead join as the mood rises. */
  update() {
    const c = this.c; if (!c || c.state !== 'running') return; if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05;
    const beat = 60 / (this.mood === 2 ? 142 : this.mood === 1 ? 132 : 112) / 4;
    while (this.next < c.currentTime + 0.14) {
      const s = this.step % 16, bar = (this.step >> 4) % 4, t = this.next, root = this.key * Math.pow(2, ROOTS[bar] / 12), m = this.mood, o = this.mus;
      if (m > 0 ? s % 2 === 0 : s % 4 === 0) this.tone(o, 'sawtooth', root / 2, root / 2, t, beat * 1.7, 0.2);
      if (m > 0) { if (s % 4 === 0) this.tone(o, 'sine', 150, 42, t, 0.14, 0.6); if (s % 8 === 4) this.hiss(o, 1900, 900, t, 0.13, 0.3); if (s % 2) this.hiss(o, 8000, 7000, t, 0.03, 0.12); }
      const h = (this.step * 31 + this.seed * 17 + ((this.step >> 2) % 3) * 13) % 7;
      if (h < (m === 0 ? 2 : 4)) this.tone(o, m === 2 ? 'square' : 'triangle', root * 2 * Math.pow(2, SCALE[(h * 2 + s + this.seed) % 5] / 12), root * 2 * Math.pow(2, SCALE[(h * 2 + s + this.seed) % 5] / 12), t, beat * 2.2, m === 2 ? 0.075 : 0.13);
      if (s === 0) for (const k of [0, 7, 12]) this.tone(o, 'triangle', root * Math.pow(2, k / 12), root * Math.pow(2, k / 12), t, beat * 15, 0.06);
      this.next += beat; this.step++;
    }
  }
}
