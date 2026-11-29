import Phaser from 'phaser';

/**
 * Floating virtual stick: appears where the thumb lands on the left half of the screen.
 * `vec` is the normalized direction scaled by deflection (0..1).
 */
export class Joystick {
  readonly vec = new Phaser.Math.Vector2();
  private pointerId = -1;
  private base = new Phaser.Math.Vector2();
  private gfx: Phaser.GameObjects.Graphics;
  private readonly radius = 22;

  constructor(private scene: Phaser.Scene) {
    this.gfx = scene.add.graphics().setScrollFactor(0).setDepth(1000);
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.pointerId !== -1 || p.x > scene.scale.width / 2) return;
      this.pointerId = p.id;
      this.base.set(p.x, p.y);
      this.update(p);
    });
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.id === this.pointerId) this.update(p);
    });
    const end = (p: Phaser.Input.Pointer) => {
      if (p.id !== this.pointerId) return;
      this.pointerId = -1;
      this.vec.reset();
      this.gfx.clear();
    };
    scene.input.on('pointerup', end);
    scene.input.on('pointerupoutside', end);
  }

  private update(p: Phaser.Input.Pointer) {
    const d = new Phaser.Math.Vector2(p.x - this.base.x, p.y - this.base.y);
    const len = d.length();
    if (len > this.radius) d.scale(this.radius / len);
    const dead = 3;
    this.vec.copy(len < dead ? Phaser.Math.Vector2.ZERO : d.clone().scale(1 / this.radius));
    const g = this.gfx.clear();
    g.fillStyle(0xffffff, 0.12).fillCircle(this.base.x, this.base.y, this.radius + 6);
    g.lineStyle(1, 0xffffff, 0.35).strokeCircle(this.base.x, this.base.y, this.radius + 6);
    g.fillStyle(0xffffff, 0.45).fillCircle(Math.round(this.base.x + d.x), Math.round(this.base.y + d.y), 9);
  }
}
