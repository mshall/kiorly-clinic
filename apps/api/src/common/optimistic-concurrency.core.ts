/**
 * P0.09 — reject silent overwrites on concurrent edits (version token).
 */

export type Versioned<T> = { version: number; value: T };

export type SaveResult<T> =
  | { ok: true; next: Versioned<T> }
  | { ok: false; code: "VERSION_CONFLICT"; current: Versioned<T> };

export function saveIfMatch<T>(current: Versioned<T>, expectedVersion: number, nextValue: T): SaveResult<T> {
  if (expectedVersion !== current.version) {
    return { ok: false, code: "VERSION_CONFLICT", current };
  }
  return { ok: true, next: { version: current.version + 1, value: nextValue } };
}

/** Two writers: first commit wins; second must reload. */
export function concurrentEditDemo<T>(base: Versioned<T>, a: T, b: T): {
  first: SaveResult<T>;
  second: SaveResult<T>;
} {
  const first = saveIfMatch(base, base.version, a);
  if (!first.ok) return { first, second: first };
  const second = saveIfMatch(first.next, base.version, b); // stale version on purpose
  return { first, second };
}
