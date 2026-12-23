/**
 * Compact changes between two JSON values, so a move sends what changed and not the whole game.
 * Shared by the browser and the room server (Node strips the types: keep this file import-free).
 */
export type Patch =
  | { v: unknown }
  /** Object: changed keys, then removed keys. */
  | { o?: Record<string, Patch>; d?: string[] }
  /** Array: drop `k` from the front, put `h` there, then replace `n` items at `s` with `a`, or patch items in place. */
  | { k?: number; h?: unknown[]; s?: number; n?: number; a?: unknown[]; i?: Record<string, Patch>; arr: 1 };

type Dict = Record<string, unknown>;
const isObject = (x: unknown): x is Dict => typeof x === 'object' && x !== null && !Array.isArray(x);
const has = (o: object, key: string) => Object.prototype.hasOwnProperty.call(o, key);

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  }
  if (!isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => has(b, k) && same(a[k], b[k]));
}

/** Logs grow at either end and, once full, drop their oldest lines. Look this far for the overlap. */
const MAX_SHIFT = 40;

function diffArray(a: unknown[], b: unknown[]): Patch {
  /** How far into `long` the start of `short` appears, or 0. */
  const shift = (long: unknown[], short: unknown[]) => {
    for (let i = 1; i <= Math.min(MAX_SHIFT, long.length - 1); i++) {
      const next = i + 1 >= long.length || short.length < 2 || same(long[i + 1], short[1]);
      if (same(long[i], short[0]) && next) return i;
    }
    return 0;
  };
  const moved = a.length > 0 && b.length > 0 && !same(a[0], b[0]);
  const k = moved ? shift(a, b) : 0;
  const h = moved && !k ? b.slice(0, shift(b, a)) : [];
  const from = [...h, ...a.slice(k)];
  const shorter = Math.min(from.length, b.length);
  let start = 0;
  while (start < shorter && same(from[start], b[start])) start++;
  let end = 0;
  while (end < shorter - start && same(from[from.length - 1 - end], b[b.length - 1 - end])) end++;
  const patch: Patch = { arr: 1 };
  if (k) patch.k = k;
  if (h.length > 0) patch.h = h;
  const removed = from.length - start - end;
  const added = b.length - start - end;
  if (removed === added) {
    if (added === 0) return patch;
    patch.i = {};
    for (let i = start; i < start + added; i++) {
      const change = diff(from[i], b[i]);
      if (change) patch.i[i] = change;
    }
    return patch;
  }
  return { ...patch, s: start, n: removed, a: b.slice(start, start + added) };
}

/** The change from `a` to `b`, both plain JSON values. Null when they are equal. */
export function diff(a: unknown, b: unknown): Patch | null {
  if (same(a, b)) return null;
  if (Array.isArray(a) && Array.isArray(b)) return diffArray(a, b);
  if (!isObject(a) || !isObject(b)) return { v: b };
  const o: Record<string, Patch> = {};
  for (const key of Object.keys(b)) {
    // Define rather than assign, so a key named __proto__ stays data.
    const change = has(a, key) ? diff(a[key], b[key]) : { v: b[key] };
    if (change) Object.defineProperty(o, key, { value: change, enumerable: true, configurable: true, writable: true });
  }
  const d = Object.keys(a).filter((key) => !has(b, key));
  return { ...(Object.keys(o).length > 0 && { o }), ...(d.length > 0 && { d }) };
}

/** Builds the changed value. `base` is left alone; unchanged parts are shared with it. */
export function applyPatch(base: unknown, patch: Patch | null): unknown {
  if (!patch) return base;
  if ('v' in patch) return patch.v;
  if ('arr' in patch) {
    if (!Array.isArray(base)) throw new Error('Patch does not fit.');
    const out: unknown[] = [...(patch.h ?? []), ...base.slice(patch.k ?? 0)];
    if (patch.a) out.splice(patch.s ?? 0, patch.n ?? 0, ...patch.a);
    for (const [index, change] of Object.entries(patch.i ?? {})) {
      const at = Number(index);
      if (!(at >= 0 && at < out.length)) throw new Error('Patch does not fit.');
      out[at] = applyPatch(out[at], change);
    }
    return out;
  }
  if (!isObject(base)) throw new Error('Patch does not fit.');
  const entries = new Map(Object.entries(base));
  for (const key of patch.d ?? []) entries.delete(key);
  for (const [key, change] of Object.entries(patch.o ?? {})) entries.set(key, applyPatch(entries.get(key), change));
  return Object.fromEntries(entries);
}

/** Fingerprint of a JSON value, whatever order its keys are in. Catches a patch made from a different base. */
export function fingerprint(value: unknown): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  const add = (text: string) => {
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
  };
  const walk = (x: unknown) => {
    if (Array.isArray(x)) {
      add('[');
      for (const item of x) {
        walk(item);
        add(',');
      }
      add(']');
    } else if (isObject(x)) {
      add('{');
      for (const key of Object.keys(x).sort()) {
        add(JSON.stringify(key));
        walk(x[key]);
      }
      add('}');
    } else {
      add(JSON.stringify(x) ?? 'null');
    }
  };
  walk(value);
  return (h1 >>> 0).toString(36) + '-' + (h2 >>> 0).toString(36);
}
