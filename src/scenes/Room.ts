import Phaser from 'phaser';
import { Grid, T } from '../map/grid';
import { generateRoom } from '../map/generate';
import { placeDecor, renderDecor, renderTerrain, type Ctx2D } from '../map/render';
import { TERRAIN } from '../map/tilesets';
import { Joystick } from '../input/Joystick';

const S = 16;
const SPEED = 80; // px/s
const HALF_W = 5, BOX_H = 6; // player collision box at the feet

export class RoomScene extends Phaser.Scene {
  private grid!: Grid;
  private player!: Phaser.GameObjects.Sprite;
  private stick!: Joystick;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private biome = 'wood';
  private seed = 1;

  constructor() {
    super('room');
  }

  init(data: { biome: string; seed: number }) {
    this.biome = data.biome;
    this.seed = data.seed;
  }

  create() {
    const spec = TERRAIN[this.biome];
    // rooms always at least fill the screen (wide phones show ~40 tiles across)
    const w = Math.max(34, Math.ceil(this.scale.width / S) + 2);
    const h = Math.max(22, Math.ceil(this.scale.height / S) + 2);
    this.grid = generateRoom({ w, h, seed: this.seed, islands: Math.round((w * h) / 190), bites: Math.round((w + h) / 9), pits: 2 });
    const g = this.grid;

    // bake terrain + decor into one texture
    const key = `room:${this.seed}`;
    if (this.textures.exists(key)) this.textures.remove(key);
    const tex = this.textures.createCanvas(key, g.w * S, g.h * S)!;
    const src = this.textures.get(`tiles:${this.biome}`).getSourceImage();
    const ctx = tex.getContext() as unknown as Ctx2D;
    renderTerrain(ctx, src, g, spec);
    renderDecor(ctx, src, placeDecor(g, spec, this.seed));
    tex.refresh();
    this.add.image(0, 0, key).setOrigin(0).setDepth(-1000);

    const spawn = this.findSpawn();
    this.player = this.add.sprite(spawn.x, spawn.y, 'wood', 'players/blu/idle_1').setOrigin(0.5, 1);
    this.player.play('wood:players/blu/idle');

    const cam = this.cameras.main;
    cam.setBounds(0, 0, g.w * S, g.h * S);
    cam.startFollow(this.player, true, 0.2, 0.2);

    this.stick = new Joystick(this);
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,LEFT,DOWN,RIGHT,R') as Record<string, Phaser.Input.Keyboard.Key>;
    this.keys.R.on('down', () => this.reroll());

    // dev: reroll button (top-right) to inspect many generated rooms
    const btn = this.add.text(0, 0, '↻ new room', { fontFamily: 'monospace', fontSize: '10px', color: '#fff', backgroundColor: '#0008', padding: { x: 4, y: 3 } })
      .setScrollFactor(0).setDepth(1001).setInteractive();
    const place = () => btn.setPosition(this.scale.width - btn.width - 4, 4);
    place();
    this.scale.on('resize', place);
    this.events.once('shutdown', () => this.scale.off('resize', place));
    btn.on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); this.reroll(); });
  }

  private reroll() {
    this.scene.restart({ biome: this.biome, seed: (Math.random() * 1e9) | 0 });
  }

  /** Floor cell nearest the room center with a clear 2x2 area. */
  private findSpawn() {
    const g = this.grid;
    let best = { x: g.w * 8, y: g.h * 8 }, bd = Infinity;
    for (let y = 0; y < g.h - 1; y++)
      for (let x = 0; x < g.w - 1; x++) {
        if (g.get(x, y) !== T.FLOOR || g.get(x + 1, y) !== T.FLOOR || g.get(x, y + 1) !== T.FLOOR || g.get(x + 1, y + 1) !== T.FLOOR) continue;
        const d = (x - g.w / 2) ** 2 + (y - g.h / 2) ** 2;
        if (d < bd) { bd = d; best = { x: (x + 1) * S, y: (y + 1) * S + 4 }; }
      }
    return best;
  }

  private solidAt(px: number, py: number) {
    return this.grid.get(Math.floor(px / S), Math.floor(py / S)) !== T.FLOOR;
  }

  private boxHits(x: number, y: number) {
    const l = x - HALF_W, r = x + HALF_W - 0.01, t = y - BOX_H, b = y - 0.01;
    return this.solidAt(l, t) || this.solidAt(r, t) || this.solidAt(l, b) || this.solidAt(r, b);
  }

  update(_t: number, dtMs: number) {
    const dt = Math.min(dtMs, 50) / 1000;
    const k = this.keys;
    const v = new Phaser.Math.Vector2(
      (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0),
      (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0),
    );
    if (v.lengthSq() > 0) v.normalize();
    else v.copy(this.stick.vec);

    const p = this.player;
    const dx = v.x * SPEED * dt, dy = v.y * SPEED * dt;
    // axis-separated movement so the player slides along walls
    if (dx && !this.boxHits(p.x + dx, p.y)) p.x += dx;
    if (dy && !this.boxHits(p.x, p.y + dy)) p.y += dy;

    const moving = v.lengthSq() > 0.01;
    if (v.x < -0.05) p.setFlipX(true);
    else if (v.x > 0.05) p.setFlipX(false);
    const anim = moving ? 'wood:players/blu/walk' : 'wood:players/blu/idle';
    if (p.anims.currentAnim?.key !== anim) p.play(anim);
    p.setDepth(p.y);
  }
}
