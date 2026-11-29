import Phaser from 'phaser';
import type { EnemyDef } from '../data/enemies';
import type { Element } from '../data/weapons';
import type { GameScene } from '../scenes/Game';
import { BULLET_Z } from './Bullets';

type State = 'spawn' | 'buried' | 'emerge' | 'act' | 'windup' | 'charge' | 'stunned' | 'telegraph' | 'dead';

export class Enemy {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  weapon?: Phaser.GameObjects.Image;
  signal?: Phaser.GameObjects.Image;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  state: State = 'spawn';
  stateT = 0;
  protected kx = 0;
  protected ky = 0;
  flashT = 0;
  protected flashCool = 0;
  shootCd: number;
  protected burstLeft = 0;
  protected burstT = 0;
  protected chargeA = 0;
  protected strafe = Math.random() < 0.5 ? 1 : -1;
  protected strafeT = 0;
  protected bob = Math.random() * 10;
  protected spiral = 0;
  protected lastHitT = 99;
  aimA = 0;
  // status effects
  burn = 0;
  poison = 0;
  slow = 0;
  stun = 0;
  protected dotT = 0;
  elite: boolean;
  scale: number;

  constructor(protected game: GameScene, readonly def: EnemyDef, x: number, y: number, hpMul: number, elite = false) {
    this.x = x; this.y = y;
    this.elite = elite;
    this.scale = (def.scale ?? 1) * (elite ? 1.25 : 1);
    this.maxHp = this.hp = Math.round(def.hp * hpMul * (elite ? 2.5 : 1));
    this.shootCd = 0.8 + Math.random() * 1.2;
    const p = def.pack;
    this.shadow = game.add.image(x, y, 'shadow').setAlpha(0).setScale(def.radius / 6 * this.scale, this.scale);
    this.sprite = game.add.sprite(x, y, p).setOrigin(0.5, 1).setScale(this.scale).setVisible(false);
    if (def.weapon) this.weapon = game.add.image(x, y, p, def.weapon).setOrigin(0.25, 0.5).setVisible(false);
    if (elite) this.sprite.setTint(0xffd0d0);
    this.stateT = 0.75;
    // spawn telegraph: pulsing ring where it will appear
    game.fx.ring(x, y, elite ? 0xff5050 : 0xffffff, 3, def.radius + 6, 700);
    game.fx.ring(x, y, elite ? 0xff5050 : 0xffffff, 2, def.radius + 3, 500);
  }

  hittable() {
    return this.state !== 'spawn' && this.state !== 'dead' && this.state !== 'buried';
  }

  get alive() {
    return this.state !== 'dead';
  }

  protected setState(s: State, t = 0) {
    this.state = s;
    this.stateT = t;
  }

  protected play(key: string, ignoreIfPlaying = true) {
    this.sprite.play(`${this.def.pack}:${key}`, ignoreIfPlaying);
  }

  knock(a: number, f: number) {
    const resist = this.def.hp > 30 ? 0.35 : 1;
    this.kx += Math.cos(a) * f * resist;
    this.ky += Math.sin(a) * f * resist;
  }

  /** Returns true if this hit killed it. */
  damage(dmg: number, element: Element) {
    if (!this.hittable()) return false;
    this.hp -= dmg;
    // pulse the white flash so sustained fire doesn't turn the sprite into a silhouette
    if (this.flashCool <= 0) { this.flashT = this.def.hp > 200 ? 0.04 : 0.06; this.flashCool = this.def.hp > 200 ? 0.16 : 0.11; }
    this.lastHitT = 0;
    if (element === 'fire') this.burn = 3;
    if (element === 'poison') this.poison = 4;
    if (element === 'frost') this.slow = 2.5;
    if (element === 'water') this.slow = Math.max(this.slow, 1.2);
    if (element === 'elettric') this.stun = Math.max(this.stun, 0.35);
    if (this.state === 'buried') this.emerge();
    if (this.hp <= 0) { this.die(); return true; }
    return false;
  }

  protected emerge() {
    this.setState('emerge', 0.35);
    this.play(this.def.attack ?? this.def.idle, false);
    this.game.fx.dust(this.x, this.y, 8, 0x7a5a3a);
    this.game.sfx('spawn', { rate: 0.7 });
  }

  die() {
    this.setState('dead');
    const g = this.game, d = this.def;
    this.sprite.stop();
    this.sprite.setFrame(d.dead).clearTint().setAlpha(1);
    this.sprite.setDepth(this.y - 30);
    this.weapon?.destroy();
    this.signal?.destroy();
    this.shadow.destroy();
    // squash pop, then fade the corpse after a while
    this.sprite.setScale(this.scale * 1.3, this.scale * 0.7);
    g.tweens.add({ targets: this.sprite, scaleX: this.scale, scaleY: this.scale, duration: 180, ease: 'Back.easeOut' });
    g.tweens.add({ targets: this.sprite, alpha: 0, delay: 5000, duration: 800, onComplete: () => this.sprite.destroy() });
    const spirit = g.add.image(this.x, this.y - d.height, 'wood', 'effects/dead_spirit').setDepth(100000).setAlpha(0.9);
    g.tweens.add({ targets: spirit, y: spirit.y - 18, alpha: 0, duration: 700, ease: 'Sine.easeOut', onComplete: () => spirit.destroy() });
    g.fx.burst(this.x, this.y, 0xffffff, 6, { speed: 70, up: 70, life: 0.5, z: d.height / 2 });
    g.fx.burst(this.x, this.y, 0x6b2a2a, 5, { speed: 50, up: 40, life: 0.6, z: d.height / 2 });
  }

  update(dt: number) {
    const g = this.game, d = this.def, p = g.player;
    if (this.state === 'dead') return;
    this.stateT -= dt;
    this.flashT -= dt;
    this.flashCool -= dt;
    this.lastHitT += dt;
    this.shootCd -= dt;
    this.bob += dt;

    if (this.state === 'spawn') {
      if (this.stateT <= 0) {
        this.sprite.setVisible(true).setAlpha(1);
        this.weapon?.setVisible(true);
        this.shadow.setAlpha(0.3);
        this.sprite.setScale(this.scale * 0.6, this.scale * 1.4);
        g.tweens.add({ targets: this.sprite, scaleX: this.scale, scaleY: this.scale, duration: 220, ease: 'Back.easeOut' });
        g.fx.dust(this.x, this.y, 6);
        if (d.ai === 'ambusher') { this.setState('buried'); this.play(d.buried!); }
        else { this.setState('act'); this.play(d.idle); }
      }
      return;
    }

    // status ticks
    this.dotT -= dt;
    if (this.dotT <= 0 && (this.burn > 0 || this.poison > 0)) {
      this.dotT = 0.5;
      if (this.burn > 0) { g.damageEnemy(this, 1, false, 'normal', 0, 0, 0xff7a2f); g.fx.burst(this.x, this.y, 0xff7a2f, 2, { speed: 10, up: 40, grav: -30, z: d.height / 2, life: 0.4 }); }
      if (this.poison > 0 && this.alive) { g.damageEnemy(this, 1, false, 'normal', 0, 0, 0x9be22d); }
      if (!this.alive) return;
    }
    this.burn -= dt; this.poison -= dt; this.slow -= dt; this.stun -= dt;
    const speedMul = (this.slow > 0 ? 0.5 : 1) * (this.stun > 0 ? 0 : 1);

    const dx = p.x - this.x, dy = p.y - this.y;
    const dist = Math.hypot(dx, dy);
    const toP = Math.atan2(dy - 0, dx);
    let mx = 0, my = 0; // desired move dir
    let speed = d.speed * speedMul;
    const flying = !!d.flying;
    const seesPlayer = dist < 230 && g.world.los(this.x, this.y - 8, p.x, p.y - 8);

    switch (this.state) {
      case 'buried': {
        // pop out when the player is close, or when it's holding up the room
        const othersActive = g.enemies.some((o) => o !== this && o.alive && o.state !== 'buried');
        if (dist < 70 || (!othersActive && this.stateT < -2.5) || this.stateT < -14) this.emerge();
        if (Math.random() < dt * 1.5) g.fx.dust(this.x + (Math.random() - 0.5) * 8, this.y, 1, 0x7a5a3a);
        break;
      }
      case 'emerge':
        if (this.stateT <= 0) { this.setState('act'); this.play(d.move); }
        break;
      case 'windup':
        // shiver in place, then charge
        this.sprite.x += Math.round((Math.random() - 0.5) * 2);
        if (this.stateT <= 0) {
          this.setState('charge', d.charge!.dur);
          this.signal?.destroy(); this.signal = undefined;
          if (d.ai === 'roller' && d.attack) this.play(d.attack);
          else this.play(d.move);
          g.sfx('dash', { vol: 0.5 });
        }
        break;
      case 'charge': {
        const cs = d.charge!.speed * (this.slow > 0 ? 0.6 : 1);
        const hit = g.world.move(this, Math.cos(this.chargeA) * cs * dt, Math.sin(this.chargeA) * cs * dt, d.radius * 0.7, 6, flying);
        if (Math.random() < 0.5) g.fx.dust(this.x, this.y, 1);
        if (hit.hitX || hit.hitY) {
          if (d.ai === 'roller' && this.stateT > 0.2) {
            // bounce like a pinball
            if (hit.hitX) this.chargeA = Math.PI - this.chargeA;
            if (hit.hitY) this.chargeA = -this.chargeA;
            g.fx.shake(0.5); g.sfx('wallHit', { vol: 0.8, rate: 0.6 });
          } else {
            this.setState('stunned', 0.7);
            this.play(d.idle);
            g.fx.shake(1); g.fx.dust(this.x, this.y, 8); g.sfx('hit', { rate: 0.6 });
          }
        }
        if (this.stateT <= 0) { this.setState('act'); this.play(d.move); this.shootCd = d.charge!.cooldown; }
        break;
      }
      case 'stunned':
        if (this.stateT <= 0) { this.setState('act'); this.shootCd = d.charge!.cooldown; }
        break;
      case 'telegraph':
        if (this.stateT <= 0) { this.shoot(); this.setState('act'); }
        break;
      case 'act': {
        if (d.ai === 'turret') {
          const awake = dist < 170 && seesPlayer;
          this.play(awake ? d.move : d.idle);
          if (awake && this.shootCd <= 0) this.beginShot();
          break;
        }
        if (d.ai === 'charger' || d.ai === 'roller') {
          if (this.shootCd <= 0 && seesPlayer && dist < 130) {
            this.chargeA = toP;
            this.setState('windup', d.charge!.windup);
            this.showSignal();
            g.sfx('enemyCharge', { vol: 0.6 });
            break;
          }
        }
        if (d.shot && (d.ai === 'shooter' || d.ai === 'flyer')) {
          // keep a comfortable distance and strafe
          this.strafeT -= dt;
          if (this.strafeT <= 0) { this.strafeT = 1 + Math.random() * 1.5; this.strafe = -this.strafe; }
          if (!seesPlayer || dist > 140) {
            const f = g.world.flowDir(this.x, this.y, flying);
            if (f) { mx = f[0]; my = f[1]; }
          } else if (dist < 60) { mx = -dx / dist; my = -dy / dist; }
          else { mx = (-dy / dist) * this.strafe; my = (dx / dist) * this.strafe; speed *= 0.6; }
          if (this.shootCd <= 0 && seesPlayer && dist < 200) this.beginShot();
        } else {
          if (seesPlayer && dist < 40) { mx = dx / dist; my = dy / dist; }
          else {
            const f = g.world.flowDir(this.x, this.y, flying);
            if (f) { mx = f[0]; my = f[1]; }
          }
        }
        break;
      }
    }

    // separation from other enemies
    if (this.state !== 'charge') {
      for (const o of g.enemies) {
        if (o === this || !o.alive || o.state === 'spawn') continue;
        const ox = this.x - o.x, oy = this.y - o.y;
        const rr = d.radius + o.def.radius;
        const l2 = ox * ox + oy * oy;
        if (l2 > 0 && l2 < rr * rr) { const l = Math.sqrt(l2); mx += (ox / l) * 0.8; my += (oy / l) * 0.8; }
      }
    }

    const ml = Math.hypot(mx, my);
    if (ml > 0 && this.state === 'act') { mx /= Math.max(1, ml); my /= Math.max(1, ml); }
    const kd = Math.exp(-dt * 10);
    this.kx *= kd; this.ky *= kd;
    if (this.state === 'act' || this.kx * this.kx + this.ky * this.ky > 1)
      g.world.move(this, (this.state === 'act' ? mx * speed : 0) * dt + this.kx * dt, (this.state === 'act' ? my * speed : 0) * dt + this.ky * dt, d.radius * 0.7, 6, flying);

    // animation + visuals
    const moving = ml > 0.1 && this.state === 'act' && d.ai !== 'turret';
    if (this.state === 'act' && d.ai !== 'turret' && d.ai !== 'ambusher') this.play(moving ? d.move : d.idle);
    if (d.ai === 'ambusher' && this.state === 'act') this.play(moving ? d.move : d.idle);
    if (this.state !== 'charge' || d.ai !== 'roller') this.sprite.setFlipX(dx < 0);
    else this.sprite.setFlipX(Math.cos(this.chargeA) < 0);
    const lift = flying ? 6 + Math.sin(this.bob * 5) * 2 : 0;
    this.sprite.setPosition(Math.round(this.x), Math.round(this.y - lift)).setDepth(this.y);
    this.shadow.setPosition(Math.round(this.x), Math.round(this.y - 1)).setDepth(this.y - 20);
    if (this.flashT > 0) this.sprite.setTintFill(0xffffff);
    else if (this.stun > 0) this.sprite.setTint(0xfff27a);
    else if (this.burn > 0 && Math.floor(this.bob * 10) % 2) this.sprite.setTint(0xffa060);
    else if (this.slow > 0) this.sprite.setTint(0xa0e8ff);
    else if (this.poison > 0) this.sprite.setTint(0xb8f070);
    else if (this.elite) this.sprite.setTint(0xffc0c0);
    else this.sprite.clearTint();
    if (this.weapon) {
      this.aimA = Phaser.Math.Angle.RotateTo(this.aimA, toP, dt * 6);
      const left = Math.cos(this.aimA) < 0;
      this.weapon.setPosition(Math.round(this.x + Math.cos(this.aimA) * 3), Math.round(this.y - 7 - lift + Math.sin(this.aimA) * 2))
        .setRotation(this.aimA).setFlipY(left).setDepth(this.y + (Math.sin(this.aimA) < -0.6 ? -0.2 : 0.2));
    }
    this.signal?.setPosition(Math.round(this.x), Math.round(this.y - d.height * this.scale - 6 - lift));
  }

  hpFrac() {
    return this.hp / this.maxHp;
  }

  showHp() {
    return this.lastHitT < 2.5 && this.alive && this.hittable();
  }

  protected showSignal() {
    this.signal?.destroy();
    this.signal = this.game.add.image(this.x, this.y, 'wood', 'effects/enemy_attack_signal').setDepth(100000);
    this.game.tweens.add({ targets: this.signal, scaleY: { from: 1.6, to: 1 }, duration: 150, ease: 'Back.easeOut' });
  }

  protected beginShot() {
    const s = this.def.shot!;
    this.setState('telegraph', s.telegraph);
    this.shootCd = s.cooldown * (0.85 + Math.random() * 0.3);
    if (this.def.attack) this.play(this.def.attack, false);
    this.showSignal();
    this.game.time.delayedCall(s.telegraph * 1000, () => { this.signal?.destroy(); this.signal = undefined; });
  }

  protected shoot() {
    const g = this.game, s = this.def.shot!, p = g.player;
    const ox = this.weapon ? this.x + Math.cos(this.aimA) * 12 : this.x;
    const oy = (this.weapon ? this.y - 7 + Math.sin(this.aimA) * 8 : this.y - this.def.height / 2) - (this.def.flying ? 6 : 0);
    const aim = Math.atan2(p.y - 7 - oy - BULLET_Z / 2, p.x - ox);
    const speed = s.speed * g.enemyBulletSpeedMul();
    const fire = (a: number) => g.bullets.spawn({
      x: ox, y: oy - BULLET_Z + 6, angle: a, speed, team: 'e', dmg: s.dmg, pack: s.pack ?? this.def.pack,
      frame: s.strip ? `${s.frame}#2` : s.frame, strip: s.strip ? s.frame : undefined, life: 3, poison: s.poison,
    });
    g.sfx('enemyShot', { vol: 0.6 });
    switch (s.pattern) {
      case 'single': fire(aim); break;
      case 'spread': {
        const arc = ((s.arc ?? 30) * Math.PI) / 180;
        for (let i = 0; i < s.count; i++) fire(aim + (i / (s.count - 1) - 0.5) * arc);
        break;
      }
      case 'ring': case 'aimedRing': {
        const off = s.pattern === 'aimedRing' ? aim : Math.random() * Math.PI;
        for (let i = 0; i < s.count; i++) fire(off + (i / s.count) * Math.PI * 2);
        break;
      }
      case 'spiral': {
        for (let i = 0; i < s.count; i++) fire(this.spiral + (i / s.count) * Math.PI * 2);
        this.spiral += 0.35;
        break;
      }
      case 'burst': {
        this.burstLeft = s.count;
        const step = () => {
          if (!this.alive || this.burstLeft-- <= 0) return;
          const a2 = Math.atan2(p.y - 7 - oy, p.x - ox) + (Math.random() - 0.5) * 0.15;
          fire(a2);
          g.sfx('enemyShot', { vol: 0.5, throttleMs: 0 });
          g.time.delayedCall((s.burstGap ?? 0.1) * 1000, step);
        };
        this.burstLeft--; fire(aim);
        g.time.delayedCall((s.burstGap ?? 0.1) * 1000, step);
        break;
      }
    }
  }

  destroy() {
    this.sprite.destroy(); this.shadow.destroy(); this.weapon?.destroy(); this.signal?.destroy();
  }
}
