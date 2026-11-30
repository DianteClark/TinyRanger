import Phaser from 'phaser';

/** Shared input state written by the HUD (touch) and the game scene (keyboard / mouse). */
export const Controls = {
  move: new Phaser.Math.Vector2(),
  fire: false, // held
  interactPressed: false, // edge (consumed by game)
  swapPressed: false,
  skillPressed: false,
  potionPressed: false,
  mouseAim: null as null | { x: number; y: number }, // world coords when a mouse is aiming
  reset() {
    this.move.reset();
    this.fire = false;
    this.interactPressed = this.swapPressed = this.skillPressed = this.potionPressed = false;
    this.mouseAim = null;
  },
};
