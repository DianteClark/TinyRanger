/** List weapon sprites from every non-Wood pack -> src/data/weapons.gen.json (built into WeaponDefs at runtime). */
import { readFileSync, writeFileSync } from 'node:fs';

const CAT: Record<string, string> = {
  pistols: 'pistol', pistol: 'pistol', smg: 'smg', rifle: 'rifle', shotgun: 'shotgun', sniper: 'sniper', snipers: 'sniper', heavy: 'heavy',
  melee: 'melee', crossbow: 'crossbow', crossbows: 'crossbow', bows: 'bow', bow: 'bow', hapoon: 'harpoon', harpoon: 'harpoon',
  throwable: 'launcher', throw: 'launcher', ramen_soup: 'launcher', slingshot: 'bow', waterbottle: 'smg', launcher: 'launcher',
};
const manifest = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as { packs: { key: string }[] };
const out: { pack: string; cat: string; folder: string; frame: string; w: number; h: number }[] = [];
for (const { key } of manifest.packs) {
  if (key === 'wood') continue;
  const atlas = JSON.parse(readFileSync(`public/assets/atlases/${key}.json`, 'utf8'));
  const frames = atlas.textures.flatMap((t: { frames: { filename: string; sourceSize: { w: number; h: number }; frame: { w: number; h: number } }[] }) => t.frames);
  for (const f of frames) {
    const parts = f.filename.split('/');
    if (parts[0] !== 'weapons' || parts.length < 3) continue;
    const folder = parts[1];
    const cat = CAT[folder];
    if (!cat || /bullet|granate|arrow|#/.test(f.filename)) continue;
    if (f.frame.w > 52 || f.frame.h > 24 || f.frame.w < 6) continue; // strips / effects
    out.push({ pack: key, cat, folder, frame: f.filename, w: f.frame.w, h: f.frame.h });
  }
}
out.sort((a, b) => (a.pack + a.frame).localeCompare(b.pack + b.frame, undefined, { numeric: true }));
writeFileSync('src/data/weapons.gen.json', JSON.stringify(out));
console.log(out.length, 'extra weapons');
