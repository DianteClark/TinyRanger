import Phaser from 'phaser';
import { Sfx } from '../core/sfx';

/** Small pixel UI kit shared by the hub, title and menus. */
export function button(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, cb: () => void, opts: { color?: number; disabled?: boolean; textColor?: number } = {}) {
  const c = scene.add.container(Math.round(x), Math.round(y)); // whole pixels: face and label stay in register
  const t = scene.add.bitmapText(0, 1, 'pixel', label).setOrigin(0.5).setTint(opts.disabled ? 0x8a8498 : opts.textColor ?? 0xffffff);
  w = Math.max(w, t.width + 10); // never let a label spill past its button
  w = Math.round(w / 2) * 2; h = Math.round(h / 2) * 2;
  const g = scene.add.graphics();
  const draw = (pressed: boolean) => {
    g.clear();
    g.fillStyle(0x140f1e, 1).fillRoundedRect(-w / 2, -h / 2 + 2, w, h, 5);
    g.fillStyle(opts.disabled ? 0x3a3448 : pressed ? 0x4a3f62 : opts.color ?? 0x2a2238, 1).fillRoundedRect(-w / 2, -h / 2 + (pressed ? 2 : 0), w, h, 5);
    g.lineStyle(2, opts.disabled ? 0x6a6478 : 0xe8e8f0, 1).strokeRoundedRect(-w / 2, -h / 2 + (pressed ? 2 : 0), w, h, 5);
  };
  draw(false);
  const z = scene.add.zone(0, 0, w, h).setInteractive();
  z.on('pointerdown', () => { if (opts.disabled) { Sfx.play('noEnergy'); return; } draw(true); t.y = 3; });
  z.on('pointerout', () => { draw(false); t.y = 1; });
  z.on('pointerup', () => {
    draw(false); t.y = 1;
    if (opts.disabled) return;
    Sfx.play('click');
    cb();
  });
  c.add([g, t, z]);
  return c;
}

export function panelBg(scene: Phaser.Scene, w: number, h: number, title?: string) {
  const items: Phaser.GameObjects.GameObject[] = [];
  const g = scene.add.graphics();
  g.fillStyle(0x140f1e, 1).fillRoundedRect(-w / 2 - 2, -h / 2 + 1, w + 4, h + 4, 8);
  g.fillStyle(0x2a2238, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 7);
  g.lineStyle(2, 0xe8e8f0, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 7);
  items.push(g);
  if (title) {
    g.fillStyle(0x3d3352, 1).fillRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, 16, 4);
    items.push(scene.add.bitmapText(0, -h / 2 + 13, 'pixel', title).setOrigin(0.5).setTint(0xffe14d));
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
  const x = button(scene, w / 2 - 12, -h / 2 + 12, 16, 14, 'x', close);
  root.add(x);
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
