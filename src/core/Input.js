export class Input {
  constructor() {
    this.keys = new Set();
    this.setupListeners();
  }

  setupListeners() {
    // We normalize to lowercase for consistent checking
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.key.toLowerCase());
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
      this.keys.delete(e.code);
    });
  }

  isPressed(key) {
    return this.keys.has(key.toLowerCase()) || this.keys.has(key);
  }

  isAny(keys) {
    return keys.some(k => this.keys.has(k));
  }

  isLeft() {
    return this.isPressed('a') || this.isPressed('ArrowLeft');
  }

  isRight() {
    return this.isPressed('d') || this.isPressed('ArrowRight');
  }

  isUp() {
    return this.isPressed('w') || this.isPressed('ArrowUp');
  }

  isDown() {
    return this.isPressed('s') || this.isPressed('ArrowDown');
  }

  isJump() {
    return this.isPressed('Enter');
  }

  isFire() {
    return this.isPressed(' ') || this.isPressed('Space');
  }
}