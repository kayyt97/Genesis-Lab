import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DbPool } from './pool.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function resolveMigrationsDir(): string {
  const candidates = [
    path.join(__dirname, 'migrations'),
    path.join(process.cwd(), 'backend/src/db/migrations'),
    path.join(process.cwd(), 'backend/dist/db/migrations'),
    path.join(process.cwd(), 'src/db/migrations'),
  ];
  const found = candidates.find((dir) => fs.existsSync(dir));
  if (!found) {
    throw new Error('Database migration files were not found.');
  }
  return found;
}

export async function runMigrations(pool: DbPool): Promise<string[]> {
  const applied: string[] = [];
  const client = await pool.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
    await client.query('SELECT pg_advisory_lock($1)', [88110032]);

    const migrationsDir = resolveMigrationsDir();
    const files = fs
      .readdirSync(migrationsDir)
      .filter((file) => file.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const existing = await client.query('SELECT 1 FROM schema_migrations WHERE id = $1', [file]);
      if (existing.rowCount && existing.rowCount > 0) {
        continue;
      }

      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (id) VALUES ($1)', [file]);
        await client.query('COMMIT');
        applied.push(file);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [88110032]);
    } catch {
      // Ignore unlock failures during shutdown.
    }
    client.release();
  }

  return applied;
}
