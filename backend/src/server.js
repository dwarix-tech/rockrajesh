import { env } from './config/env.js';
import { createApp } from './app.js';
import { runMigrations } from './db/migrate.js';
import { seedSuperAdmin } from './db/seedAdmin.js';

const { app, pool } = createApp();

async function boot() {
  await runMigrations(pool);
  if (env.seedAdmin.mobile && env.seedAdmin.password) {
    await seedSuperAdmin(pool, env.seedAdmin);
  }
  app.listen(env.port, () => {
    console.log(`Rock Rajesh Academy API listening on http://localhost:${env.port}`);
  });
}

boot().catch((err) => {
  console.error('Failed to start API server:', err);
  process.exit(1);
});
