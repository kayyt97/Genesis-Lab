import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Express } from 'express';
import { createApp } from './app.js';
import { loadConfig, resetConfigCache } from './config.js';
import { createPool, type DbPool } from './db/pool.js';
import { runMigrations } from './db/runMigrations.js';

type ServerlessRequest = IncomingMessage & {
  url?: string;
  query?: Record<string, string | string[] | undefined>;
};

type GlobalCache = {
  app?: Express;
  pool?: DbPool;
  ready?: Promise<Express>;
};

const globalCache = globalThis as typeof globalThis & { __genesisServerless?: GlobalCache };

function cache(): GlobalCache {
  if (!globalCache.__genesisServerless) globalCache.__genesisServerless = {};
  return globalCache.__genesisServerless;
}

function missingConfigMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : 'Backend configuration is incomplete.';
  return message.replace(/postgres(ql)?:\/\/[^\s]+/gi, '[redacted-database-url]');
}

function restoreApiUrl(req: ServerlessRequest): void {
  const current = req.url ?? '/';
  if (current.startsWith('/api')) return;
  const rawPath = req.query?.path;
  const suffix = Array.isArray(rawPath) ? rawPath.join('/') : rawPath;
  req.url = suffix ? `/api/${suffix}` : '/api';
}

export function resetServerlessCache(): void {
  globalCache.__genesisServerless = {};
}

async function getApp(): Promise<Express> {
  const state = cache();
  if (state.app) return state.app;
  if (!state.ready) {
    state.ready = (async () => {
      resetConfigCache();
      const config = loadConfig();
      const pool = createPool(config);
      await runMigrations(pool);
      const app = createApp({ pool, config });
      state.pool = pool;
      state.app = app;
      return app;
    })().catch((err) => {
      state.ready = undefined;
      throw err;
    });
  }
  return state.ready;
}

export default async function handler(req: ServerlessRequest, res: ServerResponse): Promise<void> {
  restoreApiUrl(req);

  try {
    const app = await getApp();
    app(req, res);
  } catch (err) {
    const url = req.url ?? '';
    const payload =
      url.startsWith('/api/health')
        ? {
            status: 'degraded',
            service: 'genesis-backend',
            database: 'unconfigured',
            runtime: 'vercel-serverless',
            error: missingConfigMessage(err),
          }
        : {
            error: {
              code: 'BACKEND_UNAVAILABLE',
              message: missingConfigMessage(err),
            },
          };

    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(payload));
  }
}
