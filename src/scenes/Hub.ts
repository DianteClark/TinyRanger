import Phaser from 'phaser';
import { FLOORS, type Furniture, type Station } from '../data/hubLayout';
import { CLASSES, classById } from '../data/classes';
import { LAB } from '../data/lab';
import { TIERS } from '../data/tiers';
import { WEAPONS, RARITY_COLORS } from '../data/weapons';
import { ENEMIES } from '../data/enemies';
import { BOSSES } from '../data/bosses';
import { Save } from '../core/save';
import { Sfx, Haptics } from '../core/sfx';
import { Fx } from '../game/Fx';
import { Music } from '../core/music';
import { cssInsets, isTouch, lockLandscape } from '../core/device';
import { checkTrophies, TROPHIES } from '../data/trophies';
import { Run, newRun, newDailyRun, dailyInfo, loadSavedRun, runLabel, lookAnim, suitUnlocked } from '../game/run';
import { button, modal, fadeTo, pinToScreen } from '../ui/ui';

interface HubMeta { rooms: { w: number; h: number; floor: number[]; ladder: number[] | null; furniture: number[][]; walk: number[][] }[] }
interface Rect { x0: number; y0: number; x1: number; y1: number }
interface Placed { f: Furniture; spr: Phaser.GameObjects.Image; sx: number; sy: number; foot: Rect | null; zone: Rect }

export class HubScene extends Phaser.Scene {
  private floor = 0;
  private meta!: HubMeta;
  private player!: Phaser.GameObjects.Sprite;
  private px = 0;
  private py = 0;
  private placed: Placed[] = [];
  private stations: { station: Station; x: number; y: number; label: string; ref?: Placed; zone: Rect }[] = [];
  private walk: ([number, number] | undefined)[] = [];
  private near: (typeof this.stations)[number] | null = null;
  private label?: Phaser.GameObjects.BitmapText;
  private ui!: Phaser.GameObjects.Container;
  private actBtn!: Phaser.GameObjects.Container;
  private actTxt!: Phaser.GameObjects.BitmapText;
  private stick = { id: -1, bx: 0, by: 0, x: 0, y: 0 };
  private stickG!: Phaser.GameObjects.Graphics;
  private move = new Phaser.Math.Vector2();
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private modalOpen = false;
  private crystalsTxt!: Phaser.GameObjects.BitmapText;
  private crystalIcon?: Phaser.GameObjects.Image;
  private guideHint?: Phaser.GameObjects.BitmapText;
  private guideBg?: Phaser.GameObjects.Graphics;
  private ell = { cx: 0, cy: 0, rx: 0, ry: 0 };
  private stepT = 0;

  constructor() {
    super('hub');
  }

  init(data: { floor?: number }) {
    this.floor = data?.floor ?? 0;
    this.placed = [];
    this.stations = [];
    this.guideHint = undefined; this.guideBg = undefined;
    this.near = null;
    this.modalOpen = false;
    this.stick.id = -1;
  }

  create() {
    this.meta = this.cache.json.get('hub') as HubMeta;
    const room = this.meta.rooms[this.floor];
    const layout = FLOORS[this.floor];
    const W = this.scale.width, H = this.scale.height;
    this.cameras.main.setBackgroundColor('#140f1e');
    this.add.image(0, 0, `hub:room${this.floor + 1}`).setOrigin(0).setDepth(-1000);
    const [x0, y0, x1, y1] = room.floor;
    this.ell = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 + 2, rx: (x1 - x0) / 2 + 4, ry: (y1 - y0) / 2 + 2 };

    // walkable floor traced from the room art (tools/build_hub_walk.py): x -> [top, bottom]
    this.walk = [];
    if (room.walk) for (const [x, t, b] of room.walk) this.walk[x] = [t, b];
    else for (let x = room.floor[0]; x <= room.floor[2]; x++) this.walk[x] = [room.floor[1], room.floor[3]]; // older data: plain rect
    const house = this.textures.get('house');
    for (const f of layout.items) {
      let frame = `f${this.floor}_${f.f}`;
      if (f.sub) {
        const sub = `${frame}_${f.sub[0]}`;
        if (!house.has(sub)) { const b = house.get(frame); house.add(sub, 0, b.cutX, b.cutY + f.sub[0], b.cutWidth, f.sub[1]); }
        frame = sub;
      }
      const spr = this.add.image(f.x, f.y, 'house', frame).setOrigin(0.5, 1).setDepth(f.wall ? -500 : f.y).setFlipX(!!f.flip);
      const hw = spr.width / 2;
      let foot: Rect | null = null, zone: Rect;
      if (f.wall) {
        // hangs on the back wall: used from the floor in front of it, along its whole width
        zone = { x0: f.x - hw - 10, x1: f.x + hw + 10, y0: f.y - 4, y1: f.y + 34 };
      } else {
        const [l, r, d, front = 0] = f.fp ?? [-(hw - 2), hw - 2, Math.min(14, Math.round(spr.height * 0.4))];
        const [a, b] = f.flip ? [-r, -l] : [l, r];
        foot = { x0: f.x + a, x1: f.x + b, y0: f.y - d, y1: f.y + front };
        zone = { x0: foot.x0 - 14, x1: foot.x1 + 14, y0: foot.y0 - 12, y1: foot.y1 + 18 };
      }
      const p: Placed = { f, spr, sx: f.x, sy: f.y, foot, zone };
      this.placed.push(p);
      if (f.station) this.stations.push({ station: f.station, x: f.x, y: f.y, label: f.label ?? '', ref: p, zone });
    }
    // class beds glow if unlocked / selected
    for (const p of this.placed) {
      const st = p.f.station;
      if (!st?.startsWith('class:')) continue;
      const id = st.slice(6);
      if (!Save.profile.classes.includes(id)) p.spr.setTint(0x6a6478);
    }
    if (room.ladder) {
      const [lx0, ly0] = room.ladder;
      this.stations.push({ station: 'ladder', x: lx0, y: ly0, label: 'Ladder', zone: { x0: lx0 - 30, x1: lx0 + 30, y0: ly0 - 22, y1: ly0 + 26 } });
    }

    // player starts just in front of the ladder (or the nearest free spot)
    let lx = room.ladder ? room.ladder[0] : this.ell.cx, ly = room.ladder ? room.ladder[1] + 30 : this.ell.cy;
    for (let k = 0; k < 40 && !this.canStand(lx, ly); k++) ly += 2;
    this.px = lx; this.py = ly;
    const ranger = Save.profile.lastClass;
    this.player = this.add.sprite(lx, ly, 'wood', `players/${ranger}/idle_1`).setOrigin(0.5, 1);
    this.player.play(lookAnim(this.look(ranger), 'idle'));
    this.add.image(lx, ly, 'shadow').setAlpha(0.3).setName('pshadow');

    // camera: center small rooms, follow in big ones
    const cam = this.cameras.main;
    cam.setRoundPixels(true);
    cam.setBounds(Math.min(0, (room.w - W) / 2), Math.min(0, (room.h - H) / 2) - 10, Math.max(room.w, W), Math.max(room.h, H) + 10);
    cam.startFollow(this.player, true, 0.12, 0.12, 0, 10);

    this.buildUi();
    this.guide();
    checkTrophies();
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,LEFT,DOWN,RIGHT,E,SPACE') as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);
    Music.play('shop', 0);
    cam.fadeIn(250, 20, 15, 30);
    this.toast(layout.name);
  }

  private buildUi() {
    const W = this.scale.width, H = this.scale.height;
    const ins = cssInsets(), k = this.registry.get('gamePxPerCss') ?? 1;
    const S = { l: Math.round(ins.l * k) + 6, r: Math.round(ins.r * k) + 6, t: Math.round(ins.t * k) + 5, b: Math.round(ins.b * k) + 5 };
    this.ui = this.add.container(0, 0).setScrollFactor(0).setDepth(4000);
    const g = this.add.graphics();
    const title = `${this.floor + 1}F  ${FLOORS[this.floor].name}`;
    const fl = this.add.bitmapText(S.l + 6, S.t + 7, 'pixel', title).setOrigin(0, 0.5).setTint(0xffe14d);
    g.fillStyle(0x140f1e, 0.72).fillRoundedRect(S.l - 2, S.t - 3, fl.width + 16, 19, 5);
    this.crystalsTxt = this.add.bitmapText(W - S.r - 6, S.t + 7, 'pixel', String(Save.profile.crystals)).setOrigin(1, 0.5).setTint(0xd8a8ff);
    g.fillStyle(0x140f1e, 0.72).fillRoundedRect(W - S.r - 52, S.t - 3, 54, 19, 5);
    const ci = this.add.image(W - S.r - 12 - this.crystalsTxt.width, S.t + 6, 'wood', 'objects/energy_crystals/medium_energy_crystal/medium_energy_crystal_1');
    this.crystalIcon = ci;
    const home = button(this, S.l + 28, H - S.b - 14, 52, 20, 'Title', () => fadeTo(this, 'title'));
    const ring = this.add.image(0, 0, 'kenney', 'ui/ring_slate').setScale(2); // Kenney round button, 56px
    this.actTxt = this.add.bitmapText(0, 1, 'pixel', 'use').setOrigin(0.5);
    this.actBtn = this.add.container(W - S.r - 32, H - S.b - 34, [ring, this.actTxt]).setAlpha(0.45);
    this.stickG = this.add.graphics();
    this.ui.add([g, ci, this.crystalsTxt, fl, home, this.actBtn, this.stickG]);
    pinToScreen(this.ui);
    if (!isTouch()) this.actBtn.setVisible(false);
  }

  /** What a newer player should do next, or null: their first run, then their first Lab upgrade. */
  private nextGoal(): { floor: number; station: Station; here: string; away: string } | null {
    const P = Save.profile;
    if (P.stats.runs === 0) return { floor: 1, station: 'expedition', here: 'Tap the Expedition map to start a run', away: 'Climb the ladder to the Kitchen' };
    const cheapest = Math.min(...LAB.map((u) => u.costs[0]));
    if (Object.keys(P.lab).length === 0 && P.crystals >= cheapest) return { floor: 2, station: 'lab', here: 'Spend crystals at a Lab pod', away: 'Crystals to spend: climb to the Lab' };
    return null;
  }

  /** Guidance for newer players: an arrow over what to use next and one line of help. */
  private guide() {
    const goal = this.nextGoal();
    if (!goal) return;
    const W = this.scale.width, H = this.scale.height;
    const S = { b: Math.round(cssInsets().b * (this.registry.get('gamePxPerCss') ?? 1)) + 5 };
    const here = this.floor === goal.floor;
    const target = this.stations.find((s) => s.station === (here ? goal.station : 'ladder'));
    const hint = this.guideHint = this.add.bitmapText(Math.floor(W / 2), H - S.b - 8, 'pixel', here ? goal.here : goal.away).setOrigin(0.5, 1).setTint(0xffe14d).setScrollFactor(0).setDepth(4200).setMaxWidth(W - 150).setCenterAlign();
    const hw = Math.ceil(hint.width), hh = Math.ceil(hint.height);
    this.guideBg = this.add.graphics().setScrollFactor(0).setDepth(4199).fillStyle(0x140f1e, 0.8).fillRoundedRect(Math.floor(W / 2 - hw / 2 - 7), H - S.b - 8 - hh - 3, hw + 14, hh + 5, 4);
    this.tweens.add({ targets: hint, alpha: 0.6, duration: 800, yoyo: true, repeat: -1 });
    if (isTouch() && this.floor === 0 && Save.profile.stats.runs === 0) {
      const mv = this.add.bitmapText(Math.floor(W * 0.22), Math.round(H * 0.62), 'pixel', 'Drag here\nto move').setOrigin(0.5).setCenterAlign().setScrollFactor(0).setDepth(4200).setAlpha(0.8);
      this.time.delayedCall(6000, () => this.tweens.add({ targets: mv, alpha: 0, duration: 600, onComplete: () => mv.destroy() }));
    }
    if (!target) return;
    const ref = target.ref?.spr;
    const ay = ref ? ref.y - ref.height - 8 : target.y - 20; // ladder: right on top of its rails
    const arrow = this.add.triangle(target.x, ay, 0, 0, 14, 0, 7, 10, 0xffe14d).setDepth(3500).setStrokeStyle(2, 0x140f1e);
    this.tweens.add({ targets: arrow, y: ay - 5, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private toast(text: string) {
    const t = this.add.bitmapText(this.scale.width / 2, this.scale.height * 0.22, 'pixel', text).setOrigin(0.5).setScale(2).setScrollFactor(0).setDepth(4500);
    t.setAlpha(0);
    this.tweens.add({ targets: t, alpha: 1, duration: 200, yoyo: true, hold: 900, onComplete: () => t.destroy() });
  }

  // ---------- input ----------
  private onDown(p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[] = []) {
    Sfx.unlock();
    void lockLandscape();
    if (this.modalOpen || over.length) return; // tapped a button: don't also start the stick
    const a = this.actBtn;
    if (a.visible && (p.x - a.x) ** 2 + (p.y - a.y) ** 2 < 32 * 32) { this.activate(); return; }
    if (p.x < this.scale.width * 0.55 && this.stick.id === -1 && p.y > 24) this.stick = { id: p.id, bx: p.x, by: p.y, x: p.x, y: p.y };
    else if (p.x >= this.scale.width * 0.55 && p.y > 24 && this.near) this.activate();
  }
  private onMove(p: Phaser.Input.Pointer) {
    if (p.id !== this.stick.id) return;
    this.stick.x = p.x; this.stick.y = p.y;
    const R = 24;
    const dx = p.x - this.stick.bx, dy = p.y - this.stick.by, l = Math.hypot(dx, dy);
    if (l > R * 1.6) { this.stick.bx += (dx / l) * (l - R * 1.6); this.stick.by += (dy / l) * (l - R * 1.6); }
    const ddx = p.x - this.stick.bx, ddy = p.y - this.stick.by, l2 = Math.hypot(ddx, ddy);
    this.move.set(l2 < 3 ? 0 : ddx / l2, l2 < 3 ? 0 : ddy / l2).scale(Math.min(1, l2 / R));
    const k = l2 > R ? R / l2 : 1;
    this.stickG.clear().fillStyle(0x140f1e, 0.35).fillCircle(this.stick.bx, this.stick.by, R + 7).lineStyle(2, 0xe8e8f0, 0.5).strokeCircle(this.stick.bx, this.stick.by, R + 7)
      .fillStyle(0xe8e8f0, 0.75).fillCircle(this.stick.bx + ddx * k, this.stick.by + ddy * k, 10);
  }
  private onUp(p: Phaser.Input.Pointer) {
    if (p.id !== this.stick.id) return;
    this.stick.id = -1; this.move.reset(); this.stickG.clear();
  }

  // ---------- frame ----------
  update(_t: number, dtMs: number) {
    const dt = Math.min(dtMs, 50) / 1000;
    if (this.crystalsTxt.text !== String(Save.profile.crystals)) {
      this.crystalsTxt.setText(String(Save.profile.crystals));
      this.crystalIcon?.setX(this.crystalsTxt.x - this.crystalsTxt.width - 6);
    }
    if (this.modalOpen) return;
    const k = this.keys;
    const kv = new Phaser.Math.Vector2((k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0), (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0));
    const mv = kv.lengthSq() ? kv.normalize() : this.move;
    if (Phaser.Input.Keyboard.JustDown(k.E) || Phaser.Input.Keyboard.JustDown(k.SPACE)) this.activate();

    const sp = 72;
    const tryMove = (nx: number, ny: number) => this.canStand(nx, ny);
    const dx = mv.x * sp * dt, dy = mv.y * sp * dt;
    if (dx && tryMove(this.px + dx, this.py)) this.px += dx;
    if (dy && tryMove(this.px, this.py + dy)) this.py += dy;
    const moving = mv.lengthSq() > 0.02;
    const c = Save.profile.lastClass;
    const anim = lookAnim(this.look(c), moving ? 'walk' : 'idle');
    if (this.player.anims.currentAnim?.key !== anim) this.player.play(anim);
    if (mv.x < -0.05) this.player.setFlipX(true); else if (mv.x > 0.05) this.player.setFlipX(false);
    this.player.setPosition(Math.round(this.px), Math.round(this.py)).setDepth(this.py);
    (this.children.getByName('pshadow') as Phaser.GameObjects.Image)?.setPosition(Math.round(this.px), Math.round(this.py) - 1).setDepth(this.py - 50);
    if (moving) { this.stepT -= dt; if (this.stepT <= 0) { this.stepT = 0.3; } }

    // station: you're "at" it anywhere inside its zone; closest footprint wins
    let best: (typeof this.stations)[number] | null = null, bd = 1e9;
    for (const st of this.stations) {
      const z = st.zone;
      if (this.px < z.x0 || this.px > z.x1 || this.py < z.y0 || this.py > z.y1) continue;
      const f = st.ref?.foot ?? { x0: st.x, x1: st.x, y0: st.y, y1: st.y };
      const d = Math.hypot(Math.max(f.x0 - this.px, 0, this.px - f.x1), Math.max(f.y0 - this.py, 0, this.py - f.y1));
      if (d < bd) { bd = d; best = st; }
    }
    if (best !== this.near) {
      this.near = best;
      this.label?.destroy(); this.label = undefined;
      if (best) {
        const ref = best.ref?.spr;
        const ly = ref ? ref.y - ref.height - 4 : best.y - 26;
        this.label = this.add.bitmapText(Math.round(best.x), Math.round(ly), 'pixel', this.stationLabel(best.station, best.label)).setOrigin(0.5, 1).setDepth(3000).setTint(0xffe14d);
        Sfx.play('click', { vol: 0.4 });
      }
      this.actBtn.setAlpha(best ? 1 : 0.45);
      this.actTxt.setText(best ? (best.station === 'ladder' ? 'climb' : best.station.startsWith('class:') ? 'rest' : 'use') : 'use');
    }
    if (this.label) this.label.setY(this.label.y + Math.sin(_t / 200) * 0.05);
  }

  /** Can the player's feet stand here? Floor traced from the art, furniture footprints, ladder hole. */
  private canStand(nx: number, ny: number) {
    const FW = 5; // half-width of the feet
    for (const x of [nx - FW, nx, nx + FW]) {
      const c = this.walk[Math.round(x)];
      if (!c || ny < c[0] + 3 || ny > c[1] - 1) return false;
    }
    for (const p of this.placed) {
      const f = p.foot;
      if (f && nx + FW > f.x0 && nx - FW < f.x1 && ny + 1 > f.y0 && ny - 2 < f.y1) return false;
    }
    const lad = this.meta.rooms[this.floor].ladder;
    if (lad && ((nx - lad[0]) / 16) ** 2 + ((ny - lad[1]) / 10) ** 2 < 1) return false;
    return true;
  }

  private stationLabel(st: Station, fallback: string) {
    if (st.startsWith('class:')) {
      const c = classById.get(st.slice(6))!;
      return Save.profile.classes.includes(c.id) ? `${c.title}${Save.profile.lastClass === c.id ? ' (you)' : ''}` : `${c.title} - locked`;
    }
    if ((st === 'expedition' || st === 'grand') && Save.hasRun()) return `${fallback} (saved run!)`;
    return fallback;
  }

  // ---------- stations ----------
  private activate() {
    const st = this.near?.station;
    if (!st || this.modalOpen) return;
    if (st === 'ladder') return this.ladderMenu();
    if (st.startsWith('class:')) return this.classMenu(st.slice(6));
    switch (st) {
      case 'expedition': return this.expeditionMenu();
      case 'grand': return this.grandMenu();
      case 'records': return this.recordsMenu();
      case 'lab': return this.labMenu();
      case 'armory': return this.armoryMenu();
      case 'bestiary': return this.bestiaryMenu();
      case 'settings': return this.settingsMenu();
      case 'training': return this.dummy();
      case 'daily': return this.dailyMenu();
    }
  }

  /** `refresh` re-opens a menu in place (paging, toggles) without the pop-in animation and sound. */
  private open(w: number, h: number, title: string, build: (c: Phaser.GameObjects.Container, w: number, h: number) => void, refresh = false) {
    this.modalOpen = true;
    this.move.reset(); this.stick.id = -1; this.stickG.clear();
    if (!refresh) Sfx.play('uiOpen');
    const W = this.scale.width, H = this.scale.height;
    this.guideHint?.setVisible(false); this.guideBg?.setVisible(false); // guidance hides under popups
    const m = modal(this, Math.min(w, W - 16), Math.min(h, H - 28), title, build, () => { this.modalOpen = false; this.guideHint?.setVisible(true); this.guideBg?.setVisible(true); }, !refresh);
    return m;
  }

  private ladderMenu() {
    const m = this.open(232, 44 + FLOORS.length * 25, 'Ladder', (c, _w, h) => {
      FLOORS.forEach((f, i) => {
        const cur = i === this.floor;
        const suggest = this.nextGoal()?.floor === i && !cur;
        c.add(button(this, 0, -h / 2 + 34 + i * 25, 204, 20, `${i + 1}F  ${f.name}${cur ? '  (here)' : suggest ? '  - start here' : ''}`, () => {
          m.close();
          if (cur) return;
          Sfx.play('stairs');
          this.cameras.main.fadeOut(220, 20, 15, 30);
          this.cameras.main.once('camerafadeoutcomplete', () => this.scene.restart({ floor: i }));
        }, { color: cur ? 0x3d3352 : suggest ? 0x2f5a3a : undefined }));
      });
    });
  }

  /** How a ranger looks in the house: with the suit they'll start runs in. */
  private look(ranger: string) { return { ranger, suit: Math.min(Save.profile.suitPref?.[ranger] ?? 0, suitUnlocked(ranger)) }; }

  private classMenu(id: string, refresh = false) {
    const c = classById.get(id)!;
    const P = Save.profile;
    const owned = P.classes.includes(id);
    const suitMax = owned ? suitUnlocked(id) : 0;
    // size the window to its wrapped text so the description never runs into the footer
    const MW = 300, tw0 = Math.min(MW, this.scale.width - 16) - 82;
    const measure = (t: string) => { const b = this.add.bitmapText(0, 0, 'pixel', t).setMaxWidth(tw0); const hh = b.height; b.destroy(); return hh; };
    const textH = measure('Passive') + 1 + measure(c.passive) + 7 + 14 + measure(c.skillDesc) + 4;
    const footH = owned ? (suitMax ? 80 : 54) : 48;
    const MH = Math.max(owned ? 150 : 140, 26 + Math.max(textH, 100) + footH);
    const m = this.open(MW, MH, `${c.title} - ${c.name}`, (body, w, h) => {
      const top = -h / 2 + 26;
      const lx = -w / 2 + 34;
      // portrait + stat rows
      const spr = this.add.sprite(lx, top + 42, 'wood', `players/${id}/idle_1`).setScale(2).setOrigin(0.5, 1);
      spr.play(lookAnim(this.look(id), 'idle'));
      if (!owned) spr.setTint(0x5a5468);
      body.add(spr);
      const stats: [string, number, number][] = [['hud/heath_point_icon', c.hp, 0xff7a6b], ['hud/helmet_armor_icon', c.armor, 0xc8d0e0], ['hud/energy_icon', c.energy, 0x7ad8ff]];
      stats.forEach(([icon, v, col], i) => {
        const y = top + 54 + i * 15;
        body.add(this.add.image(lx - 10, y, 'wood', icon));
        body.add(this.add.bitmapText(lx + 2, y + 1, 'pixel', String(v)).setOrigin(0, 0.5).setTint(col));
      });
      // text column, laid out by measured heights so nothing overlaps
      const tx = -w / 2 + 70, tw = w - 82;
      let y = top;
      const line = (text: string, tint: number, gap = 2) => {
        const t = this.add.bitmapText(tx, y, 'pixel', text).setTint(tint).setMaxWidth(tw);
        body.add(t);
        y += t.height + gap;
      };
      line('Passive', 0xffe14d, 1);
      line(c.passive, 0xe8e8f0, 7);
      const skIcon = this.add.image(tx + 7, y + 4, 'wood', ({ red: 'power_ups/fire_chance_for_fire_bullets', blu: 'power_ups/energy_barrier_when_armor_get_broke', green: 'power_ups/poison_chance_for_poison_bullets', yellow: 'power_ups/increase_acuraci_and_critical', purple: 'power_ups/if_get_hit_can_teleport', grey: 'power_ups/extra_weapons' } as Record<string, string>)[id]);
      body.add(skIcon);
      const sk = this.add.bitmapText(tx + 18, y, 'pixel', `${c.skill}  (${c.cooldown}s cooldown)`).setTint(0x7ad8ff);
      body.add(sk);
      y += Math.max(sk.height, 11) + 3;
      line(c.skillDesc, 0xe8e8f0, 4);
      const btnY = h / 2 - 20;
      if (owned) {
        // mastery reward: start runs in a power suit
        if (suitMax) {
          const pref = Math.min(P.suitPref[id] ?? 0, suitMax);
          body.add(this.add.bitmapText(-w / 2 + 16, btnY - 41, 'pixel', 'Start in:').setOrigin(0, 0.5).setTint(0xb8b0c8));
          ['Normal', 'Super', 'Ultra'].slice(0, suitMax + 1).forEach((label, k) => {
            body.add(button(this, -w / 2 + 116 + k * 68, btnY - 42, 62, 20, label, () => {
              P.suitPref[id] = k; Save.saveProfile(); m.close(); this.classMenu(id, true);
              if (P.lastClass === id) this.player.play(lookAnim(this.look(id), 'idle'));
            }, { color: k === pref ? 0x2f5a3a : undefined, textColor: k === pref ? 0xffffff : 0xb8b0c8 }));
          });
        }
        // which runs this ranger has beaten
        const exp = P.classClears.includes(`${id}:expedition`), gr = P.classClears.includes(`${id}:grand`);
        const a = this.add.bitmapText(-4, btnY - 20, 'pixel', `Expedition ${exp ? 'cleared' : 'not yet'}`).setOrigin(1, 0.5).setTint(exp ? 0x8fd14f : 0x6a6478);
        const b = this.add.bitmapText(4, btnY - 20, 'pixel', `Grand Tour ${gr ? 'cleared' : 'not yet'}`).setOrigin(0, 0.5).setTint(gr ? 0xffe14d : 0x6a6478);
        body.add([a, b]);
        const sel = P.lastClass === id;
        body.add(button(this, 0, btnY, 120, 20, sel ? 'Selected' : 'Choose this ranger', () => {
          P.lastClass = id; Save.saveProfile(); Sfx.play('levelUp');
          this.player.play(lookAnim(this.look(id), 'idle'));
          m.close(); this.near = null;
        }, { disabled: sel }));
      } else {
        const can = P.crystals >= c.cost;
        body.add(button(this, 0, btnY, 150, 20, `Unlock for ${c.cost} crystals`, () => {
          P.crystals -= c.cost; P.classes.push(id); P.lastClass = id; Save.saveProfile(); checkTrophies();
          Sfx.play('levelUp');
          m.close(); this.scene.restart({ floor: this.floor });
        }, { disabled: !can, color: 0x4a2f62 }));
        if (!can) body.add(this.add.bitmapText(0, btnY - 23, 'pixel', `You have ${P.crystals}. Earn crystals on runs.`).setOrigin(0.5).setTint(0x8a8498));
      }
    }, refresh);
  }

  private startRun(mode: 'expedition' | 'grand', tier: number, daily = false) {
    // an abandoned run still pays out what it earned, like a death
    const old = loadSavedRun();
    if (old && !old.banked) {
      const P = Save.profile;
      P.crystals += Math.round(old.crystals * (TIERS[old.tier]?.reward ?? 1));
      P.stats.kills += old.kills; P.stats.coins += old.coins; P.stats.time += old.time; P.stats.deaths++;
    }
    Save.clearRun();
    Run.s = daily ? newDailyRun() : newRun(Save.profile.lastClass, mode, tier);
    Save.profile.stats.runs++;
    Save.saveProfile();
    Save.saveRun(Run.s);
    fadeTo(this, 'overworld');
  }

  private continueRun() {
    const r = loadSavedRun();
    if (!r) return;
    Run.s = r;
    fadeTo(this, r.atMap ? 'overworld' : 'game', { fresh: false });
  }

  private tierPicker(mode: 'expedition' | 'grand', title: string) {
    const P = Save.profile;
    const maxTier = P.tiers[mode] ?? 0;
    let tier = Math.min(maxTier, (this.registry.get(`tier:${mode}`) as number) ?? maxTier);
    const m = this.open(310, 186, title, (body, _w, h) => {
      const saved = loadSavedRun();
      const top = -h / 2 + 30;
      const name = this.add.bitmapText(0, top + 10, 'pixel', '').setOrigin(0.5).setScale(2);
      const mods = this.add.bitmapText(0, top + 28, 'pixel', '').setOrigin(0.5, 0).setMaxWidth(280).setCenterAlign();
      const refresh = () => {
        const t = TIERS[tier];
        name.setText(`Tier ${tier + 1}: ${t.name}`).setTint(tier === 0 ? 0xffffff : tier < 5 ? 0xffa33a : 0xff5050);
        // this tier's new rule, then how many it inherits: always fits in 3 lines
        const inherited = tier > 1 ? `\n+ the ${tier - 1} rule${tier > 2 ? 's' : ''} of lower tiers` : '';
        mods.setText(`${tier === 0 ? t.mod : 'New: ' + t.mod}${inherited}\nCrystals x${t.reward}`);
        mods.setTint(0xe8e8f0);
      };
      refresh();
      body.add([name, mods]);
      const left = button(this, -130, top + 10, 30, 22, '<', () => { if (tier <= 0) { Sfx.play('noEnergy'); return; } tier--; this.registry.set(`tier:${mode}`, tier); refresh(); arrows(); });
      const right = button(this, 130, top + 10, 30, 22, '>', () => {
        if (tier >= maxTier) { Sfx.play('noEnergy'); return; }
        tier++; this.registry.set(`tier:${mode}`, tier); refresh(); arrows();
      });
      const arrows = () => { left.setAlpha(tier > 0 ? 1 : 0.35); right.setAlpha(tier < maxTier ? 1 : 0.35); };
      arrows();
      body.add([left, right]);
      const cls = classById.get(P.lastClass)!;
      const who = this.add.bitmapText(0, h / 2 - 58, 'pixel', `Ranger: ${cls.title}  (change in Bedroom)`).setOrigin(0.5).setTint(0xb8b0c8);
      body.add(who);
      if (saved) body.add(this.add.bitmapText(0, h / 2 - 44, 'pixel', `Saved run: ${runLabel(saved)}, tier ${saved.tier + 1}`).setOrigin(0.5).setTint(0x8fd14f));
      else if (maxTier < TIERS.length - 1) body.add(this.add.bitmapText(0, h / 2 - 44, 'pixel', `Clear tier ${maxTier + 1} to unlock tier ${maxTier + 2}`).setOrigin(0.5).setTint(0x8a8498));
      const by = h / 2 - 21;
      if (saved) {
        body.add(button(this, -62, by, 116, 20, 'Continue saved', () => { m.close(); this.continueRun(); }, { color: 0x2f5a3a }));
        // starting over abandons the saved run: ask once
        let armed = false;
        const nb = button(this, 62, by, 116, 20, 'New run', () => {
          if (!armed) { armed = true; (nb.getData('label') as Phaser.GameObjects.BitmapText).setText('Abandon saved?').setTint(0xff8a7a); Sfx.play('noEnergy', { vol: 0.5 }); return; }
          m.close(); this.startRun(mode, tier);
        });
        body.add(nb);
      } else body.add(button(this, 0, by, 130, 20, 'Start run', () => { m.close(); this.startRun(mode, tier); }, { color: 0x2f5a3a }));
    });
  }

  private dailyMenu() {
    const P = Save.profile, d = dailyInfo(), cls = classById.get(d.ranger)!;
    const today = P.daily && P.daily.date === d.key ? P.daily : null;
    const m = this.open(304, 176, `Daily Run   ${d.key}`, (body, w, h) => {
      const top = -h / 2 + 30;
      const spr = this.add.sprite(-w / 2 + 34, top + 40, 'wood', `players/${d.ranger}/idle_1`).setScale(2).setOrigin(0.5, 1);
      spr.play(`wood:players/${d.ranger}/idle`);
      body.add(spr);
      const tx = -w / 2 + 66;
      body.add(this.add.bitmapText(tx, top, 'pixel', `${cls.title}   Tier ${d.tier + 1}`).setTint(0xffe14d));
      body.add(this.add.bitmapText(tx, top + 14, 'pixel', `Rule: ${d.mod.name}`).setTint(0x7ad8ff));
      body.add(this.add.bitmapText(tx, top + 26, 'pixel', d.mod.desc).setTint(0xe8e8f0));
      body.add(this.add.bitmapText(tx, top + 42, 'pixel', 'Same run for everyone today.\nA new one tomorrow.').setTint(0x8a8498));
      body.add(this.add.bitmapText(0, h / 2 - 42, 'pixel', today ? `Today's best: ${today.best} floors   (${today.tries} ${today.tries === 1 ? 'try' : 'tries'})` : 'Not played yet today').setOrigin(0.5).setTint(today ? 0x8fd14f : 0xb8b0c8));
      const saved = loadSavedRun();
      let armed = false;
      const go = button(this, 0, h / 2 - 21, 160, 20, 'Start daily run', () => {
        if (saved && !armed) { armed = true; (go.getData('label') as Phaser.GameObjects.BitmapText).setText('Abandon saved run?').setTint(0xff8a7a); Sfx.play('noEnergy', { vol: 0.5 }); return; }
        m.close(); this.startRun('expedition', d.tier, true);
      }, { color: 0x2f5a3a });
      body.add(go);
    });
  }

  private expeditionMenu() {
    this.tierPicker('expedition', 'Expedition');
  }

  private grandMenu() {
    const P = Save.profile;
    if ((P.tiers.expedition ?? 0) < 3) {
      this.open(240, 100, 'Grand Tour', (body, _w, h) => {
        body.add(this.add.bitmapText(0, -h / 2 + 34, 'pixel', 'Every biome. One run. No mercy.').setOrigin(0.5).setTint(0xffe14d));
        body.add(this.add.bitmapText(0, -h / 2 + 52, 'pixel', 'Clear an Expedition on Tier 3\nto unlock the Grand Tour.').setOrigin(0.5, 0).setCenterAlign().setTint(0xb8b0c8));
      });
      return;
    }
    this.tierPicker('grand', 'Grand Tour');
  }

  private recordsMenu(refresh = false) {
    const P = Save.profile, s = P.stats;
    const mins = Math.floor(s.time / 60);
    const m = this.open(260, 222, 'Records', (body, _w, h) => {
      const rows: [string, string][] = [
        ['Runs', String(s.runs)], ['Deaths', String(s.deaths)], ['Enemies defeated', String(s.kills)], ['Biomes cleared', String(s.biomes)],
        ['Deepest floor', String(s.bestFloor)], ['Coins collected', String(s.coins)], ['Time played', `${Math.floor(mins / 60)}h ${mins % 60}m`],
        ['Bosses defeated', `${P.bosses.length}/${Object.keys(BOSSES).length}`], ['Highest tier', `${(P.tiers.expedition ?? 0) + 1}`],
        ['Best combo', `x${s.bestCombo ?? 0}`], ['Most damage in a run', String(s.bestDmg ?? 0)], ['Potions drunk', String(s.potions ?? 0)], ['Secret doors opened', String(s.secrets ?? 0)],
      ];
      rows.forEach(([k, v], i) => {
        const y = -h / 2 + 25 + i * 12;
        body.add(this.add.bitmapText(-112, y, 'pixel', k).setTint(0xb8b0c8));
        body.add(this.add.bitmapText(112, y, 'pixel', v).setOrigin(1, 0));
      });
      body.add(button(this, 0, h / 2 - 21, 160, 20, `Trophies  ${P.trophies.length}/${TROPHIES.length}`, () => { m.close(); this.trophiesMenu(0); }, { color: 0x4a3f22, textColor: 0xffe14d }));
    }, refresh);
  }

  private trophiesMenu(page = 0, refresh = false) {
    const P = Save.profile, per = 10, pages = Math.ceil(TROPHIES.length / per);
    const m = this.open(410, 212, `Trophies  ${P.trophies.length}/${TROPHIES.length}`, (body, w, h) => {
      const colW = (w - 16) / 2, rowH = 29;
      TROPHIES.slice(page * per, page * per + per).forEach((t, i) => {
        const got = P.trophies.includes(t.id);
        const x = -w / 2 + 8 + (i % 2) * colW, y = -h / 2 + 25 + Math.floor(i / 2) * rowH;
        const g = this.add.graphics().fillStyle(got ? 0x3d3a22 : 0x2f2a3d, 1).fillRoundedRect(x, y, colW - 6, rowH - 3, 3);
        body.add(g);
        body.add(this.add.bitmapText(x + 5, y + 2, 'pixel', t.name).setTint(got ? 0xffe14d : 0x9a94a8));
        body.add(this.add.bitmapText(x + 5, y + 13, 'pixel', t.desc).setTint(got ? 0xe8e8f0 : 0x6a6478));
        body.add(this.add.bitmapText(x + colW - 12, y + 2, 'pixel', got ? 'done' : `+${t.reward}`).setOrigin(1, 0).setTint(got ? 0x8fd14f : 0xd8a8ff));
      });
      body.add(button(this, -46, h / 2 - 20, 32, 20, '<', () => { m.close(); this.trophiesMenu((page - 1 + pages) % pages, true); }));
      body.add(this.add.bitmapText(0, h / 2 - 19, 'pixel', `${page + 1}/${pages}`).setOrigin(0.5).setTint(0xb8b0c8));
      body.add(button(this, 46, h / 2 - 20, 32, 20, '>', () => { m.close(); this.trophiesMenu((page + 1) % pages, true); }));
      body.add(button(this, w / 2 - 54, h / 2 - 20, 70, 20, 'Records', () => { m.close(); this.recordsMenu(true); }));
    }, refresh);
  }

  private labMenu(refresh = false) {
    const P = Save.profile;
    const m = this.open(400, 210, `Lab upgrades   (${P.crystals} crystals)`, (body, w, h) => {
      const colW = (w - 16) / 2, rowH = 44;
      LAB.forEach((u, i) => {
        const col = i % 2, row = Math.floor(i / 2);
        const x = -w / 2 + 8 + col * colW, y = -h / 2 + 25 + row * rowH;
        const lvl = P.lab[u.id] ?? 0, max = u.costs.length;
        const maxed = lvl >= max, cost = maxed ? 0 : u.costs[lvl];
        const g = this.add.graphics();
        g.fillStyle(maxed ? 0x2f4a3a : 0x3d3352, 1).fillRoundedRect(x, y, colW - 6, rowH - 4, 4);
        body.add(g);
        const ic = this.add.image(x + 12, y + 20, u.icon[0], u.icon[1]);
        if (ic.width > 18 || ic.height > 18) ic.setScale(0.5); // a few icons are 32px: keep them inside their slot
        body.add(ic);
        const name = this.add.bitmapText(x + 26, y + 3, 'pixel', u.name).setTint(0xffe14d);
        body.add(name);
        for (let k = 0; k < max; k++) g.fillStyle(k < lvl ? 0x8fd14f : 0x140f1e, 1).fillRect(x + 28 + name.width + 2 + k * 5, y + 6, 3, 4);
        body.add(this.add.bitmapText(x + 26, y + 16, 'pixel', u.desc).setTint(0xd8d0e8).setMaxWidth(colW - 72));
        body.add(button(this, x + colW - 30, y + 20, 42, 20, maxed ? 'MAX' : String(cost), () => {
          P.crystals -= cost; P.lab[u.id] = lvl + 1; Save.saveProfile(); Sfx.play('levelUp'); checkTrophies();
          m.close(); this.labMenu(true);
        }, { disabled: maxed || P.crystals < cost }));
      });
    }, refresh);
  }

  private armoryMenu(page = 0, refresh = false) {
    const P = Save.profile;
    const per = 84, pages = Math.ceil(WEAPONS.length / per);
    const m = this.open(310, 196, `Weapon rack  ${P.seenWeapons.length}/${WEAPONS.length}`, (body, w, h) => {
      const cols = 12, cw = (w - 12) / cols, ch = 19;
      WEAPONS.slice(page * per, page * per + per).forEach((wd, i) => {
        const x = -w / 2 + 6 + (i % cols) * cw + cw / 2, y = -h / 2 + 32 + Math.floor(i / cols) * ch;
        const seen = P.seenWeapons.includes(wd.id);
        const img = this.add.image(x, y, wd.pack, wd.frame);
        if (img.width > cw - 2 || img.height > ch - 3) img.setScale(0.5);
        if (!seen) img.setTintFill(0x3d3352);
        body.add(img);
        if (seen) body.add(this.add.rectangle(x, y + ch / 2 - 2, cw - 6, 1, RARITY_COLORS[wd.rarity]));
      });
      if (pages > 1) {
        body.add(this.add.bitmapText(0, h / 2 - 19, 'pixel', `${page + 1}/${pages}`).setOrigin(0.5).setTint(0xb8b0c8));
        body.add(button(this, -46, h / 2 - 20, 32, 20, '<', () => { m.close(); this.armoryMenu((page - 1 + pages) % pages, true); }));
        body.add(button(this, 46, h / 2 - 20, 32, 20, '>', () => { m.close(); this.armoryMenu((page + 1) % pages, true); }));
      }
    }, refresh);
  }

  private bestiaryMenu(page = 0, refresh = false) {
    const P = Save.profile;
    const all = [...ENEMIES.map((e) => ({ id: e.id, pack: e.pack, idle: e.idle, name: e.name })), ...Object.values(BOSSES).map((b) => ({ id: b.id, pack: b.pack, idle: b.idle, name: b.name }))];
    const known = (id: string) => P.seenEnemies.includes(id) || P.bosses.includes(id);
    const seen = all.filter((e) => known(e.id)).length;
    const per = 24, pages = Math.ceil(all.length / per);
    const m = this.open(320, 196, `Bestiary  ${seen}/${all.length}`, (body, w, h) => {
      const cols = 8, cw = (w - 12) / cols, ch = 48;
      all.slice(page * per, page * per + per).forEach((e, i) => {
        const x = -w / 2 + 6 + (i % cols) * cw + cw / 2, y = -h / 2 + 52 + Math.floor(i / cols) * ch;
        const k = known(e.id);
        const frames = this.textures.get(e.pack).getFrameNames();
        const fr = frames.includes(`${e.idle}_1`) ? `${e.idle}_1` : frames.find((f) => f.startsWith(e.idle)) ?? frames[0];
        const img = this.add.image(x, y, e.pack, fr).setOrigin(0.5, 1);
        if (img.height > 44 || img.width > cw + 6) img.setScale(0.5); // halving keeps pixels clean
        if (!k) img.setTintFill(0x3d3352);
        body.add(img);
        body.add(this.add.bitmapText(x, y + 3, 'pixel', k ? e.name : '???').setOrigin(0.5, 0).setMaxWidth(cw - 2).setCenterAlign().setTint(k ? 0xd8d0e8 : 0x6a6478));
      });
      body.add(this.add.bitmapText(0, h / 2 - 19, 'pixel', `${page + 1}/${pages}`).setOrigin(0.5).setTint(0xb8b0c8));
      body.add(button(this, -46, h / 2 - 20, 32, 20, '<', () => { m.close(); this.bestiaryMenu((page - 1 + pages) % pages, true); }));
      body.add(button(this, 46, h / 2 - 20, 32, 20, '>', () => { m.close(); this.bestiaryMenu((page + 1) % pages, true); }));
    }, refresh);
  }

  private settingsMenu(refresh = false) {
    const P = Save.profile;
    const m = this.open(372, 222, 'Settings', (body, _w, h) => {
      const opts: [string, keyof typeof P.settings][] = [['Sound effects', 'sfx'], ['Music', 'music'], ['Vibration', 'haptics'], ['Screen shake', 'shake'], ['Left-handed controls', 'lefty']];
      opts.forEach(([label, key], i) => {
        const y = -h / 2 + 32 + i * 25;
        body.add(this.add.bitmapText(-140, y, 'pixel', label).setOrigin(0, 0.5));
        body.add(button(this, 110, y, 58, 20, P.settings[key] ? 'On' : 'Off', () => {
          P.settings[key] = !P.settings[key]; Save.saveProfile(); applySettings(); Sfx.play('uiToggle');
          m.close(); this.settingsMenu(true);
        }, { color: P.settings[key] ? 0x2f5a3a : 0x5a2f3a }));
      });
      let armed = false;
      const reset = button(this, 0, h / 2 - 60, 170, 20, 'Reset all progress', () => {
        if (!armed) { armed = true; (reset.getData('label') as Phaser.GameObjects.BitmapText).setText('Tap again to confirm'); return; }
        Save.resetAll(); applySettings(); m.close(); this.scene.restart({ floor: this.floor });
      }, { color: 0x5a2f3a });
      body.add(reset);
      body.add(this.add.bitmapText(0, h / 2 - 27, 'pixel', 'Art: Alb_Pixel  -  UI: Kenney\nFont: BoldPixels by YukiPixels (CC BY-SA 4.0)').setOrigin(0.5).setCenterAlign().setTint(0x8a8498));
    }, refresh);
  }

  private dummy() {
    const p = this.near?.ref;
    if (!p) return;
    Sfx.play('hit');
    this.tweens.add({ targets: p.spr, angle: { from: -12, to: 0 }, duration: 300, ease: 'Elastic.easeOut' });
    const n = 1 + Math.floor(Math.random() * 9);
    const t = this.add.bitmapText(p.sx, p.sy - 24, 'pixel', String(n)).setOrigin(0.5).setDepth(3000).setTint(n > 7 ? 0xffd23f : 0xffffff);
    this.tweens.add({ targets: t, y: t.y - 14, alpha: 0, duration: 600, onComplete: () => t.destroy() });
  }
}

/** Push saved settings into the audio engines (and haptics flag). */
export function applySettings() {
  const s = Save.profile.settings;
  Sfx.muted = !s.sfx;
  Music.setMuted(!s.music);
  Haptics.on = s.haptics;
  Fx.shakeOn = s.shake;
}
