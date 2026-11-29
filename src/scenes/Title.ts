import Phaser from 'phaser';
import { Sfx } from '../core/sfx';
import { Music } from '../core/music';
import { lockLandscape } from '../core/device';
import { generateRoom } from '../map/generate';
import { placeDecor, renderDecor, renderTerrain, type Ctx2D } from '../map/render';
import { TERRAIN } from '../map/tilesets';

const COLORS = ['blu', 'red', 'green', 'yellow', 'purple', 'grey'];

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('title');
  }

  create() {
    const W = this.scale.width, H = this.scale.height;
    // living backdrop: a generated Wood room slowly panning
    const g = generateRoom({ w: Math.ceil(W / 16) + 12, h: Math.ceil(H / 16) + 4, seed: 4242, islands: 6, bites: 8, pits: 2 });
    if (this.textures.exists('title-bg')) this.textures.remove('title-bg');
    const tex = this.textures.createCanvas('title-bg', g.w * 16, g.h * 16)!;
    const src = this.textures.get('tiles:wood').getSourceImage();
    renderTerrain(tex.getContext() as unknown as Ctx2D, src, g, TERRAIN.wood);
    renderDecor(tex.getContext() as unknown as Ctx2D, src, placeDecor(g, TERRAIN.wood, 4242));
    tex.refresh();
    const bg = this.add.image(0, -16, 'title-bg').setOrigin(0);
    this.tweens.add({ targets: bg, x: -(g.w * 16 - W), duration: 40000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.add.rectangle(0, 0, W, H, 0x140f1e, 0.45).setOrigin(0);

    // rangers marching
    COLORS.forEach((c, i) => {
      const s = this.add.sprite(W / 2 - 75 + i * 30, H * 0.62, 'wood', `players/${c}/idle_1`).setOrigin(0.5, 1);
      s.play({ key: `wood:players/${c}/idle`, startFrame: i % 4 });
      this.tweens.add({ targets: s, y: s.y - 3, duration: 400 + i * 40, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 90 });
    });

    const title = this.add.bitmapText(W / 2, H * 0.27, 'pixel', 'TINY RANGER').setOrigin(0.5).setScale(4).setTint(0xffe14d);
    this.add.bitmapText(W / 2, H * 0.27 + 26, 'pixel', 'a roguelite adventure').setOrigin(0.5).setTint(0xe8e8f0);
    this.tweens.add({ targets: title, y: title.y - 3, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const tap = this.add.bitmapText(W / 2, H * 0.8, 'pixel', 'Tap to start').setOrigin(0.5).setScale(2);
    this.tweens.add({ targets: tap, alpha: 0.25, duration: 600, yoyo: true, repeat: -1 });

    this.input.once('pointerdown', () => {
      Sfx.unlock();
      void lockLandscape();
      Sfx.play('levelUp');
      Music.play('wood', 1);
      this.cameras.main.fadeOut(300, 27, 20, 38);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('game', { fresh: true }));
    });
    this.input.keyboard?.once('keydown', () => this.input.emit('pointerdown'));
  }
}
