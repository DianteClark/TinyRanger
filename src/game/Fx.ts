import Phaser from 'phaser';

interface Particle {
  img: Phaser.GameObjects.Image;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; max: number;
  grav: number; drag: number;
  shrink: boolean;
}

/** Juice: particles, floating numbers, screen shake (trauma), hitstop, one-shot anims. */
export class Fx {
  private parts: Particle[] = [];
  private pool: Phaser.GameObjects.Image[] = [];
  trauma = 0;
  freeze = 0; // hitstop seconds remaining
  shakeX = 0;
  shakeY = 0;

  constructor(private scene: Phaser.Scene) {}

  static shakeOn = true;
  shake(amount: number) {
    if (!Fx.shakeOn) return;
    this.trauma = Math.min(1, this.trauma + amount * 0.12);
  }

  hitstop(seconds: number) {
    this.freeze = Math.max(this.freeze, seconds);
  }

  /** Square pixel debris. z is height above ground; particles bounce on the ground. */
  burst(x: number, y: number, color: number, n: number, opts: { speed?: number; up?: number; life?: number; size?: number; z?: number; grav?: number; spread?: number; dir?: number } = {}) {
    const sp = opts.speed ?? 60;
    for (let i = 0; i < n; i++) {
      const img = this.pool.pop() ?? this.scene.add.image(0, 0, 'px');
      img.setActive(true).setVisible(true).setTint(color).setAlpha(1);
      const s = opts.size ?? (Math.random() < 0.3 ? 2 : 1);
      img.setScale(s);
      const a = opts.dir !== undefined ? opts.dir + (Math.random() - 0.5) * (opts.spread ?? 1.2) : Math.random() * Math.PI * 2;
      const v = sp * (0.4 + Math.random() * 0.6);
      const life = (opts.life ?? 0.5) * (0.6 + Math.random() * 0.6);
      this.parts.push({
        img, x, y, z: opts.z ?? 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: (opts.up ?? 60) * (0.5 + Math.random()),
        life, max: life, grav: opts.grav ?? 260, drag: 2.5, shrink: s > 1,
      });
    }
  }

  /** Soft dust puff that rises and fades. */
  dust(x: number, y: number, n = 3, color = 0xc9b79c) {
    this.burst(x, y, color, n, { speed: 18, up: 10, life: 0.35, grav: -20, size: 1, z: 1 });
  }

  number(x: number, y: number, text: string, color = 0xffffff, big = false) {
    const t = this.scene.add.bitmapText(Math.round(x), Math.round(y), 'pixel', text).setOrigin(0.5, 1).setTint(color).setDepth(100000);
    if (big) t.setScale(2);
    const dx = (Math.random() - 0.5) * 10;
    this.scene.tweens.add({ targets: t, y: y - 14 - (big ? 6 : 0), x: x + dx, duration: 450, ease: 'Cubic.easeOut' });
    this.scene.tweens.add({ targets: t, alpha: 0, delay: 380, duration: 220, onComplete: () => t.destroy() });
  }

  /** Play a one-shot atlas animation at a point. */
  anim(x: number, y: number, pack: string, key: string, opts: { depth?: number; scale?: number; rot?: number; flip?: boolean; originY?: number; rate?: number } = {}) {
    const s = this.scene.add.sprite(Math.round(x), Math.round(y), pack).setDepth(opts.depth ?? y).setOrigin(0.5, opts.originY ?? 0.5);
    if (opts.scale) s.setScale(opts.scale);
    if (opts.rot) s.setRotation(opts.rot);
    if (opts.flip) s.setFlipX(true);
    s.play({ key: `${pack}:${key}`, repeat: 0, frameRate: opts.rate ?? 20 });
    s.once('animationcomplete', () => s.destroy());
    return s;
  }

  /** Frame-strip flash (e.g. bullet impact frames) shown for a short time. */
  flash(x: number, y: number, pack: string, frames: string[], ms = 50, rot = 0, depth = 99999) {
    const img = this.scene.add.image(Math.round(x), Math.round(y), pack, frames[0]).setDepth(depth).setRotation(rot);
    let i = 0;
    const step = () => {
      i++;
      if (i >= frames.length) { img.destroy(); return; }
      img.setFrame(frames[i]);
      this.scene.time.delayedCall(ms, step);
    };
    this.scene.time.delayedCall(ms, step);
  }

  /** Expanding ring (shockwaves, spawn telegraphs). */
  ring(x: number, y: number, color: number, r0: number, r1: number, ms: number, width = 1) {
    const g = this.scene.add.graphics().setDepth(y);
    const o = { r: r0, a: 1 };
    this.scene.tweens.add({
      targets: o, r: r1, a: 0, duration: ms, ease: 'Cubic.easeOut',
      onUpdate: () => { g.clear().lineStyle(width, color, o.a).strokeEllipse(x, y, o.r * 2, o.r * 1.2); },
      onComplete: () => g.destroy(),
    });
  }

  update(dt: number) {
    // shake: offset grows with trauma^2, integer pixels for crisp art
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const t2 = this.trauma * this.trauma;
    this.shakeX = Math.round((Math.random() * 2 - 1) * 6 * t2);
    this.shakeY = Math.round((Math.random() * 2 - 1) * 6 * t2);

    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.img.setActive(false).setVisible(false);
        this.pool.push(p.img);
        this.parts.splice(i, 1);
        continue;
      }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vz -= p.grav * dt; p.z += p.vz * dt;
      if (p.z < 0) { p.z = 0; p.vz *= -0.35; p.vx *= 0.6; p.vy *= 0.6; }
      p.img.setPosition(Math.round(p.x), Math.round(p.y - p.z)).setDepth(p.y);
      const f = p.life / p.max;
      p.img.setAlpha(f < 0.3 ? f / 0.3 : 1);
      if (p.shrink && f < 0.5) p.img.setScale(1);
    }
  }
}
