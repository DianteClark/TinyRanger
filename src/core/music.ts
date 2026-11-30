import { Sfx } from './sfx';

/**
 * Procedural chiptune: each theme is generated from a seed (chords, bassline,
 * motif), then layered by intensity: 0 calm, 1 explore, 2 combat, 3 boss.
 */
export interface Theme {
  seed: number;
  tempo: number;
  root: number; // midi note of tonic (e.g. 57 = A3)
  mode: 'minor' | 'major' | 'dorian' | 'phrygian' | 'lydian';
}

const MODES: Record<Theme['mode'], number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
};
const PROGS = [[0, 5, 3, 4], [0, 3, 4, 4], [0, 6, 5, 4], [0, 4, 5, 3], [0, 2, 5, 4], [0, 5, 6, 4]];

export const THEMES: Record<string, Theme> = {
  title: { seed: 7, tempo: 100, root: 60, mode: 'major' },
  wood: { seed: 11, tempo: 116, root: 57, mode: 'dorian' },
  shop: { seed: 23, tempo: 92, root: 62, mode: 'lydian' },
  boss: { seed: 99, tempo: 148, root: 52, mode: 'phrygian' },
  death: { seed: 5, tempo: 70, root: 50, mode: 'minor' },
};

/** Deterministic theme for any biome without a hand-made one. */
export function themeFor(name: string): Theme {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const modes: Theme['mode'][] = ['minor', 'dorian', 'phrygian', 'major', 'lydian', 'minor', 'dorian'];
  const bright = /christmas|desert|jungle|underwater|peak|forest/.test(name);
  return { seed: h % 997, tempo: 100 + (h % 36), root: 50 + (h % 12), mode: bright ? (['major', 'lydian', 'dorian'] as const)[h % 3] : modes[h % modes.length] };
}

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

class Rand {
  constructor(private s: number) {}
  next() { this.s = (this.s * 1664525 + 1013904223) >>> 0; return this.s / 4294967296; }
  int(n: number) { return Math.floor(this.next() * n); }
}

interface Song {
  theme: Theme;
  chords: number[][]; // per bar: scale-degree triad -> midi notes
  bass: (number | null)[]; // per 16th, 4 bars
  lead: (number | null)[];
  arpPattern: number[];
  drums: string[]; // per 16th: 'k' kick, 's' snare, 'h' hat, '' none
}

function compose(t: Theme): Song {
  const r = new Rand(t.seed * 9301 + 49297);
  const scale = MODES[t.mode];
  const deg = (d: number, oct = 0) => t.root + scale[((d % 7) + 7) % 7] + 12 * (oct + Math.floor(d / 7));
  const prog = PROGS[r.int(PROGS.length)];
  const chords = prog.map((d) => [deg(d), deg(d + 2), deg(d + 4)]);
  const bass: (number | null)[] = [];
  const grooves = [[0, 8], [0, 6, 8, 14], [0, 3, 8, 11], [0, 4, 8, 12], [0, 7, 10]];
  const groove = grooves[r.int(grooves.length)];
  for (let b = 0; b < 4; b++)
    for (let s = 0; s < 16; s++) bass.push(groove.includes(s) ? chords[b][s === 8 && r.next() < 0.3 ? 2 : 0] - 24 : null);
  // lead: a 2-bar motif, repeated with a varied ending
  const motif: (number | null)[] = [];
  let d = r.int(5);
  for (let s = 0; s < 32; s++) {
    if (s % 2 === 1 && r.next() < 0.7) { motif.push(null); continue; }
    if (r.next() < 0.28) { motif.push(null); continue; }
    d += [-2, -1, -1, 0, 1, 1, 2][r.int(7)];
    d = Math.max(-2, Math.min(9, d));
    motif.push(deg(d, 1));
  }
  const lead = [...motif, ...motif.slice(0, 24), ...motif.slice(24).map((n) => (n ? n + (r.next() < 0.5 ? 2 : -1) : null))];
  const arpPatterns = [[0, 1, 2, 1], [0, 1, 2, 3], [0, 2, 1, 2], [2, 1, 0, 1]];
  const drums: string[] = [];
  for (let s = 0; s < 16; s++) drums.push(s === 0 || s === 8 || (s === 10 && r.next() < 0.5) ? 'k' : s === 4 || s === 12 ? 's' : 'h');
  return { theme: t, chords, bass, lead, arpPattern: arpPatterns[r.int(4)], drums };
}

class MusicEngine {
  private song: Song | null = null;
  private next: Song | null = null;
  private step = 0;
  private time = 0;
  private timer: number | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  intensity = 1;
  volume = 0.32;
  muted = false;
  private current = '';

  private ensure() {
    const ctx = Sfx.ctx;
    if (!ctx) return null;
    if (!this.out) {
      this.out = ctx.createGain();
      this.out.gain.value = this.muted ? 0 : this.volume;
      this.out.connect(Sfx.bus ?? ctx.destination);
      const n = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = n;
    }
    return ctx;
  }

  /** Switch to a theme (takes effect at the next bar so the beat never breaks). */
  play(name: string, intensity?: number) {
    if (intensity !== undefined) this.intensity = intensity;
    if (name === this.current) return;
    this.current = name;
    const t = THEMES[name] ?? themeFor(name);
    this.next = compose(t);
    const ctx = this.ensure();
    if (!ctx) return;
    if (!this.song) { this.song = this.next; this.next = null; this.step = 0; this.time = ctx.currentTime + 0.1; }
    if (this.timer === null) this.timer = window.setInterval(() => this.tick(), 40);
  }

  setIntensity(i: number) { this.intensity = i; }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.out && Sfx.ctx) this.out.gain.setTargetAtTime(m ? 0 : this.volume, Sfx.ctx.currentTime, 0.05);
  }

  stop() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null; this.song = null; this.current = '';
  }

  private tick() {
    const ctx = Sfx.ctx;
    if (!ctx || !this.song || !this.out) return;
    if (ctx.state !== 'running') { this.time = ctx.currentTime + 0.05; return; }
    if (this.time < ctx.currentTime - 0.2) this.time = ctx.currentTime + 0.05; // tab was hidden; resync
    while (this.time < ctx.currentTime + 0.2) {
      const song = this.song;
      const tempo = song.theme.tempo + (this.intensity >= 3 ? 8 : 0);
      const dur = 60 / tempo / 4;
      const s = this.step % 64, bar = Math.floor(s / 16), sub = s % 16;
      const I = this.intensity;
      const b = song.bass[s];
      if (b !== null) this.note('triangle', midiHz(b), this.time, dur * (I >= 2 ? 1.6 : 2.6), 0.5);
      if (I >= 1) {
        const ch = song.chords[bar];
        const n = ch[song.arpPattern[sub % 4] % 3] + (song.arpPattern[sub % 4] === 3 ? 12 : 0);
        if (I >= 2 || sub % 2 === 0) this.note('square', midiHz(n + 12), this.time, dur * 0.8, 0.07, 0.125);
      }
      const l = song.lead[s];
      if (l !== null && (I !== 2 || bar % 2 === 1 || I >= 3)) this.note('square', midiHz(l), this.time, dur * 1.7, I === 0 ? 0.08 : 0.11, 0.5, true);
      if (I >= 2) {
        const dr = song.drums[sub];
        if (dr === 'k') this.kick(this.time);
        else if (dr === 's') this.snare(this.time, I >= 3 ? 0.35 : 0.25);
        else if (dr === 'h' && (I >= 3 || sub % 2 === 0)) this.hat(this.time);
      } else if (I === 1 && sub === 0) this.hat(this.time);
      this.time += dur;
      this.step++;
      if (this.step % 16 === 0 && this.next) { this.song = this.next; this.next = null; this.step = 0; }
    }
  }

  private note(type: OscillatorType, hz: number, t: number, len: number, vol: number, duty = 0.5, vib = false) {
    const ctx = Sfx.ctx!;
    const o = ctx.createOscillator();
    if (type === 'square' && duty !== 0.5) {
      // pulse wave via PeriodicWave for thin chiptune duty cycles
      const n = 16, re = new Float32Array(n), im = new Float32Array(n);
      for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
      o.setPeriodicWave(ctx.createPeriodicWave(re, im));
    } else o.type = type;
    o.frequency.value = hz;
    if (vib) {
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 5.5; lg.gain.value = hz * 0.006;
      lfo.connect(lg).connect(o.frequency);
      lfo.start(t + 0.08); lfo.stop(t + len + 0.05);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.4), t + len * 0.7);
    g.gain.linearRampToValueAtTime(0, t + len);
    o.connect(g).connect(this.out!);
    o.start(t); o.stop(t + len + 0.02);
  }

  private kick(t: number) {
    const ctx = Sfx.ctx!;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(0.7, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g).connect(this.out!);
    o.start(t); o.stop(t + 0.16);
  }

  private snare(t: number, vol: number) { this.noiseHit(t, 0.12, vol, 1800); }
  private hat(t: number) { this.noiseHit(t, 0.03, 0.08, 7000); }

  private noiseHit(t: number, len: number, vol: number, hp: number) {
    const ctx = Sfx.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = hp;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    src.connect(f).connect(g).connect(this.out!);
    src.start(t, Math.random() * 0.3, len + 0.01);
  }
}

export const Music = new MusicEngine();
