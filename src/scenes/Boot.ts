import Phaser from 'phaser';
import { TERRAIN } from '../map/tilesets';

/** Packs loaded at boot. Biome packs will be streamed per world later. */
export const BOOT_PACKS = ['wood', 'new_tileset', 'peak'];

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload() {
    const { width, height } = this.scale;
    const bar = this.add.rectangle(width / 2 - 60, height / 2, 0, 4, 0x8fd14f).setOrigin(0, 0.5);
    this.add.rectangle(width / 2, height / 2, 122, 6).setStrokeStyle(1, 0xffffff);
    this.load.on('progress', (p: number) => (bar.width = 120 * p));

    for (const p of BOOT_PACKS) {
      this.load.multiatlas(p, `assets/atlases/${p}.json`, 'assets/atlases/');
      this.load.json(`${p}:anims`, `assets/atlases/${p}.anims.json`);
    }
    for (const [key, spec] of Object.entries(TERRAIN)) this.load.image(`tiles:${key}`, `assets/tilesets/${spec.file}`);
    this.load.bitmapFont('pixel', 'assets/fonts/pixel.png', 'assets/fonts/pixel.xml');
    this.load.bitmapFont('num', 'assets/fonts/num.png', 'assets/fonts/num.xml');
  }

  create() {
    for (const p of BOOT_PACKS) registerAnims(this, p);
    // generated helper textures
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1).fillRect(0, 0, 1, 1);
    g.generateTexture('px', 1, 1);
    g.clear().fillStyle(0x000000, 1).fillEllipse(6, 2.5, 12, 5);
    g.generateTexture('shadow', 12, 5);
    g.destroy();
    this.scene.start('title');
  }
}

export function registerAnims(scene: Phaser.Scene, p: string) {
  const anims = scene.cache.json.get(`${p}:anims`) as Record<string, string[]>;
  for (const [name, frames] of Object.entries(anims)) {
    const key = `${p}:${name}`;
    if (scene.anims.exists(key)) continue;
    const leaf = name.split('/').pop()!;
    const fast = /walk|run|explosion|attack|bite/.test(leaf);
    scene.anims.create({
      key,
      frames: frames.map((frame) => ({ key: p, frame })),
      frameRate: fast ? 12 : 8,
      repeat: /explosion|dead|_chest|melee_attack/.test(leaf) ? 0 : -1,
    });
  }
}
