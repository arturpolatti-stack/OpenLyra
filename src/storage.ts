/**
 * Storage abstraction for the engine's learned state (config, immovability
 * records, user corrections).
 *
 * The engine never touches `localStorage` directly. By default it uses the
 * platform's `localStorage` when one exists and an in-memory store otherwise
 * (Node, SSR, workers). Hosts can inject their own implementation, for
 * example a Capacitor Preferences wrapper, with `setStorage`.
 */

export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function createMemoryStorage(): KeyValueStore {
  const data = new Map<string, string>()
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: key => {
      data.delete(key)
    },
  }
}

const memoryFallback = createMemoryStorage()
let injected: KeyValueStore | null = null

/** Injects the store used by the engine. Pass `null` to restore the default. */
export function setStorage(store: KeyValueStore | null): void {
  injected = store
}

export function getStorage(): KeyValueStore {
  if (injected) return injected
  try {
    const platform = (globalThis as { localStorage?: KeyValueStore }).localStorage
    if (platform) return platform
  } catch {
    /* access can throw (e.g. blocked storage); use the fallback */
  }
  return memoryFallback
}
