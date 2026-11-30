/**
 * Procedural chiptune SFX (sfxr-style), rendered once into AudioBuffers.
 * No audio files needed. Call Sfx.unlock() from the first user gesture.
 */
type Wave = 'square' | 'saw' | 'sine' | 'noise' | 'tri';

interface Voice {
  wave: Wave;
  f0: number; // start Hz
  f1?: number; // end Hz (slide)
  dur: number; // s
  attack?: number;
  vol?: number;
  duty?: number; // square duty 0..1
  vib?: [number, number]; // [rate Hz, depth fraction]
  curve?: number; // slide curve exponent (1 = linear)
  delay?: number; // s
  crush?: number; // sample-and-hold steps (lo-fi)
}

const DEFS: Record<string, Voice[]> = {
  pistol: [{ wave: 'square', f0: 900, f1: 180, dur: 0.09, duty: 0.3, vol: 0.35 }, { wave: 'noise', f0: 3000, dur: 0.05, vol: 0.25 }],
  smg: [{ wave: 'square', f0: 1100, f1: 260, dur: 0.06, duty: 0.25, vol: 0.28 }, { wave: 'noise', f0: 4000, dur: 0.035, vol: 0.2 }],
  rifle: [{ wave: 'saw', f0: 700, f1: 120, dur: 0.1, vol: 0.32 }, { wave: 'noise', f0: 2500, dur: 0.07, vol: 0.3 }],
  shotgun: [{ wave: 'noise', f0: 1800, f1: 300, dur: 0.22, vol: 0.5 }, { wave: 'square', f0: 220, f1: 60, dur: 0.16, duty: 0.5, vol: 0.3 }],
  sniper: [{ wave: 'saw', f0: 1600, f1: 90, dur: 0.28, vol: 0.38, curve: 0.5 }, { wave: 'noise', f0: 5000, f1: 800, dur: 0.2, vol: 0.32 }],
  heavy: [{ wave: 'square', f0: 300, f1: 70, dur: 0.18, duty: 0.5, vol: 0.4 }, { wave: 'noise', f0: 900, dur: 0.14, vol: 0.35 }],
  laser: [{ wave: 'square', f0: 1800, f1: 600, dur: 0.12, duty: 0.12, vol: 0.25, vib: [40, 0.08] }],
  bow: [{ wave: 'tri', f0: 300, f1: 900, dur: 0.1, vol: 0.4 }, { wave: 'noise', f0: 6000, dur: 0.06, vol: 0.12, delay: 0.02 }],
  launcher: [{ wave: 'noise', f0: 600, f1: 200, dur: 0.3, vol: 0.4 }, { wave: 'saw', f0: 160, f1: 60, dur: 0.25, vol: 0.3 }],
  melee: [{ wave: 'noise', f0: 2500, f1: 7000, dur: 0.12, vol: 0.3, curve: 2 }],
  enemyShot: [{ wave: 'square', f0: 520, f1: 260, dur: 0.1, duty: 0.5, vol: 0.18 }],
  enemyCharge: [{ wave: 'saw', f0: 200, f1: 700, dur: 0.35, vol: 0.18, vib: [18, 0.1] }],
  hit: [{ wave: 'square', f0: 260, f1: 120, dur: 0.06, duty: 0.5, vol: 0.3 }, { wave: 'noise', f0: 2000, dur: 0.04, vol: 0.2 }],
  crit: [{ wave: 'square', f0: 1400, f1: 400, dur: 0.1, duty: 0.25, vol: 0.32 }, { wave: 'noise', f0: 5000, dur: 0.06, vol: 0.25 }],
  wallHit: [{ wave: 'noise', f0: 1200, dur: 0.04, vol: 0.12 }],
  enemyDie: [{ wave: 'square', f0: 500, f1: 60, dur: 0.25, duty: 0.4, vol: 0.32, crush: 6 }, { wave: 'noise', f0: 1200, f1: 200, dur: 0.22, vol: 0.3 }],
  hurt: [{ wave: 'saw', f0: 380, f1: 90, dur: 0.25, vol: 0.45, vib: [30, 0.2] }, { wave: 'noise', f0: 800, dur: 0.12, vol: 0.3 }],
  armorHit: [{ wave: 'tri', f0: 1500, f1: 900, dur: 0.12, vol: 0.4 }, { wave: 'square', f0: 2200, f1: 1800, dur: 0.06, duty: 0.1, vol: 0.15 }],
  armorBreak: [{ wave: 'noise', f0: 6000, f1: 1500, dur: 0.3, vol: 0.4 }, { wave: 'tri', f0: 1800, f1: 300, dur: 0.3, vol: 0.3 }],
  coin: [{ wave: 'square', f0: 990, dur: 0.05, duty: 0.5, vol: 0.22 }, { wave: 'square', f0: 1480, dur: 0.12, duty: 0.5, vol: 0.22, delay: 0.05 }],
  energy: [{ wave: 'sine', f0: 700, f1: 1600, dur: 0.12, vol: 0.3 }],
  pickup: [{ wave: 'square', f0: 520, dur: 0.06, duty: 0.25, vol: 0.25 }, { wave: 'square', f0: 780, dur: 0.06, duty: 0.25, vol: 0.25, delay: 0.06 }, { wave: 'square', f0: 1040, dur: 0.1, duty: 0.25, vol: 0.25, delay: 0.12 }],
  heal: [{ wave: 'sine', f0: 520, f1: 1040, dur: 0.3, vol: 0.35, vib: [12, 0.05] }],
  chest: [{ wave: 'square', f0: 330, dur: 0.07, vol: 0.25 }, { wave: 'square', f0: 440, dur: 0.07, vol: 0.25, delay: 0.07 }, { wave: 'square', f0: 660, dur: 0.07, vol: 0.25, delay: 0.14 }, { wave: 'square', f0: 880, dur: 0.18, vol: 0.25, delay: 0.21 }],
  explosion: [{ wave: 'noise', f0: 900, f1: 60, dur: 0.6, vol: 0.6, curve: 0.6, crush: 3 }, { wave: 'sine', f0: 120, f1: 30, dur: 0.5, vol: 0.5 }],
  spawn: [{ wave: 'tri', f0: 120, f1: 520, dur: 0.25, vol: 0.18, vib: [25, 0.15] }],
  waveStart: [{ wave: 'square', f0: 330, dur: 0.12, duty: 0.5, vol: 0.2 }, { wave: 'square', f0: 330, dur: 0.12, duty: 0.5, vol: 0.2, delay: 0.18 }],
  clear: [{ wave: 'square', f0: 523, dur: 0.1, vol: 0.25 }, { wave: 'square', f0: 659, dur: 0.1, vol: 0.25, delay: 0.1 }, { wave: 'square', f0: 784, dur: 0.1, vol: 0.25, delay: 0.2 }, { wave: 'square', f0: 1046, dur: 0.3, vol: 0.25, delay: 0.3 }],
  stairs: [{ wave: 'tri', f0: 800, f1: 200, dur: 0.5, vol: 0.35, vib: [10, 0.05] }],
  swap: [{ wave: 'square', f0: 600, f1: 900, dur: 0.06, duty: 0.25, vol: 0.2 }],
  click: [{ wave: 'square', f0: 1200, dur: 0.03, duty: 0.5, vol: 0.15 }],
  uiOpen: [{ wave: 'square', f0: 660, f1: 990, dur: 0.06, duty: 0.5, vol: 0.15 }],
  uiClose: [{ wave: 'square', f0: 880, f1: 520, dur: 0.06, duty: 0.5, vol: 0.15 }],
  uiToggle: [{ wave: 'square', f0: 900, dur: 0.04, duty: 0.5, vol: 0.15 }],
  uiConfirm: [{ wave: 'square', f0: 660, dur: 0.06, vol: 0.2 }, { wave: 'square', f0: 990, dur: 0.1, vol: 0.2, delay: 0.06 }],
  noEnergy: [{ wave: 'square', f0: 180, dur: 0.08, duty: 0.5, vol: 0.2 }],
  dash: [{ wave: 'noise', f0: 1500, f1: 5000, dur: 0.15, vol: 0.25 }],
  death: [{ wave: 'square', f0: 440, f1: 55, dur: 1.0, duty: 0.5, vol: 0.4, vib: [8, 0.1] }],
  skill: [{ wave: 'saw', f0: 200, f1: 1200, dur: 0.25, vol: 0.3 }, { wave: 'sine', f0: 1200, f1: 1800, dur: 0.2, vol: 0.2, delay: 0.15 }],
  levelUp: [{ wave: 'square', f0: 392, dur: 0.08, vol: 0.25 }, { wave: 'square', f0: 523, dur: 0.08, vol: 0.25, delay: 0.08 }, { wave: 'square', f0: 659, dur: 0.08, vol: 0.25, delay: 0.16 }, { wave: 'square', f0: 784, dur: 0.24, vol: 0.25, delay: 0.24 }, { wave: 'tri', f0: 1568, dur: 0.3, vol: 0.2, delay: 0.24 }],
};

export type SfxName = keyof typeof DEFS;

/** Mix trims (measured offline): rapid-fire guns sit lower so they don't fatigue; enemy warning cues sit higher. */
const MIX: Partial<Record<string, number>> = { click: 0.5, uiOpen: 0.45, uiClose: 0.45, uiToggle: 0.5, uiConfirm: 0.5, noEnergy: 0.55, pistol: 0.72, smg: 0.8, heavy: 0.65, rifle: 0.85, enemyShot: 1.45, enemyCharge: 1.7, spawn: 1.3 };

function render(ctx: BaseAudioContext, voices: Voice[]): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.ceil(sr * Math.max(...voices.map((v) => (v.delay ?? 0) + v.dur)) + sr * 0.01);
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  for (const v of voices) {
    const start = Math.floor((v.delay ?? 0) * sr), n = Math.floor(v.dur * sr);
    const att = Math.max(1, Math.floor((v.attack ?? 0.004) * sr));
    let phase = 0, noiseVal = 0, held = 0;
    const crush = v.crush ?? 1;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const k = Math.pow(t, v.curve ?? 1);
      let f = v.f1 !== undefined ? v.f0 + (v.f1 - v.f0) * k : v.f0;
      if (v.vib) f *= 1 + Math.sin((i / sr) * Math.PI * 2 * v.vib[0]) * v.vib[1];
      const prev = phase;
      phase = (phase + f / sr) % 1;
      let s: number;
      switch (v.wave) {
        case 'square': s = phase < (v.duty ?? 0.5) ? 1 : -1; break;
        case 'saw': s = phase * 2 - 1; break;
        case 'tri': s = 1 - 4 * Math.abs(phase - 0.5); break;
        case 'sine': s = Math.sin(phase * Math.PI * 2); break;
        default: if (phase < prev) noiseVal = Math.random() * 2 - 1; s = noiseVal;
      }
      if (i % crush === 0) held = s;
      const env = (i < att ? i / att : 1) * Math.pow(1 - t, 1.6);
      d[start + i] += held * env * (v.vol ?? 0.3);
    }
  }
  for (let i = 0; i < len; i++) d[i] = Math.max(-1, Math.min(1, d[i]));
  return buf;
}

/** Kenney "Interface Sounds" / "UI Audio" (CC0), converted to small mono WAVs in public/assets/sfx. */
const SAMPLES: Partial<Record<keyof typeof DEFS, string>> = {
  click: 'ui_click', uiOpen: 'ui_open', uiClose: 'ui_close', uiToggle: 'ui_toggle', uiConfirm: 'ui_confirm', noEnergy: 'ui_error',
};

class SfxEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  /** Shared output bus with a limiter: effects and music both end here, so stacked sounds never clip. */
  bus!: AudioNode;
  private buffers = new Map<string, AudioBuffer>();
  private last = new Map<string, number>();
  volume = 0.7;
  muted = false;

  /** Must run inside a user gesture (iOS). Safe to call repeatedly. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      const lim = this.ctx.createDynamicsCompressor();
      lim.threshold.value = -10; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.15;
      lim.connect(this.ctx.destination);
      this.bus = lim;
      this.master.connect(lim);
      for (const [k, v] of Object.entries(DEFS)) this.buffers.set(k, render(this.ctx, v));
      // Kenney interface samples replace the synth blips for menus once decoded (synth stays as fallback)
      const ctx = this.ctx;
      for (const [k, file] of Object.entries(SAMPLES)) {
        fetch(`assets/sfx/${file}.wav`).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).then((buf) => this.buffers.set(k, buf)).catch(() => { /* keep synth */ });
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  play(name: SfxName, opts: { vol?: number; rate?: number; throttleMs?: number } = {}) {
    if (!this.ctx || this.muted) return;
    const now = performance.now();
    const thr = opts.throttleMs ?? 35;
    if (now - (this.last.get(name) ?? 0) < thr) return;
    this.last.set(name, now);
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.get(name)!;
    src.playbackRate.value = (opts.rate ?? 1) * (0.94 + Math.random() * 0.12);
    const g = this.ctx.createGain();
    g.gain.value = (opts.vol ?? 1) * (MIX[name] ?? 1);
    src.connect(g).connect(this.master);
    src.start();
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }
}

export const Sfx = new SfxEngine();

/** Short haptic buzz where supported (Android). iOS web has no vibration API. */
export const Haptics = { on: true };
export function buzz(ms: number) {
  if (!Haptics.on) return;
  if ((navigator as unknown as { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive === false) return;
  try { navigator.vibrate?.(ms); } catch { /* unsupported */ }
}
export const __qa = { DEFS, render }; // test harness access
