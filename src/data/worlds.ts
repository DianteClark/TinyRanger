/** Biome metadata and run routes. */
export const BIOME_NAMES: Record<string, string> = {
  wood: 'Whispering Wood', forest: 'Foggy Forest', cave: 'Crystal Cave', desert: 'Scorched Desert', mountain: 'Rocky Mountain',
  peak: 'Windy Peak', vulcano: 'Volcano', frosty_forest: 'Frosty Forest', ice_crystal_peak: 'Ice Crystal Peak', jungle: 'Jungle Temple',
  underwater: 'Sunken Sea', pirates_cave: "Pirates' Cove", lost_world: 'Lost World', castle: 'Haunted Castle', void_realm: 'Void Realm',
  city: 'Ruined City', christmas: 'Winter Village', halloween: 'Hallow Hills',
};

export interface World { name: string; biomes: string[] }

/** Expedition: one biome per world, chosen on the overworld. */
export const WORLDS: World[] = [
  { name: 'The Woodlands', biomes: ['wood', 'forest'] },
  { name: 'The Deep', biomes: ['cave', 'desert'] },
  { name: 'The Highlands', biomes: ['mountain', 'peak', 'vulcano'] },
  { name: 'The Frozen North', biomes: ['frosty_forest', 'ice_crystal_peak'] },
  { name: 'The Wild Shores', biomes: ['jungle', 'underwater', 'pirates_cave', 'lost_world'] },
  { name: 'The Dark Lands', biomes: ['castle', 'void_realm', 'city'] },
];

/** Grand Tour: every biome, in this order. */
export const GRAND: string[] = ['wood', 'forest', 'cave', 'desert', 'mountain', 'peak', 'vulcano', 'frosty_forest', 'ice_crystal_peak', 'jungle', 'lost_world', 'underwater', 'pirates_cave', 'city', 'castle', 'void_realm'];

/** Seasonal biomes join the choices during their month (or always with ?events). */
export function seasonal(world: number, date = new Date()): string[] {
  const m = date.getMonth();
  const all = typeof location !== 'undefined' && new URLSearchParams(location.search).has('events');
  const out: string[] = [];
  if ((m === 11 || all) && world === 3) out.push('christmas');
  if ((m === 9 || all) && world === 5) out.push('halloween');
  return out;
}

/** Choices offered for a world in an Expedition (2-3 options, seeded so a saved run is stable). */
export function worldChoices(world: number, seed: number): string[] {
  const w = WORLDS[world];
  const list = [...w.biomes];
  let s = (seed * 9301 + world * 49297) >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  const extra = seasonal(world);
  const picks = list.slice(0, Math.min(list.length, 3 - extra.length));
  return [...picks, ...extra]; // never more than 3, so the map stays readable
}
