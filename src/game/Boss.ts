import { Enemy } from './Enemy';
import type { BossDef, BossMove } from '../data/bosses';
import { enemyById } from '../data/enemies';
import type { GameScene } from '../scenes/Game';
import { BULLET_Z } from './Bullets';

/** Bosses reuse Enemy physics/visuals and add a move scheduler with a phase change at 50% HP. */
export class Boss extends Enemy {
  private moveT = 2.2;
  private busy = false;
  private last: BossMove | null = null;
  private chargesLeft = 0;
  phase2 = false;
  enrageAt = 0.5;
  private lift = 0;
  readonly bdef: BossDef;

  constructor(game: GameScene, def: BossDef, x: number, y: number, hpMul: number) {
    super(game, def, x, y, hpMul, false);
    this.bdef = def;
    this.stateT = 1.4;
  }

  private get g() {
    return this.game;
  }

  update(dt: number) {
    const prev = this.state;
    this.shootCd = 999; // base charger AI never auto-charges; we decide
    super.update(dt);
    if (!this.alive || this.state === 'spawn') return;
    if (this.lift) this.sprite.y -= this.lift;

    if (!this.phase2 && this.hp < this.maxHp * this.enrageAt) {
      this.phase2 = true;
      this.g.banner('Enraged!', 0xff5050);
      this.g.sfx('enemyCharge', { rate: 0.6 });
      this.g.fx.shake(3);
      this.moveT = 0.6;
    }
    // chain charges
    if ((prev === 'charge' || prev === 'stunned') && this.state === 'act') {
      if (this.chargesLeft > 0) this.startCharge();
      else { this.busy = false; this.moveT = this.phase2 ? 0.7 : 1.2; }
    }
    if (this.busy || this.state !== 'act') return;
    this.moveT -= dt;
    if (this.moveT > 0) return;
    const pool = this.phase2 ? [...this.bdef.moves, ...this.bdef.phase2] : this.bdef.moves;
    let m = pool[Math.floor(Math.random() * pool.length)];
    if (m === this.last) m = pool[(pool.indexOf(m) + 1) % pool.length];
    this.last = m;
    this.busy = true;
    this.doMove(m);
  }

  private done(delay = 0) {
    this.g.time.delayedCall(delay * 1000, () => { this.busy = false; this.moveT = this.phase2 ? 0.8 : 1.4; });
  }

  private fire(angle: number, speedMul = 1) {
    const b = this.bdef.bullet, g = this.g;
    g.bullets.spawn({
      x: this.x, y: this.y - this.def.height * 0.5 - BULLET_Z + 6, angle, speed: b.speed * speedMul * g.enemyBulletSpeedMul(), team: 'e', dmg: 1,
      pack: b.pack ?? this.def.pack, frame: b.strip ? `${b.frame}#2` : b.frame, strip: b.strip ? b.frame : undefined, life: 4, scale: 1.4,
    });
  }

  private toPlayer() {
    const p = this.g.player;
    return Math.atan2(p.y - 7 - (this.y - this.def.height * 0.5), p.x - this.x);
  }

  private startCharge() {
    this.chargesLeft--;
    this.chargeA = Math.atan2(this.g.player.y - this.y, this.g.player.x - this.x);
    this.setState('windup', this.phase2 ? 0.4 : 0.6);
    this.showSignal();
    this.g.sfx('enemyCharge', { vol: 0.8, rate: 0.7 });
  }

  private doMove(m: BossMove) {
    const g = this.g;
    const alive = () => this.alive;
    switch (m) {
      case 'charge':
        this.chargesLeft = this.phase2 ? 4 : 3;
        this.startCharge();
        break;
      case 'ring': {
        this.showSignal();
        g.sfx('enemyCharge', { rate: 1.2 });
        const rings = this.phase2 ? 3 : 2;
        for (let r = 0; r < rings; r++)
          g.time.delayedCall(600 + r * 450, () => {
            if (!alive()) return;
            const n = 18, off = r * (Math.PI / n);
            for (let i = 0; i < n; i++) this.fire(off + (i / n) * Math.PI * 2);
            g.sfx('enemyShot'); g.fx.shake(1);
          });
        g.time.delayedCall(600, () => { this.signal?.destroy(); this.signal = undefined; });
        this.done(0.6 + rings * 0.45);
        break;
      }
      case 'spiral': {
        let a = Math.random() * Math.PI;
        const shots = 26;
        for (let i = 0; i < shots; i++)
          g.time.delayedCall(300 + i * 90, () => {
            if (!alive()) return;
            for (let k = 0; k < 4; k++) this.fire(a + (k * Math.PI) / 2, 0.9);
            a += 0.22;
            if (i % 3 === 0) g.sfx('enemyShot', { vol: 0.5, throttleMs: 0 });
          });
        this.done(0.3 + shots * 0.09);
        break;
      }
      case 'summon': {
        g.sfx('spawn', { rate: 0.6 });
        g.fx.shake(1.5);
        const n = this.phase2 ? 4 : 3;
        for (let i = 0; i < n; i++) {
          const id = this.bdef.minions[i % this.bdef.minions.length];
          const pt = g.world.randomFloor(g.rngRoom, g.player.x, g.player.y, 70);
          if (pt) g.spawnEnemy(enemyById.get(id)!, pt.x, pt.y);
        }
        this.done(1.2);
        break;
      }
      case 'stomp': {
        this.showSignal();
        const o = { h: 0 };
        g.tweens.add({
          targets: o, h: 26, duration: 380, yoyo: true, ease: 'Quad.easeOut',
          onUpdate: () => { this.lift = Math.round(o.h); },
          onComplete: () => {
            this.lift = 0;
            if (!alive()) return;
            this.signal?.destroy(); this.signal = undefined;
            g.fx.shake(4); g.fx.dust(this.x, this.y, 16); g.sfx('explosion', { rate: 0.7 });
            g.fx.ring(this.x, this.y, 0xffffff, 10, 60, 400, 2);
            const n = 24;
            for (let i = 0; i < n; i++) this.fire((i / n) * Math.PI * 2, 0.7);
            const p = g.player;
            if (Math.hypot(p.x - this.x, p.y - this.y) < 42) g.hurtPlayer(1, Math.atan2(p.y - this.y, p.x - this.x));
          },
        });
        this.done(1.1);
        break;
      }
      case 'spray': {
        const volleys = this.phase2 ? 4 : 3;
        for (let v = 0; v < volleys; v++)
          g.time.delayedCall(250 + v * 380, () => {
            if (!alive()) return;
            const a = this.toPlayer();
            for (let i = -2; i <= 2; i++) this.fire(a + i * 0.16, 1.3);
            g.sfx('enemyShot');
          });
        this.done(0.25 + volleys * 0.38);
        break;
      }
      case 'rain': case 'burst': {
        for (let i = 0; i < 12; i++)
          g.time.delayedCall(i * 70, () => { if (alive()) this.fire(this.toPlayer() + (Math.random() - 0.5) * 0.5, 1.2 + Math.random() * 0.4); });
        this.done(1);
        break;
      }
    }
  }
}
