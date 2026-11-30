/**
 * Potions (carried in one slot, drunk from the HUD) and fruits (eaten on pickup).
 * Art: Tiny House pack, objects/potions + objects/fruits. Each has a static frame, a white
 * hit-flash frame and a shine animation; `base` is the animation key in the tiny_house atlas.
 */
export type PotionId = 'health' | 'energy' | 'vigor' | 'fire' | 'ice' | 'shock' | 'venom' | 'lucky' | 'gamble';
export type FruitId = 'health' | 'energy' | 'chill' | 'heat' | 'stun' | 'venom';

export interface PotionDef { id: PotionId; name: string; desc: string; base: string; price: number; color: number }
export interface FruitDef { id: FruitId; name: string; base: string; color: number; weight: number }

export const POTIONS: PotionDef[] = [
  { id: 'health', name: 'Health Potion', desc: 'Heal 3 HP', base: 'objects/potions/health_pontions', price: 30, color: 0xff6b6b },
  { id: 'energy', name: 'Energy Potion', desc: 'Refill all energy', base: 'objects/potions/energy_pontions', price: 22, color: 0x4fc3ff },
  { id: 'vigor', name: 'Vigor Potion', desc: 'Heal 2, +half energy', base: 'objects/potions/healthandenergy_potions', price: 34, color: 0xd8a8ff },
  { id: 'fire', name: 'Fire Potion', desc: 'Shots burn for 25s', base: 'objects/potions/fire_pontions', price: 32, color: 0xff7a2f },
  { id: 'ice', name: 'Frost Potion', desc: 'Shots chill for 25s', base: 'objects/potions/ice_pontions', price: 32, color: 0xa0e8ff },
  { id: 'shock', name: 'Shock Potion', desc: 'Shots chain for 25s', base: 'objects/potions/eletric_pontions', price: 36, color: 0xffe14d },
  { id: 'venom', name: 'Venom Potion', desc: 'Shots poison for 25s', base: 'objects/potions/poison_pontions', price: 30, color: 0x9be22d },
  { id: 'lucky', name: 'Lucky Potion', desc: '+25% crit, 2x coins, 30s', base: 'objects/potions/lucky_pontions', price: 40, color: 0x8fd14f },
  { id: 'gamble', name: 'Gamble Potion', desc: 'Something random...', base: 'objects/potions/gamble_pontions', price: 15, color: 0xc86bff },
];
export const potionById = new Map(POTIONS.map((p) => [p.id, p]));

export const FRUITS: FruitDef[] = [
  { id: 'health', name: 'Apple', base: 'objects/fruits/health_fruit', color: 0xff6b6b, weight: 4 },
  { id: 'energy', name: 'Energy berry', base: 'objects/fruits/energy_fruit', color: 0x4fc3ff, weight: 4 },
  { id: 'chill', name: 'Chill fruit', base: 'objects/fruits/cill_fruit', color: 0xa0e8ff, weight: 2 },
  { id: 'heat', name: 'Heat fruit', base: 'objects/fruits/heat_fruit', color: 0xff7a2f, weight: 2 },
  { id: 'stun', name: 'Jolt fruit', base: 'objects/fruits/paralys_fruit', color: 0xffe14d, weight: 1.5 },
  { id: 'venom', name: 'Venom fruit', base: 'objects/fruits/poison_fruit', color: 0x9be22d, weight: 1.5 },
];
export const fruitById = new Map(FRUITS.map((f) => [f.id, f]));

export function rollFruit(r = Math.random()): FruitId {
  const total = FRUITS.reduce((a, f) => a + f.weight, 0);
  let x = r * total;
  for (const f of FRUITS) if ((x -= f.weight) < 0) return f.id;
  return 'health';
}

export function rollPotion(r = Math.random()): PotionId {
  return POTIONS[Math.floor(r * POTIONS.length) % POTIONS.length].id;
}
