export class RemoteHttpError extends Error {
  readonly status: number;
  readonly retryAfterMs?: number;

  constructor(message: string, status: number, retryAfterMs?: number) {
    super(message);
    this.name = 'RemoteHttpError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

interface QueueItem {
  run: () => Promise<void>;
}

const queue: QueueItem[] = [];
let active = false;
let lastRequestAt = 0;
const MIN_INTERVAL_MS = 140;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function pump(): Promise<void> {
  if (active) return;
  active = true;
  while (queue.length) {
    const item = queue.shift();
    if (!item) break;
    const wait = Math.max(0, MIN_INTERVAL_MS - (Date.now() - lastRequestAt));
    if (wait) await sleep(wait);
    lastRequestAt = Date.now();
    await item.run();
  }
  active = false;
}

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    queue.push({
      run: async () => {
        try {
          resolve(await task());
        } catch (error) {
          reject(error);
        }
      },
    });
    void pump();
  });
}

export async function fetchJson<T>(url: string, init?: RequestInit, retries = 2): Promise<T> {
  return enqueue(async () => {
    let attempt = 0;
    let lastError: unknown;
    while (attempt <= retries) {
      try {
        const response = await fetch(url, {
          ...init,
          headers: {
            Accept: 'application/json',
            ...(init?.headers ?? {}),
          },
        });
        if (response.status === 429 || response.status >= 500) {
          const retryHeader = response.headers.get('Retry-After');
          const retryAfterMs = retryHeader ? Number(retryHeader) * 1000 : 400 * 2 ** attempt;
          if (attempt === retries) {
            throw new RemoteHttpError(`Remote request failed (${response.status})`, response.status, retryAfterMs);
          }
          await sleep(Number.isFinite(retryAfterMs) ? retryAfterMs : 800);
          attempt += 1;
          continue;
        }
        if (!response.ok) {
          throw new RemoteHttpError(`Remote request failed (${response.status})`, response.status);
        }
        return (await response.json()) as T;
      } catch (error) {
        lastError = error;
        if (error instanceof RemoteHttpError && error.status > 0 && error.status < 500 && error.status !== 429) {
          throw error;
        }
        if (attempt === retries) break;
        await sleep(300 * 2 ** attempt);
        attempt += 1;
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Remote request failed');
  });
}
