import Phaser from 'phaser';
import { KENNEY, Slice9 } from '../ui/slice9';
import { SUITS } from '../game/run';
import { applySettings } from './Hub';
import { TIERS } from '../data/tiers';
import { Controls } from '../game/controls';
import { Run, newDailyRun, newRun } from '../game/run';
import { RARITY_COLORS, weaponById } from '../data/weapons';
import { cssInsets, isTouch, lockLandscape } from '../core/device';
import { Sfx } from '../core/sfx';
import { Music } from '../core/music';
import { powerupById } from '../data/powerups';
import { potionById, type PotionId } from '../data/potions';
import type { Boss } from '../game/Boss';
import { classById } from '../data/classes';
import { BIOME_NAMES } from '../data/worlds';
import { button, fadeTo } from '../ui/ui';
import { Save } from '../core/save';

const SKILL_ICONS: Record<string, string> = {
  red: 'power_ups/fire_chance_for_fire_bullets', blu: 'power_ups/energy_barrier_when_armor_get_broke', green: 'power_ups/poison_chance_for_poison_bullets',
  yellow: 'power_ups/increase_acuraci_and_critical', purple: 'power_ups/if_get_hit_can_teleport', grey: 'power_ups/extra_weapons',
};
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
  private skillBtn!: Phaser.GameObjects.Container;
  private potionBtn!: Phaser.GameObjects.Container;
  private potionIcon!: Phaser.GameObjects.Image;
  private potionKey!: Phaser.GameObjects.BitmapText;
  private buffG!: Phaser.GameObjects.Graphics;
  private buffIcon!: Phaser.GameObjects.Image;
  private potionShown: string | null = '?';
  private skillRing!: Phaser.GameObjects.Image;
  private skillIcon!: Phaser.GameObjects.Image;
  private skillG!: Phaser.GameObjects.Graphics;
  private skillTxt!: Phaser.GameObjects.BitmapText;
  private lastReady = true;
  private pauseBtn!: Phaser.GameObjects.Container;
  private stick = { id: -1, bx: 0, by: 0, x: 0, y: 0 };
  private fireId = -1;
  private stickG!: Phaser.GameObjects.Graphics;
  private vignette!: Phaser.GameObjects.Graphics;
  private suitIcon!: Phaser.GameObjects.Image;
  private keyIcon!: Phaser.GameObjects.Image;
  private keyTxt!: Phaser.GameObjects.BitmapText;
  private keysShown = -1;
  private indG!: Phaser.GameObjects.Graphics;
  private indIcons: Phaser.GameObjects.Image[] = [];
  private leftTxt?: Phaser.GameObjects.BitmapText;
  private bannerTxt!: Phaser.GameObjects.BitmapText;
  private safe = { l: 4, r: 4, t: 4, b: 4 };
  private overlay?: Phaser.GameObjects.Container;
  private touch = isTouch();
  private shown = { hp: -1, armor: -1, energy: -1 };
  private pulse = 0;
  private boss: Boss | null = null;
  private bossName!: Phaser.GameObjects.BitmapText;
  private bossShown = 1;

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
    this.skillRing = this.add.image(0, 0, 'new_tileset', 'hud/circular_label').setScale(1.25);
    this.skillIcon = this.add.image(0, -1, 'wood', SKILL_ICONS.blu).setScale(1.25);
    this.skillG = this.add.graphics();
    this.skillTxt = this.add.bitmapText(0, 0, 'num', '').setOrigin(0.5);
    this.skillBtn = this.add.container(0, 0, [this.skillRing, this.skillIcon, this.skillG, this.skillTxt]).setDepth(5);
    // potion slot: tap (or R) to drink the carried potion
    const pring = this.add.image(0, 0, 'kenney', 'ui/ring_wood').setAlpha(0.9);
    this.potionIcon = this.add.image(0, -1, 'tiny_house', 'objects/potions/health_pontions1').setScale(1.25);
    this.potionKey = this.add.bitmapText(0, 17, 'pixel', 'R').setOrigin(0.5, 0.5).setTint(0xffe14d);
    this.potionBtn = this.add.container(0, 0, [pring, this.potionIcon, this.potionKey]).setDepth(5).setVisible(false);
    this.buffG = this.add.graphics().setDepth(6);
    this.buffIcon = this.add.image(0, 0, 'tiny_house', 'objects/potions/fire_pontions1').setDepth(6).setVisible(false);
    this.indG = this.add.graphics().setDepth(4);
    this.leftTxt = this.add.bitmapText(0, 0, 'pixel', '').setOrigin(0.5, 0).setTint(0xff9a8a).setDepth(6).setVisible(false);
    for (let i = 0; i < 8; i++) this.indIcons.push(this.add.image(0, 0, 'wood', 'objects/gold_key/gold_key_1').setDepth(4).setVisible(false));
    const pface = new Slice9(this, 0, 0, KENNEY.btnSlate, 18, 18);
    const pg = this.add.graphics();
    pg.fillStyle(0x3a4654, 1).fillRect(-4, -4, 3, 10).fillRect(2, -4, 3, 10); // bar shadows
    pg.fillStyle(0xffffff, 1).fillRect(-4, -5, 3, 10).fillRect(2, -5, 3, 10);
    this.pauseBtn = this.add.container(0, 0, [pface, pg]).setDepth(5);

    this.keyIcon = this.add.image(0, 0, 'wood', 'objects/gold_key/gold_key_1').setVisible(false);
    this.keyTxt = this.add.bitmapText(0, 0, 'num', '').setOrigin(0, 0.5).setVisible(false);
    this.suitIcon = this.add.image(0, 0, 'new_tileset', 'hud/super_stem').setScale(0.5).setVisible(false);
    this.bannerTxt = this.add.bitmapText(0, 0, 'pixel', '').setOrigin(0.5).setScale(2).setDepth(40).setAlpha(0);
    this.bossName = this.add.bitmapText(0, 0, 'pixel', '').setOrigin(0.5, 1).setTint(0xff6b6b).setVisible(false);

    this.input.addPointer(2);
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);

    this.scale.on('resize', this.layout, this);
    const onHide = () => {
      if (!document.hidden) return;
      const gs = this.game2;
      if (!this.overlay && gs?.scene.isActive() && !gs.player?.dead && !(gs as unknown as { paused?: boolean }).paused) this.showPause();
    };
    document.addEventListener('visibilitychange', onHide);
    this.events.once('shutdown', () => document.removeEventListener('visibilitychange', onHide));
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
    this.hookGame();
    this.layout();
    if (!Save.profile.tutorial && this.touch) this.tutorial();
  }

  private tutorialItems: Phaser.GameObjects.Components.Visible[] = [];
  private setTutorialVisible(v: boolean) { for (const o of this.tutorialItems) o.setVisible(v); }

  /** First-run control hints: pulsing hand icons over the joystick and fire zones. */
  private tutorial() {
    const W = this.scale.width, H = this.scale.height;
    const mk = (x: number, y: number, text: string) => {
      const g = this.add.graphics().setDepth(30);
      g.lineStyle(2, 0xffffff, 0.8).strokeCircle(0, 0, 14).fillStyle(0xffffff, 0.25).fillCircle(0, 0, 14);
      const t = this.add.bitmapText(0, 22, 'pixel', text).setOrigin(0.5, 0).setCenterAlign();
      const c = this.add.container(x, y, [g, t]).setDepth(30);
      this.tweens.add({ targets: g, scale: 1.25, alpha: 0.5, duration: 600, yoyo: true, repeat: -1 });
      return c;
    };
    const L = this.lefty();
    const a = mk(Math.round(W * (L ? 0.78 : 0.22)), Math.round(H * 0.62), 'Drag here\nto move');
    const b = mk(Math.round(W * (L ? 0.4 : 0.6)), Math.round(H * 0.34), `Hold ${L ? 'left' : 'right'} side\nto shoot (auto-aims)`);
    const c = mk(this.skillBtn.x, this.skillBtn.y, '');
    const ct = this.add.bitmapText(this.skillBtn.x, this.skillBtn.y - 26, 'pixel', 'Skill').setOrigin(0.5, 1).setDepth(30);
    this.tweens.add({ targets: a, x: a.x + 14, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tutorialItems = [a, b, c, ct];
    const clear = () => { this.tutorialItems = []; [a, b, c, ct].forEach((o) => this.tweens.add({ targets: o, alpha: 0, duration: 300, onComplete: () => o.destroy() })); Save.profile.tutorial = true; Save.saveProfile(); };
    this.time.delayedCall(9000, clear);
  }

  /** Re-attach to the game scene's events every time it (re)starts. */
  private hookGame() {
    const gs = this.game2;
    const attach = () => {
      gs.events.off('banner', this.banner, this);
      gs.events.off('hurt', this.hurt, this);
      gs.events.off('player-dead', this.showDeath, this);
      gs.events.off('boss', this.onBoss, this);
      gs.events.off('victory', this.showVictory, this);
      gs.events.on('victory', this.showVictory, this);
      gs.events.off('powerup-pick', this.showPowerups, this);
      gs.events.on('boss', this.onBoss, this);
      gs.events.on('powerup-pick', this.showPowerups, this);
      this.onBoss(null);
      gs.events.on('banner', this.banner, this);
      gs.events.on('hurt', this.hurt, this);
      gs.events.on('player-dead', this.showDeath, this);
    };
    attach();
    gs.events.on('room-start', attach);
    // when the HUD stops (overworld, hub), detach so the game never calls into a dead HUD
    this.events.once('shutdown', () => {
      gs.events.off('banner', this.banner, this);
      gs.events.off('hurt', this.hurt, this);
      gs.events.off('player-dead', this.showDeath, this);
      gs.events.off('boss', this.onBoss, this);
      gs.events.off('powerup-pick', this.showPowerups, this);
      gs.events.off('victory', this.showVictory, this);
      gs.events.off('room-start', attach);
      this.overlay = undefined;
    });
  }

  private layout() {
    const zoomPx = this.registry.get('gamePxPerCss') ?? 1;
    const ins = cssInsets();
    // landscape notches sit on the sides; keep a small margin everywhere
    this.safe = { l: Math.round(ins.l * zoomPx) + 6, r: Math.round(ins.r * zoomPx) + 6, t: Math.round(ins.t * zoomPx) + 5, b: Math.round(ins.b * zoomPx) + 5 };
    const W = this.scale.width, H = this.scale.height, S = this.safe;
    this.fireBtn.setPosition(W - S.r - 34, H - S.b - 36);
    this.swapBtn.setPosition(W - S.r - 94, H - S.b - 22);
    this.skillBtn.setPosition(W - S.r - 80, H - S.b - 68);
    this.potionBtn.setPosition(W - S.r - 34, H - S.b - 94);
    // left-handed: mirror the action buttons to the left edge (the stick moves to the right half)
    if (this.lefty()) for (const b of [this.fireBtn, this.swapBtn, this.skillBtn, this.potionBtn]) b.x = W - b.x + S.r - S.l;
    this.pauseBtn.setPosition(W - S.r - 10, S.t + 10);
    this.bannerTxt.setPosition(W / 2, Math.round(H * 0.26));
    this.fireBtn.setVisible(this.touch);
    this.swapBtn.setVisible(this.touch);
    this.skillBtn.setVisible(this.touch);
    this.overlay && this.overlay.setPosition(Math.floor(W / 2), Math.floor(H / 2));
  }

  private lefty() { return !!Save.profile.settings.lefty; }

  private inCircle(p: Phaser.Input.Pointer, c: Phaser.GameObjects.Container, r: number) {
    return c.visible && (p.x - c.x) ** 2 + (p.y - c.y) ** 2 < r * r;
  }

  private onDown(p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[] = []) {
    Sfx.unlock();
    void lockLandscape();
    if (this.overlay || over.length) return;
    if (this.inCircle(p, this.pauseBtn, 16)) { this.showPause(); return; }
    if (this.inCircle(p, this.swapBtn, 22)) { Controls.swapPressed = true; this.press(this.swapBtn); return; }
    if (this.inCircle(p, this.skillBtn, 24)) { Controls.skillPressed = true; this.press(this.skillBtn); return; }
    if (this.inCircle(p, this.potionBtn, 20)) { Controls.potionPressed = true; this.press(this.potionBtn); return; }
    const fireSide = this.lefty() ? p.x < this.scale.width * 0.5 : p.x > this.scale.width * 0.5;
    if (this.inCircle(p, this.fireBtn, 42) || (fireSide && this.touch && this.fireId === -1)) {
      this.fireId = p.id;
      if (this.game2.nearest) Controls.interactPressed = true;
      else Controls.fire = true;
      this.press(this.fireBtn);
      return;
    }
    if (!fireSide && this.stick.id === -1) {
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

  /** First (plain) frame of a pack object's animation. */
  private potionFrame(base: string) {
    const a = this.anims.get(`tiny_house:${base}`);
    return (a?.frames[0]?.textureFrame as string) ?? `${base}1`;
  }

  update(_t: number, dtMs: number) {
    const s = Run.s, S = this.safe, gs = this.game2;
    this.pulse += dtMs / 1000;
    // potion slot
    if (this.potionShown !== s.potion) {
      this.potionShown = s.potion;
      const pd = s.potion ? potionById.get(s.potion as PotionId) : undefined;
      this.potionBtn.setVisible(!!pd);
      if (pd) { this.potionIcon.setFrame(this.potionFrame(pd.base)); this.press(this.potionBtn); }
      this.potionKey.setVisible(!this.touch);
    }
    // active potion buff: icon + draining bar under the status panel
    this.buffG.clear();
    const game = gs as unknown as { elemT?: number; elemPotion?: string; luckyT?: number } | undefined;
    const bt = Math.max(game?.elemT ?? 0, game?.luckyT ?? 0);
    if (game && bt > 0) {
      const lucky = (game.luckyT ?? 0) >= (game.elemT ?? 0);
      const id = lucky ? 'lucky' : ({ fire: 'fire', frost: 'ice', elettric: 'shock', poison: 'venom' } as Record<string, PotionId>)[game.elemPotion ?? ''] ?? 'fire';
      const pd = potionById.get(id)!;
      const by = S.t + (s.suit > 0 ? 4 : 3) * 14 + 8, bx = S.l + 4;
      this.buffIcon.setVisible(true).setFrame(this.potionFrame(pd.base)).setPosition(bx + 4, by + 3);
      const frac = Math.min(1, bt / (lucky ? 30 : 25));
      this.buffG.fillStyle(0x140f1e, 0.7).fillRect(bx + 12, by, 44, 6).fillStyle(pd.color, 1).fillRect(bx + 13, by + 1, Math.round(42 * frac), 4);
    } else this.buffIcon.setVisible(false);
    this.drawIndicators();
    const g = this.g.clear();
    // status panel
    const x0 = S.l, y0 = S.t;
    const suited = s.suit > 0;
    g.fillStyle(0x140f1e, 0.55).fillRoundedRect(x0 - 3, y0 - 3, BAR_W + 26, (suited ? 4 : 3) * 14 + 4, 4);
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
      // energy blinks when there isn't enough for the gun in hand
      const cost = (this.game2 as unknown as { player?: { weapon?: { energy: number } } } | undefined)?.player?.weapon?.energy ?? 0;
      const lowEn = k === 'energy' && cost > 0 && v < cost && Math.floor(this.pulse * 5) % 2 === 0;
      this.bar(x0 + 18, y + 1, v / m, c, l, `${v}/${m}`, k, changed || lowHp || lowEn);
    });
    // power suit: a row of segments under the bars
    this.suitIcon.setVisible(suited);
    if (suited) {
      const def = SUITS[s.suit]!, y = y0 + 3 * 14, n = def.hp, gap = 1;
      const sw = Math.floor((BAR_W - gap * (n - 1)) / n), col = s.suit === 2 ? 0xffd23f : 0xff9a3a, lite = s.suit === 2 ? 0xfff2a0 : 0xffd0a0;
      this.suitIcon.setTexture('new_tileset', def.icon).setPosition(x0 + 7, y + 6);
      for (let i = 0; i < n; i++) {
        const sx = x0 + 18 + i * (sw + gap);
        g.fillStyle(0x140f1e, 1).fillRect(sx, y + 1, sw, BAR_H);
        if (i < s.suitHp) g.fillStyle(col, 1).fillRect(sx + 1, y + 2, sw - 2, BAR_H - 2).fillStyle(lite, 1).fillRect(sx + 1, y + 2, sw - 2, 2);
      }
    }
    // coins + floor (top center)
    const cx = Math.round(this.scale.width / 2);
    g.fillStyle(0x140f1e, 0.55).fillRoundedRect(cx - 44, y0 - 3, 88, 16, 4);
    this.icons.coin.setPosition(cx - 40, y0 + 5);
    this.texts.coin.setText(String(s.coins).padStart(4, '0')).setPosition(cx - 30, y0 + 6);
    this.icons.floor.setPosition(cx + 10, y0 + 5);
    this.texts.floor.setText(String(s.depth + 1).padStart(2, '0')).setPosition(cx + 20, y0 + 6);
    // golden keys: always shown (dim at zero) so you know what vaults and secret doors need
    const keys = s.keys ?? 0;
    g.fillStyle(0x140f1e, 0.55).fillRoundedRect(cx + 47, y0 - 3, 34, 16, 4);
    if (keys > 0) g.lineStyle(1, 0xffd23f, 0.7).strokeRoundedRect(cx + 47.5, y0 - 2.5, 33, 15, 4);
    this.keyIcon.setVisible(true).setAlpha(keys > 0 ? 1 : 0.4).setPosition(cx + 56, y0 + 5);
    this.keyTxt.setVisible(true).setAlpha(keys > 0 ? 1 : 0.4).setText(String(keys)).setPosition(cx + 66, y0 + 6);
    if (keys !== this.keysShown) {
      if (this.keysShown >= 0) {
        this.tweens.add({ targets: this.keyIcon, scale: { from: 1.6, to: 1 }, duration: 350, ease: 'Back.easeOut' });
        this.keyTxt.setTint(keys > this.keysShown ? 0xffd23f : 0xff8a7a);
        this.time.delayedCall(500, () => this.keyTxt.clearTint());
      }
      this.keysShown = keys;
    }
    // room progress pips for this biome
    const plan = s.plan, pw = 9, px0 = cx - ((plan.length - 1) * pw) / 2, py = y0 + 18;
    plan.forEach((rt, i) => {
      const x = Math.round(px0 + i * pw);
      const done = i < s.roomIdx, cur = i === s.roomIdx;
      const col = rt === 'boss' ? 0xff4d4d : rt === 'shop' ? 0xc86bff : rt === 'alchemist' ? 0x9be22d : rt === 'treasure' ? 0xffe14d : 0xe8e8f0;
      if (i > 0) g.fillStyle(0x140f1e, 0.6).fillRect(x - pw + 3, py, pw - 6, 1);
      g.fillStyle(0x140f1e, 0.8).fillCircle(x, py, 3.5);
      if (done || (cur && Math.floor(this.pulse * 3) % 2 === 0)) g.fillStyle(col, 1).fillCircle(x, py, 2.5);
      else g.lineStyle(1, col, 0.8).strokeCircle(x, py, 2.5);
    });
    // boss health
    if (this.boss && this.boss.alive && !this.overlay) {
      const bw = Math.min(180, this.scale.width - 200), bx = Math.round(cx - bw / 2), by = this.scale.height - S.b - 12;
      const f = Math.max(0, this.boss.hp / this.boss.maxHp);
      this.bossShown += (f - this.bossShown) * Math.min(1, dtMs / 250);
      g.fillStyle(0x140f1e, 0.85).fillRoundedRect(bx - 2, by - 2, bw + 4, 9, 3);
      g.fillStyle(0xffffff, 0.8).fillRect(bx, by, Math.round(bw * this.bossShown), 5);
      g.fillStyle(this.boss.phase2 ? 0xff7a2f : 0xd83a3a, 1).fillRect(bx, by, Math.round(bw * f), 5);
      g.fillStyle(0xff9a8a, 1).fillRect(bx, by, Math.round(bw * f), 1);
      this.bossName.setVisible(true).setPosition(cx, by - 3);
    } else this.bossName.setVisible(false);

    // fire button shows the weapon, or what you can interact with
    const w = gs.player?.weapon;
    const near = gs.nearest;
    if (near) {
      if (near.kind === 'stairs') this.fireIcon.setTexture('new_tileset', 'hud/stair_icon').setScale(3);
      else if (near.kind === 'chest') this.fireIcon.setTexture('wood', 'objects/chests/normal_chest/normal_chest_1').setScale(2);
      else if (near.kind === 'upgrade') this.fireIcon.setTexture('wood', 'hud/energy_icon').setScale(2);
      else this.fireIcon.setTexture(near.spr.texture.key, (near.spr as Phaser.GameObjects.Image).frame.name).setScale(1);
      if (near.kind !== 'stairs') this.fireIcon.setScale(this.fireIcon.width * 2 <= 44 && this.fireIcon.height * 2 <= 40 ? 2 : 1);
      const verb = { weapon: 'take', stairs: 'go', chest: 'open', shop: 'buy', upgrade: 'boost', suit: 'wear', vault: 'open', secret: 'unlock' }[near.kind];
      this.fireLabel.setText(verb).setTint(0xffe14d);
    } else if (w) {
      this.fireIcon.setTexture(w.pack, w.frame);
      this.fireIcon.setScale(this.fireIcon.width * 2 <= 44 && this.fireIcon.height * 2 <= 40 ? 2 : 1);
      this.fireLabel.setText(w.energy ? String(w.energy) : '').setTint(0x7ad8ff);
    }
    if (near) this.fireIcon.setY(Math.round(Math.sin(this.pulse * 6)));
    else this.fireIcon.setY(0);
    // desktop: weapon name in the corner instead of buttons
    if (!this.touch && w) this.texts.weapon.setText(`${w.name}${w.energy ? '  ' + w.energy : ''}`).setTint(RARITY_COLORS[w.rarity]).setPosition(this.scale.width - S.r - 60, this.scale.height - S.b - 8).setVisible(true);
    else this.texts.weapon.setVisible(false);

    // skill button: class color ring, icon, cooldown sweep
    const cls = classById.get(s.ranger)!;
    const ringFrame = cls.id === 'grey' ? 'hud/circular_label' : `hud/circular_label_${cls.id}`;
    if (this.skillRing.frame.name !== ringFrame) this.skillRing.setFrame(ringFrame);
    if (this.skillIcon.frame.name !== SKILL_ICONS[cls.id]) this.skillIcon.setFrame(SKILL_ICONS[cls.id]);
    const sg = this.skillG.clear();
    const ready = s.skillCd <= 0;
    if (!ready) {
      const f = s.skillCd / cls.cooldown;
      sg.fillStyle(0x0d0a14, 0.6).slice(0, 0, 17, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2, false).fillPath();
      this.skillTxt.setText(String(Math.ceil(s.skillCd)));
    } else this.skillTxt.setText('');
    if (ready && !this.lastReady) { this.press(this.skillBtn); Sfx.play('energy', { rate: 1.6, vol: 0.4 }); }
    this.lastReady = ready;
    this.skillIcon.setAlpha(ready ? 1 : 0.6);

    // hurt vignette
    const vg = this.vignette.clear();
    const W = this.scale.width, H = this.scale.height;
    for (let i = 0; i < 6; i++) vg.lineStyle(6, 0xff2020, 0.18 * (1 - i / 6)).strokeRect(i * 5, i * 5, W - i * 10, H - i * 10);
    if (s.hp <= 2 && s.hp > 0 && !this.overlay) { if (!this.tweens.isTweening(this.vignette)) this.vignette.setAlpha(0.35 + Math.sin(this.pulse * 5) * 0.2); }
    // healed (or panel open): let the low-HP glow fade instead of sticking around
    else if (!this.tweens.isTweening(this.vignette)) this.vignette.setAlpha(Math.max(0, this.vignette.alpha - dtMs / 600));
  }

  /** One line of run stats for the end screens: damage, best combo, most-used gun. */
  private statsLine() {
    const s = Run.s;
    const top = Object.entries(s.wkills ?? {}).sort((a, b) => b[1] - a[1])[0];
    const gun = top ? weaponById.get(top[0])?.name : undefined;
    const dmg = (s.dmg ?? 0) >= 10000 ? `${((s.dmg ?? 0) / 1000).toFixed(1)}k` : String(Math.round(s.dmg ?? 0));
    return `Damage ${dmg}    Best combo x${s.bestCombo ?? 0}${gun ? `    Top gun: ${gun}` : ''}`;
  }

  /**
   * Where things are: edge arrows for off-screen chests, the exit, vaults and secret doors, dropped
   * weapons, keys and potions, and the last few enemies; plus a bouncing pointer over on-screen
   * chests and the exit once the room is clear.
   */
  private drawIndicators() {
    const g = this.indG.clear();
    for (const ic of this.indIcons) ic.setVisible(false);
    this.leftTxt?.setVisible(false);

    const gs = this.game2 as unknown as {
      scene: Phaser.Scenes.ScenePlugin; cameras: Phaser.Cameras.Scene2D.CameraManager; roomCleared: boolean; paused?: boolean;
      interactables: { kind: string; x: number; y: number; used: boolean; weapon?: string; spr: Phaser.GameObjects.Image }[];
      enemies: { x: number; y: number; alive: boolean; hittable(): boolean; def: { height: number }; scale: number }[];
      pickups: { list: { kind: string; x: number; y: number; sub?: string; spr: Phaser.GameObjects.Sprite }[] };
      player?: { dead: boolean; x: number; y: number };
    } | undefined;
    if (!gs || !gs.cameras || !gs.interactables || this.overlay || gs.player?.dead) return;
    const cam = gs.cameras.main, v = cam.worldView, z = cam.zoom;
    const W = this.scale.width, H = this.scale.height, S = this.safe;
    type T = { x: number; y: number; col: number; icon?: [string, string, number]; point?: boolean };
    const ts: T[] = [];
    for (const it of gs.interactables) {
      if (it.used) continue;
      if (it.kind === 'chest') ts.push({ x: it.x, y: it.y - 10, col: 0xffe14d, icon: ['wood', 'objects/chests/normal_chest/normal_chest_1', 1], point: gs.roomCleared });
      else if (it.kind === 'stairs' && gs.roomCleared) ts.push({ x: it.x, y: it.y - 8, col: 0x8fd14f, icon: ['new_tileset', 'hud/stair_icon', 1.5], point: true });
      else if (it.kind === 'vault' || it.kind === 'secret') ts.push({ x: it.x, y: it.y - 12, col: 0xffd23f, icon: ['wood', 'objects/gold_key/gold_key_1', 1] });
      else if (it.kind === 'weapon' && gs.roomCleared) ts.push({ x: it.x, y: it.y - 8, col: 0xb8d8ff, icon: [it.spr.texture.key, it.spr.frame.name, 0.75] });
    }
    for (const pk of gs.pickups?.list ?? []) {
      if (pk.kind === 'key') ts.push({ x: pk.x, y: pk.y - 6, col: 0xffd23f, icon: ['wood', 'objects/gold_key/gold_key_1', 1] });
      else if (pk.kind === 'potion') ts.push({ x: pk.x, y: pk.y - 6, col: 0xd8a8ff, icon: [pk.spr.texture.key, pk.spr.frame.name, 1] });
    }
    if (!gs.roomCleared) {
      const alive = gs.enemies.filter((e) => e.alive && e.hittable());
      if (alive.length > 0 && alive.length <= 3) for (const e of alive) ts.push({ x: e.x, y: e.y - e.def.height * e.scale / 2, col: 0xff5a4a });
      else { const b = (gs as unknown as { boss?: { x: number; y: number; alive: boolean } | null }).boss; if (b && b.alive) ts.push({ x: b.x, y: b.y - 16, col: 0xff3030 }); }
      // how many are left in the room
      if (alive.length > 0 && this.leftTxt) {
        const S0 = this.safe;
        this.leftTxt.setVisible(true).setText(`${alive.length} left`).setPosition(Math.round(this.scale.width / 2), S0.t + 31);
      }
    }
    const L = S.l + 12, R = W - S.r - 12, Tp = S.t + 40, B = H - S.b - 12;
    const cx = W / 2, cy = H / 2, bob = Math.sin(this.pulse * 6) * 2;
    let n = 0;
    for (const t of ts) {
      const sx = (t.x - v.x) * z, sy = (t.y - v.y) * z;
      const on = sx > 6 && sx < W - 6 && sy > 6 && sy < H - 6;
      let px: number, py: number, ang: number;
      if (on) {
        if (!t.point) continue;
        // bouncing chevron over the target
        px = sx; py = sy - 12 + bob; ang = Math.PI / 2;
      } else {
        const dx = sx - cx, dy = sy - cy;
        let k = Infinity;
        if (dx > 0) k = Math.min(k, (R - cx) / dx); else if (dx < 0) k = Math.min(k, (L - cx) / dx);
        if (dy > 0) k = Math.min(k, (B - cy) / dy); else if (dy < 0) k = Math.min(k, (Tp - cy) / dy);
        px = cx + dx * k; py = cy + dy * k; ang = Math.atan2(dy, dx);
        px += Math.cos(ang) * bob * 0.5; py += Math.sin(ang) * bob * 0.5;
      }
      // arrow head
      const ca = Math.cos(ang), sa = Math.sin(ang), tip = 7, back = 5, half = 5;
      const p1 = [px + ca * tip, py + sa * tip], p2 = [px - ca * back - sa * half, py - sa * back + ca * half], p3 = [px - ca * back + sa * half, py - sa * back - ca * half];
      g.fillStyle(0x140f1e, 0.85).fillTriangle(p1[0] + 1, p1[1] + 1, p2[0] + 1, p2[1] + 1, p3[0] + 1, p3[1] + 1);
      g.fillStyle(t.col, 1).fillTriangle(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]);
      if (t.icon && !on && n < this.indIcons.length) {
        const ix = px - ca * 15, iy = py - sa * 15;
        g.fillStyle(0x140f1e, 0.7).fillCircle(ix, iy, 9).lineStyle(1, t.col, 0.9).strokeCircle(ix, iy, 9);
        const ic = this.indIcons[n++];
        ic.setTexture(t.icon[0], t.icon[1]).setVisible(true).setPosition(Math.round(ix), Math.round(iy));
        const m = Math.max(ic.width, ic.height);
        ic.setScale(Math.min(t.icon[2], 15 / m));
      }
    }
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
    y += 10;
    let span = 0;
    buttons.forEach((b, i) => {
      const bx = (i - (buttons.length - 1) / 2) * 92;
      const btn = button(this, bx, y, 84, 20, b.label, b.cb);
      span = Math.max(span, Math.abs(bx) + 46);
      items.push(btn);
    });
    // Kenney wood-framed card behind the text and buttons, sized to what it holds
    let tw = 0, top = y;
    for (const o of items) if (o instanceof Phaser.GameObjects.BitmapText) { tw = Math.max(tw, o.width); top = Math.min(top, o.y - o.height / 2); }
    top = Math.floor(top) - 10;
    const bottom = y + 18;
    const pw = Math.min(W - 16, Math.max(tw, span * 2) + 48), ph = bottom - top;
    const fill = this.add.graphics().fillStyle(0x241c30, 0.94).fillRect(-pw / 2 + 4, top + 4, pw - 8, ph - 8);
    const frame = new Slice9(this, 0, Math.round((top + bottom) / 2), KENNEY.frameWood, pw, ph);
    items.splice(1, 0, fill, frame);
    this.overlay = this.add.container(Math.floor(W / 2), Math.floor(H / 2), items).setDepth(100);
    this.setTutorialVisible(false);
    this.overlay.setAlpha(0);
    this.tweens.add({ targets: this.overlay, alpha: 1, duration: 200 });
  }

  private closeOverlay() {
    this.overlay?.destroy();
    this.overlay = undefined;
    this.setTutorialVisible(true);
  }

  private onBoss(b: Boss | null) {
    this.boss = b;
    this.bossShown = 1;
    if (b) this.bossName.setText(b.def.name);
  }

  /** Three power-up cards; tapping one applies it. */
  private showPowerups(choices: string[], done: (id: string) => void) {
    this.overlay?.destroy();
    Controls.reset();
    this.stick.id = -1; this.fireId = -1; this.stickG.clear();
    const W = this.scale.width, H = this.scale.height;
    const cw = Math.min(104, Math.floor((W - this.safe.l - this.safe.r - 16) / choices.length) - 6), ch = Math.min(136, H - 64);
    const items: Phaser.GameObjects.GameObject[] = [this.add.rectangle(0, 0, W * 2, H * 2, 0x0d0a14, 0.78)];
    items.push(this.add.bitmapText(0, -ch / 2 - 18, 'pixel', 'Choose a power-up').setOrigin(0.5).setScale(2).setTint(0xffe14d));
    let picked = false;
    const kb = this.input.keyboard;
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key) - 1;
      if (n >= 0 && n < choices.length && !picked) { picked = true; kb?.off('keydown', onKey); this.closeOverlay(); done(choices[n]); }
    };
    kb?.on('keydown', onKey);
    choices.forEach((id, i) => {
      const pu = powerupById.get(id)!;
      const x = Math.round((i - (choices.length - 1) / 2) * (cw + 8));
      const card = this.add.container(x, 8);
      const bgFill = this.add.graphics().fillStyle(0x241c30, 1).fillRect(-cw / 2 + 4, -ch / 2 + 4, cw - 8, ch - 8);
      const bg = this.add.container(0, 0, [bgFill, new Slice9(this, 0, 0, KENNEY.frameWood, cw, ch), new Slice9(this, 0, -ch / 2 + 28, KENNEY.cardSlate, cw - 16, 40)]);
      const icon = this.add.image(0, -ch / 2 + 28, 'wood', `power_ups/${id}`).setScale(2);
      const name = this.add.bitmapText(0, -ch / 2 + 60, 'pixel', pu.name).setOrigin(0.5, 0).setTint(0xffe14d).setMaxWidth(cw - 8);
      const desc = this.add.bitmapText(0, -ch / 2 + 62 + name.height, 'pixel', pu.desc).setOrigin(0.5, 0).setMaxWidth(cw - 10).setCenterAlign().setTint(0xd8d0e8);
      const hit = this.add.zone(0, 0, cw, ch).setInteractive();
      card.add([bg, icon, name, desc, hit]);
      card.setScale(0.6).setAlpha(0);
      this.tweens.add({ targets: card, scale: 1, alpha: 1, duration: 260, delay: 80 * i, ease: 'Back.easeOut' });
      this.tweens.add({ targets: icon, y: icon.y - 2, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 150 });
      hit.on('pointerdown', () => {
        if (picked) return;
        picked = true;
        Sfx.play('click');
        this.tweens.add({ targets: card, scale: 1.12, duration: 120, yoyo: true });
        kb?.off('keydown', onKey);
        this.time.delayedCall(260, () => { this.closeOverlay(); done(id); });
      });
      items.push(card);
    });
    this.overlay = this.add.container(Math.floor(W / 2), Math.floor(H / 2), items).setDepth(100);
    this.setTutorialVisible(false);
    Sfx.play('levelUp');
  }

  private showPause() {
    if (this.game2.player?.dead) return;
    this.scene.pause('game');
    const r = Run.s;
    const soundOn = Save.profile.settings.sfx || Save.profile.settings.music;
    const pd = r.potion ? potionById.get(r.potion as PotionId) : undefined;
    const ups = [...new Set(r.powerups)];
    this.panel([
      { text: 'Paused', scale: 2 },
      { text: `${BIOME_NAMES[r.biome] ?? r.biome}  ${r.biomesCleared + 1}-${r.roomIdx + 1}     Kills ${r.kills}     Coins ${r.coins}`, color: 0xb8b0c8 },
      { text: `Keys ${r.keys ?? 0}     Potion: ${pd ? pd.name : 'none'}`, color: 0xffd23f },
      ...(ups.length ? [{ text: ' ' }] : []),
    ], [
      { label: 'Resume', cb: () => { this.closeOverlay(); this.scene.resume('game'); } },
      { label: soundOn ? 'Sound off' : 'Sound on', cb: () => {
        // same switches as the Settings menu, so the choice sticks
        const st = Save.profile.settings; st.sfx = st.music = !soundOn; Save.saveProfile(); applySettings();
        this.closeOverlay(); this.showPause();
      } },
      { label: 'Save & home', cb: () => { this.closeOverlay(); Save.saveRun(Run.s); this.goHome(); } },
    ]);
    // the power-ups you hold, as an icon row on the blank line (x2 etc. for stacks)
    if (ups.length && this.overlay) {
      const texts = this.overlay.list.filter((o) => o instanceof Phaser.GameObjects.BitmapText) as Phaser.GameObjects.BitmapText[];
      const row = texts.find((t) => t.text === ' ');
      if (row) {
        const step = 18, x0 = -((ups.length - 1) * step) / 2;
        ups.forEach((id, i) => {
          const ic = this.add.image(Math.round(x0 + i * step), row.y, 'wood', `power_ups/${id}`);
          this.overlay!.add(ic);
          const n = r.powerups.filter((x) => x === id).length;
          if (n > 1) this.overlay!.add(this.add.bitmapText(Math.round(x0 + i * step) + 8, row.y + 6, 'num', String(n)).setOrigin(1, 0.5));
        });
      }
    }
  }

  private showDeath() {
    const s = Run.s;
    const mins = Math.floor(s.time / 60), secs = Math.floor(s.time % 60);
    this.panel([
      { text: 'You fell', scale: 3, color: 0xff6b6b },
      { text: `${BIOME_NAMES[s.biome] ?? s.biome}  -  biome ${s.biomesCleared + 1}, room ${s.roomIdx + 1}`, color: 0xffffff },
      { text: `Kills ${s.kills}    Coins ${s.coins}    Time ${mins}:${String(secs).padStart(2, '0')}`, color: 0xb8b0c8 },
      { text: this.statsLine(), color: 0x8fd1ff },
      { text: `Crystals earned  ${s.crystals}   (total ${Save.profile.crystals})`, color: 0xc86bff },
      ...(s.daily && Save.profile.daily ? [{ text: `Daily Run: ${s.depth} floors   (today's best ${Save.profile.daily.best})`, color: 0xffe14d }] : []),
    ], [
      { label: 'Home', cb: () => { this.closeOverlay(); this.goHome(); } },
      { label: 'Try again', cb: () => {
        this.closeOverlay();
        Run.s = s.daily ? newDailyRun() : newRun(s.ranger, s.mode, s.tier);
        Save.profile.stats.runs++; Save.saveProfile(); Save.saveRun(Run.s);
        this.scene.get('game').cameras.main.fadeOut(220, 20, 15, 30);
        fadeTo(this, 'overworld', undefined, ['game']);
      } },
    ]);
  }

  private showVictory(news: { newTier?: number; grand?: boolean } = {}) {
    const s = Run.s;
    const mins = Math.floor(s.time / 60), secs = Math.floor(s.time % 60);
    this.panel([
      { text: 'Victory!', scale: 3, color: 0xffe14d },
      { text: `${s.mode === 'grand' ? 'Grand Tour' : 'Expedition'} cleared on tier ${s.tier + 1}`, color: 0xffffff },
      { text: `Kills ${s.kills}    Coins ${s.coins}    Time ${mins}:${String(secs).padStart(2, '0')}`, color: 0xb8b0c8 },
      { text: this.statsLine(), color: 0x8fd1ff },
      { text: `Crystals earned  ${s.crystals}   (total ${Save.profile.crystals})`, color: 0xc86bff },
      ...(news.grand ? [{ text: 'Grand Tour unlocked! (Kitchen, 2F)', color: 0xffe14d }] : []),
      ...(news.newTier !== undefined ? [{ text: `Tier ${news.newTier + 1} unlocked!`, color: 0x8fd14f }] : []),
      ...(s.tier === TIERS.length - 1 ? [{ text: 'You are a legend.', color: 0x8fd14f }] : []),
    ], [{ label: 'Home', cb: () => { this.closeOverlay(); this.goHome(); } }]);
  }

  goHome() {
    Music.play('shop', 0);
    const gs = this.scene.get('game');
    gs.cameras.main.fadeOut(220, 20, 15, 30);
    this.cameras.main.fadeOut(220, 20, 15, 30);
    this.cameras.main.once('camerafadeoutcomplete', () => { this.scene.stop('game'); this.scene.start('hub'); });
  }
}
