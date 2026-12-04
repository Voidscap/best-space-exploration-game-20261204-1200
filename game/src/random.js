// A small seeded random source, so a ?seed=N run of the game lays the same
// stars, rocks and drift in the same places every time. Screenshots and
// playtests can be reproduced exactly; ordinary play seeds from Math.random.

/**
 * A mulberry32 generator: fast, small, and good enough for starfields.
 * @param {number} seed any integer; the same seed gives the same stream.
 */
export function createRandom(seed) {
  let a = seed >>> 0;
  return {
    /** The next value in [0, 1). */
    next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    /** An integer in [min, max). */
    int(min, max) {
      return min + Math.floor(this.next() * (max - min));
    },
    /** A value in [min, max). */
    range(min, max) {
      return min + this.next() * (max - min);
    },
    /** One element of `items`, uniformly. */
    pick(items) {
      return items[Math.floor(this.next() * items.length)];
    },
  };
}
