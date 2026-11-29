/** Permanent upgrades bought with crystals in the Lab. */
export interface LabUpgrade {
  id: string;
  name: string;
  desc: string;
  icon: [string, string]; // pack, frame
  costs: number[]; // cost per level
}

export const LAB: LabUpgrade[] = [
  { id: 'vitality', name: 'Vitality', desc: '+1 max HP', icon: ['wood', 'power_ups/max_health_points'], costs: [20, 40, 70] },
  { id: 'plating', name: 'Plating', desc: '+1 max armor', icon: ['wood', 'power_ups/max_armor'], costs: [20, 40, 70] },
  { id: 'capacitor', name: 'Capacitor', desc: '+30 max energy', icon: ['wood', 'power_ups/get_more_energy'], costs: [15, 30, 50] },
  { id: 'wallet', name: 'Nest Egg', desc: '+15 starting coins', icon: ['wood', 'power_ups/gat_more_money'], costs: [15, 25, 40] },
  { id: 'lucky', name: 'Lucky Star', desc: '+4% crit', icon: ['wood', 'power_ups/increase_acuraci_and_critical'], costs: [30, 60] },
  { id: 'insight', name: 'Insight', desc: '4 power-up cards', icon: ['wood', 'power_ups/extra_weapons'], costs: [90] },
  { id: 'armory', name: 'Armory', desc: 'Start with a better gun', icon: ['wood', 'power_ups/laser_weapons_more_demange'], costs: [60] },
  { id: 'medic', name: 'First Aid', desc: '+1 HP each biome', icon: ['wood', 'power_ups/medikit_get_more_hp'], costs: [45] },
];

export const labById = new Map(LAB.map((l) => [l.id, l]));
