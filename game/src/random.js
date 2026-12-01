// Seeded random generator (mulberry32). One seed fixes a whole run — spawn edges,
// enemy mix, particle spray — which is what makes the screenshot scenes repeatable
// and lets a player share a seed for the same arena.

export function createRandom(seed) {
  let state = seed | 0;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [min, max). */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** An integer in [min, max] inclusive. */
export function intRange(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}
