/**
 * Deterministic Pseudo-Random Number Generator (Mulberry32 + SplitMix32).
 * Guarantees 100% identical road geometry, prop placement, traffic vehicle types,
 * speeds, spawn positions, and lane-change timings on every run for a given seed.
 */

export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Stateless integer hash -> deterministic float in [0, 1) */
export function hashFloat(seed: number, a: number, b: number = 0, c: number = 0): number {
  let h = (seed ^ Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b) ^ Math.imul(c | 0, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function hashIntRange(seed: number, a: number, b: number, minInclusive: number, maxInclusive: number): number {
  const f = hashFloat(seed, a, b);
  return minInclusive + Math.floor(f * (maxInclusive - minInclusive + 1));
}

export class SeededRandom {
  private state: number;

  constructor(seed: number | string) {
    const raw = typeof seed === 'string' ? hashString(seed) : (seed >>> 0);
    this.state = (raw === 0 ? 0x6d2b79f5 : raw) >>> 0;
  }

  /** Returns deterministic float in [0, 1) using Mulberry32 */
  next(): number {
    let t = (this.state += 0x6d2b79f5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  int(minInclusive: number, maxInclusive: number): number {
    return minInclusive + Math.floor(this.next() * (maxInclusive - minInclusive + 1));
  }

  chance(probability: number): boolean {
    return this.next() < probability;
  }

  sign(): number {
    return this.next() < 0.5 ? -1 : 1;
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }

  fork(salt: number | string): SeededRandom {
    const saltNum = typeof salt === 'string' ? hashString(salt) : (salt >>> 0);
    return new SeededRandom((this.state ^ Math.imul(saltNum + 1, 0x9e3779b1)) >>> 0);
  }
}
