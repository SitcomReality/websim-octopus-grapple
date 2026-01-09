export class SeededRandom {
  constructor(seed = 12345) {
    this.seed = seed;
  }

  // Linear Congruential Generator
  next() {
    this.seed = (this.seed * 1664525 + 1013904223) % 4294967296;
    return this.seed / 4294967296;
  }

  // Returns number between min and max
  range(min, max) {
    return min + this.next() * (max - min);
  }
}