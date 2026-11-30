import type { SfxName } from '../core/sfx';

export type Element = 'normal' | 'fire' | 'frost' | 'poison' | 'elettric' | 'water';
export type BulletKind = 'pistol' | 'smg' | 'rifle' | 'shotgun' | 'sniper' | 'heavy' | 'laser' | 'arrow' | 'big_arrow' | 'grenade' | 'rocket' | 'slash';
export type Category = 'pistol' | 'smg' | 'rifle' | 'shotgun' | 'sniper' | 'heavy' | 'launcher' | 'melee' | 'crossbow' | 'bow';

export interface WeaponDef {
  id: string;
  name: string;
  cat: Category;
  pack: string; // atlas of the weapon sprite
  bulletPack?: string; // atlas of projectile frames (defaults to pack)
  frame: string;
  rarity: number; // 0 common .. 4 legendary
  dmg: number;
  rate: number; // shots per second
  energy: number; // per shot
  speed: number; // px/s
  spread: number; // degrees (random cone)
  pellets: number;
  pierce: number;
  bounce: number;
  life: number; // seconds of bullet travel
  auto: boolean;
  bullet: BulletKind;
  element: Element;
  knock: number;
  shake: number;
  recoil: number; // px kickback of the gun sprite
  crit: number; // 0..1
  sfx: SfxName;
  explode?: number; // radius
  reach?: number; // melee reach px
}

export const RARITY_NAMES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
export const RARITY_COLORS = [0xe8e8e8, 0x8fd14f, 0x4fb3ff, 0xc86bff, 0xffa33a];

type Arche = Omit<WeaponDef, 'id' | 'name' | 'cat' | 'pack' | 'frame' | 'rarity' | 'element'>;

// Base damage per second by type (before rarity): pistol 13 (free), smg 20, rifle 22, shotgun 26 (all
// pellets, up close), sniper 18 (+pierce, 25% crit), heavy 27 (drains energy), launcher 15 (+splash),
// melee 26 (short reach), crossbow 18, bow 17. Types trade power for range, cost and risk.
const ARCHE: Record<Category, Arche> = {
  pistol: { dmg: 3.3, rate: 4, energy: 0, speed: 260, spread: 5, pellets: 1, pierce: 0, bounce: 0, life: 0.9, auto: false, bullet: 'pistol', knock: 40, shake: 0.6, recoil: 2, crit: 0.05, sfx: 'pistol' },
  smg: { dmg: 2, rate: 10, energy: 1, speed: 280, spread: 11, pellets: 1, pierce: 0, bounce: 0, life: 0.75, auto: true, bullet: 'smg', knock: 20, shake: 0.4, recoil: 1, crit: 0.04, sfx: 'smg' },
  rifle: { dmg: 3.4, rate: 6.5, energy: 1, speed: 330, spread: 4, pellets: 1, pierce: 0, bounce: 0, life: 1, auto: true, bullet: 'rifle', knock: 35, shake: 0.6, recoil: 2, crit: 0.08, sfx: 'rifle' },
  shotgun: { dmg: 3.25, rate: 1.6, energy: 2, speed: 250, spread: 30, pellets: 5, pierce: 0, bounce: 0, life: 0.45, auto: false, bullet: 'shotgun', knock: 70, shake: 2.2, recoil: 4, crit: 0.05, sfx: 'shotgun' },
  sniper: { dmg: 16.5, rate: 1.1, energy: 3, speed: 520, spread: 0, pellets: 1, pierce: 2, bounce: 0, life: 1.2, auto: false, bullet: 'sniper', knock: 110, shake: 2.6, recoil: 5, crit: 0.25, sfx: 'sniper' },
  heavy: { dmg: 2.5, rate: 11, energy: 1, speed: 300, spread: 14, pellets: 1, pierce: 0, bounce: 0, life: 0.8, auto: true, bullet: 'heavy', knock: 45, shake: 1.2, recoil: 2, crit: 0.04, sfx: 'heavy' },
  launcher: { dmg: 16.5, rate: 0.9, energy: 4, speed: 180, spread: 2, pellets: 1, pierce: 0, bounce: 0, life: 1.2, auto: false, bullet: 'rocket', knock: 140, shake: 3, recoil: 6, crit: 0.05, sfx: 'launcher', explode: 30 },
  melee: { dmg: 10, rate: 2.6, energy: 0, speed: 0, spread: 0, pellets: 1, pierce: 99, bounce: 0, life: 0.15, auto: true, bullet: 'slash', knock: 120, shake: 1.2, recoil: 0, crit: 0.12, sfx: 'melee', reach: 26 },
  crossbow: { dmg: 10.5, rate: 1.7, energy: 1, speed: 380, spread: 1, pellets: 1, pierce: 1, bounce: 0, life: 1, auto: false, bullet: 'arrow', knock: 80, shake: 1, recoil: 3, crit: 0.18, sfx: 'bow' },
  bow: { dmg: 7, rate: 2.4, energy: 0, speed: 340, spread: 2, pellets: 1, pierce: 1, bounce: 0, life: 1, auto: true, bullet: 'arrow', knock: 60, shake: 0.6, recoil: 1, crit: 0.15, sfx: 'bow' },
};

const NAMES: Record<Category, string[]> = {
  pistol: ['Pop Gun', 'Ranger Sidearm', 'Pocket Rocket', 'Twig Snapper', 'Acorn Blaster', 'Copper Kid', 'Moss Magnum', 'Glow Pistol', 'Frog Popper', 'Gold Gilded', 'Starter Spark', 'Ice Pick 9', 'Plasma Pal'],
  smg: ['Buzzsaw', 'Chatterbox', 'Hornet', 'Bee Swarm', 'Rattler', 'Woodpecker', 'Tin Typhoon'],
  rifle: ['Golden Boy', 'Scout Carbine', 'Thorn Rifle', 'Bark Biter', 'Ranger AR', 'Stormcaller', 'Bramble', 'Forest Fury', 'Night Owl', 'Hive Rifle', 'Sunburst', 'Prism AR'],
  shotgun: ['Boomstick', 'Leaf Blower', 'Thunder Pump', 'Splitter', 'Moose Knocker', 'Barn Burner', 'Hedge Trimmer', 'Double Trouble', 'Bear Hug', 'Stump Grinder', 'Twin Oaks', 'Avalanche'],
  sniper: ['Long Shot', 'Pine Needle', 'Eagle Eye', 'Hawk', 'Owl Sight', 'Comet', 'Heron', 'Dragonfly', 'Piercer', 'Big Iron'],
  heavy: ['Minigun', 'Gatling Bear', 'Lumberjack', 'Brrrt', 'Sawmill', 'Grinder', 'Bulldozer', 'Waterfall', 'Hailstorm', 'Leviathan'],
  launcher: ['Thumper', 'Twin Tubes', 'Party Cannon', 'Big Bertha', 'Doom Drum', 'Pumpkin Lobber'],
  melee: ['Hammer', 'Ranger Blade', 'Spear', 'Long Hammer', 'Hatchet', 'Pickaxe', 'Mace', 'Pitchfork', 'Machete', 'Katana', 'Lance', 'Staff', 'Paddle'],
  crossbow: ['Bolt Thrower', 'Silver Crossbow', 'Hunter Crossbow', 'Wasp', 'Ballista'],
  bow: ['Short Bow', 'Hunter Bow', 'Elder Bow', 'Leaf Bow'],
};

const FOLDERS: Record<Category, [string, string, number]> = {
  // folder, file prefix, count (Wood pack)
  pistol: ['pistols', 'pistol', 13],
  smg: ['smg', 'smg', 7],
  rifle: ['rifle', 'rifle', 12],
  shotgun: ['shotgun', 'shotgun', 12],
  sniper: ['sniper', 'sniper', 10],
  heavy: ['heavy', 'heavy', 10],
  launcher: ['launcher', 'launcher', 6],
  melee: ['melee', 'melee', 13],
  crossbow: ['crossbow', 'crossbow', 5],
  bow: ['bow', 'bow', 4],
};

const ELEMENTS: Element[] = ['fire', 'frost', 'poison', 'elettric', 'water'];
/** launcher sprites 2-5 are two-frame strips we don't slice; use the single-image ones */
const SKIP: Record<string, boolean> = { 'bow:2': true, 'bow:4': true, 'launcher:2': true, 'launcher:3': true, 'launcher:4': true, 'launcher:5': true };

function scale(a: Arche, r: number, cat: Category, i: number): Arche {
  const m = 1 + r * 0.3; // legendary = 2.2x common of the same type
  const w: Arche = { ...a, dmg: Math.round(a.dmg * m * 10) / 10, crit: a.crit + r * 0.02 };
  // a little personality per index so weapons in a category don't feel identical
  const v = ((i * 37) % 7) / 7; // 0..1 deterministic
  w.rate = Math.round(a.rate * (0.85 + v * 0.3) * 10) / 10;
  w.speed = Math.round(a.speed * (0.9 + v * 0.2));
  if (cat === 'shotgun') w.pellets = a.pellets + Math.floor(r * 0.8 + v * 2);
  if (cat === 'pistol' && r >= 3) w.auto = true;
  if (cat === 'smg' && r >= 3) w.pellets = 2;
  if (cat === 'sniper' && r >= 3) w.pierce = 4;
  if (cat === 'rifle' && i % 4 === 3) { w.bullet = 'laser'; w.sfx = 'laser'; w.speed = 420; w.bounce = 1; }
  if (cat === 'crossbow' && r >= 3) { w.bullet = 'big_arrow'; w.pellets = 3; w.spread = 18; }
  if (cat === 'launcher' && i % 2 === 0) { w.bullet = 'grenade'; w.speed = 160; w.bounce = 2; }
  if (r >= 2 && cat !== 'melee') w.energy = a.energy + 1;
  return w;
}

export const WEAPONS: WeaponDef[] = [];
for (const cat of Object.keys(FOLDERS) as Category[]) {
  const [folder, prefix, n] = FOLDERS[cat];
  for (let i = 1; i <= n; i++) {
    if (SKIP[`${cat}:${i}`]) continue;
    const rarity = Math.min(4, Math.floor(((i - 1) / n) * 5));
    const base = scale(ARCHE[cat], rarity, cat, i);
    const element: Element = rarity >= 2 && cat !== 'melee' && i % 3 !== 0 ? ELEMENTS[(i * 3 + cat.length) % ELEMENTS.length] : 'normal';
    WEAPONS.push({
      ...base,
      id: `wood.${cat}.${i}`,
      name: NAMES[cat][i - 1] ?? `${cat} ${i}`,
      cat,
      pack: 'wood',
      frame: cat === 'bow' ? `weapons/${folder}/${prefix}_${i}#0` : `weapons/${folder}/${prefix}_${i}`,
      rarity,
      element,
    });
  }
}
// ---- every other pack's weapons, generated from their sprites ----
import gen from './weapons.gen.json';

const ADJ: Record<string, string[]> = {
  forest: ['Fern', 'Moss', 'Grove', 'Thorn', 'Ranger'], cave: ['Miner', 'Geode', 'Quartz', 'Echo', 'Deep'], desert: ['Dune', 'Mirage', 'Cactus', 'Scorpion', 'Sun'],
  peak: ['Gale', 'Summit', 'Cloud', 'Eagle', 'Storm'], vulcano: ['Magma', 'Ember', 'Ash', 'Inferno', 'Cinder'], underwater: ['Coral', 'Tide', 'Abyssal', 'Pearl', 'Reef'],
  pirates_cave: ['Corsair', 'Buccaneer', 'Gold', 'Cutthroat', 'Davy'], void_realm: ['Void', 'Null', 'Eclipse', 'Rift', 'Umbral'], tiny_house: ['Homemade', 'Kitchen', 'Cozy', 'Garage', 'Toy'],
};
const NOUN: Record<string, string> = {
  pistol: 'Pistol', smg: 'SMG', rifle: 'Rifle', shotgun: 'Shotgun', sniper: 'Sniper', heavy: 'Cannon', launcher: 'Lobber', melee: 'Blade', crossbow: 'Crossbow', bow: 'Bow', harpoon: 'Harpoon',
};
const ELEM_BY_PACK: Record<string, Element> = { vulcano: 'fire', underwater: 'water', void_realm: 'elettric', cave: 'poison', peak: 'frost' };
type GenW = { pack: string; cat: string; folder: string; frame: string };
const counters: Record<string, number> = {};
for (const g of gen as GenW[]) {
  const harpoon = g.cat === 'harpoon';
  const cat = (harpoon ? 'crossbow' : g.cat) as Category;
  const k = `${g.pack}.${g.cat}`;
  const i = (counters[k] = (counters[k] ?? 0) + 1);
  const total = (gen as GenW[]).filter((x) => x.pack === g.pack && x.cat === g.cat).length;
  const rarity = Math.min(4, Math.floor(((i - 1) / Math.max(1, total)) * 5) + (total < 4 ? 1 : 0));
  const base = scale(ARCHE[cat], rarity, cat, i + 3);
  if (harpoon) { base.bullet = 'big_arrow'; base.dmg *= 1.3; base.pierce = 2; }
  if (g.folder === 'waterbottle') { base.energy = 0; }
  if (g.folder === 'throwable' || g.folder === 'throw' || g.folder === 'ramen_soup') { base.bullet = 'grenade'; base.speed = 150; base.bounce = 2; base.explode = 26; }
  if (cat === 'launcher' && base.bullet === 'rocket') base.explode = base.explode ?? 30;
  const elem: Element = g.folder === 'waterbottle' ? 'water' : g.folder === 'ramen_soup' ? 'fire'
    : rarity >= 2 && cat !== 'melee' && i % 2 === 0 ? (ELEM_BY_PACK[g.pack] ?? ELEMENTS[(i + g.pack.length) % ELEMENTS.length]) : 'normal';
  const adj = ADJ[g.pack] ?? ['Odd'];
  const name = `${adj[(i - 1) % adj.length]} ${g.folder === 'waterbottle' ? 'Squirter' : g.folder === 'ramen_soup' ? 'Hot Ramen' : g.folder === 'slingshot' ? 'Slingshot' : NOUN[g.cat] ?? 'Gun'}${i > adj.length ? ' ' + ['II', 'III', 'IV', 'V'][Math.floor((i - 1) / adj.length) - 1] : ''}`;
  WEAPONS.push({ ...base, id: `${g.pack}.${g.cat}.${i}`, name, cat, pack: g.pack, bulletPack: 'wood', frame: g.frame, rarity, element: elem });
}

// The starter pistol is always common, free and reliable -- and good enough to carry a run's opening.
export const STARTER = 'wood.pistol.1';
export const weaponById = new Map(WEAPONS.map((w) => [w.id, w]));
{ const st = weaponById.get(STARTER)!; st.dmg = 4; st.rate = 4; st.energy = 0; } // 16 dps (was 11)

/** Atlas frame for a bullet of this kind/element (strip index 2 = projectile). */
export function bulletFrame(kind: BulletKind, element: Element): { frame: string; strip: boolean } {
  const base = 'weapons/bullets_and_granates';
  switch (kind) {
    case 'arrow': return { frame: `${base}/arrow`, strip: false };
    case 'big_arrow': return { frame: `${base}/big_arrow`, strip: false };
    case 'grenade': return { frame: `${base}/granate`, strip: false };
    case 'rocket': return { frame: `${base}/rocket`, strip: false };
    case 'laser': return { frame: `${base}/${element === 'normal' ? 'normal' : element}_bullets/laser`, strip: false };
    case 'slash': return { frame: 'effects/melee_attack#0', strip: false };
    default: {
      const file = kind === 'pistol' || kind === 'smg' ? 'pistol_and_smg_bullet' : `${kind}_bullet`;
      return { frame: element === 'normal' ? `weapons/${file}` : `${base}/${element}_bullets/${file}`, strip: true };
    }
  }
}

export const ELEMENT_COLORS: Record<Element, number> = {
  normal: 0xffe14d, fire: 0xff7a2f, frost: 0x9ff3ff, poison: 0x9be22d, elettric: 0x4fc3ff, water: 0x3f8cff,
};
