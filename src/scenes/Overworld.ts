import Phaser from 'phaser';
import { Run, biomePlan, RUN_LENGTH } from '../game/run';
import { WORLDS, GRAND, BIOME_NAMES, worldChoices } from '../data/worlds';
import { TERRAIN, type Piece } from '../map/tilesets';
import { ENEMIES } from '../data/enemies';
import { BOSSES } from '../data/bosses';
import { Save } from '../core/save';
import { Sfx } from '../core/sfx';
import { Music } from '../core/music';
import { lockLandscape } from '../core/device';
import { button, modal } from '../ui/ui';

const COL = 84;

export class OverworldScene extends Phaser.Scene {
  private nodes: { key: string; x: number; y: number; col: number; img: Phaser.GameObjects.Image; state: 'done' | 'choice' | 'future' | 'next' }[] = [];
  private hero!: Phaser.GameObjects.Sprite;
  private busy = false;

  constructor() {
    super('overworld');
  }

  init() {
    this.nodes = [];
    this.busy = false;
  }

  /** Small island icon drawn from a biome's own tileset (plateau top + cliff face + a decoration). */
  private icon(key: string) {
    const tk = `icon:${key}`;
    if (this.textures.exists(tk)) return tk;
    const spec = TERRAIN[key];
    const src = this.textures.get(`tiles:${key}`).getSourceImage() as CanvasImageSource;
    const W = 40, H = 40;
    const tex = this.textures.createCanvas(tk, W, H)!;
    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    const piece = (p: Piece, dx: number, dy: number) => {
      if (Array.isArray(p)) ctx.drawImage(src, p[0] * 16, p[1] * 16, 16, 16, dx, dy, 16, 16);
      else ctx.drawImage(src, p.fill[0] * 16 + 8, p.fill[1] * 16 + 8, 1, 1, dx, dy, 16, 16);
    };
    // 2x1 plateau: 2 top rows + face row, outlined
    const ox = 4, oy = 6;
    for (let i = 0; i < 2; i++) { piece(spec.wallTop, ox + i * 16, oy); piece(spec.wallTop, ox + i * 16, oy + 12); piece(spec.wallFace, ox + i * 16, oy + 18); }
    ctx.fillStyle = '#000';
    ctx.fillRect(ox, oy, 32, 1); ctx.fillRect(ox, oy, 1, 34); ctx.fillRect(ox + 31, oy, 1, 34); ctx.fillRect(ox, oy + 33, 32, 1);
    const d = spec.decor.wallMid[0] ?? spec.decor.wallSmall[0];
    if (d) ctx.drawImage(src, d[0], d[1], d[2], d[3], Math.round(ox + 16 - d[2] / 2), Math.max(0, oy + 20 - d[3]), d[2], d[3]);
    tex.refresh();
    return tk;
  }

  create() {
    const s = Run.s;
    const W = this.scale.width, H = this.scale.height;
    Music.play('title', 1);
    this.cameras.main.setBackgroundColor('#1b2a3a');
    const len = RUN_LENGTH[s.mode];
    // backdrop: soft "sea" with drifting clouds
    const bg = this.add.graphics().setScrollFactor(0);
    for (let y = 0; y < H; y += 4) bg.fillStyle(Phaser.Display.Color.GetColor(27 + y / 12, 42 + y / 10, 58 + y / 8), 1).fillRect(0, y, W, 4);
    for (let i = 0; i < 8; i++) {
      const c = this.add.ellipse(Math.random() * W, 20 + Math.random() * (H - 40), 40 + Math.random() * 40, 10, 0xffffff, 0.06).setScrollFactor(0.3);
      this.tweens.add({ targets: c, x: c.x + 60, duration: 8000 + Math.random() * 6000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    // columns: start (home) + one per world/biome
    const midY = Math.round(H / 2 + 10);
    const home = this.add.image(40, midY + 8, 'tiny_house', 'tiny_house/postal_box').setOrigin(0.5, 1);
    void home;
    this.add.bitmapText(40, midY + 18, 'pixel', 'Home').setOrigin(0.5, 0).setTint(0xb8b0c8);
    const g = this.add.graphics();
    const route = s.mode === 'grand' ? GRAND : null;
    let prev: { x: number; y: number }[] = [{ x: 40, y: midY }];
    for (let col = 0; col < len; col++) {
      const x = 40 + (col + 1) * COL;
      let keys: string[];
      if (route) keys = [route[col]];
      else if (col < s.biomesCleared) keys = [s.route[col]];
      else if (col === s.biomesCleared) keys = worldChoices(col, s.seed);
      else keys = WORLDS[col].biomes.slice(0, 1);
      const state = (k: string): 'done' | 'choice' | 'future' | 'next' => col < s.biomesCleared ? 'done' : col === s.biomesCleared ? (route ? 'next' : 'choice') : 'future';
      const ys = keys.map((_, i) => Math.round(midY + (i - (keys.length - 1) / 2) * 52));
      // dotted paths from previous nodes
      for (const p of prev) for (const y of ys) {
        const dx = x - p.x, dy = y - p.y, n = Math.floor(Math.hypot(dx, dy) / 6);
        const done = col < s.biomesCleared && keys[0] === s.route[col];
        for (let i = 2; i < n - 2; i++) g.fillStyle(done ? 0xffe14d : 0xe8e8f0, done ? 0.9 : 0.35).fillRect(Math.round(p.x + (dx * i) / n), Math.round(p.y + (dy * i) / n), 2, 2);
      }
      keys.forEach((k, i) => {
        const st = state(k);
        const img = this.add.image(x, ys[i], this.icon(k)).setInteractive({ useHandCursor: true });
        if (st === 'future') img.setTintFill(0x2a3a4e).setAlpha(0.8);
        if (st === 'done') img.setAlpha(0.65);
        if (st === 'choice' || st === 'next') {
          this.tweens.add({ targets: img, y: img.y - 3, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 200 });
          const glow = this.add.ellipse(x, ys[i] + 22, 34, 8, 0xffe14d, 0.25).setDepth(-1);
          this.tweens.add({ targets: glow, alpha: 0.05, duration: 700, yoyo: true, repeat: -1 });
        }
        const label = st === 'future' ? '???' : BIOME_NAMES[k] ?? k;
        this.add.bitmapText(x, ys[i] + 21, 'pixel', label).setOrigin(0.5, 0).setTint(st === 'choice' || st === 'next' ? 0xffe14d : 0xb8b0c8).setMaxWidth(COL - 8).setCenterAlign();
        if (st === 'done') this.add.bitmapText(x + 14, ys[i] - 18, 'pixel', 'v').setTint(0x8fd14f);
        img.on('pointerup', () => { if (st === 'choice' || st === 'next') this.preview(k, img); else Sfx.play('noEnergy', { vol: 0.4 }); });
        this.nodes.push({ key: k, x, y: ys[i], col, img, state: st });
      });
      if (!route) this.add.bitmapText(x, 16, 'pixel', WORLDS[col].name.replace('The ', '')).setOrigin(0.5, 0).setTint(col === s.biomesCleared ? 0xffffff : 0x6a7a8e).setScrollFactor(1, 0);
      else if (col % 4 === 0) this.add.bitmapText(x, 16, 'pixel', `${col + 1}`).setOrigin(0.5, 0).setTint(0x6a7a8e).setScrollFactor(1, 0);
      prev = col < s.biomesCleared ? [{ x, y: ys[keys.indexOf(s.route[col])] ?? ys[0] }] : keys.map((_, i) => ({ x, y: ys[i] }));
    }

    // hero stands on the last cleared node (or home)
    const last = s.biomesCleared === 0 ? { x: 40, y: midY } : this.nodes.find((n) => n.col === s.biomesCleared - 1 && n.key === s.route[s.biomesCleared - 1]) ?? { x: 40, y: midY };
    this.hero = this.add.sprite(last.x, last.y - 6, 'wood', `players/${s.ranger}/idle_1`).setOrigin(0.5, 1).setDepth(10);
    this.hero.play(`wood:players/${s.ranger}/idle`);

    const cam = this.cameras.main;
    const worldW = 40 + (len + 1) * COL;
    cam.setBounds(0, 0, Math.max(W, worldW), H);
    cam.scrollX = Phaser.Math.Clamp(last.x + COL - W / 2, 0, Math.max(0, worldW - W));
    // drag to scroll long routes
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.isDown) cam.scrollX = Phaser.Math.Clamp(cam.scrollX - (p.x - p.prevPosition.x), 0, Math.max(0, worldW - W)); });
    this.input.on('pointerdown', () => { Sfx.unlock(); void lockLandscape(); });

    // header
    const hdr = this.add.container(0, 0).setScrollFactor(0).setDepth(100);
    const hg = this.add.graphics().fillStyle(0x140f1e, 0.7).fillRect(0, 0, W, 14);
    const modeName = s.mode === 'grand' ? 'Grand Tour' : 'Expedition';
    hdr.add([hg, this.add.bitmapText(6, 3, 'pixel', `${modeName}  Tier ${s.tier + 1}   HP ${s.hp}/${s.maxHp}   Coins ${s.coins}   Biome ${s.biomesCleared + 1}/${len}`).setTint(0xe8e8f0)]);
    hdr.add(button(this, W - 44, H - 14, 80, 18, 'Save & home', () => { Save.saveRun(s); this.scene.start('hub'); }));
    const hint = this.add.bitmapText(W / 2, H - 14, 'pixel', s.mode === 'grand' ? 'Tap the next biome' : 'Choose your path').setOrigin(0.5).setScrollFactor(0).setDepth(100);
    this.tweens.add({ targets: hint, alpha: 0.3, duration: 700, yoyo: true, repeat: -1 });
    s.atMap = true;
    Save.saveRun(s);
    cam.fadeIn(300, 20, 15, 30);
  }

  private preview(key: string, img: Phaser.GameObjects.Image) {
    if (this.busy) return;
    Sfx.play('click');
    const pool = ENEMIES.filter((e) => e.pack === key);
    const boss = BOSSES[key];
    const seen = Save.profile.bosses.includes(boss?.id ?? '');
    const m = modal(this, 260, 150, BIOME_NAMES[key] ?? key, (c, _w, h) => {
      const top = -h / 2 + 30;
      c.add(this.add.bitmapText(0, top, 'pixel', `${pool.length} kinds of enemies`).setOrigin(0.5).setTint(0xb8b0c8));
      pool.slice(0, 6).forEach((e, i) => {
        const fr = `${e.idle}_1`;
        const spr = this.add.sprite(-100 + i * 40, top + 44, e.pack, this.textures.get(e.pack).has(fr) ? fr : this.textures.get(e.pack).getFrameNames().find((f) => f.startsWith(e.idle)) ?? fr).setOrigin(0.5, 1);
        spr.setScale(Math.min(1, 30 / spr.height));
        if (!Save.profile.seenEnemies.includes(e.id)) spr.setTintFill(0x3d3352);
        else spr.play(`${e.pack}:${e.idle}`);
        c.add(spr);
      });
      c.add(this.add.bitmapText(0, top + 56, 'pixel', boss ? `Boss: ${seen ? boss.name : '???'}` : '').setOrigin(0.5).setTint(0xff6b6b));
      c.add(button(this, 0, h / 2 - 18, 110, 20, 'Enter', () => { m.close(); this.enter(key, img); }, { color: 0x2f5a3a }));
    });
  }

  private enter(key: string, img: Phaser.GameObjects.Image) {
    const s = Run.s;
    this.busy = true;
    Sfx.play('pickup');
    // hop along to the node
    const tx = img.x, ty = img.y - 6;
    this.hero.play(`wood:players/${s.ranger}/walk`);
    this.hero.setFlipX(tx < this.hero.x);
    this.cameras.main.pan(tx, this.scale.height / 2, 700, 'Sine.easeInOut');
    this.tweens.add({
      targets: this.hero, x: tx, y: ty, duration: 900, ease: 'Sine.easeInOut',
      onUpdate: (tw) => { this.hero.setScale(1, 1 + Math.abs(Math.sin(tw.progress * Math.PI * 4)) * 0.1); },
      onComplete: () => {
        Sfx.play('stairs');
        this.cameras.main.fadeOut(400, 20, 15, 30);
        this.cameras.main.once('camerafadeoutcomplete', () => {
          s.biome = key;
          s.route[s.biomesCleared] = key;
          s.plan = biomePlan(s.biomesCleared);
          s.roomIdx = 0;
          s.atMap = false;
          this.scene.start('game', { fresh: false });
        });
      },
    });
  }
}
