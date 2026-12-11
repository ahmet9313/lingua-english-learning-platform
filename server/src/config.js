import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(serverRoot, '..');

// .env: server/.env wins over the repo-root .env; real environment wins over both.
for (const file of [path.join(serverRoot, '.env'), path.join(repoRoot, '.env')]) {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}

const env = process.env;
const isProd = env.NODE_ENV === 'production';
const DEV_SECRET = 'dev-insecure-secret-change-me';
// DATA_DIR lets you keep the database + uploads outside the repo (deploys, tests).
const dataDir = env.DATA_DIR ? path.resolve(env.DATA_DIR) : path.join(serverRoot, 'data');
const uploadsDir = path.join(dataDir, 'uploads');

export const config = {
  isProd,
  port: Number.parseInt(env.PORT || '4000', 10),
  host: env.HOST || '0.0.0.0',
  jwtSecret: env.JWT_SECRET || DEV_SECRET,
  encryptionKey: env.ENCRYPTION_KEY || '',
  /** Only needed when the client is served from another origin (not the Vite proxy / not client/dist). */
  clientOrigin: env.CLIENT_ORIGIN || '',
  dataDir,
  dbPath: path.join(dataDir, 'app.db'),
  uploadsDir,
  avatarsDir: path.join(uploadsDir, 'avatars'),
  mangaDir: path.join(uploadsDir, 'manga'),
  novelsDir: path.join(uploadsDir, 'novels'),
  ttsCacheDir: path.join(dataDir, 'cache', 'tts'),
  clientDist: path.join(repoRoot, 'client', 'dist'),
  migrationsDir: path.join(serverRoot, 'src', 'db', 'migrations'),
  seedDir: path.join(serverRoot, 'src', 'seed'),
};

if (isProd && config.jwtSecret === DEV_SECRET) {
  throw new Error('JWT_SECRET ayarlanmamış. Üretimde server/.env içinde güçlü bir JWT_SECRET zorunlu (.env.example).');
}

for (const dir of [config.dataDir, config.avatarsDir, config.mangaDir, config.novelsDir, config.ttsCacheDir]) {
  fs.mkdirSync(dir, { recursive: true });
}
