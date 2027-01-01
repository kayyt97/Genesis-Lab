const CACHE_PREFIX = 'genesis-genome-foundry-cache-v1:';
const DEFAULT_TTL_MS = 1000 * 60 * 60 * 12;

interface CacheEnvelope<T> {
  storedAt: number;
  ttlMs: number;
  value: T;
}

const memory = new Map<string, CacheEnvelope<unknown>>();

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function readCache<T>(key: string): T | null {
  const full = CACHE_PREFIX + key;
  const fromMemory = memory.get(full) as CacheEnvelope<T> | undefined;
  const envelope = fromMemory ?? readStorage<T>(full);
  if (!envelope) return null;
  if (Date.now() - envelope.storedAt > envelope.ttlMs) {
    memory.delete(full);
    if (storageAvailable()) localStorage.removeItem(full);
    return null;
  }
  return envelope.value;
}

function readStorage<T>(full: string): CacheEnvelope<T> | null {
  if (!storageAvailable()) return null;
  try {
    const raw = localStorage.getItem(full);
    if (!raw) return null;
    return JSON.parse(raw) as CacheEnvelope<T>;
  } catch {
    return null;
  }
}

export function writeCache<T>(key: string, value: T, ttlMs = DEFAULT_TTL_MS): void {
  const full = CACHE_PREFIX + key;
  const envelope: CacheEnvelope<T> = { storedAt: Date.now(), ttlMs, value };
  memory.set(full, envelope);
  if (!storageAvailable()) return;
  try {
    localStorage.setItem(full, JSON.stringify(envelope));
  } catch {
    // Quota or private-mode failure: memory cache remains available for this session.
  }
}

export function clearFoundryCache(): void {
  memory.clear();
  if (!storageAvailable()) return;
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key?.startsWith(CACHE_PREFIX)) keys.push(key);
  }
  for (const key of keys) localStorage.removeItem(key);
}

export const FOUNDRY_CACHE_PREFIX = CACHE_PREFIX;
