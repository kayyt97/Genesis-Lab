import { describe, expect, test, beforeEach } from 'bun:test';
import { createServer } from 'node:http';
import request from 'supertest';
import { loadConfig, resetConfigCache } from '../config.js';
import handler, { resetServerlessCache } from '../serverless.js';

describe('Vercel/serverless configuration', () => {
  beforeEach(() => {
    resetConfigCache();
    resetServerlessCache();
  });

  test('accepts POSTGRES_URL when DATABASE_URL is empty', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      POSTGRES_URL: 'postgres://example:example@localhost:5432/genesis',
      SESSION_SECRET: 'test-session-secret-32chars-min',
    });
    expect(config.databaseUrl).toContain('localhost:5432/genesis');
  });

  test('derives allowed origins from Vercel host variables', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://example:example@localhost:5432/genesis',
      SESSION_SECRET: 'test-session-secret-32chars-min',
      VERCEL: '1',
      VERCEL_URL: 'genesis-lab-i7nm.vercel.app',
    });
    expect(config.allowedOrigin).toContain('https://genesis-lab-i7nm.vercel.app');
    expect(config.cookieSecure).toBe(true);
  });
});

describe('serverless handler', () => {
  beforeEach(() => {
    resetConfigCache();
    resetServerlessCache();
  });

  test('returns JSON 503 instead of crashing when required secrets are missing', async () => {
    const previous = { ...process.env };
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;
    delete process.env.SESSION_SECRET;
    process.env.NODE_ENV = 'test';

    const server = createServer((req, res) => {
      void handler(req, res);
    });

    try {
      const res = await request(server).get('/api/health');
      expect(res.status).toBe(503);
      expect(res.body.service).toBe('genesis-backend');
      expect(res.body.database).toBe('unconfigured');
      expect(JSON.stringify(res.body)).not.toContain('PPQ_API_KEY=');
    } finally {
      server.close();
      for (const key of Object.keys(process.env)) {
        if (!(key in previous)) delete process.env[key];
      }
      Object.assign(process.env, previous);
    }
  });
});
