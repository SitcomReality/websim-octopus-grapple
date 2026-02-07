export class Vector2D {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }

  add(v) {
    return new Vector2D(this.x + v.x, this.y + v.y);
  }

  subtract(v) {
    return new Vector2D(this.x - v.x, this.y - v.y);
  }

  multiply(scalar) {
    return new Vector2D(this.x * scalar, this.y * scalar);
  }

  divide(scalar) {
    return new Vector2D(this.x / scalar, this.y / scalar);
  }

  magnitude() {
    return Math.sqrt(this.x * this.x + this.y * this.y);
  }

  normalize() {
    const mag = this.magnitude();
    if (mag === 0) return new Vector2D(0, 0);
    const invMag = 1 / mag;
    return new Vector2D(this.x * invMag, this.y * invMag);
  }

  dot(v) {
    return this.x * v.x + this.y * v.y;
  }

  rotate(angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return new Vector2D(
      this.x * cos - this.y * sin,
      this.x * sin + this.y * cos
    );
  }

  angleTo(v) {
    return Math.atan2(v.y - this.y, v.x - this.x);
  }

  angle() {
    return Math.atan2(this.y, this.x);
  }

  clone() {
    return new Vector2D(this.x, this.y);
  }

  set(x, y) {
    this.x = x;
    this.y = y;
  }

  distanceSq(v) {
    const dx = this.x - v.x;
    const dy = this.y - v.y;
    return dx * dx + dy * dy;
  }

  distance(v) {
    return Math.sqrt(this.distanceSq(v));
  }

  // Mutable versions for performance-critical paths
  copy(v) {
    this.x = v.x;
    this.y = v.y;
    return this;
  }

  addMut(v) {
    this.x += v.x;
    this.y += v.y;
    return this;
  }

  subMut(v) {
    this.x -= v.x;
    this.y -= v.y;
    return this;
  }

  scaleMut(scalar) {
    this.x *= scalar;
    this.y *= scalar;
    return this;
  }
}