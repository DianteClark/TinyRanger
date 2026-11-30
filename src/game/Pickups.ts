import Phaser from 'phaser';
import type { GameScene } from '../scenes/Game';
import { Run } from './run';
import { shine } from './shine';
import { fruitById, potionById, type FruitId, type PotionId } from '../data/potions';

export type PickupKind = 'coin1' | 'coin5' | 'coin20' | 'energy' | 'energyBig' | 'heal' | 'armor' | 'crystal' | 'key' | 'potion' | 'fruit';

const ANIMS: Record<Exclude<PickupKind, 'potion' | 'fruit'>, string> = {
  coin1: 'objects/money/bronze_money/small_money/small_money',
  coin5: 'objects/money/silver_money/small_money/small_money',
  coin20: 'objects/money/gold_money/big_money/big_money',
  energy: 'objects/energy_crystals/small_energy_crystal/small_energy_crystal',
  energyBig: 'objects/energy_crystals/big_energy_crystal/big_energy_crystal',
  crystal: 'objects/energy_crystals/medium_energy_crystal/medium_energy_crystal',
  heal: 'objects/medikits/medikit/medikit',
  armor: 'objects/helmets/small_helmets/small_helmets',
  key: 'objects/gold_key/gold_key',
};

interface Pickup {
  kind: PickupKind;
  spr: Phaser.GameObjects.Sprite;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number;
  magnet: boolean;
  sub?: string; // potion / fruit id
}

export class Pickups {
  list: Pickup[] = [];
  magnetAll = false;

  constructor(private game: GameScene) {}

  drop(kind: PickupKind, x: number, y: number, sub?: string) {
    let spr: Phaser.GameObjects.Sprite;
    if (kind === 'potion' || kind === 'fruit') {
      const base = kind === 'potion' ? potionById.get(sub as PotionId)!.base : fruitById.get(sub as FruitId)!.base;
      const sh = shine(this.game, 'tiny_house', base, 900 + Math.random() * 900);
      spr = this.game.add.sprite(x, y, 'tiny_house', sh.plain).setOrigin(0.5, 1);
      if (sh.key) spr.play(sh.key);
    } else {
      spr = this.game.add.sprite(x, y, 'wood').setOrigin(0.5, 1);
      spr.play({ key: `wood:${ANIMS[kind]}`, startFrame: Math.floor(Math.random() * 4) });
    }
    const a = Math.random() * Math.PI * 2, v = 20 + Math.random() * 40;
    this.list.push({ kind, spr, x, y, z: 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, vz: 70 + Math.random() * 50, age: 0, magnet: false, sub });
  }

  /** Split a coin amount into big/medium/small pickups. */
  coins(n: number, x: number, y: number) {
    while (n >= 20) { this.drop('coin20', x, y); n -= 20; }
    while (n >= 5) { this.drop('coin5', x, y); n -= 5; }
    while (n-- > 0) this.drop('coin1', x, y);
  }

  update(dt: number) {
    const g = this.game, p = g.player, s = Run.s;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i];
      o.age += dt;
      // bounce physics while popping out
      if (o.z > 0 || o.vz > 0) {
        o.vz -= 300 * dt; o.z += o.vz * dt;
        if (o.z <= 0) { o.z = 0; o.vz = Math.abs(o.vz) > 30 ? -o.vz * 0.4 : 0; o.vx *= 0.5; o.vy *= 0.5; }
      }
      const dx = p.x - o.x, dy = p.y - 4 - o.y, dist = Math.hypot(dx, dy);
      const isConsumable = o.kind === 'heal' || o.kind === 'armor' || o.kind === 'potion' || o.kind === 'fruit';
      const range = isConsumable ? 0 : 34 + g.bonus('magnet');
      if (!p.dead && o.age > 0.35 && (dist < range || (this.magnetAll && !isConsumable))) o.magnet = true;
      if (o.magnet) {
        const sp = 140 + o.age * 60;
        o.vx = (dx / (dist || 1)) * sp; o.vy = (dy / (dist || 1)) * sp;
      }
      const prevX = o.x, prevY = o.y;
      o.x += o.vx * dt; o.y += o.vy * dt;
      if (!o.magnet && g.world.blocked(o.x, o.y)) { o.x = prevX; o.y = prevY; o.vx = -o.vx * 0.5; o.vy = -o.vy * 0.5; }
      if (!o.magnet) { o.vx *= Math.exp(-dt * 3); o.vy *= Math.exp(-dt * 3); }
      const bob = o.z === 0 && !o.magnet ? Math.round(Math.sin(o.age * 5) * 1) : 0;
      o.spr.setPosition(Math.round(o.x), Math.round(o.y - o.z + bob)).setDepth(o.y - 1);

      // collect
      if (!p.dead && o.age > 0.3 && dist < (isConsumable ? 10 : 7)) {
        if (o.kind === 'heal' && s.hp >= s.maxHp) continue;
        if (o.kind === 'armor' && s.armor >= s.maxArmor) continue;
        this.collect(o);
        o.spr.destroy();
        this.list.splice(i, 1);
      }
    }
  }

  private collect(o: Pickup) {
    const g = this.game, s = Run.s;
    switch (o.kind) {
      case 'coin1': case 'coin5': case 'coin20': {
        const v = o.kind === 'coin1' ? 1 : o.kind === 'coin5' ? 5 : 20;
        const gain = Math.round(v * g.coinMul());
        s.coins += gain;
        g.sfx('coin', { vol: 0.5, throttleMs: 50 });
        g.fx.burst(o.x, o.y, 0xffe14d, 2, { speed: 20, life: 0.25 });
        break;
      }
      case 'energy': case 'energyBig': {
        const v = (o.kind === 'energy' ? 6 : 25) * g.energyMul();
        s.energy = Math.min(s.maxEnergy, s.energy + Math.round(v));
        g.sfx('energy', { vol: 0.4, throttleMs: 40 });
        g.fx.burst(o.x, o.y, 0x4fc3ff, 2, { speed: 20, life: 0.25 });
        break;
      }
      case 'crystal':
        s.crystals += 1;
        g.sfx('energy', { vol: 0.5, rate: 1.4 });
        g.fx.burst(o.x, o.y, 0xc86bff, 4, { speed: 30, life: 0.35 });
        break;
      case 'heal': {
        const v = 2 + g.bonus('heal');
        s.hp = Math.min(s.maxHp, s.hp + v);
        g.sfx('heal');
        g.fx.number(o.x, o.y - 10, `+${v}`, 0xff6b6b);
        g.fx.burst(o.x, o.y, 0xff6b6b, 8, { speed: 40, up: 60, life: 0.5 });
        break;
      }
      case 'key':
        s.keys = (s.keys ?? 0) + 1;
        g.sfx('pickup', { rate: 0.8 });
        g.say('Golden key!', 0xffd23f);
        g.fx.burst(o.x, o.y, 0xffd23f, 10, { speed: 50, up: 60, life: 0.5 });
        break;
      case 'potion': g.takePotion(o.sub as PotionId, o.x, o.y); break;
      case 'fruit': g.eatFruit(o.sub as FruitId, o.x, o.y); break;
      case 'armor':
        s.armor = Math.min(s.maxArmor, s.armor + 2);
        g.sfx('armorHit', { rate: 1.2 });
        g.fx.number(o.x, o.y - 10, '+2', 0xd0d8e8);
        break;
    }
  }

  clear() {
    for (const o of this.list) o.spr.destroy();
    this.list = [];
  }
}
