/**
 * Generate enemy + boss definitions for every biome pack from its atlas animations.
 * Wood keeps its hand-tuned roster (src/data/enemies.ts). Output: src/data/enemies.gen.json
 *   npx tsx tools/gen_enemies.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { EnemyDef, ShotDef } from '../src/data/enemies';
import type { BossDef, BossMove } from '../src/data/bosses';

const PACKS = ['forest', 'cave', 'desert', 'mountain', 'peak', 'vulcano', 'frosty_forest', 'ice_crystal_peak', 'jungle', 'underwater', 'pirates_cave', 'lost_world', 'castle', 'void_realm', 'city', 'christmas', 'halloween'];

const NAMES: Record<string, string[]> = {
  forest: ['Fox Bandit', 'Owl Seer', 'Moss Golem', 'Shade Wolf', 'Thorn Hunter', 'Bark Brute', 'Ninja', 'Elk Shaman', 'Hooded Archer', 'Bramble Beast', 'Leafling', 'Wolf Rider', 'Spirit Owl', 'Grove Guard', 'Night Moth', 'Fang', 'Pine Sprite', 'Old Stag'],
  cave: ['Rockbiter', 'Glow Grub', 'Cave Bat', 'Stone Crab', 'Miner', 'Slime', 'Crystal Mite', 'Gloom Spider', 'Burrower', 'Ore Golem', 'Echo Wisp'],
  desert: ['Sand Archer', 'Dune Gunner', 'Rifle Raider', 'Twin Pistol', 'Heavy Bandit', 'Cactus Shooter', 'Spitter', 'Spine Thrower', 'Sand Worm', 'Scarab Sniper'],
  mountain: ['Goat Charger', 'Rock Thrower', 'Mountain Troll', 'Yak', 'Boulder', 'Hawk', 'Cliff Gunner', 'Crag Beast', 'Golem'],
  peak: ['Windcaller', 'Peak Hawk', 'Ram', 'Storm Spirit', 'Snowball', 'Goat Sniper', 'Crag Lizard', 'Avalanche', 'Ice Bird', 'Gale'],
  vulcano: ['Magma Imp', 'Ember Crawler', 'Fire Priest', 'Lava Hound', 'Ash Bat', 'Cinder Golem', 'Pyro', 'Torch Bearer', 'Molten Slug', 'Fire Worm', 'Blaze', 'Meteor Caller', 'Ash Lord'],
  frosty_forest: ['Axe Viking', 'Frost Sniper', 'Rifle Guard', 'Ice Axe Thrower', 'Yeti Cub', 'Snow Bear', 'Ice Wolf', 'Frost Boar', 'Snow Hare', 'Frost Fang'],
  ice_crystal_peak: ['Crystal Miner', 'Drill Bot', 'Ice Tiger', 'Spike Hog', 'Frost Golem', 'Shard Bird', 'Glacier Bug', 'Snow Mole', 'Cryo Gunner', 'Frost Titan'],
  jungle: ['Blowdart', 'Witch Doctor', 'Monkey Gunner', 'Jungle Sniper', 'Leaf Bug', 'Tiki Cannon', 'Stone Head', 'Flame Totem', 'Panther', 'Boomer', 'Fly Trap', 'Temple Guardian', 'Big Cannon'],
  underwater: ['Jellyfish', 'Shark', 'Swordfish', 'Puffer', 'Diver', 'Angler', 'Harpooner', 'Crab', 'Eel', 'Sea Turtle', 'Sub Drone', 'Squid', 'Leviathan'],
  pirates_cave: ['Deckhand', 'Gunner', 'Musketeer', 'Cutlass', 'Parrot', 'Sea Dog', 'Bomb Pirate', 'Captain', 'Cave Croc', 'Shark Pup'],
  lost_world: ['Raptor', 'Dino Pup', 'Mantis', 'Bug Mage', 'Flytrap', 'Axolotl', 'Spike Dino', 'Fire Dino', 'Fern Beast', 'Rex', 'Bone Crawler', 'Ptero'],
  castle: ['Knight', 'Fencer', 'Royal Guard', 'Champion', 'Turret', 'Horned Brute', 'Castle Ghost', 'Wizard Orb', 'Specter', 'Armor', 'Tentacle Horror'],
  void_realm: ['Void Trooper', 'Shield Bearer', 'Bomber', 'Laser Unit', 'Heavy Trooper', 'Void Hound', 'Flame Hound', 'Tank', 'Void Gunner', 'Void Colossus'],
  city: ['Street Punk', 'Shotgun Thug', 'Rifle Cop', 'Grenadier', 'Mech Fist', 'Rat', 'Stray Dog', 'Junk Hound', 'War Drone'],
  christmas: ['Elf Gunner', 'Snowman', 'Reindeer', 'Gift Mimic', 'Nutcracker', 'Gingerbread', 'Krampus', 'Tree Mimic', 'Santa Bot'],
  halloween: ['Pumpkin Head', 'Witch', 'Frankenstein', 'Werewolf', 'Ghost', 'Bat', 'Zombie', 'Vampire', 'Scarecrow', 'Skeleton', 'Treant'],
};

const BOSS_NAMES: Record<string, [string, string]> = {
  forest: ['Elder Stag', 'Spirit of the Grove'], cave: ['Ore Tyrant', 'Heart of the Mine'], desert: ['Sand Pharaoh', 'King of Dunes'],
  mountain: ['Granite King', 'Old Mountain'], peak: ['Storm Ram', 'Windborne'], vulcano: ['Magma Lord', 'Molten Heart'],
  frosty_forest: ['Frost Jarl', 'Winter King'], ice_crystal_peak: ['Crystal Titan', 'Frozen Sovereign'], jungle: ['Temple Colossus', 'Jungle God'],
  underwater: ['Abyss Leviathan', 'Terror of the Deep'], pirates_cave: ['Captain Goldtooth', 'Scourge of the Seas'], lost_world: ['Tyrant Rex', 'King of Bones'],
  castle: ['The Dread Knight', 'Keeper of the Keep'], void_realm: ['Void Colossus', 'The End of All'], city: ['Mecha Mayor', 'Ruler of the Streets'],
  christmas: ['Krampus Prime', 'Bringer of Coal'], halloween: ['Pumpkin King', 'Lord of Hallows'],
};

const GUNS = /(^|_)(smg|rifle|pistol|pistol_x2|shotgun|heavy_shotgun|sniper|bow|blowpipe|staff|heavy|machinegun|laser_pistol|gun|weapon|bazooka|launcher_pistol|burst_smg|grande_launcher|lasergun|harpoon|musket|crossbow|minigun)$/;
const MELEE = /(^|_)(sword|spear|rapier|long_sword|hockey_bat|spike_bat|ice_axe|throwing_axe|axe|club|hammer|cutlass|knife|anchor)$/;
const SUFFIX = /_(idle|walk|run|attack|bite|shot|fly|move)$/;

function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

const out: { enemies: EnemyDef[]; bosses: Record<string, BossDef> } = { enemies: [], bosses: {} };

for (const pack of PACKS) {
  const anims = JSON.parse(readFileSync(`public/assets/atlases/${pack}.anims.json`, 'utf8')) as Record<string, string[]>;
  const atlas = JSON.parse(readFileSync(`public/assets/atlases/${pack}.json`, 'utf8'));
  const frames = new Map<string, { w: number; h: number; tw: number; th: number }>();
  for (const t of atlas.textures) for (const f of t.frames) frames.set(f.filename, { w: f.sourceSize.w, h: f.sourceSize.h, tw: f.frame.w, th: f.frame.h });

  // group by enemy folder
  const folders = new Map<string, { anims: string[]; frames: string[] }>();
  for (const a of Object.keys(anims)) {
    const m = a.match(/^enemies\/([^/]+)\/(.+)$/);
    if (!m) continue;
    if (!folders.has(m[1])) folders.set(m[1], { anims: [], frames: [] });
    folders.get(m[1])!.anims.push(m[2]);
  }
  for (const f of frames.keys()) {
    const m = f.match(/^enemies\/([^/]+)\/([^/]+)$/);
    if (!m || /_\d+$/.test(m[2])) continue;
    if (!folders.has(m[1])) folders.set(m[1], { anims: [], frames: [] });
    folders.get(m[1])!.frames.push(m[2]);
  }

  const packEnemies: EnemyDef[] = [];
  let ni = 0;
  for (const [folder, data] of [...folders.entries()].sort((a, b) => (parseInt(a[0].replace(/\D/g, '')) || 0) - (parseInt(b[0].replace(/\D/g, '')) || 0))) {
    const base = `enemies/${folder}`;
    const strips = data.anims.filter((a) => a.includes('#') && /bullet|arrow|spine|axe/.test(a)).sort((a, b) => Number(a.includes('big')) - Number(b.includes('big')));
    const gun = data.frames.find((f) => GUNS.test(f));
    const melee = data.frames.find((f) => MELEE.test(f));
    // creature variants by stem
    const stems = new Map<string, { idle?: string; move?: string; attack?: string; plain?: string }>();
    for (const a of data.anims) {
      if (a.includes('#') || !a.startsWith('enemy') || /dead|destroyed|death/.test(a)) continue;
      const m = a.match(SUFFIX);
      const stem = m ? a.slice(0, -m[0].length) : a;
      if (!stems.has(stem)) stems.set(stem, {});
      const st = stems.get(stem)!;
      if (!m) st.plain = a;
      else if (m[1] === 'idle') st.idle = a;
      else if (m[1] === 'walk' || m[1] === 'run' || m[1] === 'fly' || m[1] === 'move') st.move = a;
      else st.attack = a;
    }
    for (const [stem, st] of stems) {
      const idle = st.idle ?? st.plain ?? st.move;
      if (!idle) continue;
      const move = st.move ?? st.plain ?? idle;
      const first = anims[`${base}/${idle}`][0];
      const fr = frames.get(first)!;
      const deadName = data.frames.find((f) => f.startsWith(`${stem}_dead`)) ?? data.frames.find((f) => f.includes('dead') && !f.includes('destroyed'));
      const dead = deadName ? `${base}/${deadName}` : first;
      const big = fr.tw >= 40 || fr.th >= 40;
      const area = fr.tw * fr.th;
      const id = `${pack}.${stem}`;
      const h = hash(id);
      let ai: EnemyDef['ai'] = 'chaser';
      let shot: ShotDef | undefined;
      const charge = { speed: 180, windup: 0.6, dur: 0.65, cooldown: 2.4 };
      if (gun || strips.length) {
        ai = 'shooter';
        const strip = strips[0];
        const g = gun ?? '';
        let pattern: ShotDef['pattern'] = (['single', 'burst', 'spread', 'single', 'aimedRing'] as const)[h % 5];
        let count = 1, speed = 110, cooldown = 2, arc = 30, burstGap = 0.1;
        if (/shotgun/.test(g)) { pattern = 'spread'; count = 4; arc = 40; speed = 105; }
        else if (/smg|machinegun|heavy|minigun|burst/.test(g)) { pattern = 'burst'; count = 5; burstGap = 0.08; speed = 130; cooldown = 2.4; }
        else if (/sniper/.test(g)) { pattern = 'single'; speed = 230; cooldown = 2.6; }
        else if (/rifle|musket/.test(g)) { pattern = 'burst'; count = 3; speed = 150; }
        else if (/bow|crossbow|harpoon/.test(g)) { pattern = 'single'; speed = 160; }
        else if (/staff|laser/.test(g)) { pattern = 'aimedRing'; count = 6; speed = 90; cooldown = 2.6; }
        else if (/bazooka|launcher|cannon/.test(g)) { pattern = 'spread'; count = 3; arc = 20; speed = 90; cooldown = 2.8; }
        if (pattern === 'burst' && count === 1) count = 3;
        if (pattern === 'spread' && count === 1) count = 3;
        if (pattern === 'aimedRing' && count === 1) count = 6;
        if (big) { count += 1; cooldown *= 0.9; }
        shot = strip
          ? { frame: `${base}/${strip.replace(/#$/, '')}`, strip: true, speed, dmg: 1, pattern, count, arc, cooldown, telegraph: 0.42, burstGap, poison: /poison/.test(strip) }
          : { frame: 'enemies/enemy_11/bullet', strip: true, pack: 'wood', speed, dmg: 1, pattern, count, arc, cooldown, telegraph: 0.42, burstGap };
      } else if (st.attack || big) ai = (h % 3 === 0 && big) ? 'roller' : 'charger';
      const isShooter = ai === 'shooter';
      const hp = Math.round((6 + area / 110) * (isShooter ? 0.75 : 1) * (melee ? 1.2 : 1) * (big ? 1.6 : 1));
      const def: EnemyDef = {
        id, name: (() => { const L = NAMES[pack] ?? ['Creature']; const i = ni++; return i < L.length ? L[i] : `${L[i % L.length]} ${['II', 'III', 'IV'][Math.floor(i / L.length) - 1] ?? 'X'}`; })(), pack,
        idle: `${base}/${idle}`, move: `${base}/${move}`, attack: st.attack && ai !== 'charger' ? `${base}/${st.attack}` : (ai === 'roller' && st.attack ? `${base}/${st.attack}` : undefined),
        dead, hp, speed: isShooter ? 30 + (h % 10) : melee ? 64 : ai === 'chaser' ? 50 + (h % 14) : 36,
        radius: Math.max(5, Math.min(14, Math.round(fr.tw * 0.28))), height: Math.max(12, Math.round(fr.th * 0.62)),
        contact: isShooter ? 0 : big ? 2 : 1, ai, shot,
        weapon: gun ? `${base}/${gun}` : melee ? `${base}/${melee}` : undefined,
        charge: ai === 'charger' || ai === 'roller' ? { ...charge, speed: big ? 200 : 175, dur: ai === 'roller' ? 1.5 : 0.65 } : undefined,
        coins: [1 + Math.floor(hp / 12), 2 + Math.floor(hp / 7)], weight: big ? 1 : 3, cost: big ? 6 : isShooter && shot && shot.count > 2 ? 3 : 2,
        minDepth: big ? 2 : isShooter && shot && shot.count > 3 ? 1 : 0,
      };
      packEnemies.push(def);
    }
  }
  // boss: the biggest creature, doubled
  const byArea = [...packEnemies].sort((a, b) => {
    const fa = frames.get(anims[a.idle][0])!, fb = frames.get(anims[b.idle][0])!;
    return fb.tw * fb.th - fa.tw * fa.th;
  });
  const bossBase = byArea[0];
  const minions = packEnemies.filter((e) => e !== bossBase && e.cost <= 2).slice(0, 3).map((e) => e.id);
  const moves: BossMove[] = ['charge', 'ring', 'summon', 'spray', 'burst'];
  const phase2: BossMove[] = ['spiral', 'stomp', 'rain'];
  const hb = hash(pack);
  const fb = frames.get(anims[bossBase.idle][0])!;
  const scale = fb.th >= 44 ? 1.5 : 2;
  const bullet = bossBase.shot ? { frame: bossBase.shot.frame, strip: bossBase.shot.strip, speed: 85, pack: bossBase.shot.pack } : { frame: 'enemies/enemy_6/bullet', strip: true, speed: 85, pack: 'wood' };
  const [bn, bt] = BOSS_NAMES[pack] ?? ['Boss', ''];
  out.bosses[pack] = {
    ...bossBase, id: `boss.${pack}`, name: bn, title: bt, hp: 600, speed: 30, radius: Math.round(bossBase.radius * scale * 0.8), height: Math.round(bossBase.height * scale),
    contact: 2, ai: 'charger', scale, charge: { speed: 220, windup: 0.6, dur: 0.8, cooldown: 0 }, coins: [40, 60], weight: 0, cost: 0, minDepth: 0, shot: undefined, weapon: bossBase.weapon,
    moves: moves.filter((_, i) => (hb >> i) % 5 !== 0 || i < 2).slice(0, 4), phase2: [phase2[hb % 3], phase2[(hb >> 3) % 3] === phase2[hb % 3] ? phase2[(hb % 3 + 1) % 3] : phase2[(hb >> 3) % 3]],
    minions: minions.length ? minions : [packEnemies[0].id], bullet,
  } as BossDef;
  out.enemies.push(...packEnemies.filter((e) => e !== bossBase || packEnemies.length < 6));
  console.log(`${pack.padEnd(18)} ${packEnemies.length} enemies, boss = ${bn} (${bossBase.idle.split('/')[1]})`);
}
writeFileSync('src/data/enemies.gen.json', JSON.stringify(out));
console.log('total', out.enemies.length);
