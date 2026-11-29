import type { SfxName } from '../core/sfx';

export type Element = 'normal' | 'fire' | 'frost' | 'poison' | 'elettric' | 'water';
export type BulletKind = 'pistol' | 'smg' | 'rifle' | 'shotgun' | 'sniper' | 'heavy' | 'laser' | 'arrow' | 'big_arrow' | 'grenade' | 'rocket' | 'slash';
export type Category = 'pistol' | 'smg' | 'rifle' | 'shotgun' | 'sniper' | 'heavy' | 'launcher' | 'melee' | 'crossbow' | 'bow';

export interface WeaponDef {
  id: string;
  name: string;
  cat: Category;
  pack: string;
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

const ARCHE: Record<Category, Arche> = {
  pistol: { dmg: 3, rate: 4, energy: 0, speed: 260, spread: 5, pellets: 1, pierce: 0, bounce: 0, life: 0.9, auto: false, bullet: 'pistol', knock: 40, shake: 0.6, recoil: 2, crit: 0.05, sfx: 'pistol' },
  smg: { dmg: 2, rate: 10, energy: 1, speed: 280, spread: 11, pellets: 1, pierce: 0, bounce: 0, life: 0.75, auto: true, bullet: 'smg', knock: 20, shake: 0.4, recoil: 1, crit: 0.04, sfx: 'smg' },
  rifle: { dmg: 4, rate: 6.5, energy: 1, speed: 330, spread: 4, pellets: 1, pierce: 0, bounce: 0, life: 1, auto: true, bullet: 'rifle', knock: 35, shake: 0.6, recoil: 2, crit: 0.08, sfx: 'rifle' },
  shotgun: { dmg: 3, rate: 1.6, energy: 2, speed: 250, spread: 30, pellets: 5, pierce: 0, bounce: 0, life: 0.45, auto: false, bullet: 'shotgun', knock: 70, shake: 2.2, recoil: 4, crit: 0.05, sfx: 'shotgun' },
  sniper: { dmg: 16, rate: 1.1, energy: 3, speed: 520, spread: 0, pellets: 1, pierce: 2, bounce: 0, life: 1.2, auto: false, bullet: 'sniper', knock: 110, shake: 2.6, recoil: 5, crit: 0.25, sfx: 'sniper' },
  heavy: { dmg: 5, rate: 12, energy: 1, speed: 300, spread: 14, pellets: 1, pierce: 0, bounce: 0, life: 0.8, auto: true, bullet: 'heavy', knock: 45, shake: 1.2, recoil: 2, crit: 0.04, sfx: 'heavy' },
  launcher: { dmg: 14, rate: 0.9, energy: 4, speed: 180, spread: 2, pellets: 1, pierce: 0, bounce: 0, life: 1.2, auto: false, bullet: 'rocket', knock: 140, shake: 3, recoil: 6, crit: 0.05, sfx: 'launcher', explode: 30 },
  melee: { dmg: 9, rate: 2.6, energy: 0, speed: 0, spread: 0, pellets: 1, pierce: 99, bounce: 0, life: 0.15, auto: true, bullet: 'slash', knock: 120, shake: 1.2, recoil: 0, crit: 0.12, sfx: 'melee', reach: 26 },
  crossbow: { dmg: 10, rate: 1.7, energy: 1, speed: 380, spread: 1, pellets: 1, pierce: 1, bounce: 0, life: 1, auto: false, bullet: 'arrow', knock: 80, shake: 1, recoil: 3, crit: 0.18, sfx: 'bow' },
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
  const m = 1 + r * 0.22;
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
// The starter pistol is always common, free and reliable.
export const STARTER = 'wood.pistol.1';
export const weaponById = new Map(WEAPONS.map((w) => [w.id, w]));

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
