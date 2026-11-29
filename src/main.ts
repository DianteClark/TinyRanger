import Phaser from 'phaser';
import { BootScene } from './scenes/Boot';
import { RoomScene } from './scenes/Room';

/** Target visible height in game pixels (~18 tiles). Actual height varies per device. */
const TARGET_H = 288;

/**
 * Pixel-perfect scaling: pick an integer number of *physical* pixels per game pixel,
 * then size the game so it fills the screen exactly. Every art pixel is an exact
 * NxN block on every phone, with no letterboxing.
 */
function fit(game: Phaser.Game) {
  const dpr = window.devicePixelRatio || 1;
  const pw = Math.round(window.innerWidth * dpr), ph = Math.round(window.innerHeight * dpr);
  const zoom = Math.max(1, Math.round(ph / TARGET_H));
  game.scale.resize(Math.ceil(pw / zoom), Math.ceil(ph / zoom));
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
  scale: { mode: Phaser.Scale.NONE },
  input: { activePointers: 3 },
  scene: [BootScene, RoomScene],
});

game.events.once(Phaser.Core.Events.READY, () => fit(game));
window.addEventListener('resize', () => fit(game));
window.addEventListener('orientationchange', () => setTimeout(() => fit(game), 200));
