/** The six rangers. Color keys match the art folders (players/<color>/...). */
export interface RangerClass {
  id: string; // color key
  name: string;
  title: string;
  passive: string;
  skill: string;
  skillDesc: string;
  cooldown: number;
  cost: number; // crystals to unlock (0 = starter)
  start: string[]; // starting weapon ids
  hp: number;
  armor: number;
  energy: number;
  tint: number;
}

export const CLASSES: RangerClass[] = [
  {
    id: 'red', name: 'Brawler', title: 'Red Ranger', passive: '+2 max HP, melee +25% damage',
    skill: 'Rage', skillDesc: 'For 6s: fire 60% faster, +30% damage, burning shots', cooldown: 18, cost: 0,
    start: ['wood.melee.2', 'wood.pistol.1'], hp: 8, armor: 3, energy: 160, tint: 0xff5a4d,
  },
  {
    id: 'blu', name: 'Guardian', title: 'Blue Ranger', passive: '+2 max armor, armor regenerates faster',
    skill: 'Barrier', skillDesc: 'Bubble shield that blocks everything for 4s', cooldown: 16, cost: 0,
    start: ['wood.pistol.1'], hp: 6, armor: 6, energy: 180, tint: 0x4fb3ff,
  },
  {
    id: 'green', name: 'Ranger', title: 'Green Ranger', passive: '15% poison shots, heal 1 after each room',
    skill: 'Bloom', skillDesc: 'Heal 1 HP and release a toxic cloud', cooldown: 20, cost: 30,
    start: ['wood.bow.1', 'wood.pistol.1'], hp: 6, armor: 4, energy: 180, tint: 0x8fd14f,
  },
  {
    id: 'yellow', name: 'Gunslinger', title: 'Yellow Ranger', passive: '+12% crit chance',
    skill: 'Fan the Hammer', skillDesc: 'Unload 18 shots into nearby enemies', cooldown: 12, cost: 50,
    start: ['wood.smg.1', 'wood.pistol.1'], hp: 6, armor: 4, energy: 200, tint: 0xffd23f,
  },
  {
    id: 'purple', name: 'Phantom', title: 'Purple Ranger', passive: '+12% move speed',
    skill: 'Blink', skillDesc: 'Dash through danger, invulnerable while blinking', cooldown: 4, cost: 80,
    start: ['wood.pistol.1'], hp: 5, armor: 4, energy: 180, tint: 0xc86bff,
  },
  {
    id: 'grey', name: 'Engineer', title: 'Grey Ranger', passive: 'Upgrades cost 40% less, +40 energy',
    skill: 'Turret', skillDesc: 'Deploy an auto-turret for 8s', cooldown: 22, cost: 120,
    start: ['wood.rifle.2', 'wood.pistol.1'], hp: 6, armor: 4, energy: 220, tint: 0xb8c0cc,
  },
];

export const classById = new Map(CLASSES.map((c) => [c.id, c]));
