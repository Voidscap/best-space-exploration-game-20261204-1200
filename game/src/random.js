// A tiny seeded random source: a ?seed=N run of the game puts the same
// stars, rocks and drift in the same places every time, so screenshots and
// playtests reproduce exactly. Ordinary play seeds itself from Math.random.

/**
 * A mulberry32 generator — fast, small, and plenty for a starfield.
 * @param {number} seed any integer; the same seed yields the same stream.
 */
export function createRandom(seed) {
  let state = seed >>> 0;
  return {
    /** The next value in [0, 1). */
    next() {
      state |= 0;
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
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
    /** One element of `items`, chosen uniformly. */
    pick(items) {
      return items[Math.floor(this.next() * items.length)];
    },
  };
}
