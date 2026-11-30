import Phaser from 'phaser';
import type { Element, BulletKind } from '../data/weapons';
import type { GameScene } from '../scenes/Game';
import type { Enemy } from './Enemy';

/** Bullets fly at chest height; their "ground point" (for walls + shadow) is this far below. */
export const BULLET_Z = 8;

export interface BulletOpts {
  x: number; y: number; angle: number; speed: number;
  team: 'p' | 'e';
  dmg: number;
  pack: string;
  frame: string; // projectile frame
  strip?: string; // strip base: #0 shadow, #3/#4 impact
  kind?: BulletKind;
  pierce?: number; bounce?: number; life?: number;
  element?: Element;
  crit?: boolean;
  explode?: number;
  poison?: boolean;
  knock?: number;
  spin?: boolean; // rotate while flying (grenades)
  scale?: number;
}

export interface Bullet extends Required<Omit<BulletOpts, 'strip' | 'explode' | 'kind' | 'scale'>> {
  img: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image | null;
  strip?: string;
  explode?: number;
  kind?: BulletKind;
  vx: number; vy: number;
  hit: Set<Enemy>;
  age: number;
  dead: boolean;
}

export class Bullets {
  list: Bullet[] = [];
  private imgPool: Phaser.GameObjects.Image[] = [];
  private shPool: Phaser.GameObjects.Image[] = [];

  constructor(private game: GameScene) {}

  spawn(o: BulletOpts): Bullet {
    const s = this.game;
    const img = (this.imgPool.pop() ?? s.add.image(0, 0, o.pack, o.frame)).setTexture(o.pack, o.frame).setActive(true).setVisible(true).setAlpha(1).setScale(1);
    img.setRotation(o.angle);
    if (o.kind === 'laser') img.setScale(12, 1);
    else if (o.scale) img.setScale(o.scale);
    let shadow: Phaser.GameObjects.Image | null = null;
    if (o.strip) {
      shadow = (this.shPool.pop() ?? s.add.image(0, 0, o.pack, `${o.strip}#0`)).setTexture(o.pack, `${o.strip}#0`).setActive(true).setVisible(true).setAlpha(0.45);
    }
    const b: Bullet = {
      x: o.x, y: o.y, angle: o.angle, speed: o.speed, team: o.team, dmg: o.dmg, pack: o.pack, frame: o.frame,
      pierce: o.pierce ?? 0, bounce: o.bounce ?? 0, life: o.life ?? 1.2, element: o.element ?? 'normal', crit: o.crit ?? false,
      poison: o.poison ?? false, knock: o.knock ?? 30, spin: o.spin ?? false,
      strip: o.strip, explode: o.explode, kind: o.kind,
      img, shadow, vx: Math.cos(o.angle) * o.speed, vy: Math.sin(o.angle) * o.speed, hit: new Set(), age: 0, dead: false,
    };
    this.list.push(b);
    this.place(b);
    return b;
  }

  private place(b: Bullet) {
    b.img.setPosition(Math.round(b.x), Math.round(b.y)).setDepth(b.y + BULLET_Z + 1);
    b.shadow?.setPosition(Math.round(b.x), Math.round(b.y + BULLET_Z)).setDepth(b.y + BULLET_Z - 0.5);
  }

  kill(b: Bullet, impact: boolean) {
    if (b.dead) return;
    b.dead = true;
    const g = this.game;
    if (b.explode) g.explode(b.x, b.y + BULLET_Z, b.explode, b.dmg, b.team);
    else if (impact) {
      if (b.strip) g.fx.flash(b.x, b.y, b.pack, [`${b.strip}#3`, `${b.strip}#4`], 45);
      else g.fx.burst(b.x, b.y + BULLET_Z, 0xffffff, 3, { speed: 40, z: BULLET_Z, life: 0.25 });
    }
  }

  clearTeam(team: 'p' | 'e', withFx = true) {
    for (const b of this.list) if (b.team === team && !b.dead) {
      if (withFx) this.game.fx.burst(b.x, b.y + BULLET_Z, 0xffffff, 2, { speed: 30, z: BULLET_Z, life: 0.3 });
      b.dead = true;
    }
  }

  update(dt: number) {
    const g = this.game;
    for (const b of this.list) {
      if (b.dead) continue;
      b.age += dt;
      if (b.age >= b.life) { this.kill(b, b.kind === 'grenade'); continue; }
      const steps = Math.max(1, Math.ceil((b.speed * dt) / 5));
      for (let s = 0; s < steps && !b.dead; s++) {
        const nx = b.x + (b.vx * dt) / steps, ny = b.y + (b.vy * dt) / steps;
        if (g.world.wallAt(nx, ny + BULLET_Z)) {
          if (b.bounce > 0) {
            b.bounce--;
            if (g.world.wallAt(nx, b.y + BULLET_Z)) b.vx = -b.vx;
            if (g.world.wallAt(b.x, ny + BULLET_Z)) b.vy = -b.vy;
            if (!g.world.wallAt(nx, b.y + BULLET_Z) && !g.world.wallAt(b.x, ny + BULLET_Z)) { b.vx = -b.vx; b.vy = -b.vy; }
            b.angle = Math.atan2(b.vy, b.vx);
            b.img.setRotation(b.angle);
            if (b.kind === 'grenade') { b.vx *= 0.7; b.vy *= 0.7; b.speed *= 0.7; }
            continue;
          }
          this.kill(b, true);
          if (b.team === 'p') g.sfx('wallHit');
          break;
        }
        const prop = g.props.at(nx, ny + BULLET_Z);
        if (prop) {
          g.props.damage(prop, b.team === 'p' ? b.dmg : 1, b.team === 'p');
          this.kill(b, true);
          break;
        }
        b.x = nx; b.y = ny;
        if (b.team === 'p') {
          for (const e of g.enemies) {
            if (!e.hittable() || b.hit.has(e)) continue;
            const ex = e.x, ey = e.y - e.def.height / 2;
            const r = e.def.radius + (b.kind === 'shotgun' ? 4 : 3);
            if ((b.x - ex) ** 2 + (b.y + BULLET_Z / 2 - ey) ** 2 > r * r) continue;
            if (b.explode) { this.kill(b, true); break; }
            b.hit.add(e);
            g.damageEnemy(e, b.dmg, b.crit, b.element, Math.atan2(b.vy, b.vx), b.knock);
            if (b.strip) g.fx.flash(b.x, b.y, b.pack, [`${b.strip}#3`, `${b.strip}#4`], 40);
            if (b.pierce-- <= 0) { this.kill(b, false); break; }
          }
        } else if (g.player.hittable()) {
          const p = g.player;
          if ((b.x - p.x) ** 2 + (b.y + BULLET_Z / 2 - (p.y - 7)) ** 2 < 6 * 6) {
            g.hurtPlayer(b.dmg, Math.atan2(b.vy, b.vx), b.poison);
            if (b.team === 'e' && (b.element === 'frost' || b.element === 'water')) g.chillPlayer(b.element);
            this.kill(b, true);
          }
        }
      }
      if (!b.dead) {
        if (b.spin) b.img.rotation += dt * 14;
        this.place(b);
      }
    }
    // recycle dead bullets
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      if (!b.dead) continue;
      b.img.setActive(false).setVisible(false);
      this.imgPool.push(b.img);
      if (b.shadow) { b.shadow.setActive(false).setVisible(false); this.shPool.push(b.shadow); }
      this.list.splice(i, 1);
    }
  }
}
