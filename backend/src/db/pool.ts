import pg from 'pg';
import type { AppConfig } from '../config.js';

const { Pool } = pg;

export type DbPool = pg.Pool;

function needsSsl(databaseUrl: string): boolean {
  if (process.env.PGSSLMODE === 'disable') return false;
  if (/sslmode=disable/i.test(databaseUrl)) return false;
  if (/localhost|127\.0\.0\.1/i.test(databaseUrl)) return false;
  return (
    process.env.VERCEL === '1' ||
    /sslmode=require|neon\.tech|supabase\.co|vercel-storage|amazonaws\.com/i.test(databaseUrl)
  );
}

export function createPool(config: AppConfig): DbPool {
  const serverless = process.env.VERCEL === '1';
  return new Pool({
    connectionString: config.databaseUrl,
    // Serverless isolates should keep the pool tiny; the long-running JRE/local
    // process can use a modest pool.
    max: serverless ? 1 : config.nodeEnv === 'production' ? 10 : 5,
    idleTimeoutMillis: serverless ? 10_000 : 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: needsSsl(config.databaseUrl) ? { rejectUnauthorized: false } : undefined,
  });
}

export async function checkDatabase(pool: DbPool): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
    return true;
  } finally {
    client.release();
  }
}
