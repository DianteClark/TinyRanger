import Phaser from 'phaser';
import { Sfx } from '../core/sfx';
import { Music } from '../core/music';
import { Save } from '../core/save';
import { Run, loadSavedRun } from '../game/run';
import { button } from '../ui/ui';
import { lockLandscape, safeMargins } from '../core/device';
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
    const CX = Math.floor(W / 2);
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
      const s = this.add.sprite(CX - 75 + i * 30, Math.round(H * 0.62), 'wood', `players/${c}/idle_1`).setOrigin(0.5, 1);
      s.play({ key: `wood:players/${c}/idle`, startFrame: i % 4 });
      this.tweens.add({ targets: s, y: s.y - 3, duration: 400 + i * 40, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 90 });
    });

    const title = this.add.bitmapText(CX, Math.round(H * 0.27), 'pixel', 'TINY RANGER').setOrigin(0.5).setScale(4).setTint(0xffe14d);
    this.add.bitmapText(CX, Math.round(H * 0.27) + 30, 'pixel', 'a roguelite adventure').setOrigin(0.5).setTint(0xe8e8f0);
    this.tweens.add({ targets: title, y: title.y - 3, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const tap = this.add.bitmapText(CX, Math.round(H * 0.8), 'pixel', 'Tap to start').setOrigin(0.5).setScale(2);
    this.tweens.add({ targets: tap, alpha: 0.25, duration: 600, yoyo: true, repeat: -1 });
    // edge text respects notch / rounded corners / home indicator
    const S = safeMargins(this);
    if (Save.profile.crystals) {
      const ct = this.add.bitmapText(W - S.r, S.t, 'pixel', String(Save.profile.crystals)).setOrigin(1, 0).setTint(0xd8a8ff);
      this.add.image(W - S.r - 6 - ct.width, S.t + 4, 'wood', 'objects/energy_crystals/medium_energy_crystal/medium_energy_crystal_1');
    }
    this.add.bitmapText(S.l, H - S.b - 7, 'pixel', 'Art by Alb_Pixel').setTint(0x8a8498);
    this.add.bitmapText(W - S.r, H - S.b - 7, 'pixel', 'v1.0').setOrigin(1, 0).setTint(0x8a8498);
    this.cameras.main.fadeIn(300, 20, 15, 30);

    let leaving = false;
    const go = (fn: () => void) => {
      if (leaving) return; // double taps would start the next scene twice
      leaving = true;
      this.cameras.main.fadeOut(300, 20, 15, 30);
      this.cameras.main.once('camerafadeoutcomplete', fn);
    };
    const showMenu = () => {
      tap.destroy();
      const saved = loadSavedRun();
      const y = Math.round(H * 0.8);
      if (saved) {
        this.add.existing(button(this, CX - 64, y, 116, 22, 'Continue run', () => go(() => { Run.s = saved; this.scene.start(saved.atMap ? 'overworld' : 'game', { fresh: false }); }), { color: 0x2f5a3a }));
        this.add.existing(button(this, CX + 64, y, 116, 22, 'Tiny House', () => go(() => this.scene.start('hub'))));
      } else this.add.existing(button(this, CX, y, 140, 22, 'Play', () => go(() => this.scene.start('hub')), { color: 0x2f5a3a }));
    };
    this.input.once('pointerdown', () => {
      Sfx.unlock();
      void lockLandscape();
      Sfx.play('levelUp');
      Music.play('title', 1);
      showMenu();
    });
    this.input.keyboard?.once('keydown', () => this.input.emit('pointerdown', { x: 0, y: 0 }));
  }
}
