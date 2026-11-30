import Phaser from 'phaser';
import { safeMargins } from '../core/device';
import { generateRoom } from '../map/generate';
import { placeDecor, renderDecor, renderTerrain, type Ctx2D } from '../map/render';
import { TERRAIN } from '../map/tilesets';
import { Rng } from '../map/rng';
import { World, TILE } from '../game/World';
import { Fx } from '../game/Fx';
import { Bullets } from '../game/Bullets';
import { Player } from '../game/Player';
import { Enemy } from '../game/Enemy';
import { Boss } from '../game/Boss';
import { Pickups } from '../game/Pickups';
import { Props } from '../game/Props';
import { Controls } from '../game/controls';
import { Run, newRun, DEBUG, biomePlan, RUN_LENGTH, SUITS, lookAnim, type RoomType } from '../game/run';
import { TIERS } from '../data/tiers';
import { BIOME_NAMES } from '../data/worlds';
import { ENEMIES, type EnemyDef } from '../data/enemies';
import { BOSSES } from '../data/bosses';
import { WEAPONS, weaponById, RARITY_COLORS, type Element, type WeaponDef } from '../data/weapons';
import { powerupById, rollPowerups, count } from '../data/powerups';
import { Sfx, buzz, type SfxName } from '../core/sfx';
import { Music } from '../core/music';
import { Save } from '../core/save';
import { classById } from '../data/classes';
import { award, checkTrophies } from '../data/trophies';
import { POTIONS, potionById, fruitById, rollFruit, rollPotion, type PotionId, type FruitId } from '../data/potions';
import { shine } from '../game/shine';

type InteractKind = 'chest' | 'weapon' | 'stairs' | 'shop' | 'upgrade' | 'suit' | 'vault' | 'secret';
export interface ShopItem { kind: 'weapon' | 'heal' | 'armor' | 'energy' | 'powerup' | 'suit' | 'potion'; id?: string; price: number; level?: number }
export interface Interactable {
  kind: InteractKind;
  x: number; y: number;
  spr: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
  extra?: Phaser.GameObjects.GameObject[];
  weapon?: string;
  chest?: ChestKind;
  level?: number; // suit level for 'suit' pickups
  item?: ShopItem;
  used: boolean;
  age: number;
}

const PRICE_BY_RARITY = [18, 32, 55, 85, 130];

type ChestKind = 'normal' | 'rare' | 'supplies' | 'big' | 'uncommon' | 'present' | 'vault';
/** Chest art: atlas, frame base, frame count (last = open), size. */
const CHESTS: Record<ChestKind, { pack: string; base: string; n: number; w: number; h: number }> = {
  normal: { pack: 'wood', base: 'objects/chests/normal_chest/normal_chest', n: 8, w: 16, h: 16 },
  uncommon: { pack: 'wood', base: 'objects/chests/uncommun_chest/uncommun_chest', n: 7, w: 16, h: 16 },
  rare: { pack: 'wood', base: 'objects/chests/rare_chest/rare_chest', n: 8, w: 16, h: 16 },
  supplies: { pack: 'wood', base: 'objects/chests/supplies_chest/supplies_chest', n: 8, w: 16, h: 16 },
  big: { pack: 'wood', base: 'objects/chests/big_chest/big_chest', n: 8, w: 32, h: 30 },
  present: { pack: 'christmas', base: 'present_chest/prensent_chest', n: 8, w: 16, h: 16 },
  vault: { pack: 'new_tileset', base: 'chests/pirate_chest/pirate_chest', n: 8, w: 32, h: 16 },
};

export class GameScene extends Phaser.Scene {
  world!: World;
  fx!: Fx;
  bullets!: Bullets;
  pickups!: Pickups;
  props!: Props;
  player!: Player;
  enemies: Enemy[] = [];
  boss: Boss | null = null;
  interactables: Interactable[] = [];
  nearest: Interactable | null = null;
  rngRoom!: Rng;
  roomType: RoomType = 'combat';
  private hpGfx!: Phaser.GameObjects.Graphics;
  private waves: EnemyDef[][] = [];
  private waveIdx = 0;
  private waveDelay = 0;
  roomCleared = false;
  private camX = 0;
  private camY = 0;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private labelTxt?: Phaser.GameObjects.BitmapText;
  private labelBg?: Phaser.GameObjects.Graphics;
  private labelAnchor = { x: 0, y: 0 };
  private shield = 0;
  private shieldSpr?: Phaser.GameObjects.Sprite;
  totalWaves = 0;
  vaultHere = false;
  keyDropped = false;
  slowmo = 1;
  paused = false; // overlays (power-up pick) freeze gameplay but keep rendering
  target: Enemy | null = null;

  constructor() {
    super('game');
  }

  get biome() { return Run.s.biome; }

  init(data: { fresh?: boolean; ranger?: string; mode?: 'expedition' | 'grand'; tier?: number }) {
    if (data?.fresh) {
      Run.s = newRun(data.ranger ?? Save.profile.lastClass, data.mode ?? 'expedition', data.tier ?? 0);
      Save.profile.stats.runs++;
      Save.profile.lastClass = Run.s.ranger;
      Save.saveProfile();
      if (DEBUG.weapon && weaponById.has(DEBUG.weapon)) Run.s.weapons = [DEBUG.weapon, Run.s.weapons[0]];
      Run.s.depth = DEBUG.depth;
      Run.s.biome = DEBUG.biome ?? 'wood';
      Run.s.route = [Run.s.biome];
      Run.s.atMap = false;
      if (DEBUG.room) Run.s.plan[0] = DEBUG.room;
    }
    this.enemies = [];
    this.interactables = [];
    this.nearest = null;
    this.boss = null;
    this.waveIdx = 0;
    this.roomCleared = false;
    this.slowmo = 1;
    this.paused = false;
    this.shield = 0;
    this.labelTxt = undefined;
    this.shieldSpr = undefined;
    this.rageT = 0;
    this.turrets = [];
    this.vaultHere = false;
    this.keyDropped = false;
  }

  create() {
    const s = Run.s;
    Save.saveRun(s);
    Save.profile.stats.bestFloor = Math.max(Save.profile.stats.bestFloor, s.depth + 1);
    checkTrophies();
    this.roomType = s.plan[s.roomIdx] ?? 'combat';
    const rt = this.roomType;
    const roomSeed = s.seed * 31 + s.depth * 7919;
    this.rngRoom = new Rng(roomSeed + 17);
    const spec = TERRAIN[this.biome] ?? TERRAIN.wood;
    const vw = this.scale.width, vh = this.scale.height;
    const vwT = Math.ceil(vw / TILE) + 2, vhT = Math.ceil(vh / TILE) + 2;
    let w: number, h: number, opts: { islands: number; bites: number; pits: number };
    if (rt === 'combat') {
      w = Math.max(30 + Math.min(10, s.depth), vwT); h = Math.max(20 + Math.min(6, s.depth >> 1), vhT);
      opts = { islands: Math.round((w * h) / 200), bites: Math.round((w + h) / 9), pits: 1 + (s.depth % 3) };
    } else if (rt === 'boss') {
      w = Math.max(36, vwT); h = Math.max(24, vhT);
      opts = { islands: 2, bites: 6, pits: 0 };
    } else {
      w = Math.max(24, vwT); h = Math.max(17, vhT);
      opts = { islands: 0, bites: 5, pits: rt === 'treasure' ? 2 : 0 };
    }
    const grid = generateRoom({ w, h, seed: roomSeed, ...opts });
    this.world = new World(grid);

    const key = 'room-bg';
    if (this.textures.exists(key)) this.textures.remove(key);
    const tex = this.textures.createCanvas(key, w * TILE, h * TILE)!;
    const src = this.textures.get(`tiles:${this.textures.exists(`tiles:${this.biome}`) ? this.biome : 'wood'}`).getSourceImage();
    const ctx = tex.getContext() as unknown as Ctx2D;
    renderTerrain(ctx, src, grid, spec);
    renderDecor(ctx, src, placeDecor(grid, spec, roomSeed));
    tex.refresh();
    this.add.image(0, 0, key).setOrigin(0).setDepth(-100000);

    this.fx = new Fx(this);
    this.bullets = new Bullets(this);
    this.pickups = new Pickups(this);
    this.props = new Props(this);
    this.world.solidExtra = (cx, cy) => this.props.solidCell(cx, cy);

    const r2 = new Rng(roomSeed + 1);
    const goal = rt === 'boss' ? { x: this.world.pw / 2, y: this.world.ph * 0.8 } : { x: this.world.pw / 2, y: this.world.ph / 2 };
    let best = { x: w * 8, y: h * 8 }, bd = 1e9;
    for (let i = 0; i < 60; i++) {
      const c = this.world.randomFloor(r2, 0, 0, 0);
      if (!c) continue;
      const d = (c.x - goal.x) ** 2 + (c.y - goal.y) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    if (rt === 'shop' || rt === 'alchemist') {
      // room for the whole stall: carpet, merchant, the row of goods, and you standing in front of it
      const rowHalf = (5 * 34) / 2 + 14; // up to six goods
      const spot = this.clearSpot(Math.round(best.x), Math.round(best.y - 40), -rowHalf, rowHalf, -44, 62, 2);
      if (spot) best = { x: spot.x, y: spot.y + 40 };
    }
    this.player = new Player(this, best.x, best.y);
    this.hpGfx = this.add.graphics().setDepth(100001);

    this.cameras.main.setRoundPixels(true);
    this.camX = this.player.x - vw / 2;
    this.camY = this.player.y - vh / 2;
    this.updateCamera(1);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,LEFT,DOWN,RIGHT,SPACE,J,E,Q,K,R,SHIFT,ESC,P') as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (!p.wasTouch) Controls.mouseAim = { x: p.worldX, y: p.worldY }; });

    if (!this.scene.isActive('hud')) this.scene.launch('hud');
    this.scene.bringToTop('hud');
    this.events.emit('room-start');
    this.cameras.main.fadeIn(250, 27, 20, 38);
    // drop into the room
    const py = this.player.y;
    this.player.sprite.setY(py - 60);
    this.player.dead = true;
    this.tweens.add({
      targets: { v: 0 }, v: 1, duration: 380, ease: 'Quad.easeIn',
      onUpdate: (tw) => { this.player.sprite.setY(py - 60 * (1 - tw.getValue()!)); },
      onComplete: () => {
        this.player.dead = false;
        this.fx.dust(this.player.x, this.player.y, 10);
        this.fx.ring(this.player.x, this.player.y, 0xffffff, 3, 18, 300);
        this.fx.shake(1);
        this.sfx('hit', { rate: 0.5, vol: 0.5 });
      },
    });

    if (rt === 'combat') {
      this.props.populate(this.rngRoom, this.player.x, this.player.y, 1.2 + Math.min(1, s.depth * 0.1), s.depth);
      this.planWaves();
      // some rooms hide a locked vault (from the 3rd room on)
      if (s.depth >= 2 && this.rngRoom.chance(0.22)) {
        const v = this.world.randomFloor(this.rngRoom, this.player.x, this.player.y, 120);
        if (v) { this.spawnChest(v.x, v.y, 'vault'); this.vaultHere = true; }
      }
      // or a locked secret door hiding a stash (another use for golden keys)
      if (!this.vaultHere && s.depth >= 1 && this.rngRoom.chance(0.18)) {
        const v0 = this.world.randomFloor(this.rngRoom, this.player.x, this.player.y, 110);
        const v = v0 && this.clearSpot(v0.x, v0.y, -10, 10, -30, 3);
        if (v) this.spawnSecret(v.x, v.y);
      }
      this.waveDelay = 1.1;
      this.banner(s.roomIdx === 0 ? this.biomeName() : `${s.biomesCleared + 1}-${s.roomIdx + 1}`, 0xffffff);
      Music.play(this.biome, 1);
    } else if (rt === 'boss') {
      this.props.populate(this.rngRoom, this.player.x, this.player.y, 0.5, s.depth);
      this.waves = [];
      this.waveDelay = 999;
      this.startBoss();
    } else if (rt === 'treasure') {
      this.setupTreasure();
      Music.play('shop', 0);
    } else {
      this.setupShop(rt === 'alchemist');
      Music.play('shop', 0);
    }
  }

  biomeName() {
    return BIOME_NAMES[this.biome] ?? this.biome;
  }

  // ---------- difficulty tiers ----------
  tier(n: number) { return Run.s.tier >= n; }
  enemyHpMul() { return (1 + Run.s.depth * 0.09) * (this.tier(5) ? 1.3 : 1); }
  eliteChance() {
    const d = Run.s.depth;
    let c = d >= 3 ? 0.08 + d * 0.01 : 0;
    if (this.tier(2)) c = Math.max(c, 0.06 + d * 0.01);
    if (this.tier(9)) c += 0.15;
    return c;
  }
  priceMul() { return this.tier(7) ? 1.25 : 1; }

  // ---------- multipliers (power-ups hook in here) ----------
  has(id: string) { return Run.s.powerups.includes(id); }
  n(id: string) { return count(Run.s.powerups, id); }
  bonus(k: 'crit' | 'pierce' | 'bounce' | 'pellets' | 'magnet' | 'heal'): number {
    switch (k) {
      case 'crit': return this.n('increase_acuraci_and_critical') * 0.08 + (Run.s.ranger === 'yellow' ? 0.12 : 0) + (Save.profile.lab.lucky ?? 0) * 0.04 + (this.luckyT > 0 ? 0.25 : 0);
      case 'pierce': return this.n('bullets_can_pierce');
      case 'bounce': return this.n('bullets_can_bounche');
      case 'pellets': return this.n('more_bullets_for_shotguns') * 2;
      case 'magnet': return this.n('gat_more_money') * 20;
      case 'heal': return this.n('medikit_get_more_hp');
    }
  }
  speedMul() { return (1 + this.n('incresate_the_speed') * 0.12 + (Run.s.ranger === 'purple' ? 0.12 : 0)) * (SUITS[Run.s.suit]?.speed ?? 1); }
  fireRateMul() { return (1 + this.n('less_time_to_reload_the_shot') * 0.15) * (this.rageT > 0 ? 1.6 : 1); }
  armorRegenFast() { return Run.s.ranger === 'blu'; }
  accuracyMul() { return Math.max(0.3, 1 - this.n('increase_acuraci_and_critical') * 0.3); }
  bulletSpeedMul() { return 1 + this.n('your_bullets_get_more_speed') * 0.2; }
  enemyBulletSpeedMul() { return Math.max(0.5, 1 - this.n('enemy_bullets_more_slower') * 0.2) * (1 + Math.min(0.3, Run.s.biomesCleared * 0.04)) * (this.tier(3) ? 1.15 : 1); }
  coinMul() { return (1 + this.n('gat_more_money') * 0.25) * (this.luckyT > 0 ? 2 : 1); }
  energyMul() { return 1 + this.n('energy_cells_get_more_energy') * 0.3; }
  laserBounce() { return this.n('laser_can_bounche') * 2; }
  maxWeapons() { return 2 + this.n('extra_weapons'); }
  upgradeLevel(id: string) { return Run.s.upgrades[id] ?? 0; }
  damageMul(w: WeaponDef) {
    let m = 1 + this.upgradeLevel(w.id) * 0.25;
    if (w.cat === 'melee') m += this.n('melee_weapons_make_more_demange') * 0.4 + (Run.s.ranger === 'red' ? 0.25 : 0);
    if (this.rageT > 0) m *= 1.3;
    if (w.bullet === 'laser') m += this.n('laser_weapons_more_demange') * 0.4;
    return m * (SUITS[Run.s.suit]?.dmg ?? 1) * (Run.s.dailyMod === 'glass' ? 1.5 : 1);
  }
  /** Element forced on every shot by an elemental potion, if one is active. */
  potionElement(): Element | null { return this.elemT > 0 ? this.elemPotion : null; }
  rollElement(base: Element): Element {
    if (this.elemT > 0) return this.elemPotion;
    if (base !== 'normal') return base;
    if (this.rageT > 0 && Math.random() < 0.5) return 'fire';
    if (Run.s.ranger === 'green' && Math.random() < 0.15) return 'poison';
    for (const [id, el] of [['fire_chance_for_fire_bullets', 'fire'], ['frost_chance_for_frost_bullets', 'frost'], ['poison_chance_for_poison_bullets', 'poison'], ['water_chance_for_water_bullets', 'water']] as const)
      if (this.has(id) && Math.random() < 0.2) return el;
    return 'normal';
  }

  sfx(name: SfxName, opts?: { vol?: number; rate?: number; throttleMs?: number }) {
    Sfx.play(name, opts);
  }

  banner(text: string, color: number) {
    this.events.emit('banner', text, color);
  }

  // ---------- waves ----------
  private planWaves() {
    const d = Run.s.depth;
    const pool = ENEMIES.filter((e) => e.pack === this.biome && e.minDepth <= d);
    const nWaves = d === 0 ? 2 : 3;
    this.waves = [];
    for (let w = 0; w < nWaves; w++) {
      let budget = (4.5 + d * 1.7 + w * 2) * (this.tier(1) ? 1.25 : 1) * (Run.s.dailyMod === 'swarm' ? 1.3 : 1);
      const wave: EnemyDef[] = [];
      for (let guard = 0; budget > 0 && guard < 60; guard++) {
        const total = pool.reduce((a, e) => a + e.weight, 0);
        let r = this.rngRoom.next() * total;
        const pick = pool.find((e) => (r -= e.weight) < 0) ?? pool[0];
        if (pick.cost > budget + 1) continue;
        wave.push(pick);
        budget -= pick.cost;
      }
      this.waves.push(wave);
    }
    this.totalWaves = this.waves.length;
  }

  spawnEnemy(def: EnemyDef, x: number, y: number, elite = false) {
    const e = new Enemy(this, def, x, y, this.enemyHpMul(), elite);
    this.enemies.push(e);
    Save.seeEnemy(def.id);
    return e;
  }

  private spawnWave() {
    const wave = this.waves[this.waveIdx++];
    const d = Run.s.depth;
    for (const def of wave) {
      // a spot the whole body fits (floor, no wall, pit or prop), away from the player
      const hw = def.radius * 0.7;
      let pt: { x: number; y: number } | null = null;
      for (let k = 0; k < 30 && !pt; k++) {
        const c = this.world.randomFloor(this.rngRoom, this.player.x, this.player.y, k < 20 ? 90 : 60);
        if (c && !this.world.boxHits(c.x, c.y, hw + 2, 8, !!def.flying)) pt = c;
      }
      pt ??= this.clearSpot(this.player.x + 100, this.player.y, -hw - 2, hw + 2, -8, 2, 0);
      if (!pt) continue;
      this.spawnEnemy(def, pt.x, pt.y, this.rngRoom.chance(this.eliteChance()));
      void d;
    }
    this.sfx('waveStart');
    Music.setIntensity(2);
    this.banner(`Wave ${this.waveIdx}/${this.totalWaves}`, 0xffe14d);
  }

  private startBoss() {
    const def = BOSSES[this.biome] ?? BOSSES.wood;
    const x = this.world.pw / 2, y = Math.min(this.world.ph * 0.38, this.player.y - 90);
    let best = { x, y }, bd = 1e9;
    for (let i = 0; i < 80; i++) {
      const c = this.world.randomFloor(this.rngRoom, 0, 0, 0);
      if (!c) continue;
      const d = (c.x - x) ** 2 + (c.y - y) ** 2;
      if (d < bd && Math.hypot(c.x - this.player.x, c.y - this.player.y) > 100) { bd = d; best = c; }
    }
    Music.play('boss', 3);
    this.time.delayedCall(400, () => {
      // base 600 x 0.5: the first boss is a ~30-40s fight with starting guns; later bosses scale faster to keep pace with loot
      this.boss = new Boss(this, def, best.x, best.y, 0.5 * (1 + Run.s.biomesCleared * 0.5) * (this.tier(5) ? 1.3 : 1));
      this.boss.enrageAt = this.tier(6) ? 0.7 : 0.5;
      this.enemies.push(this.boss);
      this.events.emit('boss', this.boss);
      this.banner(def.name, 0xff5050);
      this.sfx('enemyCharge', { rate: 0.5 });
      this.fx.shake(2);
    });
  }

  // ---------- combat ----------
  damageEnemy(e: Enemy, dmg: number, crit: boolean, element: Element, angle: number, knock: number, color?: number) {
    if (!e.hittable()) return;
    const shown = Math.max(1, Math.round(dmg));
    Run.s.dmg = (Run.s.dmg ?? 0) + Math.min(shown, Math.max(0, e.hp));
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
    g.moveTo(from.x, from.y - 8);
    for (let i = 1; i < 5; i++) {
      const t = i / 5;
      g.lineTo(from.x + (other.x - from.x) * t + (Math.random() - 0.5) * 6, from.y - 8 + (other.y - from.y) * t + (Math.random() - 0.5) * 6);
    }
    g.lineTo(other.x, other.y - 8).strokePath();
    this.time.delayedCall(80, () => g.destroy());
    this.damageEnemy(other, dmg, false, 'normal', 0, 0, 0x9fe8ff);
  }

  private streak = 0;
  private streakT = 0;
  private onKill(e: Enemy) {
    const s = Run.s;
    s.kills++;
    this.streak = this.streakT > 0 ? this.streak + 1 : 1;
    this.streakT = 1.6;
    s.bestCombo = Math.max(s.bestCombo ?? 0, this.streak);
    if (this.streak >= 15) award('combo15');
    const wid = this.player.weapon?.id;
    if (wid) { s.wkills = s.wkills ?? {}; s.wkills[wid] = (s.wkills[wid] ?? 0) + 1; }
    this.events.emit('combo', this.streak);
    if (this.streak >= 3) {
      const words = ['', '', '', 'Triple!', 'Quad!', 'Rampage!', 'Unstoppable!', 'Legendary!'];
      const t = words[Math.min(this.streak, words.length - 1)] || 'Legendary!';
      this.fx.number(this.player.x, this.player.y - 30, `${this.streak}x ${t}`, this.streak >= 5 ? 0xff7a2f : 0xffe14d, this.streak >= 5);
      if (this.streak % 3 === 0) this.pickups.drop('energy', e.x, e.y - 4);
      // combo payout: every 5 chained kills pays coins that grow with the chain
      if (this.streak % 5 === 0) {
        const bonus = this.streak * 2;
        this.pickups.coins(bonus, e.x, e.y - 4);
        this.sfx('coin', { rate: 1.3 });
        this.fx.number(this.player.x, this.player.y - 42, `Combo +${bonus}`, 0xffd23f, true);
      }
    }
    this.sfx('enemyDie', { vol: 0.7 });
    if (e instanceof Boss) return this.bossDefeated(e);
    this.fx.shake(e.def.hp > 30 ? 2 : 0.8);
    this.fx.hitstop(e.def.hp > 30 ? 0.08 : 0.035);
    buzz(15);
    const [c0, c1] = e.def.coins;
    this.pickups.coins(Math.round((c0 + Math.floor(Math.random() * (c1 - c0 + 1))) * (e.elite ? 3 : 1)), e.x, e.y - 4);
    for (let i = 0; i < 1 + (Math.random() < 0.5 ? 1 : 0); i++) this.pickups.drop('energy', e.x, e.y - 4);
    if (Math.random() < (this.tier(4) ? 0.0175 : 0.035)) this.pickups.drop('heal', e.x, e.y - 4);
    if (e.elite || Math.random() < 0.06) this.pickups.drop('crystal', e.x, e.y - 4);
    if (Math.random() < (e.elite ? 0.25 : 0.045)) this.pickups.drop('fruit', e.x, e.y - 4, rollFruit());
    if (Math.random() < (e.elite ? 0.12 : 0.015)) this.pickups.drop('potion', e.x, e.y - 4, rollPotion());
    // golden keys: the first elite in a vault room always carries one; other elites sometimes do
    if (e.elite && ((this.vaultHere && !this.keyDropped) || Math.random() < 0.08)) { this.pickups.drop('key', e.x, e.y - 4); this.keyDropped = true; }
  }

  private bossDefeated(b: Boss) {
    if (!Save.profile.bosses.includes(b.def.id)) Save.profile.bosses.push(b.def.id);
    Save.profile.stats.biomes++;
    this.slowmo = 0.25;
    this.fx.shake(5);
    buzz(200);
    this.bullets.clearTeam('e');
    for (const e of this.enemies) if (e !== b && e.alive) e.die();
    for (let i = 0; i < 6; i++)
      this.time.delayedCall(i * 140, () => {
        this.fx.anim(b.x + (Math.random() - 0.5) * 40, b.y - 10 - Math.random() * 30, 'wood', 'effects/explosion/explosion', { depth: 100000, scale: 0.8 + Math.random() * 0.6 });
        this.sfx('explosion', { vol: 0.6, throttleMs: 0 });
      });
    this.time.delayedCall(900, () => {
      this.slowmo = 1;
      this.events.emit('boss', null);
      this.pickups.coins(50 + Run.s.biomesCleared * 15, b.x, b.y - 10);
      for (let i = 0; i < 5; i++) this.pickups.drop('crystal', b.x, b.y - 10);
      this.pickups.drop('heal', b.x, b.y - 10);
      this.banner('Biome clear!', 0x8fd14f);
      this.sfx('levelUp');
      Music.play(this.biome, 0);
      this.roomCleared = true;
      this.pickups.magnetAll = true;
      this.spawnChest(b.x, b.y + 20, 'big');
      this.time.delayedCall(1600, () => this.offerPowerups(() => this.spawnStairs(this.player.x + 40, this.player.y)));
    });
  }

  hurtPlayer(dmg: number, angle: number, poison = false) {
    const p = this.player, s = Run.s;
    if (!p.hittable() || DEBUG.god || this.paused) return;
    if (this.shield > 0) { this.sfx('armorHit', { rate: 1.5 }); this.fx.burst(p.x, p.y - 8, 0x7ad8ff, 4, { speed: 40, z: 8 }); return; }
    if (poison && this.has('poison_immunity')) return;
    p.sinceHit = 0;
    if (!SUITS[s.suit]?.noKnock) p.knock(angle, 160);
    if (this.has('if_get_hit_can_teleport') && Math.random() < 0.3) {
      // blink 50-110px away, preferring away from the hit, to a spot the body fits
      let pt: { x: number; y: number } | null = null;
      for (let k = 0; k < 24 && !pt; k++) {
        const a = angle + (Math.random() - 0.5) * (k < 12 ? 1.6 : 6.28), r = 50 + Math.random() * 60;
        const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
        if (!this.world.boxHits(x, y, 5, 6) && this.world.sweepClear(x, y, x, y + 1, 5)) pt = { x, y };
      }
      if (pt) {
        this.fx.burst(p.x, p.y - 8, 0xc86bff, 12, { speed: 60, z: 8 });
        p.x = pt.x; p.y = pt.y; p.invuln = 0.8;
        this.fx.burst(p.x, p.y - 8, 0xc86bff, 12, { speed: 60, z: 8 });
        this.sfx('dash');
        return;
      }
    }
    // a power suit soaks hits before armor
    if (s.suit && s.suitHp > 0) {
      const ab = Math.min(s.suitHp, dmg);
      s.suitHp -= ab; dmg -= ab;
      this.sfx('armorHit', { rate: 0.75 });
      this.fx.burst(p.x, p.y - 10, s.suit === 2 ? 0xffd23f : 0xff9a3a, 6, { speed: 60, up: 40, z: 10, life: 0.4 });
      if (s.suitHp <= 0) this.suitBreak();
      if (dmg <= 0) { p.invuln = 0.7; this.fx.shake(2); this.fx.hitstop(0.04); this.events.emit('hurt'); return; }
    }
    const hadArmor = s.armor > 0;
    if (s.armor > 0) {
      const absorbed = Math.min(s.armor, dmg);
      s.armor -= absorbed;
      dmg -= absorbed;
      this.sfx(s.armor === 0 ? 'armorBreak' : 'armorHit');
      if (s.armor === 0) { this.fx.burst(p.x, p.y, 0xd0d8e8, 10, { speed: 70, up: 60, z: 10, life: 0.5 }); this.armorBroke(); }
    }
    if (dmg > 0) {
      s.hp = Math.max(0, s.hp - dmg);
      this.sfx('hurt');
      this.fx.number(p.x, p.y - 22, `-${dmg}`, 0xff4d4d);
      this.events.emit('hurt');
      buzz(60);
    }
    p.invuln = hadArmor && dmg === 0 ? 0.6 : 0.9;
    this.fx.shake(2.5);
    this.fx.hitstop(0.06);
    this.fx.burst(p.x, p.y, 0xff4d4d, 6, { speed: 60, z: 10, life: 0.4 });
    if (s.hp <= 0) this.playerDie();
  }

  /** Put on (or repair) a power suit. */
  equipSuit(level: number) {
    const s = Run.s, p = this.player, def = SUITS[level]!;
    if (level >= s.suit) { s.suit = level; s.suitHp = def.hp; }
    else s.suitHp = SUITS[s.suit]!.hp; // a lesser suit just repairs the one you wear
    p.sprite.play(lookAnim(s, 'idle'));
    this.fx.ring(p.x, p.y - 10, level === 2 ? 0xffd23f : 0xff9a3a, 4, 34, 450, 3);
    this.fx.burst(p.x, p.y - 10, 0xffffff, 14, { speed: 80, up: 60, z: 10, life: 0.5 });
    this.fx.shake(2);
    this.sfx('skill'); this.sfx('levelUp', { vol: 0.6 });
    this.say(SUITS[s.suit]!.name, level === 2 ? 0xffd23f : 0xff9a3a);
    award('suit'); if (level === 2) award('ultra');
    this.events.emit('suit');
  }

  /** The suit's bar ran out: the empty shell drops and you're back to your normal self. */
  private suitBreak() {
    const s = Run.s, p = this.player, def = SUITS[s.suit]!;
    const shell = this.add.image(p.x, p.y, 'mountain', def.stem).setOrigin(0.5, 1).setDepth(p.y - 1);
    this.tweens.add({ targets: shell, alpha: 0, delay: 2500, duration: 600, onComplete: () => shell.destroy() });
    this.fx.burst(p.x, p.y - 10, s.suit === 2 ? 0xffd23f : 0xff9a3a, 16, { speed: 110, up: 80, z: 10, life: 0.6 });
    this.fx.shake(3);
    this.sfx('armorBreak'); this.sfx('explosion', { vol: 0.4, rate: 1.6 });
    this.banner(`${def.name} broken!`, 0xff9a3a);
    s.suit = 0; s.suitHp = 0;
    p.sprite.play(lookAnim(s, 'idle'));
    this.events.emit('suit');
  }

  suitLabel(level: number) {
    const d = SUITS[level]!, s = Run.s;
    if (s.suit > level) return `${d.name}\nRepairs your ${SUITS[s.suit]!.name}`;
    return `${d.name}\n${d.hp} shield, +${Math.round((d.dmg - 1) * 100)}% damage${d.noKnock ? ', no knockback' : ''}`;
  }

  /** A suit lying on the floor, to put on. */
  dropSuit(level: number, x: number, y: number) {
    const free = this.clearSpot(x, y, -14, 14, -16, 4, 1);
    if (free && Math.hypot(free.x - x, free.y - y) < 120) { x = free.x; y = free.y; }
    const glow = this.add.ellipse(x, y, 26, 8, level === 2 ? 0xffd23f : 0xff9a3a, 0.35).setDepth(y - 2);
    const spr = this.add.image(x, y - 7, 'new_tileset', SUITS[level]!.icon).setDepth(y);
    this.tweens.add({ targets: glow, alpha: 0.1, duration: 600, yoyo: true, repeat: -1 });
    this.interactables.push({ kind: 'suit', x, y, spr, extra: [glow], level, used: false, age: 0 });
  }

  /** Chilled (frost) or soaked (water) by an enemy shot: a short slow, blocked by Warm Coat / Flippers. */
  chillPlayer(kind: 'frost' | 'water') {
    if (kind === 'frost' && this.has('frost_immunity')) return;
    if (kind === 'water' && this.has('water_immunity')) return;
    if (this.player.dead) return;
    this.player.slowT = kind === 'frost' ? 1.2 : 1.5;
    this.player.slowKind = kind;
  }

  /** Hazards (traps, barrels, zones) respect immunities and Trap Sense. */
  hazardHurt(dmg: number, kind: 'fire' | 'frost' | 'poison' | 'normal', angle: number) {
    if (this.has('protected_by_traps')) return;
    if (kind === 'fire' && this.has('fire_immunity')) return;
    if (kind === 'frost' && this.has('frost_immunity')) return;
    if (kind === 'poison' && this.has('poison_immunity')) return;
    this.hurtPlayer(dmg, angle);
    if (kind === 'frost') this.chillPlayer('frost');
  }

  private armorBroke() {
    const p = this.player;
    if (this.has('energy_barrier_when_armor_get_broke')) this.startShield(3);
    const novas: [string, Element][] = [['fire_bullets_when_armor_get_broke', 'fire'], ['frost_bullets_when_armor_get_broke', 'frost'], ['poison_bullets_when_armor_get_broke', 'poison'], ['water_bullets_when_armor_get_broke', 'water']];
    for (const [id, el] of novas) {
      if (!this.has(id)) continue;
      for (let i = 0; i < 16; i++)
        this.bullets.spawn({ x: p.x, y: p.y - 9, angle: (i / 16) * Math.PI * 2, speed: 200, team: 'p', dmg: 4, pack: 'wood', frame: `weapons/bullets_and_granates/${el}_bullets/rifle_bullet#2`, strip: `weapons/bullets_and_granates/${el}_bullets/rifle_bullet`, element: el, life: 0.8, pierce: 1 });
      this.sfx('explosion', { vol: 0.4, rate: 1.5 });
    }
  }

  private playerDie() {
    const p = this.player, s = Run.s;
    if (this.has('helmet_of_ressurection') && !s.revived) {
      s.revived = true;
      s.hp = Math.ceil(s.maxHp / 2);
      s.armor = s.maxArmor;
      p.invuln = 2.5;
      this.bullets.clearTeam('e');
      this.banner('Revived!', 0xffa33a);
      this.sfx('levelUp');
      this.fx.ring(p.x, p.y - 6, 0xffa33a, 6, 70, 600, 2);
      this.fx.burst(p.x, p.y - 8, 0xffa33a, 24, { speed: 90, up: 80, z: 10, life: 0.8 });
      for (const e of this.enemies) if (e.hittable() && Math.hypot(e.x - p.x, e.y - p.y) < 70) e.knock(Math.atan2(e.y - p.y, e.x - p.x), 300);
      return;
    }
    p.dead = true;
    this.bank(false);
    p.gun.setVisible(false); p.hand.setVisible(false);
    p.sprite.stop().setFrame(`players/${s.ranger}/dead`).setVisible(true);
    this.sfx('death');
    Music.play('death', 0);
    this.fx.shake(4);
    this.bullets.clearTeam('e');
    this.slowmo = 0.3;
    this.cameras.main.flash(300, 255, 80, 80);
    this.time.delayedCall(1400, () => { this.slowmo = 1; this.events.emit('player-dead'); });
  }

  explode(x: number, y: number, radius: number, dmg: number, team: 'p' | 'e' | 'n') {
    this.fx.anim(x, y - 8, 'wood', 'effects/explosion/explosion', { depth: y + 10, scale: radius / 28 });
    this.fx.shake(3.5);
    this.fx.hitstop(0.05);
    this.fx.burst(x, y, 0xffa33a, 14, { speed: 110, up: 90, life: 0.6, z: 6 });
    this.fx.burst(x, y, 0x555555, 8, { speed: 50, up: 30, grav: -40, life: 0.8, z: 6 });
    this.fx.ring(x, y, 0xffe14d, 4, radius, 300, 2);
    this.sfx('explosion');
    buzz(40);
    if (team !== 'e') {
      for (const e of this.enemies) {
        if (!e.hittable()) continue;
        const d = Math.hypot(e.x - x, e.y - y);
        if (d < radius + e.def.radius) this.damageEnemy(e, dmg * (1 - (d / (radius + e.def.radius)) * 0.5), false, 'fire', Math.atan2(e.y - y, e.x - x), 160);
      }
    }
    // chain reaction into nearby props
    for (const pr of this.props.list) if (!pr.dead && Math.hypot(pr.x - x, pr.y - y) < radius + 6) this.time.delayedCall(90, () => this.props.damage(pr, dmg, team !== 'e'));
    const p = this.player;
    const pd = Math.hypot(p.x - x, p.y - y);
    if (team === 'n' && pd < radius) this.hazardHurt(2, 'fire', Math.atan2(p.y - y, p.x - x));
    else if (team === 'p' && pd < radius * 0.6) this.hazardHurt(1, 'fire', Math.atan2(p.y - y, p.x - x));
    else if (team === 'e' && pd < radius) this.hurtPlayer(2, Math.atan2(p.y - y, p.x - x));
  }

  // ---------- class skills ----------
  rageT = 0;
  turrets: { base: Phaser.GameObjects.Image; gun: Phaser.GameObjects.Image; x: number; y: number; t: number; cd: number; aim: number }[] = [];

  startShield(t: number) {
    const p = this.player;
    this.shield = t;
    this.shieldSpr?.destroy();
    this.shieldSpr = this.add.sprite(p.x, p.y - 9, 'wood', 'effects/energy_barrier#0').setDepth(100000).setAlpha(0.85);
    this.shieldSpr.play({ key: 'wood:effects/energy_barrier#', repeat: -1 });
  }

  private useSkill(move: Phaser.Math.Vector2) {
    const s = Run.s, p = this.player;
    const c = classById.get(s.ranger)!;
    if (s.skillCd > 0) { this.sfx('noEnergy', { vol: 0.5 }); return; }
    s.skillCd = c.cooldown;
    this.sfx('skill');
    this.events.emit('skill');
    switch (s.ranger) {
      case 'red':
        this.rageT = 6;
        this.fx.ring(p.x, p.y - 6, 0xff5a3a, 6, 40, 400, 2);
        this.banner('Rage!', 0xff5a3a);
        break;
      case 'blu':
        this.startShield(4);
        this.fx.ring(p.x, p.y - 8, 0x7ad8ff, 6, 30, 400, 2);
        break;
      case 'green':
        s.hp = Math.min(s.maxHp, s.hp + 1);
        this.props.zone('poison', p.x, p.y - 2, 46, 5, true);
        this.say('+1', 0xff6b6b);
        this.fx.burst(p.x, p.y - 6, 0x9be22d, 20, { speed: 70, up: 50, z: 6, life: 0.7 });
        break;
      case 'yellow': {
        for (let i = 0; i < 18; i++)
          this.time.delayedCall(i * 60, () => {
            if (p.dead) return;
            const tgt = this.enemies.filter((e) => e.hittable() && Math.hypot(e.x - p.x, e.y - p.y) < 220).sort(() => Math.random() - 0.5)[0];
            const a = tgt ? Math.atan2(tgt.y - tgt.def.height / 2 - (p.y - 9), tgt.x - p.x) : p.aim + (Math.random() - 0.5) * 0.6;
            p.setAim(a);
            this.bullets.spawn({ x: p.x + Math.cos(a) * 10, y: p.y - 9 + Math.sin(a) * 10, angle: a + (Math.random() - 0.5) * 0.08, speed: 360, team: 'p', dmg: 4, pack: 'wood', frame: 'weapons/pistol_and_smg_bullet#2', strip: 'weapons/pistol_and_smg_bullet', crit: Math.random() < 0.3 });
            this.sfx('pistol', { vol: 0.6, throttleMs: 0 });
            this.fx.shake(0.4);
          });
        break;
      }
      case 'purple': {
        const dir = move.lengthSq() > 0.05 ? Math.atan2(move.y, move.x) : p.aim;
        const from = { x: p.x, y: p.y };
        this.fx.burst(p.x, p.y - 8, 0xc86bff, 12, { speed: 50, z: 8, life: 0.4 });
        this.world.move(p, Math.cos(dir) * 72, Math.sin(dir) * 72, 5, 6);
        for (let i = 0; i < 6; i++) {
          const t = i / 6;
          const ghost = this.add.image(from.x + (p.x - from.x) * t, from.y + (p.y - from.y) * t, 'wood', p.sprite.frame.name).setOrigin(0.5, 1).setTint(0xc86bff).setAlpha(0.5).setFlipX(p.sprite.flipX).setDepth(p.y - 1);
          this.tweens.add({ targets: ghost, alpha: 0, duration: 250 + i * 40, onComplete: () => ghost.destroy() });
        }
        p.invuln = Math.max(p.invuln, 0.35);
        this.sfx('dash');
        break;
      }
      case 'grey': {
        const tx = p.x + Math.cos(p.aim) * 14, ty = p.y + 4;
        const pt = this.world.blocked(tx, ty) ? { x: p.x, y: p.y } : { x: tx, y: ty };
        const base = this.add.image(pt.x, pt.y, 'wood', 'tileset/metallic_crate#0').setOrigin(0.5, 1).setDepth(pt.y);
        const gun = this.add.image(pt.x, pt.y - 20, 'wood', 'weapons/heavy/heavy_1').setOrigin(0.3, 0.5).setDepth(pt.y + 1);
        base.setScale(0); this.tweens.add({ targets: base, scale: 1, duration: 200, ease: 'Back.easeOut' });
        this.fx.dust(pt.x, pt.y, 8);
        this.turrets.push({ base, gun, x: pt.x, y: pt.y, t: 8, cd: 0.3, aim: p.aim });
        break;
      }
    }
  }

  private updateTurrets(dt: number) {
    for (const t of this.turrets) {
      t.t -= dt; t.cd -= dt;
      const tgt = this.enemies.filter((e) => e.hittable() && Math.hypot(e.x - t.x, e.y - t.y) < 200 && this.world.los(t.x, t.y - 18, e.x, e.y - 8))
        .sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0];
      if (tgt) {
        t.aim = Phaser.Math.Angle.RotateTo(t.aim, Math.atan2(tgt.y - tgt.def.height / 2 - (t.y - 20), tgt.x - t.x), dt * 10);
        if (t.cd <= 0) {
          t.cd = 0.2;
          this.bullets.spawn({ x: t.x + Math.cos(t.aim) * 12, y: t.y - 20 + Math.sin(t.aim) * 12, angle: t.aim + (Math.random() - 0.5) * 0.1, speed: 320, team: 'p', dmg: 3, pack: 'wood', frame: 'weapons/heavy_bullet#2', strip: 'weapons/heavy_bullet' });
          this.sfx('smg', { vol: 0.35 });
        }
      }
      t.gun.setRotation(t.aim).setFlipY(Math.cos(t.aim) < 0);
      if (t.t < 1.5) t.base.setAlpha(Math.floor(t.t * 8) % 2 ? 0.4 : 1);
      if (t.t <= 0) { this.fx.burst(t.x, t.y - 8, 0x9aa4b8, 10, { speed: 60, up: 60, z: 8 }); t.base.destroy(); t.gun.destroy(); }
    }
    this.turrets = this.turrets.filter((t) => t.t > 0);
  }

  private victory() {
    const s = Run.s, P = Save.profile;
    s.crystals += s.mode === 'grand' ? 60 + s.tier * 20 : 15 + s.tier * 6; // the 16-biome Grand Tour pays like it
    this.bank(true);
    const before = P.tiers[s.mode] ?? 0, grandBefore = (P.tiers.expedition ?? 0) >= 3;
    P.tiers[s.mode] = Math.max(before, Math.min(TIERS.length - 1, s.tier + 1));
    const news = { newTier: P.tiers[s.mode] > before ? P.tiers[s.mode] : undefined, grand: !grandBefore && (P.tiers.expedition ?? 0) >= 3 };
    const key = `${s.mode}:${s.tier}`;
    P.clears[key] = (P.clears[key] ?? 0) + 1;
    if (!P.classClears.includes(`${s.ranger}:${s.mode}`)) P.classClears.push(`${s.ranger}:${s.mode}`);
    Save.saveProfile();
    checkTrophies();
    this.player.dead = true;
    this.paused = true;
    this.bullets.clearTeam('e', false);
    this.cameras.main.fadeIn(300, 27, 20, 38);
    Music.play('title', 1);
    this.events.emit('victory', news);
  }

  /** Move this run's crystals into the profile (once). */
  bank(victory: boolean) {
    const s = Run.s, P = Save.profile;
    if (s.banked) return;
    s.banked = true;
    s.crystals = Math.round(s.crystals * TIERS[s.tier].reward);
    P.crystals += s.crystals;
    P.stats.kills += s.kills;
    P.stats.coins += s.coins;
    P.stats.time += s.time;
    P.stats.bestCombo = Math.max(P.stats.bestCombo ?? 0, s.bestCombo ?? 0);
    P.stats.bestDmg = Math.max(P.stats.bestDmg ?? 0, Math.round(s.dmg ?? 0));
    P.stats.potions = (P.stats.potions ?? 0) + (s.potionsUsed ?? 0);
    P.stats.secrets = (P.stats.secrets ?? 0) + (s.secrets ?? 0);
    if (!victory) P.stats.deaths++;
    // Daily Run: keep today's best (floors cleared) and count tries
    if (s.daily) {
      const prev = P.daily && P.daily.date === s.daily ? P.daily : { date: s.daily, best: 0, tries: 0 };
      P.daily = { date: s.daily, best: Math.max(prev.best, s.depth + (victory ? 1 : 0)), tries: prev.tries + 1 };
      award('daily');
    }
    Save.saveProfile();
    checkTrophies();
    Save.clearRun();
  }

  // ---------- rewards / rooms ----------
  private roomClear() {
    this.roomCleared = true;
    if (Run.s.ranger === 'green' && Run.s.hp < Run.s.maxHp) { Run.s.hp++; this.sfx('heal'); this.say('+1', 0xff6b6b); }
    this.pickups.magnetAll = true;
    this.bullets.clearTeam('e');
    this.sfx('clear');
    Music.setIntensity(1);
    this.banner('Room clear!', 0x8fd14f);
    const c = this.world.randomFloor(this.rngRoom, this.player.x, this.player.y, 40) ?? { x: this.player.x + 20, y: this.player.y };
    if (this.vaultHere && !this.keyDropped) { this.keyDropped = true; this.pickups.drop('key', this.player.x + 12, this.player.y - 6); }
    const roll = this.rngRoom.next();
    const kind: ChestKind = roll < 0.22 ? 'supplies' : roll < 0.42 ? 'uncommon' : this.biome === 'christmas' ? 'present' : 'normal';
    this.time.delayedCall(500, () => this.spawnChest(c.x, c.y, kind));
    const after = () => {
      const st = this.world.randomFloor(this.rngRoom, c.x, c.y, 60) ?? { x: c.x + 40, y: c.y };
      this.spawnStairs(st.x, st.y);
    };
    // the second combat room of each biome offers a power-up
    if (Run.s.roomIdx === 1) this.time.delayedCall(1300, () => this.offerPowerups(after));
    else this.time.delayedCall(900, after);
  }

  /**
   * Nearest point to (x,y) where an object's whole drawn area fits on open floor. The area is the
   * rect [x+l, x+r] x [y+t, y+b] around the anchor (pass the sprite's real extent). Every tile it
   * touches must be plain floor (no wall, cliff, pit or prop), it must not sit in the shadow right
   * under a cliff face, and it must keep clear of other items.
   */
  clearSpot(x: number, y: number, l: number, r: number, t: number, b: number, pad = 3) {
    const g = this.world.g, T16 = 16;
    const ok = (ax: number, ay: number) => {
      const x0 = Math.floor((ax + l - pad) / T16), x1 = Math.floor((ax + r + pad) / T16);
      const y0 = Math.floor((ay + t - pad) / T16), y1 = Math.floor((ay + b + pad) / T16);
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
        if (this.world.blocked(cx * T16 + 8, cy * T16 + 8)) return false;
      }
      for (let cx = x0; cx <= x1; cx++) if (g.isWall(cx, y0 - 1)) return false; // cliff-face shadow band
      return !this.interactables.some((it) => !it.used && it.x > ax + l - 20 && it.x < ax + r + 20 && it.y > ay + t - 12 && it.y < ay + b + 24);
    };
    for (let rr = 0; rr <= 320; rr += 8) {
      const n = Math.max(1, Math.round((rr * Math.PI * 2) / 8));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, cx = Math.round(x + Math.cos(a) * rr), cy = Math.round(y + Math.sin(a) * rr);
        if (ok(cx, cy)) return { x: cx, y: cy };
      }
    }
    return null;
  }

  spawnStairs(x: number, y: number) {
    const pt = this.clearSpot(x, y, -24, 24, -24, 14) ?? { x, y };
    // ladder hole down to the next room (same art as the Tiny House); the hole sits on the floor at pt
    const spr = this.add.image(pt.x, pt.y, 'exit').setOrigin(0.5, 24 / 38).setDepth(pt.y);
    spr.setScale(0);
    this.tweens.add({ targets: spr, scale: 1, duration: 300, ease: 'Back.easeOut' });
    this.fx.dust(pt.x, pt.y, 10);
    this.fx.ring(pt.x, pt.y, 0xffffff, 4, 30, 500);
    this.interactables.push({ kind: 'stairs', x: pt.x, y: pt.y + 6, spr, used: false, age: 0 });
  }

  private offerPowerups(then: () => void) {
    if (this.player.dead) return;
    const choices = rollPowerups(Run.s.powerups, 3 + (Save.profile.lab.insight ? 1 : 0), () => this.rngRoom.next());
    if (!choices.length) return then();
    this.paused = true;
    Controls.reset();
    if (DEBUG.bot) { this.paused = false; this.applyPowerup(choices[0]); then(); return; }
    this.events.emit('powerup-pick', choices, (id: string) => {
      this.paused = false;
      this.applyPowerup(id);
      then();
    });
  }

  // ---------- potions & fruit ----------
  elemT = 0;
  elemPotion: Element = 'normal';
  luckyT = 0;

  /** Pick up a potion into the single slot; a carried one is dropped so nothing is lost. */
  takePotion(id: PotionId, x: number, y: number) {
    const s = Run.s, d = potionById.get(id)!;
    if (s.potion && s.potion !== id) this.pickups.drop('potion', x, y - 2, s.potion);
    s.potion = id;
    this.sfx('pickup', { rate: 1.2 });
    this.say(`${d.name}: ${d.desc}`, d.color);
    this.fx.burst(x, y - 6, d.color, 8, { speed: 40, up: 60, life: 0.45 });
  }

  drinkPotion() {
    const s = Run.s;
    if (!s.potion || this.player.dead || this.paused) { if (!s.potion) this.sfx('noEnergy'); return; }
    let id = s.potion as PotionId;
    s.potion = null;
    s.potionsUsed = (s.potionsUsed ?? 0) + 1;
    award('potion');
    const p = this.player;
    this.sfx('heal', { rate: 1.3 });
    if (id === 'gamble') {
      if (Math.random() < 0.2) {
        if (s.hp > 1) s.hp -= 1;
        this.fx.burst(p.x, p.y - 8, 0x9be22d, 14, { speed: 50, up: 60, life: 0.6 });
        this.say('Yuck! Bad brew (-1 HP)', 0x9be22d);
        this.events.emit('hurt');
        return;
      }
      const pool = POTIONS.filter((q) => q.id !== 'gamble');
      id = pool[Math.floor(Math.random() * pool.length)].id;
    }
    const d = potionById.get(id)!;
    this.fx.ring(p.x, p.y - 6, d.color, 4, 34, 450, 2);
    this.fx.burst(p.x, p.y - 8, d.color, 16, { speed: 60, up: 90, life: 0.6 });
    this.say(d.name, d.color);
    switch (id) {
      case 'health': s.hp = Math.min(s.maxHp, s.hp + 3); break;
      case 'energy': s.energy = s.maxEnergy; break;
      case 'vigor': s.hp = Math.min(s.maxHp, s.hp + 2); s.energy = Math.min(s.maxEnergy, s.energy + Math.round(s.maxEnergy / 2)); break;
      case 'fire': case 'ice': case 'shock': case 'venom':
        this.elemPotion = ({ fire: 'fire', ice: 'frost', shock: 'elettric', venom: 'poison' } as const)[id];
        this.elemT = 25;
        break;
      case 'lucky': this.luckyT = 30; break;
    }
  }

  /** Fruit is eaten on the spot: a small heal or energy top-up, or a burst that hits nearby enemies. */
  eatFruit(id: FruitId, x: number, y: number) {
    const s = Run.s, d = fruitById.get(id)!;
    this.sfx('pickup', { rate: 1.5 });
    this.fx.burst(x, y - 6, d.color, 10, { speed: 50, up: 70, life: 0.5 });
    const near = () => this.enemies.filter((e) => e.hittable() && Math.hypot(e.x - x, e.y - y) < 90);
    switch (id) {
      case 'health': s.hp = Math.min(s.maxHp, s.hp + 1); this.fx.number(x, y - 12, '+1', 0xff6b6b); break;
      case 'energy': s.energy = Math.min(s.maxEnergy, s.energy + 40); this.fx.number(x, y - 12, '+40', 0x4fc3ff); break;
      case 'chill': for (const e of near()) { e.slow = 3; this.damageEnemy(e, 2, false, 'frost', 0, 0, 0xa0e8ff); } break;
      case 'heat': for (const e of near()) { e.burn = 3; this.damageEnemy(e, 3, false, 'fire', 0, 0, 0xff7a2f); } break;
      case 'stun': for (const e of near()) { e.stun = 1.6; this.damageEnemy(e, 2, false, 'normal', 0, 0, 0xffe14d); } break;
      case 'venom': for (const e of near()) { e.poison = 4; this.damageEnemy(e, 2, false, 'poison', 0, 0, 0x9be22d); } break;
    }
    if (id !== 'health' && id !== 'energy') { this.fx.ring(x, y - 4, d.color, 3, 90, 380, 2); this.fx.shake(1.2); }
    this.say(d.name, d.color);
  }

  applyPowerup(id: string) {
    const s = Run.s;
    s.powerups.push(id);
    const pu = powerupById.get(id)!;
    if (id === 'max_health_points') { s.maxHp += 2; s.hp = Math.min(s.maxHp, s.hp + 2); }
    if (id === 'max_armor') { s.maxArmor += 2; s.armor += 2; }
    if (id === 'get_more_energy') { s.maxEnergy += 60; s.energy += 60; }
    this.sfx('levelUp');
    this.fx.ring(this.player.x, this.player.y - 6, 0xffe14d, 6, 40, 500, 2);
    this.fx.burst(this.player.x, this.player.y - 8, 0xffe14d, 16, { speed: 70, up: 70, z: 10, life: 0.6 });
    this.say(pu.name, 0xffe14d);
  }

  private setupTreasure() {
    this.roomCleared = true;
    const cx = this.player.x, cy = this.player.y;
    this.spawnChest(cx, cy - 36, 'big');
    const m0 = this.world.randomFloor(this.rngRoom, cx, cy, 50) ?? { x: cx - 60, y: cy };
    const m = this.clearSpot(m0.x, m0.y, -32, 32, -16, 4) ?? m0;
    // frames 1-5 are the doors opening: sits closed, opens and closes again when used
    const mach = this.add.sprite(m.x, m.y, 'new_tileset', 'chests/wapons_update_machine/1_wapons_update_machine_1').setOrigin(0.5, 1).setDepth(m.y);
    if (!this.anims.exists('machine-cycle')) {
      const f = (n: number) => ({ key: 'new_tileset', frame: `chests/wapons_update_machine/1_wapons_update_machine_${n}` });
      this.anims.create({ key: 'machine-cycle', frames: [1, 2, 3, 4, 5, 5, 5, 5, 4, 3, 2, 1].map(f), frameRate: 14 });
    }
    this.interactables.push({ kind: 'upgrade', x: m.x, y: m.y - 2, spr: mach, used: false, age: 0 });
    for (let i = 0; i < 3; i++) this.pickups.drop('crystal', cx + 30, cy);
    const st = this.world.randomFloor(this.rngRoom, cx, cy, 80) ?? { x: cx + 60, y: cy };
    this.spawnStairs(st.x, st.y);
    this.banner('Treasure room', 0xffe14d);
  }

  private setupShop(alchemist = false) {
    this.roomCleared = true;
    // the player was spawned in front of a spot with room for the whole stall (see create)
    const cx = Math.round(this.player.x), cy = Math.round(this.player.y - 40);
    if (alchemist) this.add.image(cx, cy + 2, 'tiny_house', 'objects/merchant_table').setScale(2).setDepth(cy - 40);
    else this.add.image(cx, cy, 'peak', 'merchant/carpet').setScale(2).setDepth(cy - 40);
    const merchant = this.add.sprite(cx, cy - 4, 'peak', 'merchant/merchant_idle_1').setOrigin(0.5, 1).setDepth(cy - 4);
    merchant.play('peak:merchant/merchant_idle');
    if (alchemist) merchant.setTint(0xd8c0ff); // the alchemist: same traveller, potion-stained robes
    else this.add.image(cx + 22, cy - 6, 'peak', 'merchant/merchant_bag').setOrigin(0.5, 1).setDepth(cy - 6);
    const hello = this.add.bitmapText(cx, cy - 36, 'pixel', alchemist ? 'Fresh brews!' : 'Welcome, ranger!').setOrigin(0.5, 1).setDepth(100002);
    this.tweens.add({ targets: hello, alpha: 0, delay: 2500, duration: 500 });
    const items: ShopItem[] = [];
    if (alchemist) {
      // four different potions plus the cheap gamble brew, and a free fruit on the counter
      const pool = POTIONS.filter((p) => p.id !== 'gamble').map((p) => p.id);
      for (let i = 0; i < 4 && pool.length; i++) items.push({ kind: 'potion', id: pool.splice(this.rngRoom.int(0, pool.length - 1), 1)[0], price: 0 });
      items.push({ kind: 'potion', id: 'gamble', price: 0 });
      for (const it of items) it.price = potionById.get(it.id as PotionId)!.price;
      this.pickups.drop('fruit', cx - 40, cy + 20, rollFruit(this.rngRoom.next()));
    } else {
      const pu = rollPowerups(Run.s.powerups, 1, () => this.rngRoom.next())[0];
      items.push(
        { kind: 'weapon', id: this.randomWeapon(1), price: 0 },
        { kind: 'weapon', id: this.randomWeapon(0), price: 0 },
        { kind: 'heal', price: 20 },
        { kind: 'armor', price: 15 },
      );
      if (pu) items.push({ kind: 'powerup', id: pu, price: 70 });
      if (Run.s.biomesCleared >= 1 && this.rngRoom.chance(0.45)) { const lv = Run.s.biomesCleared >= 4 && this.rngRoom.chance(0.35) ? 2 : 1; items.push({ kind: 'suit', level: lv, price: lv === 2 ? 150 : 85 }); }
    }
    for (const it of items) if (it.kind === 'weapon') it.price = PRICE_BY_RARITY[weaponById.get(it.id!)!.rarity];
    for (const it of items) it.price = Math.round(it.price * this.priceMul());
    const spacing = 34, x0 = cx - ((items.length - 1) * spacing) / 2;
    items.forEach((it, i) => {
      const x = Math.round(x0 + i * spacing), y = cy + 34;
      let spr: Phaser.GameObjects.Image;
      if (it.kind === 'weapon') { const w = weaponById.get(it.id!)!; spr = this.add.image(x, y - 8, w.pack, w.frame); this.add.ellipse(x, y, 18, 6, RARITY_COLORS[w.rarity], 0.35).setDepth(y - 2); }
      else if (it.kind === 'heal') spr = this.add.image(x, y - 6, 'wood', 'objects/medikits/medikit/medikit_1');
      else if (it.kind === 'armor') spr = this.add.image(x, y - 6, 'wood', 'objects/helmets/small_helmets/small_helmets_1');
      else if (it.kind === 'energy') spr = this.add.image(x, y - 6, 'wood', 'objects/energy_cell/big_energy_cell/big_enery_cell_1');
      else if (it.kind === 'suit') spr = this.add.image(x, y - 8, 'new_tileset', SUITS[it.level!]!.icon);
      else if (it.kind === 'potion') {
        const sh = shine(this, 'tiny_house', potionById.get(it.id as PotionId)!.base, 1200 + i * 300);
        const ps = this.add.sprite(x, y - 9, 'tiny_house', sh.plain).setScale(2);
        if (sh.key) ps.play(sh.key);
        spr = ps;
      }
      else spr = this.add.image(x, y - 8, 'wood', `power_ups/${it.id}`);
      spr.setDepth(y);
      const price = this.add.bitmapText(x + 4, y + 9, 'num', String(it.price)).setOrigin(0.5).setDepth(99990);
      const coin = this.add.image(Math.round(x + 4 - price.width / 2 - 5), y + 9, 'wood', 'hud/money_icon').setDepth(99990);
      this.interactables.push({ kind: 'shop', x, y, spr, extra: [price, coin], item: it, used: false, age: 0 });
    });
    const st = this.world.randomFloor(this.rngRoom, cx, cy + 40, 90) ?? { x: cx + 80, y: cy + 60 };
    this.spawnStairs(st.x, st.y);
    this.banner(alchemist ? 'Alchemist' : 'Wandering merchant', alchemist ? 0x9be22d : 0xc86bff);
  }

  spawnChest(x: number, y: number, kind: ChestKind) {
    const def = CHESTS[kind];
    const cw = def.w / 2, chh = def.h;
    const free = this.clearSpot(x, y, -cw, cw, -chh, 2);
    if (free) { x = free.x; y = free.y; }
    // present chests come in four wrappings
    const base = kind === 'present' ? `${def.base}_${1 + Math.floor(Math.random() * 4)}` : def.base;
    const spr = this.add.sprite(x, y, def.pack, `${base}_1`).setOrigin(0.5, 1).setDepth(y);
    spr.setData({ base, open: false, last: def.n });
    // every sheet is: 1 closed, 2 white flash, 3..n-1 a glint sweep, n open. Idle = an occasional glint.
    const glint = `chest-glint:${base}`;
    if (!this.anims.exists(glint)) {
      const fr = [...Array(def.n - 3).keys()].map((k) => k + 3).concat([1]);
      this.anims.create({ key: glint, frames: fr.map((n) => ({ key: def.pack, frame: `${base}_${n}` })), frameRate: 16 });
    }
    const shine = this.time.addEvent({ delay: 2200, startAt: 1200, loop: true, callback: () => { if (spr.active && !spr.getData('open')) spr.play(glint); } });
    spr.once('destroy', () => shine.remove());
    spr.setY(y - 30);
    this.tweens.add({ targets: spr, y, duration: 350, ease: 'Bounce.easeOut', onComplete: () => this.fx.dust(x, y, 6) });
    this.interactables.push({ kind: kind === 'vault' ? 'vault' : 'chest', x, y, spr, chest: kind, used: false, age: 0 });
  }

  dropWeapon(id: string, x: number, y: number) {
    const w = weaponById.get(id)!;
    const free = this.clearSpot(x, y, -12, 12, -16, 4, 1);
    if (free && Math.hypot(free.x - x, free.y - y) < 120) { x = free.x; y = free.y; }
    const glow = this.add.ellipse(x, y, 18, 6, RARITY_COLORS[w.rarity], 0.35).setDepth(y - 2);
    const spr = this.add.image(x, y - 6, w.pack, w.frame).setDepth(y);
    this.interactables.push({ kind: 'weapon', x, y, spr, extra: [glow], weapon: id, used: false, age: 0 });
  }

  randomWeapon(minRarity = 0): string {
    const d = Run.s.depth;
    const r = Math.min(4, Math.max(minRarity, Math.floor(Math.pow(this.rngRoom.next(), 1.6 - Math.min(1, d * 0.08)) * 5)));
    let options = WEAPONS.filter((w) => w.rarity === r && !Run.s.weapons.includes(w.id));
    // 60%: something forged in this biome, when it has its own arsenal
    const local = options.filter((w) => w.pack === this.biome);
    if (local.length && this.rngRoom.chance(0.6)) options = local;
    return this.rngRoom.pick(options.length ? options : WEAPONS).id;
  }

  private takeWeapon(id: string, x: number, y: number) {
    const s = Run.s;
    Save.seeWeapon(id);
    if (s.weapons.length < this.maxWeapons()) { s.weapons.push(id); s.cur = s.weapons.length - 1; }
    else { const old = s.weapons[s.cur]; s.weapons[s.cur] = id; this.dropWeapon(old, x, y); }
    this.player.refreshGun();
  }

  say(text: string, color = 0xffffff) {
    this.fx.number(this.player.x, this.player.y - 26, text, color);
  }

  private spawnSecret(x: number, y: number) {
    const sh = shine(this, 'wood', 'objects/locked_secret_path/locked_secret_path', 1600);
    const spr = this.add.sprite(x, y, 'wood', sh.plain).setOrigin(0.5, 1).setDepth(y);
    if (sh.key) spr.play(sh.key);
    this.interactables.push({ kind: 'secret', x, y: y - 2, spr, used: false, age: 0 });
  }

  private interact(it: Interactable) {
    const s = Run.s;
    if (it.kind === 'secret') {
      if (!(s.keys > 0)) { this.sfx('noEnergy'); this.say('Locked: find a golden key', 0xffd23f); return; }
      s.keys--; it.used = true; s.secrets = (s.secrets ?? 0) + 1;
      const spr = it.spr as Phaser.GameObjects.Sprite;
      spr.stop().setFrame('objects/locked_secret_path/locked_secret_path_2');
      this.sfx('stairs', { rate: 1.4 }); this.sfx('chest');
      this.fx.shake(2);
      this.tweens.add({ targets: spr, scaleY: 0, alpha: 0, duration: 380, delay: 120, ease: 'Quad.easeIn', onComplete: () => spr.destroy() });
      this.fx.burst(it.x, it.y - 14, 0xffd23f, 22, { speed: 70, up: 100, life: 0.8 });
      this.fx.dust(it.x, it.y, 10);
      this.banner('Secret stash!', 0xffd23f);
      award('secret');
      this.time.delayedCall(300, () => {
        this.pickups.coins(25 + s.depth * 3, it.x, it.y - 6);
        for (let i = 0; i < 3; i++) this.pickups.drop('crystal', it.x, it.y - 6);
        this.pickups.drop('potion', it.x, it.y - 6, rollPotion(this.rngRoom.next()));
        this.pickups.drop('fruit', it.x, it.y - 6, rollFruit(this.rngRoom.next()));
        if (this.rngRoom.chance(0.5)) this.dropWeapon(this.randomWeapon(Math.min(3, 1 + Math.floor(s.biomesCleared / 2))), it.x, it.y + 16);
      });
      return;
    }
    if (it.kind === 'vault' && !(s.keys > 0)) {
      this.sfx('noEnergy'); this.say('Locked: find a golden key', 0xffd23f);
      return;
    }
    if (it.kind === 'vault') { s.keys--; this.sfx('stairs', { rate: 1.6, vol: 0.6 }); award('vault'); }
    if (it.kind === 'chest' || it.kind === 'vault') {
      it.used = true;
      // open: one white pop, then the open frame with a little squash
      const cs = it.spr as Phaser.GameObjects.Sprite, base = cs.getData('base') as string, last = cs.getData('last') as number;
      cs.setData('open', true).stop().setFrame(`${base}_2`);
      this.time.delayedCall(60, () => cs.setFrame(`${base}_${last}`));
      this.tweens.add({ targets: cs, scaleX: { from: 1.25, to: 1 }, scaleY: { from: 0.75, to: 1 }, duration: 260, ease: 'Back.easeOut' });
      this.sfx('chest');
      this.fx.burst(it.x, it.y - 6, 0xffe14d, 12, { speed: 60, up: 90, life: 0.6 });
      this.time.delayedCall(250, () => {
        if (it.chest === 'normal' || it.chest === 'present') { this.pickups.coins(8 + s.depth * 2, it.x, it.y - 6); for (let i = 0; i < 4; i++) this.pickups.drop('energy', it.x, it.y - 6); }
        if (it.chest === 'present') this.pickups.drop(s.hp < s.maxHp ? 'heal' : 'armor', it.x, it.y - 6);
        if (it.chest === 'uncommon') {
          this.pickups.coins(12 + s.depth * 2, it.x, it.y - 6);
          if (this.rngRoom.chance(0.6)) this.dropWeapon(this.randomWeapon(1), it.x, it.y + 14);
          else { this.pickups.drop('energyBig', it.x, it.y - 6); this.pickups.drop('armor', it.x, it.y - 6); }
        }
        if (it.chest === 'vault') {
          this.dropWeapon(this.randomWeapon(Math.min(4, 2 + Math.floor(s.biomesCleared / 3))), it.x, it.y + 14);
          this.pickups.coins(30 + s.depth * 2, it.x, it.y - 6);
          if (this.rngRoom.chance(0.35)) this.dropSuit(s.biomesCleared >= 4 && this.rngRoom.chance(0.4) ? 2 : 1, it.x - 26, it.y + 10);
        }
        if (it.chest === 'supplies') { this.pickups.drop(s.hp < s.maxHp ? 'heal' : 'armor', it.x, it.y - 6); this.pickups.drop('energyBig', it.x, it.y - 6); this.pickups.drop('energyBig', it.x, it.y - 6); }
        if (it.chest === 'rare' || it.chest === 'big') { this.dropWeapon(this.randomWeapon(it.chest === 'big' ? 2 : 1), it.x, it.y + 14); this.pickups.coins(10, it.x, it.y - 6); }
        // potions and fruit: supplies always carry a potion, presents a fruit, others sometimes
        if (it.chest === 'supplies' || ((it.chest === 'vault' || it.chest === 'big') && this.rngRoom.chance(0.5)) || this.rngRoom.chance(0.2)) this.pickups.drop('potion', it.x, it.y - 6, rollPotion(this.rngRoom.next()));
        if (it.chest === 'present' || this.rngRoom.chance(0.25)) this.pickups.drop('fruit', it.x, it.y - 6, rollFruit(this.rngRoom.next()));
        // the boss's big chest sometimes holds a power suit (Super from biome 2, Ultra from biome 5)
        if (it.chest === 'big' && this.roomType === 'boss' && s.biomesCleared >= 1 && this.rngRoom.chance(0.4)) this.dropSuit(s.biomesCleared >= 4 && this.rngRoom.chance(0.4) ? 2 : 1, it.x + 26, it.y + 10);
      });
      this.tweens.add({ targets: it.spr, alpha: 0, delay: 2500, duration: 500 });
    } else if (it.kind === 'weapon') {
      it.used = true;
      const w = weaponById.get(it.weapon!)!;
      this.takeWeapon(it.weapon!, it.x, it.y);
      this.sfx('pickup');
      this.say(w.name, RARITY_COLORS[w.rarity]);
      it.spr.destroy(); it.extra?.forEach((o) => o.destroy());
    } else if (it.kind === 'shop') {
      const item = it.item!;
      if (s.coins < item.price) { this.sfx('noEnergy'); this.say('Not enough coins', 0xff6b6b); return; }
      if (item.kind === 'heal' && s.hp >= s.maxHp) { this.sfx('noEnergy'); this.say('HP is full', 0xb8b0c8); return; }
      if (item.kind === 'armor' && s.armor >= s.maxArmor) { this.sfx('noEnergy'); this.say('Armor is full', 0xb8b0c8); return; }
      s.coins -= item.price;
      it.used = true;
      this.sfx('coin'); this.sfx('pickup');
      if (item.kind === 'weapon') { this.takeWeapon(item.id!, it.x, it.y + 14); const w = weaponById.get(item.id!)!; this.say(w.name, RARITY_COLORS[w.rarity]); }
      if (item.kind === 'heal') { s.hp = Math.min(s.maxHp, s.hp + 2 + this.bonus('heal')); this.sfx('heal'); }
      if (item.kind === 'armor') s.armor = Math.min(s.maxArmor, s.armor + 2);
      if (item.kind === 'energy') s.energy = Math.min(s.maxEnergy, s.energy + 80);
      if (item.kind === 'powerup') this.applyPowerup(item.id!);
      if (item.kind === 'suit') this.equipSuit(item.level!);
      if (item.kind === 'potion') this.takePotion(item.id as PotionId, it.x, it.y + 10);
      this.fx.burst(it.x, it.y - 6, 0xffe14d, 10, { speed: 50, up: 60, life: 0.5 });
      it.spr.destroy(); it.extra?.forEach((o) => o.destroy());
    } else if (it.kind === 'upgrade') {
      const w = this.player.weapon;
      const lvl = this.upgradeLevel(w.id);
      if (lvl >= 3) { this.sfx('noEnergy'); this.say('Fully upgraded!', 0xffe14d); return; }
      const cost = this.upgradeCost(w);
      if (s.coins < cost) { this.sfx('noEnergy'); this.say(`Need ${cost} coins`, 0xff6b6b); return; }
      s.coins -= cost;
      s.upgrades[w.id] = lvl + 1;
      (it.spr as Phaser.GameObjects.Sprite).play('machine-cycle');
      this.sfx('levelUp');
      this.fx.burst(it.x, it.y - 8, 0x4fc3ff, 16, { speed: 60, up: 90, life: 0.6 });
      this.fx.ring(this.player.x, this.player.y - 6, 0x4fc3ff, 4, 30, 400, 2);
      this.say(`${w.name} +${lvl + 1}`, 0x4fc3ff);
      this.player.gun.setTintFill(0xffffff);
      this.time.delayedCall(120, () => this.player.gun.clearTint());
      this.nearest = null; // refresh label
    } else if (it.kind === 'suit') {
      it.used = true;
      it.spr.destroy(); (it.extra ?? []).forEach((o) => o.destroy());
      this.equipSuit(it.level!);
    } else if (it.kind === 'stairs') {
      it.used = true;
      this.sfx('stairs');
      this.player.dead = true; // freeze input during the transition
      this.tweens.add({ targets: [this.player.sprite, this.player.gun, this.player.hand], scale: 0, angle: 360, duration: 400 });
      this.cameras.main.fadeOut(450, 27, 20, 38);
      this.cameras.main.once('camerafadeoutcomplete', () => this.nextRoom());
    }
  }

  /** Compact stats for weapon labels: damage x pellets, shots/s, energy, element. */
  statLine(w: WeaponDef) {
    const dmg = Math.round(w.dmg * this.damageMul(w) * 10) / 10;
    const el = w.element !== 'normal' ? ` ${w.element === 'elettric' ? 'shock' : w.element}` : '';
    return `${dmg}${w.pellets > 1 ? 'x' + w.pellets : ''} dmg  ${w.rate}/s  ${w.energy ? w.energy + ' en' : 'free'}${el}`;
  }

  upgradeCost(w: WeaponDef) {
    const base = 20 + this.upgradeLevel(w.id) * 20 + w.rarity * 8;
    return Math.round(base * (Run.s.ranger === 'grey' ? 0.6 : 1) * this.priceMul());
  }

  private nextRoom() {
    const s = Run.s;
    s.depth++;
    s.roomIdx++;
    if (s.roomIdx >= s.plan.length && s.biomesCleared + 1 >= RUN_LENGTH[s.mode]) {
      s.biomesCleared++;
      this.victory();
      return;
    }
    if (s.roomIdx >= s.plan.length) {
      // biome complete: back to the overworld to pick the next one
      s.biomesCleared++;
      s.roomIdx = 0;
      s.plan = biomePlan(s.biomesCleared);
      if (Save.profile.lab.medic) s.hp = Math.min(s.maxHp, s.hp + 1);
      s.atMap = true;
      Save.saveRun(s);
      if (DEBUG.bot) { const next = ['wood', 'forest', 'cave', 'desert', 'mountain', 'peak', 'vulcano', 'frosty_forest', 'ice_crystal_peak', 'jungle', 'underwater', 'pirates_cave', 'lost_world', 'castle', 'void_realm', 'city'][s.biomesCleared % 16]; s.biome = next; s.route[s.biomesCleared] = next; s.atMap = false; this.scene.restart({ fresh: false }); return; }
      this.scene.stop('hud');
      this.scene.start('overworld');
      return;
    }
    this.scene.restart({ fresh: false });
  }

  swapWeapon() {
    const s = Run.s;
    if (s.weapons.length < 2) return;
    s.cur = (s.cur + 1) % s.weapons.length;
    this.player.refreshGun();
    this.sfx('swap');
    const w = this.player.weapon;
    const lvl = this.upgradeLevel(w.id);
    this.say(`${w.name}${lvl ? ' +' + lvl : ''}`, RARITY_COLORS[w.rarity]);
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
    if (Phaser.Input.Keyboard.JustDown(k.R)) Controls.potionPressed = true;
    if (Phaser.Input.Keyboard.JustDown(k.K) || Phaser.Input.Keyboard.JustDown(k.SHIFT)) Controls.skillPressed = true;
    return { move, fire };
  }

  /** QA autopilot: fight, loot, take stairs. Only active with ?bot. */
  private botT = 0;
  private botDir = new Phaser.Math.Vector2();
  private bot() {
    const p = this.player;
    this.botT -= 1 / 60;
    let target: { x: number; y: number } | null = null;
    if (!this.roomCleared || this.enemies.length) {
      const e = this.enemies.filter((x) => x.hittable()).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      if (e && Math.hypot(e.x - p.x, e.y - p.y) > 70) target = e;
      // keep a respectful distance from big bodies (bosses), like a player would
      const big = this.enemies.find((x) => x instanceof Boss && x.alive && Math.hypot(x.x - p.x, x.y - p.y) < 110);
      if (big) { target = null; const a = Math.atan2(p.y - big.y, p.x - big.x) + 0.6; this.botDir.set(Math.cos(a), Math.sin(a)); }
    } else {
      const items = this.interactables.filter((it) => !it.used && it.kind !== 'shop' && it.kind !== 'upgrade');
      const pref = items.find((it) => it.kind === 'chest') ?? items.find((it) => it.kind === 'weapon' && weaponById.get(it.weapon!)!.rarity > this.player.weapon.rarity) ?? items.find((it) => it.kind === 'stairs');
      if (pref) target = pref;
      if (this.nearest && this.nearest === pref) Controls.interactPressed = true;
    }
    if (target) { const d = this.world.pathDir(p.x, p.y - 3, target.x, target.y); if (d) this.botDir.set(d[0], d[1]); }
    else if (this.botT <= 0) { this.botT = 0.6; const a = Math.random() * Math.PI * 2; this.botDir.set(Math.cos(a), Math.sin(a)); }
    return { move: this.botDir.clone(), fire: !this.roomCleared || this.enemies.length > 0 };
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
      const d = Math.hypot(e.x - p.x, e.y - p.y) - (e instanceof Boss ? 40 : 0);
      if (d > 240 || d >= bd) continue;
      if (!this.world.los(p.x, p.y - 9, e.x, e.y - e.def.height / 2)) continue;
      bd = d; best = e;
    }
    // no enemy in sight: aim at nearby breakables, else where you're walking
    if (!best && !this.roomCleared) {
      let bp: { x: number; y: number } | null = null, pd = 90;
      for (const pr of this.props.list) {
        if (pr.dead || pr.kind === 'rock' || pr.kind === 'firetrap' || pr.kind === 'metal') continue;
        const d = Math.hypot(pr.x - p.x, pr.y - p.y);
        if (d < pd && this.world.los(p.x, p.y - 9, pr.x, pr.y - 8)) { pd = d; bp = pr; }
      }
      if (bp) { p.setAim(Math.atan2(bp.y - 8 - (p.y - 9), bp.x - p.x)); return null; }
    }
    if (best) p.setAim(Math.atan2(best.y - best.def.height / 2 - (p.y - 9), best.x - p.x));
    else if (move.lengthSq() > 0.05) p.setAim(Math.atan2(move.y, move.x));
    return best;
  }

  update(_t: number, dtMs: number) {
    const dt = (Math.min(dtMs, 50) / 1000) * this.slowmo;
    const s = Run.s;
    this.fx.update(dt);
    if (this.paused) { this.updateCamera(dt); return; }
    if (!this.player.dead) s.time += dt;
    this.streakT -= dt;
    if (this.fx.freeze > 0) { this.fx.freeze -= dt; this.updateCamera(dt); return; }

    let { move, fire } = this.readInput();
    if (DEBUG.bot) ({ move, fire } = this.bot());
    this.target = this.autoAim(move);
    const near = this.nearest;
    if (Controls.interactPressed && near && !near.used && !this.player.dead) this.interact(near);
    if (Controls.swapPressed && !this.player.dead) this.swapWeapon();
    if (Controls.skillPressed && !this.player.dead) this.useSkill(move);
    if (Controls.potionPressed && !this.player.dead) this.drinkPotion();
    Controls.interactPressed = Controls.swapPressed = Controls.skillPressed = Controls.potionPressed = false;
    s.skillCd = Math.max(0, s.skillCd - dt);
    if (this.elemT > 0) {
      this.elemT -= dt;
      if (Math.random() < dt * 10) this.fx.burst(this.player.x + (Math.random() - 0.5) * 10, this.player.y - 4, ({ fire: 0xff7a2f, frost: 0xa0e8ff, elettric: 0xffe14d, poison: 0x9be22d } as Record<string, number>)[this.elemPotion] ?? 0xffffff, 1, { speed: 6, up: 30, grav: -20, z: 6, life: 0.45 });
      if (this.elemT <= 0) this.say('Potion wore off', 0xb8b0c8);
    }
    if (this.luckyT > 0) {
      this.luckyT -= dt;
      if (Math.random() < dt * 6) this.fx.burst(this.player.x + (Math.random() - 0.5) * 12, this.player.y - 10, 0x8fd14f, 1, { speed: 6, up: 20, grav: -10, z: 8, life: 0.5 });
      if (this.luckyT <= 0) this.say('Luck ran out', 0xb8b0c8);
    }
    if (this.rageT > 0) {
      this.rageT -= dt;
      if (Math.random() < dt * 20) this.fx.burst(this.player.x + (Math.random() - 0.5) * 10, this.player.y, 0xff5a3a, 1, { speed: 8, up: 40, grav: -30, z: 4, life: 0.5 });
      this.player.sprite.setTint(Math.floor(this.rageT * 8) % 2 ? 0xffa0a0 : 0xffffff);
      if (this.rageT <= 0) this.player.sprite.clearTint();
    }
    this.updateTurrets(dt);
    this.player.update(dt, this.player.dead ? new Phaser.Math.Vector2() : move, fire && !near && !this.player.dead);

    if (this.shield > 0) {
      this.shield -= dt;
      this.shieldSpr?.setPosition(Math.round(this.player.x), Math.round(this.player.y - 9)).setAlpha(this.shield < 0.8 && Math.floor(this.shield * 10) % 2 ? 0.3 : 0.85);
      if (this.shield <= 0) { this.shieldSpr?.destroy(); this.shieldSpr = undefined; }
    }

    this.world.updateFlow(this.player.x, this.player.y);
    for (const e of this.enemies) e.update(dt);
    for (const e of this.enemies) {
      if (!e.hittable() || !e.def.contact || e.def.flying) continue;
      const r = e.def.radius * e.scale + 4;
      if ((e.x - this.player.x) ** 2 + (e.y - this.player.y) ** 2 < r * r && this.player.hittable()) {
        const a = Math.atan2(this.player.y - e.y, this.player.x - e.x);
        // bosses hit a little softer early on; anything that lands a body hit bounces off and backs away
        const dmg = e instanceof Boss ? Math.min(e.def.contact, 1 + Math.floor(Run.s.biomesCleared / 3)) : e.def.contact;
        this.hurtPlayer(dmg, a);
        e.recoil(a + Math.PI, e instanceof Boss ? 0.9 : 0.6);
      }
    }
    this.bullets.update(dt);
    this.pickups.update(dt);
    this.props.update(dt);
    this.enemies = this.enemies.filter((e) => e.alive);

    // the next wave rolls in when one straggler is left (keeps the pressure on); the room clears at zero
    const moreWaves = this.waveIdx < this.waves.length;
    if (!this.roomCleared && this.roomType === 'combat' && this.enemies.length <= (moreWaves && this.waveIdx > 0 ? 1 : 0)) {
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
      if (it.used) continue;
      if (it.kind === 'weapon') it.spr.setY(Math.round(it.y - 7 + Math.sin(it.age * 3) * 1.5));
      if (it.kind === 'shop') it.spr.setY(Math.round(it.y - 8 + Math.sin(it.age * 3 + it.x) * 1.5));
      const d = Math.hypot(it.x - this.player.x, it.y - this.player.y);
      if (d < nd) { nd = d; nb = it; }
    }
    this.interactables = this.interactables.filter((it) => !(it.used && (it.kind === 'weapon' || it.kind === 'shop' || it.kind === 'suit')));
    if (nb !== this.nearest) {
      this.nearest = nb;
      this.labelTxt?.destroy(); this.labelTxt = undefined;
      this.labelBg?.destroy(); this.labelBg = undefined;
      let label = '', color = 0xffffff;
      if (nb?.kind === 'weapon') { const w = weaponById.get(nb.weapon!)!; label = `${w.name}\n${this.statLine(w)}`; color = RARITY_COLORS[w.rarity]; }
      if (nb?.kind === 'shop') {
        const it = nb.item!;
        if (it.kind === 'weapon') { const w = weaponById.get(it.id!)!; label = `${w.name}\n${this.statLine(w)}`; color = RARITY_COLORS[w.rarity]; }
        else if (it.kind === 'powerup') { const pu = powerupById.get(it.id!)!; label = `${pu.name}: ${pu.desc}`; color = 0xffe14d; }
        else if (it.kind === 'suit') { label = this.suitLabel(it.level!); color = it.level === 2 ? 0xffd23f : 0xff9a3a; }
        else if (it.kind === 'potion') { const pd = potionById.get(it.id as PotionId)!; label = `${pd.name}\n${pd.desc}`; color = pd.color; }
        else label = it.kind === 'heal' ? 'Medkit +2 HP' : it.kind === 'armor' ? 'Helmet +2 armor' : 'Energy cell';
      }
      if (nb?.kind === 'secret') { label = Run.s.keys > 0 ? 'Secret door: use a golden key' : 'Locked secret door\nNeeds a golden key'; color = 0xffd23f; }
      if (nb?.kind === 'vault') { label = Run.s.keys > 0 ? 'Vault: open with a golden key' : 'Locked vault\nNeeds a golden key'; color = 0xffd23f; }
      if (nb?.kind === 'suit') { label = this.suitLabel(nb.level!); color = nb.level === 2 ? 0xffd23f : 0xff9a3a; }
      if (nb?.kind === 'upgrade') {
        const w = this.player.weapon, lvl = this.upgradeLevel(w.id);
        label = lvl >= 3 ? `${w.name} is maxed` : `Upgrade ${w.name} to +${lvl + 1}: ${this.upgradeCost(w)} coins`; color = 0x4fc3ff;
      }
      if (label) {
        this.labelTxt = this.add.bitmapText(0, 0, 'pixel', label).setOrigin(0.5, 1).setCenterAlign().setTint(color).setDepth(100003).setMaxWidth(Math.min(220, this.scale.width - 140));
        // box from the text's real drawn size (local bounds drift on centre-aligned multi-line text)
        const tw = Math.ceil(this.labelTxt.width), th = Math.ceil(this.labelTxt.height);
        const bx = -Math.ceil(tw / 2) - 5, by = -th - 3, bw = tw + 10, bh = th + 5;
        this.labelBg = this.add.graphics().setDepth(100002);
        this.labelBg.fillStyle(0x0d0a14, 0.85).fillRoundedRect(bx, by, bw, bh, 3).lineStyle(1, color, 0.55).strokeRoundedRect(bx + 0.5, by + 0.5, bw - 1, bh - 1, 3);
        this.labelAnchor = { x: nb!.x, y: nb!.y - 22 };
      }
    }
    if (this.labelTxt && this.labelBg) {
      // keep the label fully on screen
      // keep the label fully on screen, clear of the notch and the HUD bars
      const cam = this.cameras.main, hw = this.labelTxt.width / 2 + 4, S = safeMargins(this, 0);
      const lx = Phaser.Math.Clamp(this.labelAnchor.x, cam.scrollX + S.l + hw, cam.scrollX + this.scale.width - S.r - hw);
      const ly = Math.max(cam.scrollY + S.t + this.labelTxt.height + 46, this.labelAnchor.y);
      this.labelTxt.setPosition(Math.round(lx), Math.round(ly));
      this.labelBg.setPosition(Math.round(lx), Math.round(ly));
    }

    this.drawHpBars();
    this.updateCamera(dt);
  }

  private drawHpBars() {
    const g = this.hpGfx.clear();
    for (const e of this.enemies) {
      if (!e.showHp() || e instanceof Boss) continue;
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
    let tx = p.x + Math.cos(p.aim) * look - vw / 2, ty = p.y - 10 + Math.sin(p.aim) * look * 0.6 - vh / 2;
    if (this.boss?.alive) { tx += (this.boss.x - p.x) * 0.25; ty += (this.boss.y - p.y) * 0.25; }
    const k = 1 - Math.exp(-dt * 8);
    this.camX += (tx - this.camX) * k;
    this.camY += (ty - this.camY) * k;
    const maxX = this.world.pw - vw, maxY = this.world.ph - vh;
    const cx = maxX < 0 ? maxX / 2 : Phaser.Math.Clamp(this.camX, 0, maxX);
    const cy = maxY < 0 ? maxY / 2 : Phaser.Math.Clamp(this.camY, 0, maxY);
    cam.setScroll(Math.round(cx + this.fx.shakeX), Math.round(cy + this.fx.shakeY));
  }
}
