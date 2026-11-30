import Phaser from 'phaser';
import { bulletFrame, weaponById, type WeaponDef } from '../data/weapons';
import type { GameScene } from '../scenes/Game';
import { Run } from './run';
import { BULLET_Z } from './Bullets';

export const PLAYER_SPEED = 84;
const HW = 5, BOX_H = 6;

export class Player {
  sprite: Phaser.GameObjects.Sprite;
  gun: Phaser.GameObjects.Image;
  hand: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  x: number;
  y: number;
  aim = 0; // radians
  private aimTarget = 0;
  fireCd = 0;
  invuln = 0;
  sinceHit = 99;
  private tinted = false;
  slowT = 0; // chilled / soaked by enemy shots
  slowKind: 'frost' | 'water' = 'frost';
  private armorTick = 0;
  private recoil = 0;
  private stepT = 0;
  private swingSide = 1;
  dead = false;
  vx = 0;
  vy = 0;
  private knockX = 0;
  private knockY = 0;
  private noEnergyT = 0;

  constructor(private game: GameScene, x: number, y: number) {
    this.x = x; this.y = y;
    const color = Run.s.ranger;
    this.shadow = game.add.image(x, y, 'shadow').setAlpha(0.35);
    this.sprite = game.add.sprite(x, y, 'wood', `players/${color}/idle_1`).setOrigin(0.5, 1);
    this.sprite.play(`wood:players/${color}/idle`);
    this.gun = game.add.image(x, y, 'wood', this.weapon.frame).setOrigin(0.3, 0.55);
    this.hand = game.add.image(x, y, 'wood', 'players/right_hand');
    this.refreshGun();
  }

  get weapon(): WeaponDef {
    return weaponById.get(Run.s.weapons[Run.s.cur])!;
  }

  refreshGun() {
    const w = this.weapon;
    this.gun.setTexture(w.pack, w.frame);
    this.gun.setOrigin(w.cat === 'melee' ? 0.15 : 0.3, 0.55);
  }

  hittable() {
    return !this.dead && this.invuln <= 0;
  }

  knock(angle: number, force: number) {
    this.knockX += Math.cos(angle) * force;
    this.knockY += Math.sin(angle) * force;
  }

  /** Aim is set by the scene (auto-aim / mouse). */
  setAim(a: number) {
    this.aimTarget = a;
  }

  get muzzle() {
    const w = this.gun.width * (1 - this.gun.originX) - 1;
    return { x: this.x + Math.cos(this.aim) * (w + 3), y: this.y - 9 + Math.sin(this.aim) * (w + 3) };
  }

  update(dt: number, move: Phaser.Math.Vector2, fire: boolean) {
    const g = this.game, s = Run.s;
    if (this.dead) return;
    this.invuln -= dt;
    this.sinceHit += dt;
    this.fireCd -= dt;
    this.noEnergyT -= dt;
    this.recoil = Math.max(0, this.recoil - dt * 40);

    // armor regenerates after 3.5s without taking damage
    const fast = g.armorRegenFast();
    if (this.sinceHit > (fast ? 2.4 : 3.5) + (g.tier(8) ? 1.5 : 0) && s.armor < s.maxArmor) {
      this.armorTick -= dt;
      if (this.armorTick <= 0) { s.armor++; this.armorTick = fast ? 0.55 : 0.9; g.sfx('armorHit', { vol: 0.35, rate: 1.4 }); }
    } else this.armorTick = 0.4;

    // movement
    this.slowT -= dt;
    const slowed = this.slowT > 0;
    const sp = PLAYER_SPEED * g.speedMul() * (slowed ? (this.slowKind === 'frost' ? 0.65 : 0.75) : 1);
    if (slowed && Math.random() < dt * 10) g.fx.burst(this.x + (Math.random() - 0.5) * 8, this.y - 6, this.slowKind === 'frost' ? 0xbff4ff : 0x5ab4ff, 1, { speed: 6, up: this.slowKind === 'frost' ? 10 : -20, life: 0.4, z: 8 });
    this.vx = move.x * sp; this.vy = move.y * sp;
    const k = Math.exp(-dt * 12);
    this.knockX *= k; this.knockY *= k;
    g.world.move(this, (this.vx + this.knockX) * dt, (this.vy + this.knockY) * dt, HW, BOX_H);
    const moving = move.lengthSq() > 0.02;
    if (moving) {
      this.stepT -= dt;
      if (this.stepT <= 0) { this.stepT = 0.22; g.fx.dust(this.x - Math.sign(move.x) * 3, this.y, 2); }
    }

    // aim smoothing (fast but not instant so the gun visibly swings)
    let d = Phaser.Math.Angle.Wrap(this.aimTarget - this.aim);
    this.aim = Phaser.Math.Angle.Wrap(this.aim + d * Math.min(1, dt * 28));
    const left = Math.cos(this.aim) < 0;
    const color = s.ranger;
    const anim = moving ? `wood:players/${color}/walk` : `wood:players/${color}/idle`;
    if (this.sprite.anims.currentAnim?.key !== anim) this.sprite.play(anim);
    this.sprite.setFlipX(left);

    // visuals
    const bx = Math.round(this.x), by = Math.round(this.y);
    this.sprite.setPosition(bx, by).setDepth(this.y);
    this.shadow.setPosition(bx, by - 1).setDepth(this.y - 20);
    const w = this.weapon;
    const isMelee = w.cat === 'melee';
    const ax = Math.cos(this.aim), ay = Math.sin(this.aim);
    const rx = -ax * this.recoil, ry = -ay * this.recoil;
    const gx = bx + ax * 2 + rx, gy = by - 9 + ay * 2 + ry;
    let rot = this.aim;
    if (isMelee) rot += this.swingSide * 0.6 * Math.max(0, this.fireCd) * w.rate * 1.2 - this.swingSide * 0.3;
    this.gun.setPosition(Math.round(gx), Math.round(gy)).setRotation(rot).setFlipY(left);
    const behind = ay < -0.6;
    this.gun.setDepth(this.y + (behind ? -0.2 : 0.2));
    this.hand.setPosition(Math.round(gx), Math.round(gy + 1)).setDepth(this.y + (behind ? -0.1 : 0.3));
    // blink while invulnerable
    const vis = this.invuln <= 0 || Math.floor(this.invuln * 16) % 2 === 0;
    this.sprite.setVisible(vis);
    this.gun.setVisible(vis);
    this.hand.setVisible(vis);
    // chilled / soaked tint
    if (this.slowT > 0) { this.sprite.setTint(this.slowKind === 'frost' ? 0xbfeaff : 0x9cc4ff); this.tinted = true; }
    else if (this.tinted) { this.sprite.clearTint(); this.tinted = false; }

    if (fire && this.fireCd <= 0) this.fire();
  }

  fire() {
    const g = this.game, s = Run.s, w = this.weapon;
    if (s.energy < w.energy) {
      // out of energy: switch to a free weapon if we carry one, so the fire button never goes dead
      const free = s.weapons.findIndex((id) => (weaponById.get(id)?.energy ?? 1) === 0);
      if (free >= 0 && free !== s.cur) {
        s.cur = free;
        this.refreshGun();
        g.sfx('swap');
        g.fx.number(this.x, this.y - 22, 'Out of energy!', 0x4fc3ff);
        this.fireCd = 0.2;
        return;
      }
      if (this.noEnergyT <= 0) { g.sfx('noEnergy'); g.fx.number(this.x, this.y - 22, 'No energy', 0x4fc3ff); this.noEnergyT = 0.8; }
      this.fireCd = 0.25;
      return;
    }
    s.energy -= w.energy;
    this.fireCd = 1 / (w.rate * g.fireRateMul());
    this.recoil = w.recoil;
    g.sfx(w.sfx, { vol: 0.7 });
    g.fx.shake(w.shake * 0.5);
    if (w.cat === 'melee') return this.swing(w);

    const m = this.muzzle;
    const bf = bulletFrame(w.bullet, w.element);
    const bp = w.bulletPack ?? w.pack;
    if (bf.strip) g.fx.flash(m.x, m.y, bp, [`${bf.frame}#1`], 40, 0, this.y + 1);
    const pellets = w.pellets + (w.cat === 'shotgun' ? g.bonus('pellets') : 0);
    for (let i = 0; i < pellets; i++) {
      const spread = (w.spread * Math.PI) / 180;
      const a = pellets > 1 && w.cat !== 'smg'
        ? this.aim + (i / (pellets - 1) - 0.5) * spread + (Math.random() - 0.5) * 0.08
        : this.aim + (Math.random() - 0.5) * spread * g.accuracyMul();
      const crit = Math.random() < w.crit + g.bonus('crit');
      g.bullets.spawn({
        x: m.x, y: m.y, angle: a, speed: w.speed * g.bulletSpeedMul() * (w.cat === 'shotgun' ? 0.85 + Math.random() * 0.3 : 1),
        team: 'p', dmg: (w.dmg * g.damageMul(w)) * (crit ? 2 : 1), pack: bp,
        frame: bf.strip ? `${bf.frame}#2` : bf.frame, strip: bf.strip ? bf.frame : undefined, kind: w.bullet,
        pierce: w.pierce + g.bonus('pierce'), bounce: w.bounce + g.bonus('bounce') + (w.bullet === 'laser' ? g.laserBounce() : 0), life: w.life, element: g.rollElement(w.element),
        crit, explode: w.explode, knock: w.knock, spin: w.bullet === 'grenade',
      });
    }
    // casing / spark
    if (w.cat !== 'bow' && w.cat !== 'crossbow') g.fx.burst(m.x - Math.cos(this.aim) * 6, m.y + BULLET_Z - 8, 0xffe14d, 1, { speed: 30, up: 50, life: 0.4, z: 8, dir: this.aim + Math.PI });
    this.knock(this.aim + Math.PI, w.recoil * 6);
  }

  private swing(w: WeaponDef) {
    const g = this.game;
    this.swingSide = -this.swingSide;
    const reach = w.reach ?? 24;
    const cx = this.x + Math.cos(this.aim) * 10, cy = this.y - 8 + Math.sin(this.aim) * 10;
    g.fx.anim(cx, cy, 'wood', 'effects/melee_attack#', { rot: this.aim, depth: this.y + 5, rate: 24 });
    // damage enemies in an arc
    for (const e of g.enemies) {
      if (!e.hittable()) continue;
      const dx = e.x - this.x, dy = e.y - e.def.height / 2 - (this.y - 8);
      const dist = Math.hypot(dx, dy);
      if (dist > reach + e.def.radius) continue;
      if (Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(dy, dx) - this.aim)) > 1.2) continue;
      const crit = Math.random() < w.crit + g.bonus('crit');
      g.damageEnemy(e, w.dmg * g.damageMul(w) * (crit ? 2 : 1), crit, w.element, Math.atan2(dy, dx), w.knock);
    }
    // deflect enemy bullets
    for (const b of g.bullets.list) {
      if (b.team !== 'e' || b.dead) continue;
      const dx = b.x - this.x, dy = b.y - (this.y - 8);
      if (dx * dx + dy * dy > (reach + 6) ** 2) continue;
      if (Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(dy, dx) - this.aim)) > 1.3) continue;
      b.dead = true;
      g.fx.burst(b.x, b.y + BULLET_Z, 0xffffff, 4, { speed: 50, z: BULLET_Z, life: 0.3 });
      g.sfx('armorHit', { vol: 0.4, rate: 1.6 });
    }
  }

  destroy() {
    this.sprite.destroy(); this.gun.destroy(); this.hand.destroy(); this.shadow.destroy();
  }
}
