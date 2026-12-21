/**
 * The shared localStorage discipline (SPEC §6), copied from the sibling Risk.
 *
 * Every read and write is wrapped in `try/catch` behind a
 * `typeof window !== "undefined"` guard: storage can be unavailable in a
 * private window, blocked by site settings, over quota, or simply absent on
 * the server and in jsdom. When it is, the game still runs; nothing persists.
 * The `:v1` key suffix is the house convention: bump, never migrate.
 */

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage ?? null;
  } catch {
    // Some browsers throw on the *property access* when storage is blocked.
    return null;
  }
}

/** The parsed JSON at `key`, or `undefined` when absent, unreadable or not JSON. */
export function readJson(key: string): unknown {
  const store = storage();
  if (!store) return undefined;
  try {
    const raw = store.getItem(key);
    if (raw === null) return undefined;
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

export function writeJson(key: string, value: unknown): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable or full: the value simply does not persist */
  }
}

export function removeKey(key: string): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    /* storage unavailable */
  }
}

/** A listener set, so every mounted reader hears every write. */
export function createChannel<T>() {
  const listeners = new Set<(value: T) => void>();
  return {
    subscribe(fn: (value: T) => void): () => void {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    emit(value: T): void {
      for (const fn of [...listeners]) fn(value);
    },
  };
}
