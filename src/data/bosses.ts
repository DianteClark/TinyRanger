import type { EnemyDef } from './enemies';

export type BossMove = 'charge' | 'ring' | 'spiral' | 'summon' | 'stomp' | 'spray' | 'rain' | 'burst';

export interface BossDef extends EnemyDef {
  title: string;
  moves: BossMove[];
  phase2: BossMove[]; // added below 50% HP
  minions: string[]; // enemy ids for summon
  bullet: { frame: string; strip: boolean; speed: number; pack?: string };
}

const E = 'enemies';

import gen from './enemies.gen.json';

const WOOD_BOSS: Record<string, BossDef> = {
  wood: {
    id: 'boss.wood', name: 'King Tusker', title: 'Lord of the Thicket', pack: 'wood',
    idle: `${E}/enemy_7/enemy_7_idle`, move: `${E}/enemy_7/enemy_7_walk`, dead: `${E}/enemy_7/enemy_7_dead`,
    hp: 600, speed: 30, radius: 18, height: 40, contact: 2, ai: 'charger', scale: 2,
    charge: { speed: 230, windup: 0.6, dur: 0.8, cooldown: 0 },
    coins: [40, 60], weight: 0, cost: 0, minDepth: 0,
    moves: ['charge', 'ring', 'summon', 'spray'],
    phase2: ['stomp', 'spiral'],
    minions: ['wood.boar', 'wood.shroom'],
    bullet: { frame: `${E}/enemy_6/bullet`, strip: true, speed: 85 },
  },
};

export const BOSSES: Record<string, BossDef> = { ...WOOD_BOSS, ...((gen as unknown as { bosses: Record<string, BossDef> }).bosses) };
