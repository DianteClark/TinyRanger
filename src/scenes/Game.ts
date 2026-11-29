import Phaser from 'phaser';
import { generateRoom } from '../map/generate';
import { placeDecor, renderDecor, renderTerrain, type Ctx2D } from '../map/render';
import { TERRAIN } from '../map/tilesets';
import { Rng } from '../map/rng';
import { World, TILE } from '../game/World';
import { Fx } from '../game/Fx';
import { Bullets } from '../game/Bullets';
import { Player } from '../game/Player';
import { Enemy } from '../game/Enemy';
import { Pickups } from '../game/Pickups';
import { Controls } from '../game/controls';
import { Run, newRun, DEBUG } from '../game/run';
import { ENEMIES, type EnemyDef } from '../data/enemies';
import { WEAPONS, weaponById, RARITY_COLORS, type Element, type WeaponDef } from '../data/weapons';
import { Sfx, buzz, type SfxName } from '../core/sfx';

type InteractKind = 'chest' | 'weapon' | 'stairs';
export interface Interactable {
  kind: InteractKind;
  x: number; y: number;
  spr: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
  extra?: Phaser.GameObjects.GameObject[];
  weapon?: string;
  chest?: 'normal' | 'rare' | 'supplies' | 'big';
  used: boolean;
  age: number;
}

export class GameScene extends Phaser.Scene {
  world!: World;
  fx!: Fx;
  bullets!: Bullets;
  pickups!: Pickups;
  player!: Player;
  enemies: Enemy[] = [];
  interactables: Interactable[] = [];
  nearest: Interactable | null = null;
  private hpGfx!: Phaser.GameObjects.Graphics;
  private rng!: Rng;
  private waves: EnemyDef[][] = [];
  private waveIdx = 0;
  private waveDelay = 0;
  roomCleared = false;
  private camX = 0;
  private camY = 0;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private labelTxt?: Phaser.GameObjects.BitmapText;
  biome = 'wood';
  totalWaves = 0;
  slowmo = 1;

  constructor() {
    super('game');
  }

  init(data: { fresh?: boolean }) {
    if (data?.fresh) {
      Run.s = newRun();
      if (DEBUG.weapon && weaponById.has(DEBUG.weapon)) Run.s.weapons = [DEBUG.weapon, Run.s.weapons[0]];
      Run.s.depth = DEBUG.depth;
    }
    this.enemies = [];
    this.interactables = [];
    this.nearest = null;
    this.waveIdx = 0;
    this.roomCleared = false;
    this.slowmo = 1;
  }

  create() {
    const s = Run.s;
    this.rng = new Rng(s.seed + s.depth * 1013);
    const spec = TERRAIN[this.biome];
    const vw = this.scale.width, vh = this.scale.height;
    const w = Math.max(30 + Math.min(10, s.depth), Math.ceil(vw / TILE) + 2);
    const h = Math.max(20 + Math.min(6, s.depth >> 1), Math.ceil(vh / TILE) + 2);
    const roomSeed = s.seed * 31 + s.depth * 7919;
    const grid = generateRoom({ w, h, seed: roomSeed, islands: Math.round((w * h) / 200), bites: Math.round((w + h) / 9), pits: 1 + (s.depth % 3) });
    this.world = new World(grid);

    const key = 'room-bg';
    if (this.textures.exists(key)) this.textures.remove(key);
    const tex = this.textures.createCanvas(key, w * TILE, h * TILE)!;
    const src = this.textures.get(`tiles:${this.biome}`).getSourceImage();
    const ctx = tex.getContext() as unknown as Ctx2D;
    renderTerrain(ctx, src, grid, spec);
    renderDecor(ctx, src, placeDecor(grid, spec, roomSeed));
    tex.refresh();
    this.add.image(0, 0, key).setOrigin(0).setDepth(-100000);

    this.fx = new Fx(this);
    this.bullets = new Bullets(this);
    this.pickups = new Pickups(this);
    const spawn = this.world.randomFloor(new Rng(roomSeed), this.world.pw / 2, this.world.ph / 2, 0) ?? { x: w * 8, y: h * 8 };
    // spawn near the center: pick the closest of several candidates
    let best = spawn, bd = 1e9;
    const r2 = new Rng(roomSeed + 1);
    for (let i = 0; i < 40; i++) {
      const c = this.world.randomFloor(r2, 0, 0, 0);
      if (!c) continue;
      const d = (c.x - this.world.pw / 2) ** 2 + (c.y - this.world.ph / 2) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    this.player = new Player(this, best.x, best.y);
    this.hpGfx = this.add.graphics().setDepth(100001);

    // camera starts on the player
    this.cameras.main.setRoundPixels(true);
    this.camX = this.player.x - vw / 2;
    this.camY = this.player.y - vh / 2;
    this.updateCamera(1);

    this.planWaves();
    this.waveDelay = 1.1;

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,LEFT,DOWN,RIGHT,SPACE,J,E,Q,K,SHIFT,ESC,P') as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (!p.wasTouch) Controls.mouseAim = { x: p.worldX, y: p.worldY }; });

    if (!this.scene.isActive('hud')) this.scene.launch('hud');
    this.scene.bringToTop('hud');
    this.events.emit('room-start');
    this.cameras.main.fadeIn(250, 27, 20, 38);
    this.banner(`Floor ${s.depth + 1}`, 0xffffff);
  }

  // ---------- multipliers (power-ups hook in here) ----------
  bonus(k: 'crit' | 'pierce' | 'bounce' | 'pellets' | 'magnet' | 'heal'): number {
    const p = Run.s.powerups, c = (id: string) => p.filter((x) => x === id).length;
    switch (k) {
      case 'crit': return c('increase_acuraci_and_critical') * 0.08;
      case 'pierce': return c('bullets_can_pierce');
      case 'bounce': return c('bullets_can_bounche');
      case 'pellets': return c('more_bullets_for_shotguns') * 2;
      case 'magnet': return c('gat_more_money') * 20;
      case 'heal': return c('medikit_get_more_hp');
    }
  }
  speedMul() { return 1 + Run.s.powerups.filter((x) => x === 'incresate_the_speed').length * 0.12; }
  fireRateMul() { return 1 + Run.s.powerups.filter((x) => x === 'less_time_to_reload_the_shot').length * 0.15; }
  accuracyMul() { return Math.max(0.3, 1 - Run.s.powerups.filter((x) => x === 'increase_acuraci_and_critical').length * 0.3); }
  bulletSpeedMul() { return 1 + Run.s.powerups.filter((x) => x === 'your_bullets_get_more_speed').length * 0.2; }
  enemyBulletSpeedMul() { return Math.max(0.5, 1 - Run.s.powerups.filter((x) => x === 'enemy_bullets_more_slower').length * 0.2); }
  coinMul() { return 1 + Run.s.powerups.filter((x) => x === 'gat_more_money').length * 0.25; }
  energyMul() { return 1 + Run.s.powerups.filter((x) => x === 'energy_cells_get_more_energy' || x === 'get_more_energy').length * 0.3; }
  damageMul(w: WeaponDef) {
    const p = Run.s.powerups;
    let m = 1;
    if (w.cat === 'melee') m += p.filter((x) => x === 'melee_weapons_make_more_demange').length * 0.4;
    if (w.bullet === 'laser') m += p.filter((x) => x === 'laser_weapons_more_demange').length * 0.4;
    return m;
  }
  rollElement(base: Element): Element {
    if (base !== 'normal') return base;
    const p = Run.s.powerups;
    for (const [id, el] of [['fire_chance_for_fire_bullets', 'fire'], ['frost_chance_for_frost_bullets', 'frost'], ['poison_chance_for_poison_bullets', 'poison'], ['water_chance_for_water_bullets', 'water']] as const)
      if (p.includes(id) && Math.random() < 0.2) return el;
    return 'normal';
  }

  sfx(name: SfxName, opts?: { vol?: number; rate?: number; throttleMs?: number }) {
    Sfx.play(name, opts);
  }

  // ---------- waves ----------
  private planWaves() {
    const d = Run.s.depth;
    const pool = ENEMIES.filter((e) => e.pack === this.biome && e.minDepth <= d);
    const nWaves = d === 0 ? 2 : 3;
    this.waves = [];
    for (let w = 0; w < nWaves; w++) {
      let budget = 4 + d * 1.6 + w * 2;
      const wave: EnemyDef[] = [];
      for (let guard = 0; budget > 0 && guard < 60; guard++) {
        const total = pool.reduce((a, e) => a + e.weight, 0);
        let r = this.rng.next() * total;
        const pick = pool.find((e) => (r -= e.weight) < 0) ?? pool[0];
        if (pick.cost > budget + 1) continue;
        wave.push(pick);
        budget -= pick.cost;
      }
      this.waves.push(wave);
    }
    this.totalWaves = this.waves.length;
  }

  private spawnWave() {
    const wave = this.waves[this.waveIdx++];
    const d = Run.s.depth;
    const hpMul = 1 + d * 0.09;
    for (const def of wave) {
      const pt = this.world.randomFloor(this.rng, this.player.x, this.player.y, 90);
      if (!pt) continue;
      const elite = d >= 3 && this.rng.chance(0.08 + d * 0.01);
      this.enemies.push(new Enemy(this, def, pt.x, pt.y, hpMul, elite));
    }
    this.sfx('waveStart');
    this.banner(`Wave ${this.waveIdx}/${this.totalWaves}`, 0xffe14d);
  }

  banner(text: string, color: number) {
    this.events.emit('banner', text, color);
  }

  // ---------- combat ----------
  damageEnemy(e: Enemy, dmg: number, crit: boolean, element: Element, angle: number, knock: number, color?: number) {
    if (!e.hittable()) return;
    const shown = Math.max(1, Math.round(dmg));
    const killed = e.damage(shown, element);
    if (knock) e.knock(angle, knock);
    this.fx.number(e.x, e.y - e.def.height * e.scale - 2, crit ? `${shown}!` : `${shown}`, color ?? (crit ? 0xffd23f : 0xffffff), crit);
    if (color === undefined) {
      this.sfx(crit ? 'crit' : 'hit', { vol: 0.5 });
      this.fx.burst(e.x, e.y, 0xffffff, crit ? 4 : 2, { speed: 50, z: e.def.height / 2, life: 0.25, dir: angle, spread: 1.4 });
    }
    if (crit) this.fx.hitstop(0.03);
    if (element === 'elettric' && !killed) this.chain(e, Math.max(1, Math.round(dmg * 0.5)));
    if (killed) this.onKill(e);
  }

  private chain(from: Enemy, dmg: number) {
    const other = this.enemies.find((o) => o !== from && o.hittable() && Math.hypot(o.x - from.x, o.y - from.y) < 60);
    if (!other) return;
    const g = this.add.graphics().setDepth(100000);
    g.lineStyle(1, 0x9fe8ff, 1).beginPath();
    const steps = 5;
    g.moveTo(from.x, from.y - 8);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      g.lineTo(from.x + (other.x - from.x) * t + (Math.random() - 0.5) * 6, from.y - 8 + (other.y - from.y) * t + (Math.random() - 0.5) * 6);
    }
    g.lineTo(other.x, other.y - 8).strokePath();
    this.time.delayedCall(80, () => g.destroy());
    this.damageEnemy(other, dmg, false, 'normal', 0, 0, 0x9fe8ff);
  }

  private onKill(e: Enemy) {
    const s = Run.s;
    s.kills++;
    this.sfx('enemyDie', { vol: 0.7 });
    this.fx.shake(e.def.hp > 30 ? 2 : 0.8);
    this.fx.hitstop(e.def.hp > 30 ? 0.08 : 0.035);
    buzz(15);
    const [c0, c1] = e.def.coins;
    this.pickups.coins(Math.round((c0 + Math.floor(Math.random() * (c1 - c0 + 1))) * (e.elite ? 3 : 1)), e.x, e.y - 4);
    for (let i = 0; i < 1 + (Math.random() < 0.5 ? 1 : 0); i++) this.pickups.drop('energy', e.x, e.y - 4);
    if (Math.random() < 0.035) this.pickups.drop('heal', e.x, e.y - 4);
    if (e.elite || Math.random() < 0.06) this.pickups.drop('crystal', e.x, e.y - 4);
  }

  hurtPlayer(dmg: number, angle: number, poison = false) {
    const p = this.player, s = Run.s;
    if (!p.hittable() || DEBUG.god) return;
    p.sinceHit = 0;
    p.knock(angle, 160);
    if (s.armor > 0) {
      const absorbed = Math.min(s.armor, dmg);
      s.armor -= absorbed;
      dmg -= absorbed;
      this.sfx(s.armor === 0 ? 'armorBreak' : 'armorHit');
      if (s.armor === 0) this.fx.burst(p.x, p.y, 0xd0d8e8, 10, { speed: 70, up: 60, z: 10, life: 0.5 });
    }
    if (dmg > 0) {
      s.hp = Math.max(0, s.hp - dmg);
      this.sfx('hurt');
      this.fx.number(p.x, p.y - 22, `-${dmg}`, 0xff4d4d);
      this.events.emit('hurt');
      buzz(60);
    }
    if (poison && dmg > 0) p.invuln = 0.6;
    p.invuln = 0.9;
    this.fx.shake(2.5);
    this.fx.hitstop(0.06);
    this.fx.burst(p.x, p.y, 0xff4d4d, 6, { speed: 60, z: 10, life: 0.4 });
    if (s.hp <= 0) this.playerDie();
  }

  private playerDie() {
    const p = this.player;
    p.dead = true;
    p.gun.setVisible(false); p.hand.setVisible(false);
    p.sprite.stop().setFrame(`players/${Run.s.ranger}/dead`).setVisible(true);
    this.sfx('death');
    this.fx.shake(4);
    this.bullets.clearTeam('e');
    this.slowmo = 0.3;
    this.cameras.main.flash(300, 255, 80, 80);
    this.time.delayedCall(1400, () => { this.slowmo = 1; this.events.emit('player-dead'); });
  }

  explode(x: number, y: number, radius: number, dmg: number, team: 'p' | 'e') {
    this.fx.anim(x, y - 8, 'wood', 'effects/explosion/explosion', { depth: y + 10, scale: radius / 28 });
    this.fx.shake(3.5);
    this.fx.hitstop(0.05);
    this.fx.burst(x, y, 0xffa33a, 14, { speed: 110, up: 90, life: 0.6, z: 6 });
    this.fx.burst(x, y, 0x555555, 8, { speed: 50, up: 30, grav: -40, life: 0.8, z: 6 });
    this.fx.ring(x, y, 0xffe14d, 4, radius, 300, 2);
    this.sfx('explosion');
    buzz(40);
    if (team === 'p') {
      for (const e of this.enemies) {
        if (!e.hittable()) continue;
        const d = Math.hypot(e.x - x, e.y - y);
        if (d < radius + e.def.radius) this.damageEnemy(e, dmg * (1 - (d / (radius + e.def.radius)) * 0.5), false, 'fire', Math.atan2(e.y - y, e.x - x), 160);
      }
    }
    const p = this.player;
    const pd = Math.hypot(p.x - x, p.y - y);
    if (pd < radius * (team === 'p' ? 0.6 : 1)) this.hurtPlayer(team === 'p' ? 1 : 2, Math.atan2(p.y - y, p.x - x));
  }

  // ---------- rewards / interactables ----------
  private roomClear() {
    this.roomCleared = true;
    this.pickups.magnetAll = true;
    this.bullets.clearTeam('e');
    this.sfx('clear');
    this.banner('Room clear!', 0x8fd14f);
    const d = Run.s.depth;
    const rare = d % 3 === 2;
    const c = this.world.randomFloor(this.rng, this.player.x, this.player.y, 40) ?? { x: this.player.x + 20, y: this.player.y };
    this.time.delayedCall(500, () => this.spawnChest(c.x, c.y, rare ? 'rare' : this.rng.chance(0.3) ? 'supplies' : 'normal'));
    this.time.delayedCall(900, () => {
      const st = this.world.randomFloor(this.rng, c.x, c.y, 60) ?? { x: c.x + 40, y: c.y };
      const spr = this.add.image(st.x, st.y, 'wood', 'tileset/stairs').setOrigin(0.5, 1).setDepth(st.y - 25);
      spr.setScale(0); this.tweens.add({ targets: spr, scale: 1, duration: 300, ease: 'Back.easeOut' });
      this.fx.dust(st.x, st.y, 10);
      this.fx.ring(st.x, st.y - 6, 0xffffff, 4, 26, 500);
      this.interactables.push({ kind: 'stairs', x: st.x, y: st.y - 4, spr, used: false, age: 0 });
    });
  }

  spawnChest(x: number, y: number, kind: 'normal' | 'rare' | 'supplies' | 'big') {
    const base = kind === 'rare' ? 'rare_chest/rare_chest' : kind === 'supplies' ? 'supplies_chest/supplies_chest' : kind === 'big' ? 'big_chest/big_chest' : 'normal_chest/normal_chest';
    const spr = this.add.sprite(x, y, 'wood', `objects/chests/${base}_1`).setOrigin(0.5, 1).setDepth(y);
    spr.setData('anim', `wood:objects/chests/${base}`);
    spr.setY(y - 30);
    this.tweens.add({ targets: spr, y, duration: 350, ease: 'Bounce.easeOut', onComplete: () => this.fx.dust(x, y, 6) });
    this.interactables.push({ kind: 'chest', x, y, spr, chest: kind, used: false, age: 0 });
  }

  dropWeapon(id: string, x: number, y: number) {
    const w = weaponById.get(id)!;
    const glow = this.add.ellipse(x, y, 18, 6, RARITY_COLORS[w.rarity], 0.35).setDepth(y - 2);
    const spr = this.add.image(x, y - 6, w.pack, w.frame).setDepth(y);
    this.interactables.push({ kind: 'weapon', x, y, spr, extra: [glow], weapon: id, used: false, age: 0 });
  }

  randomWeapon(minRarity = 0): string {
    const d = Run.s.depth;
    const r = Math.min(4, Math.max(minRarity, Math.floor(Math.pow(this.rng.next(), 1.6 - Math.min(1, d * 0.08)) * 5)));
    const options = WEAPONS.filter((w) => w.rarity === r && !Run.s.weapons.includes(w.id));
    return this.rng.pick(options.length ? options : WEAPONS).id;
  }

  private interact(it: Interactable) {
    const s = Run.s;
    if (it.kind === 'chest') {
      it.used = true;
      (it.spr as Phaser.GameObjects.Sprite).play(it.spr.getData('anim'));
      this.sfx('chest');
      this.fx.burst(it.x, it.y - 6, 0xffe14d, 12, { speed: 60, up: 90, life: 0.6 });
      this.time.delayedCall(250, () => {
        if (it.chest === 'normal') { this.pickups.coins(8 + s.depth * 2, it.x, it.y - 6); for (let i = 0; i < 4; i++) this.pickups.drop('energy', it.x, it.y - 6); }
        if (it.chest === 'supplies') { this.pickups.drop(s.hp < s.maxHp ? 'heal' : 'armor', it.x, it.y - 6); this.pickups.drop('energyBig', it.x, it.y - 6); this.pickups.drop('energyBig', it.x, it.y - 6); }
        if (it.chest === 'rare' || it.chest === 'big') { this.dropWeapon(this.randomWeapon(it.chest === 'big' ? 3 : 1), it.x, it.y + 14); this.pickups.coins(5, it.x, it.y - 6); }
      });
      this.tweens.add({ targets: it.spr, alpha: 0, delay: 2500, duration: 500 });
    } else if (it.kind === 'weapon') {
      it.used = true;
      const id = it.weapon!;
      const w = weaponById.get(id)!;
      if (s.weapons.length < 2) { s.weapons.push(id); s.cur = s.weapons.length - 1; }
      else { const old = s.weapons[s.cur]; s.weapons[s.cur] = id; this.dropWeapon(old, it.x, it.y); }
      this.player.refreshGun();
      this.sfx('pickup');
      this.fx.number(it.x, it.y - 16, w.name, RARITY_COLORS[w.rarity]);
      it.spr.destroy(); it.extra?.forEach((o) => o.destroy());
    } else if (it.kind === 'stairs') {
      it.used = true;
      this.sfx('stairs');
      this.player.dead = true; // freeze input
      this.tweens.add({ targets: [this.player.sprite, this.player.gun, this.player.hand], scale: 0, angle: 360, duration: 400 });
      this.cameras.main.fadeOut(450, 27, 20, 38);
      this.cameras.main.once('camerafadeoutcomplete', () => {
        s.depth++;
        this.scene.restart();
      });
    }
  }

  swapWeapon() {
    const s = Run.s;
    if (s.weapons.length < 2) return;
    s.cur = (s.cur + 1) % s.weapons.length;
    this.player.refreshGun();
    this.sfx('swap');
    const w = this.player.weapon;
    this.fx.number(this.player.x, this.player.y - 24, w.name, RARITY_COLORS[w.rarity]);
  }

  // ---------- frame ----------
  private readInput() {
    const k = this.keys;
    const kx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    const ky = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    const move = new Phaser.Math.Vector2(kx, ky);
    if (move.lengthSq() > 0) move.normalize(); else move.copy(Controls.move);
    const mouseDown = this.input.activePointer.isDown && !this.input.activePointer.wasTouch;
    const fire = Controls.fire || k.SPACE.isDown || k.J.isDown || mouseDown;
    if (Phaser.Input.Keyboard.JustDown(k.E)) Controls.interactPressed = true;
    if (Phaser.Input.Keyboard.JustDown(k.Q)) Controls.swapPressed = true;
    return { move, fire };
  }

  private autoAim(move: Phaser.Math.Vector2) {
    const p = this.player;
    if (Controls.mouseAim && !this.sys.game.device.input.touch) {
      p.setAim(Math.atan2(Controls.mouseAim.y - (p.y - 9), Controls.mouseAim.x - p.x));
      return null;
    }
    let best: Enemy | null = null, bd = 1e9;
    for (const e of this.enemies) {
      if (!e.hittable()) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d > 240 || d >= bd) continue;
      if (!this.world.los(p.x, p.y - 9, e.x, e.y - e.def.height / 2)) continue;
      bd = d; best = e;
    }
    if (best) p.setAim(Math.atan2(best.y - best.def.height / 2 - (p.y - 9), best.x - p.x));
    else if (move.lengthSq() > 0.05) p.setAim(Math.atan2(move.y, move.x));
    return best;
  }

  target: Enemy | null = null;

  update(_t: number, dtMs: number) {
    let dt = Math.min(dtMs, 50) / 1000 * this.slowmo;
    const s = Run.s;
    if (!this.player.dead) s.time += dt;
    this.fx.update(dt);
    if (this.fx.freeze > 0) { this.fx.freeze -= dt; this.updateCamera(dt); return; }

    const { move, fire } = this.readInput();
    this.target = this.autoAim(move);
    const near = this.nearest;
    // fire button doubles as "interact" when standing at something
    if (Controls.interactPressed && near && !near.used && !this.player.dead) this.interact(near);
    if (Controls.swapPressed) this.swapWeapon();
    Controls.interactPressed = Controls.swapPressed = Controls.skillPressed = false;
    this.player.update(dt, this.player.dead ? new Phaser.Math.Vector2() : move, fire && !near && !this.player.dead);

    this.world.updateFlow(this.player.x, this.player.y);
    for (const e of this.enemies) e.update(dt);
    // contact damage
    for (const e of this.enemies) {
      if (!e.hittable() || !e.def.contact || e.def.flying) continue;
      const r = e.def.radius * e.scale + 4;
      if ((e.x - this.player.x) ** 2 + (e.y - this.player.y) ** 2 < r * r) this.hurtPlayer(e.def.contact, Math.atan2(this.player.y - e.y, this.player.x - e.x));
    }
    this.bullets.update(dt);
    this.pickups.update(dt);
    this.enemies = this.enemies.filter((e) => e.alive);

    // waves
    if (!this.roomCleared && this.enemies.length === 0) {
      this.waveDelay -= dt;
      if (this.waveDelay <= 0) {
        if (this.waveIdx < this.waves.length) { this.spawnWave(); this.waveDelay = 0.8; }
        else this.roomClear();
      }
    }

    // interactables
    let nb: Interactable | null = null, nd = 22;
    for (const it of this.interactables) {
      it.age += dt;
      if (it.kind === 'weapon' && !it.used) it.spr.setY(Math.round(it.y - 7 + Math.sin(it.age * 3) * 1.5));
      if (it.used) continue;
      const d = Math.hypot(it.x - this.player.x, it.y - this.player.y);
      if (d < nd) { nd = d; nb = it; }
    }
    this.interactables = this.interactables.filter((it) => !(it.used && it.kind === 'weapon'));
    if (nb !== this.nearest) {
      this.nearest = nb;
      this.labelTxt?.destroy(); this.labelTxt = undefined;
      if (nb?.kind === 'weapon') {
        const w = weaponById.get(nb.weapon!)!;
        this.labelTxt = this.add.bitmapText(nb.x, nb.y - 18, 'pixel', w.name).setOrigin(0.5, 1).setTint(RARITY_COLORS[w.rarity]).setDepth(100002);
      }
    }

    this.drawHpBars();
    this.updateCamera(dt);
  }

  private drawHpBars() {
    const g = this.hpGfx.clear();
    for (const e of this.enemies) {
      if (!e.showHp()) continue;
      const w = Math.max(12, Math.round(e.def.radius * 2 * e.scale)), x = Math.round(e.x - w / 2), y = Math.round(e.y - e.def.height * e.scale - 6);
      g.fillStyle(0x140f1e, 1).fillRect(x - 1, y - 1, w + 2, 4);
      g.fillStyle(0x5a1e28, 1).fillRect(x, y, w, 2);
      g.fillStyle(e.elite ? 0xff9a3a : 0xff4d4d, 1).fillRect(x, y, Math.max(1, Math.round(w * e.hpFrac())), 2);
    }
  }

  private updateCamera(dt: number) {
    const cam = this.cameras.main, p = this.player;
    const vw = this.scale.width, vh = this.scale.height;
    const look = 18;
    const tx = p.x + Math.cos(p.aim) * look - vw / 2, ty = p.y - 10 + Math.sin(p.aim) * look * 0.6 - vh / 2;
    const k = 1 - Math.exp(-dt * 8);
    this.camX += (tx - this.camX) * k;
    this.camY += (ty - this.camY) * k;
    const maxX = this.world.pw - vw, maxY = this.world.ph - vh;
    const cx = maxX < 0 ? maxX / 2 : Phaser.Math.Clamp(this.camX, 0, maxX);
    const cy = maxY < 0 ? maxY / 2 : Phaser.Math.Clamp(this.camY, 0, maxY);
    cam.setScroll(Math.round(cx + this.fx.shakeX), Math.round(cy + this.fx.shakeY));
  }
}
