/** localStorage behind try/catch: blocked or full storage means nothing is remembered, never a crash. */
export interface Store { read(key: string): unknown; write(key: string, value: unknown): void; remove(key: string): void }

export function createStore(getStorage: () => Storage = () => window.localStorage): Store {
  return {
    read(key) {
      try { const text = getStorage().getItem(key); return text === null ? undefined : JSON.parse(text); } catch { return undefined; }
    },
    write(key, value) { try { getStorage().setItem(key, JSON.stringify(value)); } catch { /* not remembered */ } },
    remove(key) { try { getStorage().removeItem(key); } catch { /* nothing to remove */ } },
  };
}
export const KEYS = { settings: "tumblemoon:settings:v1", progress: "tumblemoon:progress:v1" } as const;
