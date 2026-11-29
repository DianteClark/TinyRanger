import Phaser from 'phaser';
import { Controls } from '../game/controls';
import { Run } from '../game/run';
import { RARITY_COLORS } from '../data/weapons';
import { cssInsets, isTouch, lockLandscape } from '../core/device';
import { Sfx } from '../core/sfx';
import type { GameScene } from './Game';

const BAR_W = 62, BAR_H = 11;

export class HudScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private texts: Record<string, Phaser.GameObjects.BitmapText> = {};
  private icons: Record<string, Phaser.GameObjects.Image> = {};
  private fireBtn!: Phaser.GameObjects.Container;
  private fireIcon!: Phaser.GameObjects.Image;
  private fireLabel!: Phaser.GameObjects.BitmapText;
  private swapBtn!: Phaser.GameObjects.Container;
  private pauseBtn!: Phaser.GameObjects.Container;
  private stick = { id: -1, bx: 0, by: 0, x: 0, y: 0 };
  private fireId = -1;
  private stickG!: Phaser.GameObjects.Graphics;
  private vignette!: Phaser.GameObjects.Graphics;
  private bannerTxt!: Phaser.GameObjects.BitmapText;
  private safe = { l: 4, r: 4, t: 4, b: 4 };
  private overlay?: Phaser.GameObjects.Container;
  private touch = isTouch();
  private shown = { hp: -1, armor: -1, energy: -1 };
  private pulse = 0;

  constructor() {
    super('hud');
  }

  get game2() {
    return this.scene.get('game') as unknown as GameScene;
  }

  create() {
    this.g = this.add.graphics();
    this.stickG = this.add.graphics().setDepth(10);
    this.vignette = this.add.graphics().setDepth(50).setAlpha(0);
    for (const [k, f] of [['hp', 'hud/heath_point_icon'], ['armor', 'hud/helmet_armor_icon'], ['energy', 'hud/energy_icon'], ['coin', 'hud/money_icon'], ['floor', 'hud/floor_icon']] as const)
      this.icons[k] = this.add.image(0, 0, 'wood', f).setOrigin(0, 0.5);
    for (const k of ['hp', 'armor', 'energy', 'coin', 'floor', 'weapon'])
      this.texts[k] = this.add.bitmapText(0, 0, k === 'weapon' ? 'pixel' : 'num', '').setOrigin(k === 'coin' || k === 'floor' ? 0 : 0.5, 0.5);

    // fire / interact button
    const ring = this.add.graphics();
    ring.fillStyle(0x140f1e, 0.55).fillCircle(0, 0, 30).lineStyle(3, 0x140f1e, 0.8).strokeCircle(0, 0, 31);
    ring.lineStyle(2, 0xe8e8f0, 0.9).strokeCircle(0, 0, 29).lineStyle(1, 0xffffff, 0.25).strokeCircle(0, 0, 25);
    ring.fillStyle(0x8a7fa8, 0.35).fillCircle(0, -2, 19);
    this.fireIcon = this.add.image(0, 0, 'wood', 'weapons/pistols/pistol_1').setScale(2);
    this.fireLabel = this.add.bitmapText(0, 19, 'pixel', '').setOrigin(0.5, 0.5);
    this.fireBtn = this.add.container(0, 0, [ring, this.fireIcon, this.fireLabel]).setDepth(5);
    const sring = this.add.graphics();
    sring.fillStyle(0x140f1e, 0.55).fillCircle(0, 0, 17).lineStyle(2, 0xe8e8f0, 0.85).strokeCircle(0, 0, 17);
    const sic = this.add.image(0, 0, 'new_tileset', 'hud/weapon_change_icon_2').setScale(1.5);
    this.swapBtn = this.add.container(0, 0, [sring, sic]).setDepth(5);
    const pg = this.add.graphics();
    pg.fillStyle(0x140f1e, 0.7).fillRoundedRect(-9, -9, 18, 18, 4).lineStyle(1, 0xe8e8f0, 0.9).strokeRoundedRect(-9, -9, 18, 18, 4);
    pg.fillStyle(0xe8e8f0, 1).fillRect(-4, -5, 3, 10).fillRect(1, -5, 3, 10);
    this.pauseBtn = this.add.container(0, 0, [pg]).setDepth(5);

    this.bannerTxt = this.add.bitmapText(0, 0, 'pixel', '').setOrigin(0.5).setScale(2).setDepth(40).setAlpha(0);

    this.input.addPointer(2);
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);

    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
    this.hookGame();
    this.layout();
  }

  /** Re-attach to the game scene's events every time it (re)starts. */
  private hookGame() {
    const gs = this.game2;
    const attach = () => {
      gs.events.off('banner', this.banner, this);
      gs.events.off('hurt', this.hurt, this);
      gs.events.off('player-dead', this.showDeath, this);
      gs.events.on('banner', this.banner, this);
      gs.events.on('hurt', this.hurt, this);
      gs.events.on('player-dead', this.showDeath, this);
    };
    attach();
    gs.events.on('room-start', attach);
  }

  private layout() {
    const zoomPx = this.registry.get('gamePxPerCss') ?? 1;
    const ins = cssInsets();
    // landscape notches sit on the sides; keep a small margin everywhere
    this.safe = { l: Math.round(ins.l * zoomPx) + 6, r: Math.round(ins.r * zoomPx) + 6, t: Math.round(ins.t * zoomPx) + 5, b: Math.round(ins.b * zoomPx) + 5 };
    const W = this.scale.width, H = this.scale.height, S = this.safe;
    this.fireBtn.setPosition(W - S.r - 34, H - S.b - 36);
    this.swapBtn.setPosition(W - S.r - 82, H - S.b - 20);
    this.pauseBtn.setPosition(W - S.r - 10, S.t + 10);
    this.bannerTxt.setPosition(W / 2, Math.round(H * 0.26));
    this.fireBtn.setVisible(this.touch);
    this.swapBtn.setVisible(this.touch);
    this.overlay && this.overlay.setPosition(W / 2, H / 2);
  }

  private inCircle(p: Phaser.Input.Pointer, c: Phaser.GameObjects.Container, r: number) {
    return c.visible && (p.x - c.x) ** 2 + (p.y - c.y) ** 2 < r * r;
  }

  private onDown(p: Phaser.Input.Pointer) {
    Sfx.unlock();
    void lockLandscape();
    if (this.overlay) return;
    if (this.inCircle(p, this.pauseBtn, 16)) { this.showPause(); return; }
    if (this.inCircle(p, this.swapBtn, 24)) { Controls.swapPressed = true; this.press(this.swapBtn); return; }
    if (this.inCircle(p, this.fireBtn, 42) || (p.x > this.scale.width * 0.5 && this.touch && this.fireId === -1)) {
      this.fireId = p.id;
      if (this.game2.nearest) Controls.interactPressed = true;
      else Controls.fire = true;
      this.press(this.fireBtn);
      return;
    }
    if (p.x < this.scale.width * 0.5 && this.stick.id === -1) {
      this.stick = { id: p.id, bx: p.x, by: p.y, x: p.x, y: p.y };
      this.updateStick();
    }
  }

  private onMove(p: Phaser.Input.Pointer) {
    if (p.id === this.stick.id) { this.stick.x = p.x; this.stick.y = p.y; this.updateStick(); }
  }

  private onUp(p: Phaser.Input.Pointer) {
    if (p.id === this.stick.id) { this.stick.id = -1; Controls.move.reset(); this.stickG.clear(); }
    if (p.id === this.fireId) { this.fireId = -1; Controls.fire = false; }
  }

  private press(c: Phaser.GameObjects.Container) {
    c.setScale(0.9);
    this.tweens.add({ targets: c, scale: 1, duration: 120, ease: 'Back.easeOut' });
  }

  private updateStick() {
    const R = 24;
    let dx = this.stick.x - this.stick.bx, dy = this.stick.y - this.stick.by;
    const len = Math.hypot(dx, dy);
    // drag the base along if the thumb goes far past the rim (feels better than a hard stop)
    if (len > R * 1.6) { this.stick.bx += (dx / len) * (len - R * 1.6); this.stick.by += (dy / len) * (len - R * 1.6); dx = this.stick.x - this.stick.bx; dy = this.stick.y - this.stick.by; }
    const l2 = Math.hypot(dx, dy);
    const k = l2 > R ? R / l2 : 1;
    const nx = dx * k, ny = dy * k;
    const mag = Math.min(1, l2 / R);
    if (l2 < 3) Controls.move.reset();
    else Controls.move.set((dx / l2) * Math.max(0.35, mag), (dy / l2) * Math.max(0.35, mag));
    const g = this.stickG.clear();
    g.fillStyle(0x140f1e, 0.35).fillCircle(this.stick.bx, this.stick.by, R + 7);
    g.lineStyle(2, 0xe8e8f0, 0.5).strokeCircle(this.stick.bx, this.stick.by, R + 7);
    g.fillStyle(0xe8e8f0, 0.75).fillCircle(Math.round(this.stick.bx + nx), Math.round(this.stick.by + ny), 10);
    g.fillStyle(0xffffff, 0.9).fillCircle(Math.round(this.stick.bx + nx) - 2, Math.round(this.stick.by + ny) - 3, 3);
  }

  private banner(text: string, color: number) {
    const t = this.bannerTxt;
    this.tweens.killTweensOf(t);
    t.setText(text).setTint(color).setAlpha(0).setScale(3);
    this.tweens.add({ targets: t, alpha: 1, scale: 2, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, delay: 1100, duration: 300 });
  }

  private hurt() {
    this.vignette.setAlpha(1);
    this.tweens.killTweensOf(this.vignette);
    this.tweens.add({ targets: this.vignette, alpha: 0, duration: 450 });
  }

  private bar(x: number, y: number, frac: number, color: number, light: number, text: string, key: string, flash: boolean) {
    const g = this.g;
    g.fillStyle(0x140f1e, 1).fillRoundedRect(x - 1, y - 1, BAR_W + 2, BAR_H + 2, 3);
    g.fillStyle(0xe8e8f0, 1).fillRoundedRect(x, y, BAR_W, BAR_H, 2);
    g.fillStyle(0x2a2238, 1).fillRect(x + 1, y + 1, BAR_W - 2, BAR_H - 2);
    const fw = Math.round((BAR_W - 2) * Math.max(0, Math.min(1, frac)));
    if (fw > 0) {
      g.fillStyle(flash ? 0xffffff : color, 1).fillRect(x + 1, y + 1, fw, BAR_H - 2);
      g.fillStyle(light, 1).fillRect(x + 1, y + 1, fw, 2);
    }
    this.texts[key].setText(text).setPosition(Math.round(x + BAR_W / 2), Math.round(y + BAR_H / 2 + 1));
  }

  update(_t: number, dtMs: number) {
    const s = Run.s, S = this.safe, gs = this.game2;
    this.pulse += dtMs / 1000;
    const g = this.g.clear();
    // status panel
    const x0 = S.l, y0 = S.t;
    g.fillStyle(0x140f1e, 0.55).fillRoundedRect(x0 - 3, y0 - 3, BAR_W + 26, 3 * 14 + 4, 4);
    const rows: [string, number, number, number, number][] = [
      ['hp', s.hp, s.maxHp, 0xd83a3a, 0xff7a6b],
      ['armor', s.armor, s.maxArmor, 0x8a93a8, 0xc8d0e0],
      ['energy', Math.floor(s.energy), s.maxEnergy, 0x2aa0d8, 0x7ad8ff],
    ];
    rows.forEach(([k, v, m, c, l], i) => {
      const y = y0 + i * 14;
      this.icons[k].setPosition(x0, y + 6);
      const changed = this.shown[k as 'hp'] !== v;
      this.shown[k as 'hp'] = v;
      const lowHp = k === 'hp' && v <= 2 && Math.floor(this.pulse * 4) % 2 === 0;
      this.bar(x0 + 18, y + 1, v / m, c, l, `${v}/${m}`, k, changed || lowHp);
    });
    // coins + floor (top center)
    const cx = Math.round(this.scale.width / 2);
    g.fillStyle(0x140f1e, 0.55).fillRoundedRect(cx - 44, y0 - 3, 88, 16, 4);
    this.icons.coin.setPosition(cx - 40, y0 + 5);
    this.texts.coin.setText(String(s.coins).padStart(4, '0')).setPosition(cx - 30, y0 + 6);
    this.icons.floor.setPosition(cx + 10, y0 + 5);
    this.texts.floor.setText(String(s.depth + 1).padStart(2, '0')).setPosition(cx + 20, y0 + 6);

    // fire button shows the weapon, or what you can interact with
    const w = gs.player?.weapon;
    const near = gs.nearest;
    if (near) {
      if (near.kind === 'stairs') this.fireIcon.setTexture('new_tileset', 'hud/stair_icon').setScale(3);
      else if (near.kind === 'chest') this.fireIcon.setTexture('wood', 'objects/chests/normal_chest/normal_chest_1').setScale(2);
      else this.fireIcon.setTexture(near.spr.texture.key, (near.spr as Phaser.GameObjects.Image).frame.name).setScale(2);
      this.fireLabel.setText(near.kind === 'weapon' ? 'take' : near.kind === 'stairs' ? 'go' : 'open').setTint(0xffe14d);
    } else if (w) {
      this.fireIcon.setTexture(w.pack, w.frame).setScale(w.cat === 'launcher' || w.cat === 'heavy' ? 1.5 : 2);
      this.fireLabel.setText(w.energy ? String(w.energy) : '').setTint(0x7ad8ff);
    }
    if (near) this.fireIcon.setY(Math.round(Math.sin(this.pulse * 6)));
    else this.fireIcon.setY(0);
    // desktop: weapon name in the corner instead of buttons
    if (!this.touch && w) this.texts.weapon.setText(`${w.name}${w.energy ? '  ' + w.energy : ''}`).setTint(RARITY_COLORS[w.rarity]).setPosition(this.scale.width - S.r - 60, this.scale.height - S.b - 8).setVisible(true);
    else this.texts.weapon.setVisible(false);

    // hurt vignette
    const vg = this.vignette.clear();
    const W = this.scale.width, H = this.scale.height;
    for (let i = 0; i < 6; i++) vg.lineStyle(6, 0xff2020, 0.18 * (1 - i / 6)).strokeRect(i * 5, i * 5, W - i * 10, H - i * 10);
    if (s.hp <= 2 && s.hp > 0 && !this.overlay) this.vignette.setAlpha(Math.max(this.vignette.alpha, 0.35 + Math.sin(this.pulse * 5) * 0.2));
  }

  // ---------- overlays ----------
  private panel(lines: { text: string; color?: number; scale?: number }[], buttons: { label: string; cb: () => void }[]) {
    this.overlay?.destroy();
    Controls.reset();
    this.stick.id = -1; this.fireId = -1; this.stickG.clear();
    const W = this.scale.width, H = this.scale.height;
    const shade = this.add.rectangle(0, 0, W * 2, H * 2, 0x0d0a14, 0.75);
    const items: Phaser.GameObjects.GameObject[] = [shade];
    let y = -20 - lines.length * 8;
    for (const l of lines) {
      items.push(this.add.bitmapText(0, y, 'pixel', l.text).setOrigin(0.5).setTint(l.color ?? 0xffffff).setScale(l.scale ?? 1));
      y += (l.scale ?? 1) * 12 + 2;
    }
    y += 8;
    buttons.forEach((b, i) => {
      const bx = (i - (buttons.length - 1) / 2) * 92;
      const bg = this.add.graphics();
      bg.fillStyle(0x2a2238, 1).fillRoundedRect(bx - 42, y - 11, 84, 22, 5).lineStyle(2, 0xe8e8f0, 1).strokeRoundedRect(bx - 42, y - 11, 84, 22, 5);
      const t = this.add.bitmapText(bx, y + 1, 'pixel', b.label).setOrigin(0.5);
      const hit = this.add.zone(bx, y, 84, 22).setInteractive();
      hit.on('pointerdown', () => { Sfx.play('click'); b.cb(); });
      items.push(bg, t, hit);
    });
    this.overlay = this.add.container(W / 2, H / 2, items).setDepth(100);
    this.overlay.setAlpha(0);
    this.tweens.add({ targets: this.overlay, alpha: 1, duration: 200 });
  }

  private closeOverlay() {
    this.overlay?.destroy();
    this.overlay = undefined;
  }

  private showPause() {
    if (this.game2.player?.dead) return;
    this.scene.pause('game');
    this.panel([{ text: 'Paused', scale: 2 }, { text: `Floor ${Run.s.depth + 1}   Kills ${Run.s.kills}`, color: 0xb8b0c8 }], [
      { label: 'Resume', cb: () => { this.closeOverlay(); this.scene.resume('game'); } },
      { label: Sfx.muted ? 'Sound on' : 'Sound off', cb: () => { Sfx.muted = !Sfx.muted; this.closeOverlay(); this.showPause(); } },
      { label: 'Restart', cb: () => { this.closeOverlay(); this.scene.stop('game'); this.scene.start('game', { fresh: true }); this.scene.bringToTop(); } },
    ]);
  }

  private showDeath() {
    const s = Run.s;
    const mins = Math.floor(s.time / 60), secs = Math.floor(s.time % 60);
    this.panel([
      { text: 'You fell', scale: 3, color: 0xff6b6b },
      { text: `Floor ${s.depth + 1}`, color: 0xffffff },
      { text: `Kills ${s.kills}    Coins ${s.coins}    Time ${mins}:${String(secs).padStart(2, '0')}`, color: 0xb8b0c8 },
    ], [{ label: 'Try again', cb: () => { this.closeOverlay(); this.scene.stop('game'); this.scene.start('game', { fresh: true }); this.scene.bringToTop(); } }]);
  }
}
