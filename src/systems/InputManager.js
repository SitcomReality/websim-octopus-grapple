export class InputManager {
  constructor() {
    this.keys = {};
    this.setupListeners();
  }

  setupListeners() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.key.toLowerCase()] = true;
      this.keys[e.code] = true;
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.key.toLowerCase()] = false;
      this.keys[e.code] = false;
    });
  }

  isPressed(key) {
    return this.keys[key.toLowerCase()] || this.keys[key] || false;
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