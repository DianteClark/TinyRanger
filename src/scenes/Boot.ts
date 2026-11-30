import Phaser from 'phaser';
import { TERRAIN } from '../map/tilesets';
import { applySettings } from './Hub';
import { DEBUG } from '../game/run';

/** Packs loaded at boot. Biome packs will be streamed per world later. */
import manifest from '../../public/assets/manifest.json';

/** Every pack is loaded at boot (~3MB of atlases; cached by the browser afterwards). */
export const BOOT_PACKS: string[] = (manifest as { packs: { key: string }[] }).packs.map((p) => p.key);

/** Loads just the logo so the real loading screen can show it. */
export class PrebootScene extends Phaser.Scene {
  constructor() {
    super('preboot');
  }
  preload() {
    this.load.image('ui:logo', 'assets/ui/logo.png');
  }
  create() {
    this.scene.start('boot');
  }
}

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload() {
    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor('#1b1426');
    const logo = this.add.image(width / 2, Math.round(height * 0.4), 'ui:logo').setScale(3);
    this.tweens.add({ targets: logo, y: logo.y - 3, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const bw = Math.min(160, width - 80), bx = Math.round(width / 2 - bw / 2), by = Math.round(height * 0.62);
    const g = this.add.graphics();
    const draw = (p: number) => {
      g.clear();
      g.fillStyle(0x140f1e, 1).fillRoundedRect(bx - 3, by - 3, bw + 6, 12, 4);
      g.lineStyle(2, 0xe8e8f0, 1).strokeRoundedRect(bx - 2, by - 2, bw + 4, 10, 3);
      g.fillStyle(0x8fd14f, 1).fillRect(bx, by, Math.round(bw * p), 6);
      g.fillStyle(0xc8f080, 1).fillRect(bx, by, Math.round(bw * p), 2);
    };
    draw(0);
    this.load.on('progress', draw);

    for (const p of BOOT_PACKS) {
      this.load.multiatlas(p, `assets/atlases/${p}.json`, 'assets/atlases/');
      this.load.json(`${p}:anims`, `assets/atlases/${p}.anims.json`);
    }
    for (const [key, spec] of Object.entries(TERRAIN)) this.load.image(`tiles:${key}`, `assets/tilesets/${spec.file}`);
    this.load.bitmapFont('pixel', 'assets/fonts/pixel.png', 'assets/fonts/pixel.xml');
    this.load.json('hub', 'assets/hub/hub.json');
    this.load.image('house', 'assets/hub/house_sheet.png');
    this.load.image('exit', 'assets/ui/exit_hole.png');
    for (let i = 1; i <= 5; i++) this.load.image(`hub:room${i}`, `assets/hub/room${i}.png`);
    this.load.bitmapFont('num', 'assets/fonts/num.png', 'assets/fonts/num.xml');
  }

  create() {
    for (const p of BOOT_PACKS) registerAnims(this, p);
    // furniture frames from the hub sheet
    const meta = this.cache.json.get('hub') as { rooms: { furniture: number[][] }[] };
    const house = this.textures.get('house');
    meta.rooms.forEach((r, i) => r.furniture.forEach((f, j) => house.add(`f${i}_${j}`, 0, f[0], f[1], f[2], f[3])));
    applySettings();
    // generated helper textures
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1).fillRect(0, 0, 1, 1);
    g.generateTexture('px', 1, 1);
    g.clear().fillStyle(0x000000, 1).fillEllipse(6, 2.5, 12, 5);
    g.generateTexture('shadow', 12, 5);
    g.destroy();
    this.scene.launch('toast'); // trophy cards over every scene
    if (DEBUG.play) this.scene.start('game', { fresh: true });
    else this.scene.start('title');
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
