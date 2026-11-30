import Phaser from 'phaser';
import { Sfx } from '../core/sfx';
import { KENNEY, Slice9, type SliceSpec } from './slice9';

/**
 * Small pixel UI kit shared by the hub, title and menus, skinned with Kenney's "UI Pack - Pixel
 * Adventure" (CC0): slate buttons, red for danger, a wood frame and ribbon title for panels.
 * `color` keeps the old meaning (green = go, red = danger, purple/gold = special) and picks the skin.
 */
function skinFor(color?: number): { spec: SliceSpec; tint?: number } {
  if (color === undefined) return { spec: KENNEY.btnSlate };
  const r = (color >> 16) & 255, g = (color >> 8) & 255, b = color & 255;
  if (r > g * 1.3 && r > b * 1.2) return { spec: KENNEY.btnRed, tint: 0xe0c0c0 }; // danger: red, a little muted
  if (Math.max(r, g, b) - Math.min(r, g, b) < 24) return { spec: KENNEY.btnSlate, tint: 0x9a9aa8 }; // neutral grey: "current"
  // hue tint over the slate face, normalised so the colour reads without going dark
  const m = Math.max(r, g, b) || 1;
  const n = (v: number) => Math.round(110 + (v / m) * 145);
  return { spec: KENNEY.btnSlate, tint: (n(r) << 16) | (n(g) << 8) | n(b) };
}

export function button(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, cb: () => void, opts: { color?: number; disabled?: boolean; textColor?: number } = {}) {
  const c = scene.add.container(Math.round(x), Math.round(y)); // whole pixels: face and label stay in register
  const t = scene.add.bitmapText(0, 1, 'pixel', label).setOrigin(0.5).setTint(opts.disabled ? 0xd0ccd8 : opts.textColor ?? 0xffffff);
  // big enough to hit and to spot: at least 20px tall, label padded so it never meets the border
  w = Math.max(w, t.width + 20, 28); h = Math.max(h, 20);
  w = Math.round(w / 2) * 2; h = Math.round(h / 2) * 2;
  const skin = skinFor(opts.color);
  const shadow = scene.add.graphics().fillStyle(0x0d0a14, 0.65).fillRect(-w / 2 + 1, -h / 2 + 3, w - 2, h - 1);
  const face = new Slice9(scene, 0, 0, skin.spec, w, h);
  const tint = opts.disabled ? 0x8a8a9a : skin.tint;
  const paint = (pressed: boolean) => {
    if (pressed) face.setTint(0xb0b0c0); else if (tint !== undefined) face.setTint(tint); else face.clearTint();
    face.y = pressed ? 2 : 0; t.y = pressed ? 3 : 1;
  };
  paint(false);
  const z = scene.add.zone(0, 0, w, h + 4).setInteractive();
  z.on('pointerdown', () => { if (opts.disabled) { Sfx.play('noEnergy'); return; } paint(true); });
  z.on('pointerout', () => paint(false));
  z.on('pointerup', () => {
    paint(false);
    if (opts.disabled) return;
    Sfx.play('click');
    cb();
  });
  c.add([shadow, face, t, z]);
  c.setData('label', t); // menus that relabel a button in place use this
  return c;
}

/** The red Kenney close button used by every panel. */
export function closeButton(scene: Phaser.Scene, x: number, y: number, cb: () => void) {
  const img = scene.add.image(Math.round(x), Math.round(y), 'kenney', 'ui/btn_close');
  const z = scene.add.zone(Math.round(x), Math.round(y), 26, 24).setInteractive();
  z.on('pointerdown', () => img.setTint(0xb0b0c0).setY(Math.round(y) + 1));
  z.on('pointerout', () => img.clearTint().setY(Math.round(y)));
  z.on('pointerup', () => { img.clearTint().setY(Math.round(y)); Sfx.play('uiClose'); cb(); });
  return [img, z] as const;
}

export function panelBg(scene: Phaser.Scene, w: number, h: number, title?: string) {
  const items: Phaser.GameObjects.GameObject[] = [];
  const g = scene.add.graphics();
  g.fillStyle(0x0d0a14, 0.55).fillRoundedRect(-w / 2 - 1, -h / 2 + 3, w + 2, h + 2, 8); // drop shadow
  g.fillStyle(0x241c30, 1).fillRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8);
  items.push(g, new Slice9(scene, 0, 0, KENNEY.frameWood, w, h));
  if (title) {
    const tt = scene.add.bitmapText(0, -h / 2 + 3, 'pixel', title).setOrigin(0.5).setTint(0xfff1d2);
    const rib = new Slice9(scene, 0, -h / 2 + 1, KENNEY.ribbon, Math.max(96, tt.width + 64), 25);
    items.push(rib, tt);
  }
  return items;
}

/** Pin a UI tree to the screen. Phaser hit-tests each child with its OWN scroll factor
 *  (container scroll factor only affects rendering), so nested children must be set too. */
export function pinToScreen(o: Phaser.GameObjects.GameObject) {
  const s = o as unknown as { setScrollFactor?: (x: number, y?: number) => unknown; list?: Phaser.GameObjects.GameObject[] };
  s.setScrollFactor?.(0, 0);
  if (s.list) for (const c of s.list) pinToScreen(c);
}

/** Dimmed full-screen modal with a centered panel. Returns the container and a close function. */
export function modal(scene: Phaser.Scene, w: number, h: number, title: string, build: (c: Phaser.GameObjects.Container, w: number, h: number) => void, onClose?: () => void, animate = true) {
  const W = scene.scale.width, H = scene.scale.height;
  w = Math.floor(w / 2) * 2; h = Math.floor(h / 2) * 2; // even sizes: edges land on whole pixels
  const root = scene.add.container(Math.floor(W / 2), Math.floor(H / 2)).setDepth(5000).setScrollFactor(0);
  const shade = scene.add.rectangle(0, 0, W * 3, H * 3, 0x0d0a14, 0.72).setInteractive();
  root.add(shade);
  root.add(panelBg(scene, w, h, title));
  const body = scene.add.container(0, 0);
  root.add(body);
  build(body, w, h);
  const close = () => { root.destroy(); onClose?.(); };
  root.add([...closeButton(scene, w / 2 - 13, -h / 2 + 12, close)]);
  pinToScreen(root);
  // menus that rebuild their body (paging, buying) add children later: keep them pinned
  const repin = () => { if (root.active) pinToScreen(root); };
  scene.events.on('preupdate', repin);
  root.once('destroy', () => scene.events.off('preupdate', repin));
  if (animate) {
    root.setScale(0.9).setAlpha(0);
    scene.tweens.add({ targets: root, scale: 1, alpha: 1, duration: 140, ease: 'Back.easeOut' });
  }
  return { root, body, close };
}

/** Consistent scene transition: quick fade out, then start the next scene (which fades in itself). */
export function fadeTo(scene: Phaser.Scene, key: string, data?: object, stopOthers: string[] = []) {
  const cam = scene.cameras.main;
  if ((scene as unknown as { __leaving?: boolean }).__leaving) return;
  (scene as unknown as { __leaving?: boolean }).__leaving = true;
  scene.input.enabled = false;
  cam.fadeOut(220, 20, 15, 30);
  cam.once('camerafadeoutcomplete', () => {
    (scene as unknown as { __leaving?: boolean }).__leaving = false;
    scene.input.enabled = true; // scene objects are reused; don't leave input off for next time
    for (const k of stopOthers) scene.scene.stop(k);
    scene.scene.start(key, data);
  });
}
