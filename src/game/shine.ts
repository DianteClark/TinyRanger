import Phaser from 'phaser';

/**
 * Pack objects (potions, fruits, ore, secret doors) come as [plain, white flash, glint 1..n].
 * `shine` builds an idle loop from them: hold the plain frame, then glint every so often.
 * Returns the plain frame name (for static use) and the anim key.
 */
export function shine(scene: Phaser.Scene, pack: string, base: string, delay = 1400) {
  const src = scene.anims.get(`${pack}:${base}`);
  const names = src ? src.frames.map((f) => f.textureFrame as string) : [];
  const plain = names[0] ?? base;
  const flash = names[1] ?? plain;
  const key = `shine:${pack}:${base}`;
  if (!scene.anims.exists(key) && names.length > 2) {
    scene.anims.create({
      key, repeat: -1, repeatDelay: delay, frameRate: 12,
      frames: [...names.slice(2), names[0]].map((frame) => ({ key: pack, frame })),
    });
  }
  return { plain, flash, key: scene.anims.exists(key) ? key : null };
}
