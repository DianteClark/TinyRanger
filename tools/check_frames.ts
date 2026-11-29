/** Asserts every frame / anim key referenced by game data exists in the built atlases. */
import { readFileSync } from 'node:fs';
import { WEAPONS, bulletFrame } from '../src/data/weapons';
import { ENEMIES } from '../src/data/enemies';
import { BOSSES } from '../src/data/bosses';

const frames = new Map<string, Set<string>>();
const anims = new Map<string, Set<string>>();
const load = (p: string) => {
  if (frames.has(p)) return;
  const j = JSON.parse(readFileSync(`public/assets/atlases/${p}.json`, 'utf8'));
  frames.set(p, new Set(j.textures.flatMap((t: { frames: { filename: string }[] }) => t.frames.map((f) => f.filename))));
  anims.set(p, new Set(Object.keys(JSON.parse(readFileSync(`public/assets/atlases/${p}.anims.json`, 'utf8')))));
};
let bad = 0;
const need = (pack: string, f: string, what: string) => {
  load(pack);
  if (!frames.get(pack)!.has(f)) { bad++; console.log(`missing frame ${pack}:${f} (${what})`); }
};
const needAnim = (pack: string, a: string, what: string) => {
  load(pack);
  if (!anims.get(pack)!.has(a)) { bad++; console.log(`missing anim ${pack}:${a} (${what})`); }
};
for (const w of WEAPONS) {
  need(w.pack, w.frame, w.id);
  const b = bulletFrame(w.bullet, w.element);
  need(w.bulletPack ?? w.pack, b.strip ? `${b.frame}#2` : b.frame, `${w.id} bullet`);
}
for (const e of ENEMIES) {
  needAnim(e.pack, e.idle, e.id); needAnim(e.pack, e.move, e.id);
  if (e.attack) needAnim(e.pack, e.attack, e.id);
  if (e.buried) needAnim(e.pack, e.buried, e.id);
  need(e.pack, e.dead, e.id);
  if (e.weapon) need(e.pack, e.weapon, e.id);
  if (e.shot) need(e.shot.pack ?? e.pack, e.shot.strip ? `${e.shot.frame}#2` : e.shot.frame, `${e.id} shot`);
}
for (const b of Object.values(BOSSES)) {
  needAnim(b.pack, b.idle, b.id); needAnim(b.pack, b.move, b.id); need(b.pack, b.dead, b.id);
  need(b.bullet.pack ?? b.pack, b.bullet.strip ? `${b.bullet.frame}#2` : b.bullet.frame, `${b.id} bullet`);
  for (const m of b.minions) if (!ENEMIES.find((e) => e.id === m)) { bad++; console.log('missing minion', m); }
}
const extra: [string, string][] = (process.argv[2] ?? '').split(',').filter(Boolean).map((s) => s.split(':') as [string, string]);
for (const [p, f] of extra) need(p, f, 'extra');
console.log(`${WEAPONS.length} weapons, ${ENEMIES.length} enemies, ${Object.keys(BOSSES).length} bosses checked — ${bad} missing`);
process.exit(bad ? 1 : 0);
