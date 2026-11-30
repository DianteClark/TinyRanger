import Phaser from 'phaser';
import type { GameScene } from '../scenes/Game';
import { Rng } from '../map/rng';
import { T } from '../map/grid';
import { TILE } from './World';
import { shine } from './shine';
import { award } from '../data/trophies';
import { Run } from './run';

export type PropKind = 'barrel' | 'crate' | 'explosive' | 'frost' | 'poison' | 'metal' | 'spikes' | 'rock' | 'firetrap' | 'goldOre' | 'crystalOre';

const DEFS: Record<PropKind, { pack: string; frame: string; hp: number; solid: boolean; ore?: boolean }> = {
  barrel: { pack: 'wood', frame: 'tileset/wood_barrel', hp: 5, solid: true },
  crate: { pack: 'wood', frame: 'tileset/wooden_crate', hp: 6, solid: true },
  explosive: { pack: 'wood', frame: 'tileset/explosive_barrel', hp: 3, solid: true },
  frost: { pack: 'wood', frame: 'tileset/frost_barrel', hp: 3, solid: true },
  poison: { pack: 'wood', frame: 'tileset/poison_barrel', hp: 3, solid: true },
  metal: { pack: 'wood', frame: 'tileset/metallic_crate', hp: 40, solid: true },
  spikes: { pack: 'wood', frame: 'tileset/metallic_spikes_barrel', hp: 14, solid: true },
  rock: { pack: 'wood', frame: 'tileset/rock_block', hp: 1e9, solid: true },
  firetrap: { pack: 'new_tileset', frame: 'tileset/fire_trap_1', hp: 1e9, solid: false },
  // ore: shoot it to break it for coins / crystals (Wood pack objects with a glint loop)
  goldOre: { pack: 'wood', frame: 'objects/gold_rock/gold_rock', hp: 16, solid: true, ore: true },
  crystalOre: { pack: 'wood', frame: 'objects/energy_crystal_rock/energy_crystal_rock', hp: 22, solid: true, ore: true },
};

export interface Prop {
  kind: PropKind;
  cx: number; cy: number;
  x: number; y: number; // feet
  spr: Phaser.GameObjects.Image;
  hp: number;
  flashT: number;
  dead: boolean;
  phase: number; // fire trap timer
  burning: boolean;
}

export interface Zone {
  kind: 'frost' | 'poison' | 'fire';
  x: number; y: number; r: number; t: number;
  img: Phaser.GameObjects.Image;
  tick: number;
  friendly: boolean;
}

export class Props {
  list: Prop[] = [];
  zones: Zone[] = [];
  private byCell = new Map<number, Prop>();

  constructor(private game: GameScene) {}

  at(px: number, py: number): Prop | undefined {
    const g = this.game.world.g;
    const p = this.byCell.get(Math.floor(py / TILE) * g.w + Math.floor(px / TILE));
    return p && !p.dead && DEFS[p.kind].solid ? p : undefined;
  }

  solidCell(cx: number, cy: number) {
    const p = this.byCell.get(cy * this.game.world.g.w + cx);
    return !!p && !p.dead && DEFS[p.kind].solid;
  }

  add(kind: PropKind, cx: number, cy: number) {
    const d = DEFS[kind];
    const x = cx * TILE + 8, y = cy * TILE + 15;
    let spr: Phaser.GameObjects.Image;
    if (d.ore) {
      const sh = shine(this.game, d.pack, d.frame, 1500 + Math.random() * 1500);
      const os = this.game.add.sprite(x, y, d.pack, sh.plain).setOrigin(0.5, 1).setDepth(y);
      if (sh.key) os.play({ key: sh.key, startFrame: 0, delay: Math.random() * 1500 });
      spr = os;
    } else spr = this.game.add.image(x, y, d.pack, `${d.frame}#0`).setOrigin(0.5, 1).setDepth(kind === 'firetrap' ? y - 40 : y);
    const p: Prop = { kind, cx, cy, x, y, spr, hp: d.hp, flashT: 0, dead: false, phase: Math.random() * 3, burning: false };
    this.list.push(p);
    this.byCell.set(cy * this.game.world.g.w + cx, p);
    return p;
  }

  /** Scatter props on open floor. Props never sit next to each other or in narrow spots, so paths stay open. */
  populate(rng: Rng, avoidX: number, avoidY: number, density: number, depth: number) {
    const g = this.game.world.g;
    const taken = new Set<number>();
    const open = (x: number, y: number) => {
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        if (g.get(x + i, y + j) !== T.FLOOR) return false;
        if (taken.has((y + j) * g.w + x + i)) return false;
      }
      return !g.isWall(x, y - 2); // keep the cliff-shadow row clear so props don't clip faces
    };
    const kinds: [PropKind, number][] = [['barrel', 5], ['crate', 5], ['explosive', 3], ['metal', 2], ['rock', 2], ['frost', depth >= 1 ? 2 : 0], ['poison', depth >= 2 ? 2 : 0], ['spikes', depth >= 3 ? 1 : 0], ['firetrap', depth >= 2 ? 2 : 0], ['goldOre', 1.3], ['crystalOre', depth >= 1 ? 0.8 : 0]];
    const total = kinds.reduce((a, k) => a + k[1], 0);
    const n = Math.round((g.w * g.h * density) / 100);
    for (let tries = 0, placed = 0; placed < n && tries < n * 30; tries++) {
      const x = rng.int(2, g.w - 3), y = rng.int(3, g.h - 3);
      if (!open(x, y)) continue;
      if (Math.hypot(x * TILE + 8 - avoidX, y * TILE + 8 - avoidY) < 56) continue;
      let r = rng.next() * total;
      const kind = (kinds.find((k) => (r -= k[1]) < 0) ?? kinds[0])[0];
      this.add(kind, x, y);
      placed++;
      // reserve a 3x3 so neighbors keep their distance
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) taken.add((y + j) * g.w + x + i);
      // small clusters of the same kind look intentional
      if (kind !== 'firetrap' && !DEFS[kind].ore && rng.chance(0.35)) {
        const nx = x + (rng.chance(0.5) ? 2 : -2), ny = y;
        if (open(nx, ny)) { this.add(rng.chance(0.5) ? kind : 'barrel', nx, ny); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) taken.add((ny + j) * g.w + nx + i); }
      }
    }
  }

  damage(p: Prop, dmg: number, fromPlayer: boolean) {
    if (p.dead || p.hp > 1e8) return;
    p.hp -= dmg;
    p.flashT = 0.06;
    this.game.sfx('wallHit', { vol: 0.6, rate: 0.8 });
    if (p.hp <= 0) this.destroy(p, fromPlayer);
  }

  private destroy(p: Prop, fromPlayer: boolean) {
    const g = this.game;
    p.dead = true;
    g.world.invalidateFlow();
    const debris = p.kind === 'goldOre' ? 0xffd23f : p.kind === 'crystalOre' ? 0x7ad8ff : p.kind === 'metal' || p.kind === 'spikes' ? 0x9aa4b8 : p.kind === 'frost' ? 0x7ad8ff : p.kind === 'poison' ? 0x9be22d : p.kind === 'explosive' ? 0xd83a3a : 0x8a5a3a;
    g.fx.burst(p.x, p.y, debris, 12, { speed: 80, up: 80, z: 10, life: 0.7, size: 2 });
    g.fx.dust(p.x, p.y, 6);
    p.spr.destroy();
    switch (p.kind) {
      case 'explosive': g.explode(p.x, p.y - 4, 38, 14, 'n'); break;
      case 'frost': this.zone('frost', p.x, p.y - 4, 34, 3.5); g.sfx('armorBreak', { rate: 1.4 }); break;
      case 'poison': this.zone('poison', p.x, p.y - 4, 34, 4.5); g.sfx('explosion', { vol: 0.4, rate: 1.8 }); break;
      case 'goldOre': case 'crystalOre':
        g.sfx('armorBreak', { rate: 0.9 }); g.sfx('coin', { rate: 0.8 });
        g.fx.shake(1.5);
        if (fromPlayer) award('ore');
        if (p.kind === 'goldOre') g.pickups.coins(8 + Math.floor(Math.random() * 6) + Math.min(12, Run.s.depth), p.x, p.y - 6);
        else { for (let i = 0; i < 2 + (Math.random() < 0.5 ? 1 : 0); i++) g.pickups.drop('crystal', p.x, p.y - 6); g.pickups.drop('energyBig', p.x, p.y - 6); }
        break;
      default:
        g.sfx('hit', { rate: 0.7 });
        if (fromPlayer && Math.random() < 0.45) g.pickups.coins(1 + Math.floor(Math.random() * 3), p.x, p.y - 6);
        if (fromPlayer && Math.random() < 0.3) g.pickups.drop('energy', p.x, p.y - 6);
    }
  }

  zone(kind: Zone['kind'], x: number, y: number, r: number, t: number, friendly = false) {
    const frame = kind === 'frost' ? 'effects/frost_zone' : kind === 'fire' ? 'effects/fire_zone' : 'effects/water_zone';
    const img = this.game.add.image(x, y, 'wood', frame).setDepth(y - 30).setScale((r * 2) / 48).setAlpha(0);
    if (kind === 'poison') img.setTint(0x9be22d);
    this.game.tweens.add({ targets: img, alpha: 0.85, duration: 150 });
    this.zones.push({ kind, x, y, r, t, img, tick: 0, friendly });
  }

  update(dt: number) {
    const g = this.game;
    for (const p of this.list) {
      if (p.dead) continue;
      p.flashT -= dt;
      const d = DEFS[p.kind];
      if (p.kind === 'firetrap') {
        // idle 2s -> warn 0.5s -> flames 1.2s
        p.phase = (p.phase + dt) % 3.7;
        const f = p.phase < 2 ? 0 : p.phase < 2.5 ? 1 : 2 + (Math.floor(p.phase * 12) % 4);
        p.spr.setFrame(`${d.frame}#${f}`);
        const wasBurning = p.burning;
        p.burning = f >= 2;
        if (p.burning && !wasBurning) g.sfx('launcher', { vol: 0.25, rate: 1.6 });
        p.spr.setDepth(p.burning ? p.y + 1 : p.y - 40);
        if (p.burning) {
          const pl = g.player;
          if (Math.abs(pl.x - p.x) < 8 && Math.abs(pl.y - p.y) < 8) g.hazardHurt(1, 'fire', Math.atan2(pl.y - p.y, pl.x - p.x));
          for (const e of g.enemies) if (e.hittable() && !e.def.flying && Math.abs(e.x - p.x) < 9 && Math.abs(e.y - p.y) < 9 && Math.random() < dt * 4) g.damageEnemy(e, 2, false, 'fire', 0, 0, 0xff7a2f);
        }
        continue;
      }
      if (d.ore) { if (p.flashT > 0) p.spr.setTintFill(0xffffff); else p.spr.clearTint(); continue; }
      p.spr.setFrame(`${d.frame}#${p.flashT > 0 ? 1 : 0}`);
      if (p.kind === 'spikes') {
        const pl = g.player;
        if (Math.abs(pl.x - p.x) < 12 && Math.abs(pl.y - p.y) < 10) g.hazardHurt(1, 'normal', Math.atan2(pl.y - p.y, pl.x - p.x));
      }
    }
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t -= dt;
      z.tick -= dt;
      if (z.t <= 0) {
        this.game.tweens.add({ targets: z.img, alpha: 0, duration: 300, onComplete: () => z.img.destroy() });
        this.zones.splice(i, 1);
        continue;
      }
      if (Math.random() < dt * 8) g.fx.burst(z.x + (Math.random() - 0.5) * z.r * 1.6, z.y + (Math.random() - 0.5) * z.r, z.kind === 'frost' ? 0xbff4ff : z.kind === 'fire' ? 0xffa33a : 0x9be22d, 1, { speed: 5, up: 25, grav: -10, life: 0.6, z: 2 });
      if (z.tick > 0) continue;
      z.tick = 0.5;
      for (const e of g.enemies) {
        if (!e.hittable() || Math.hypot(e.x - z.x, (e.y - z.y) * 1.4) > z.r) continue;
        if (z.kind === 'frost') { e.slow = 1; g.damageEnemy(e, 1, false, 'frost', 0, 0, 0xa0e8ff); }
        else if (z.kind === 'poison') { e.poison = Math.max(e.poison, 1); g.damageEnemy(e, 1, false, 'normal', 0, 0, 0x9be22d); }
        else g.damageEnemy(e, 2, false, 'fire', 0, 0, 0xff7a2f);
      }
      const pl = g.player;
      if (!z.friendly && Math.hypot(pl.x - z.x, (pl.y - z.y) * 1.4) < z.r) g.hazardHurt(1, z.kind, 0);
    }
  }

  clear() {
    for (const p of this.list) p.spr.destroy();
    for (const z of this.zones) z.img.destroy();
    this.list = []; this.zones = []; this.byCell.clear();
  }
}
