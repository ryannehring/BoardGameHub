/**
 * Shared cryptographic seed generation, deterministic Mulberry32 PRNG,
 * and unbiased Fisher-Yates shuffle for all Board Game Hub titles.
 */

/**
 * Generates a fresh 32-bit unsigned non-zero seed using OS cryptographic entropy
 * (`crypto.getRandomValues`), falling back to high-res timestamp + `Math.random`
 * only in bare test environments without Web Crypto.
 */
export function generateCryptoSeed(): number {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return (buf[0] >>> 0) || 1;
  }
  return (((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1);
}

/**
 * Parses an optional user-supplied seed string (numeric or text phrase) into a
 * 32-bit unsigned seed, or generates a fresh cryptographic seed when blank.
 */
export function resolveGameSeed(input?: string | number | null): number {
  if (typeof input === 'number' && Number.isFinite(input)) {
    return (Math.floor(input) >>> 0) || 1;
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return generateCryptoSeed();
    // Accept plain integers or hex/prefixed "#123456"
    const cleaned = trimmed.startsWith('#') ? trimmed.slice(1).trim() : trimmed;
    if (/^\d+$/.test(cleaned)) {
      const parsed = Number(cleaned);
      // Longer numbers lose their last digits, and from 27 digits on they were all seed 1. They count as text.
      if (Number.isSafeInteger(parsed)) return (parsed >>> 0) || 1;
    }
    if (/^[0-9a-fA-F]{6,8}$/.test(cleaned)) {
      const hex = parseInt(cleaned, 16);
      if (Number.isFinite(hex)) return (hex >>> 0) || 1;
    }
    // FNV-1a 32-bit hash for arbitrary words/phrases
    let h = 0x811c9dc5;
    for (let i = 0; i < cleaned.length; i++) {
      h ^= cleaned.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0) || 1;
  }
  return generateCryptoSeed();
}

/**
 * Formats a 32-bit unsigned seed as a decimal string, or `—` when unset.
 */
export function formatSeed(seed: number | undefined | null): string {
  if (seed == null || !Number.isFinite(seed)) return '—';
  return String(seed >>> 0);
}

/**
 * Advances a 32-bit unsigned Mulberry32 state by one step, returning the next state
 * and a uniform float in `[0, 1)`. Zero allocations; shared across all JSON-state engines.
 */
export function stepMulberry32(currentState: number): { value: number; state: number } {
  const s = (((currentState >>> 0) || 1) + 0x6d2b79f5) >>> 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return {
    state: s,
    value: ((t ^ (t >>> 14)) >>> 0) / 4294967296,
  };
}

/**
 * Creates a stateful Mulberry32 PRNG whose internal 32-bit state can be read back
 * and stored in plain JSON game state so LAN sync & AI simulations stay deterministic.
 */
export function createSeededRng(initialState: number): {
  next: () => number;
  getState: () => number;
} {
  let s = (initialState >>> 0) || 1;
  return {
    next(): number {
      const step = stepMulberry32(s);
      s = step.state;
      return step.value;
    },
    getState(): number {
      return s >>> 0;
    },
  };
}

/**
 * Advances a `{ rng: number }` field in-place using Mulberry32 and returns a float in `[0, 1)`.
 * If `holder.rng` is not initialized yet, initializes it from `holder.seed` or cryptographic entropy.
 */
export function nextStateRandom(holder: { seed?: number; rng?: number }): number {
  if (typeof holder.rng !== 'number' || !Number.isFinite(holder.rng)) {
    const s = holder.seed ?? generateCryptoSeed();
    holder.seed = s >>> 0;
    holder.rng = s >>> 0;
  }
  const step = stepMulberry32(holder.rng);
  holder.rng = step.state;
  return step.value;
}

/**
 * Fisher-Yates shuffle returning a new shuffled array without mutating input.
 */
export function shuffleArray<T>(
  items: readonly T[],
  rng: () => number = cryptoFloat
): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Single unbiased float in `[0, 1)` drawn from OS cryptographic randomness. */
export function cryptoFloat(): number {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return (buf[0] >>> 0) / 4294967296;
  }
  return Math.random();
}
