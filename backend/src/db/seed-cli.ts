import 'dotenv/config';
import { loadConfig } from '../config/env';
import { createDatabase } from './database';
import { DEMO_CREDENTIALS, seedDatabase } from './seed';

async function main(): Promise<void> {
  const config = loadConfig();
  const db = createDatabase(config.dbPath);

  try {
    const summary = await seedDatabase(db);
    console.log('StagePass database seeded successfully:', summary);
    console.log(`Demo Admin: ${DEMO_CREDENTIALS.admin.email} / ${DEMO_CREDENTIALS.admin.password}`);
    console.log(`Demo User:  ${DEMO_CREDENTIALS.user.email} / ${DEMO_CREDENTIALS.user.password}`);
  } finally {
    if (db.open) {
      db.close();
    }
  }
}

main().catch((err) => {
  console.error('Failed to seed StagePass database:', err);
  process.exit(1);
});
