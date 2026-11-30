import Phaser from 'phaser';
import { BootScene, PrebootScene } from './scenes/Boot';
import { TitleScene } from './scenes/Title';
import { GameScene } from './scenes/Game';
import { HudScene } from './scenes/Hud';
import { HubScene } from './scenes/Hub';
import { OverworldScene } from './scenes/Overworld';
import { Sfx } from './core/sfx';
import { ToastScene } from './scenes/Toast';

/** Target visible height in game pixels (~17 tiles). Actual height varies a little per device. */
const TARGET_H = 270;
const MIN_H = 230;

/**
 * Pixel-perfect scaling: pick an integer number of *physical* pixels per game pixel,
 * then size the game so it fills the screen exactly — every art pixel is an exact NxN
 * block on every phone, with no letterboxing and no blurry fractional scaling.
 */
function fit(game: Phaser.Game) {
  const dpr = window.devicePixelRatio || 1;
  const vw = window.visualViewport?.width ?? window.innerWidth;
  const vh = window.visualViewport?.height ?? window.innerHeight;
  const pw = Math.round(vw * dpr), ph = Math.round(vh * dpr);
  let zoom = Math.max(1, Math.round(ph / TARGET_H));
  while (zoom > 1 && ph / zoom < MIN_H) zoom--;
  const gw = Math.ceil(pw / zoom), gh = Math.ceil(ph / zoom);
  game.registry.set('gamePxPerCss', dpr / zoom);
  if (game.scale.width !== gw || game.scale.height !== gh) game.scale.resize(gw, gh);
  game.scale.setZoom(zoom / dpr);
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 480,
  height: TARGET_H,
  backgroundColor: '#1b1426',
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  scale: { mode: Phaser.Scale.NONE },
  input: { activePointers: 4 },
  fps: { target: 60, smoothStep: true },
  audio: { noAudio: true },
  scene: [PrebootScene, BootScene, TitleScene, HubScene, OverworldScene, GameScene, HudScene, ToastScene],
});

const refit = () => fit(game);
game.events.once(Phaser.Core.Events.READY, refit);
window.addEventListener('resize', refit);
window.visualViewport?.addEventListener('resize', refit);
window.addEventListener('orientationchange', () => { refit(); setTimeout(refit, 250); setTimeout(refit, 800); });
// iOS can report stale sizes right after returning to the app
// and silence audio while the app is in the background
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) setTimeout(refit, 100);
  const ctx = Sfx.ctx;
  if (ctx) void (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
});

// block pinch / double-tap zoom and long-press menus inside the game
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => e.preventDefault());

(window as unknown as { __game: Phaser.Game }).__game = game;
import('./game/run').then((m) => ((window as unknown as { __run: unknown }).__run = m.Run));
import('./data/weapons').then((m) => { const w = window as unknown as { __weaponIds: string[]; __weapons: unknown }; w.__weaponIds = m.WEAPONS.map((x) => x.id); w.__weapons = m.WEAPONS; });

// offline support for the installed app (production only)
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => undefined));
}
import('./data/enemies').then((m) => ((window as unknown as { __enemies: unknown }).__enemies = m.ENEMIES));
import('./data/bosses').then((m) => ((window as unknown as { __bosses: unknown }).__bosses = m.BOSSES));
import('./game/controls').then((m) => ((window as unknown as { __ctl: unknown }).__ctl = m.Controls));
import('./core/sfx').then((m) => ((window as unknown as { __sfxqa: unknown }).__sfxqa = m.__qa));
import('./data/trophies').then((m) => ((window as unknown as { __trophy: unknown }).__trophy = m));
import('./core/save').then((m) => ((window as unknown as { __save: unknown }).__save = m.Save));
