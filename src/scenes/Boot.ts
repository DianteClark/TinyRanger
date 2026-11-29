import Phaser from 'phaser';
import { TERRAIN } from '../map/tilesets';

/** Packs loaded at boot. Biome packs will be streamed per world later. */
const PACKS = ['wood'];

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload() {
    const { width, height } = this.scale;
    const bar = this.add.rectangle(width / 2 - 60, height / 2, 0, 4, 0x8fd14f).setOrigin(0, 0.5);
    this.add.rectangle(width / 2, height / 2, 122, 6).setStrokeStyle(1, 0xffffff);
    this.load.on('progress', (p: number) => (bar.width = 120 * p));

    for (const p of PACKS) {
      this.load.multiatlas(p, `assets/atlases/${p}.json`, 'assets/atlases/');
      this.load.json(`${p}:anims`, `assets/atlases/${p}.anims.json`);
    }
    for (const [key, spec] of Object.entries(TERRAIN)) this.load.image(`tiles:${key}`, `assets/tilesets/${spec.file}`);
  }

  create() {
    for (const p of PACKS) {
      const anims = this.cache.json.get(`${p}:anims`) as Record<string, string[]>;
      for (const [name, frames] of Object.entries(anims)) {
        const walk = /walk|run/.test(name);
        this.anims.create({
          key: `${p}:${name}`,
          frames: frames.map((frame) => ({ key: p, frame })),
          frameRate: walk ? 12 : 8,
          repeat: -1,
        });
      }
    }
    this.scene.start('room', { biome: 'wood', seed: (Math.random() * 1e9) | 0 });
  }
}
