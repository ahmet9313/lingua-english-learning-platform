// `npm run seed` — migrate + seed without starting the server.
import { migrate } from '../db/migrate.js';
import { seed } from '../db/seed.js';

migrate();
seed();
console.log('[seed] done');
