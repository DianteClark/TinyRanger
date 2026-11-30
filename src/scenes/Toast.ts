import Phaser from 'phaser';
import { pendingToasts } from '../data/trophies';
import { Sfx } from '../core/sfx';
import { safeMargins } from '../core/device';
import { KENNEY, Slice9 } from '../ui/slice9';

/**
 * Always-on overlay: slides trophy cards in from the top, one at a time, over any scene.
 * Awards are queued (pendingToasts) and drained here every frame. The card moves on our own clock with
 * each frame's step capped, so a long scene load (one huge frame) can't skip a card.
 */
export class ToastScene extends Phaser.Scene {
  private card?: Phaser.GameObjects.Container;
  private t = 0; // seconds since this card appeared
  private y0 = -24;
  private y1 = 52;

  constructor() {
    super('toast');
  }

  create() {
    this.card = undefined;
  }

  private show() {
    const t = pendingToasts.shift();
    if (!t) return;
    const W = this.scale.width, S = safeMargins(this, 4);
    const title = this.add.bitmapText(0, -6, 'pixel', `Trophy: ${t.name}`).setOrigin(0.5).setTint(0xffe14d);
    const desc = this.add.bitmapText(0, 6, 'pixel', `${t.desc}   +${t.reward}`).setOrigin(0.5).setTint(0xe8e8f0);
    const gem = this.add.image(Math.round(desc.width / 2 + 6), 6, 'wood', 'objects/energy_crystals/medium_energy_crystal/medium_energy_crystal_1');
    const w = Math.round(Math.max(title.width, desc.width + 12) + 28);
    const fill = this.add.graphics().fillStyle(0x241c30, 0.96).fillRect(-w / 2 + 4, -14, w - 8, 30);
    const frame = new Slice9(this, 0, 1, KENNEY.frameSlate, w + 4, 34).setTint(0xffe8a0); // gold-tinted Kenney frame
    this.card = this.add.container(Math.floor(W / 2), this.y0, [fill, frame, title, desc, gem]).setDepth(10);
    this.y1 = S.t + 19; // top edge: clear of popup titles; slides over the HUD briefly
    this.t = 0;
    Sfx.play('levelUp', { vol: 0.7, rate: 1.2 });
  }

  update(_time: number, deltaMs: number) {
    if (!this.card) {
      // hold new cards while a popup is open in the house or on the map: they'd sit on its title
      const busy = ['hub', 'overworld', 'hud'].some((k) => {
        const sc = this.game.scene.getScene(k) as unknown as { modalOpen?: boolean; overlay?: Phaser.GameObjects.Container } | null;
        return !!sc && this.game.scene.isActive(k) && (!!sc.modalOpen || !!sc.overlay?.active);
      });
      if (!busy) this.show();
      return;
    }
    // stay above the HUD (which is brought to the top when a room starts)
    if (this.game.scene.getIndex('toast') !== this.game.scene.scenes.length - 1) this.scene.bringToTop();
    this.t += Math.min(deltaMs, 50) / 1000;
    const IN = 0.26, HOLD = 2.4, OUT = 0.22, t = this.t;
    const k = t < IN ? Phaser.Math.Easing.Back.Out(t / IN) : t < IN + HOLD ? 1 : 1 - Phaser.Math.Easing.Sine.In(Math.min(1, (t - IN - HOLD) / OUT));
    this.card.y = Math.round(this.y0 + (this.y1 - this.y0) * k);
    if (t >= IN + HOLD + OUT) { this.card.destroy(); this.card = undefined; }
  }
}
