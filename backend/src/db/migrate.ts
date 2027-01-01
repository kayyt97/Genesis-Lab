import { loadConfig } from '../config.js';
import { createPool } from './pool.js';
import { runMigrations } from './runMigrations.js';

async function migrate(): Promise<void> {
  const config = loadConfig();
  const pool = createPool(config);

  try {
    const applied = await runMigrations(pool);
    for (const file of applied) {
      console.log(`apply ${file}`);
    }
    console.log('Migrations complete.');
  } finally {
    await pool.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err instanceof Error ? err.message : 'unknown error');
  process.exit(1);
});
