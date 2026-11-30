import Phaser from 'phaser';

/**
 * Pixel-exact 9-slice built from plain Images (works in both WebGL and Canvas, unlike Phaser's
 * WebGL-only NineSlice). Corners stay 1:1; edges and centre stretch. The sub-frames are added to the
 * atlas texture once per piece and reused.
 */
export interface SliceSpec { key: string; frame: string; l: number; r: number; t: number; b: number }

export const KENNEY = {
  frameWood: { key: 'kenney', frame: 'ui/frame_wood', l: 10, r: 10, t: 10, b: 10 },
  frameSlate: { key: 'kenney', frame: 'ui/frame_slate', l: 10, r: 10, t: 10, b: 10 },
  ribbon: { key: 'kenney', frame: 'ui/ribbon', l: 30, r: 30, t: 10, b: 5 },
  btnSlate: { key: 'kenney', frame: 'ui/btn_slate', l: 3, r: 3, t: 3, b: 3 },
  btnRed: { key: 'kenney', frame: 'ui/btn_red', l: 3, r: 3, t: 3, b: 3 },
  btnParch: { key: 'kenney', frame: 'ui/btn_parch', l: 3, r: 3, t: 3, b: 3 },
  cardSlate: { key: 'kenney', frame: 'ui/card_slate', l: 4, r: 4, t: 4, b: 4 },
  cardWood: { key: 'kenney', frame: 'ui/card_wood', l: 4, r: 4, t: 4, b: 4 },
} satisfies Record<string, SliceSpec>;

function pieces(scene: Phaser.Scene, s: SliceSpec) {
  const tex = scene.textures.get(s.key);
  const base = tex.get(s.frame);
  const id = `${s.frame}@9`;
  if (!tex.has(`${id}0`)) {
    const W = base.cutWidth, H = base.cutHeight;
    const xs = [0, s.l, W - s.r, W], ys = [0, s.t, H - s.b, H];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      tex.add(`${id}${j * 3 + i}`, base.sourceIndex, base.cutX + xs[i], base.cutY + ys[j], Math.max(1, xs[i + 1] - xs[i]), Math.max(1, ys[j + 1] - ys[j]));
    }
  }
  return id;
}

export class Slice9 extends Phaser.GameObjects.Container {
  private parts: Phaser.GameObjects.Image[] = [];
  constructor(scene: Phaser.Scene, x: number, y: number, private spec: SliceSpec, w: number, h: number) {
    super(scene, x, y);
    const id = pieces(scene, spec);
    for (let k = 0; k < 9; k++) this.parts.push(scene.add.image(0, 0, spec.key, `${id}${k}`).setOrigin(0, 0));
    this.add(this.parts);
    this.resize(w, h);
    scene.add.existing(this);
  }

  /** Centred on (x, y) like the rounded rects it replaces. */
  resize(w: number, h: number) {
    const s = this.spec;
    w = Math.max(Math.round(w), s.l + s.r + 1); h = Math.max(Math.round(h), s.t + s.b + 1);
    const x0 = -Math.floor(w / 2), y0 = -Math.floor(h / 2);
    const cw = [s.l, w - s.l - s.r, s.r], ch = [s.t, h - s.t - s.b, s.b];
    const cx = [x0, x0 + s.l, x0 + w - s.r], cy = [y0, y0 + s.t, y0 + h - s.b];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const p = this.parts[j * 3 + i];
      p.setPosition(cx[i], cy[j]).setScale(cw[i] / p.frame.cutWidth, ch[j] / p.frame.cutHeight);
    }
    this.setSize(w, h);
    return this;
  }

  setTint(c: number) { for (const p of this.parts) p.setTint(c); return this; }
  clearTint() { for (const p of this.parts) p.clearTint(); return this; }
}

export const slice9 = (scene: Phaser.Scene, x: number, y: number, spec: SliceSpec, w: number, h: number) => new Slice9(scene, x, y, spec, w, h);
