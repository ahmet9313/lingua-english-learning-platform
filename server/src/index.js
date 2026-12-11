import fs from 'node:fs';
import path from 'node:path';
import compression from 'compression';
import express from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import { migrate } from './db/migrate.js';
import { seed } from './db/seed.js';
import { authRequired } from './http/auth.js';
import { errorHandler, notFound } from './http/errors.js';
import authRoutes from './routes/auth.js';
import mangaRoutes from './routes/manga.js';
import novelRoutes from './routes/novels.js';
import practiceRoutes from './routes/practice.js';
import profileRoutes from './routes/profile.js';
import statsRoutes from './routes/stats.js';
import storyRoutes, { assistantRouter } from './routes/stories.js';
import translateRoutes from './routes/translate.js';
import ttsRoutes from './routes/tts.js';
import vocabRoutes from './routes/vocab.js';

migrate();
seed();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback'); // correct req.ip behind the Vite dev proxy / a local reverse proxy

app.use(
  helmet({
    // The app is meant to be reachable over plain http on the LAN: no HSTS, no https upgrade.
    strictTransportSecurity: false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        mediaSrc: ["'self'", 'blob:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: null,
      },
    },
  })
);

// Optional CORS, only when the client is hosted on a different origin.
if (config.clientOrigin) {
  app.use((req, res, next) => {
    if (req.headers.origin === config.clientOrigin) {
      res.set({
        'Access-Control-Allow-Origin': config.clientOrigin,
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE',
        Vary: 'Origin',
      });
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
}

// gzip/brotli for JSON + text; never buffer event streams.
app.use(compression({ filter: (req, res) => !String(res.getHeader('Content-Type')).includes('event-stream') && compression.filter(req, res) }));
app.use(express.json({ limit: '25mb' }));
app.use((req, _res, next) => {
  req.body ??= {};
  next();
});

// Uploaded files have random, never-reused names → cache forever. `sandbox` stops a file
// opened directly from running script or reading the app's origin.
app.use(
  '/uploads',
  express.static(config.uploadsDir, {
    immutable: true,
    maxAge: '365d',
    index: false,
    fallthrough: false,
    setHeaders: (res) => res.set('Content-Security-Policy', "default-src 'none'; sandbox"),
  }),
  (_err, _req, res, _next) => res.status(404).end()
);

const api = express.Router();
api.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
api.get('/health', (_req, res) => res.json({ ok: true }));
api.use('/auth', authRoutes);
api.use(authRequired);
api.use('/profile', profileRoutes);
api.use('/stats', statsRoutes);
api.use('/stories', storyRoutes);
api.use('/assistant', assistantRouter);
api.use('/manga', mangaRoutes);
api.use('/novels', novelRoutes);
api.use('/vocab', vocabRoutes);
api.use('/practice', practiceRoutes);
api.use('/translate', translateRoutes);
api.use('/tts', ttsRoutes);
api.use(notFound);
app.use('/api', api);

// Production: serve the built client from the same origin (`npm run build && npm start`).
const indexHtml = path.join(config.clientDist, 'index.html');
if (fs.existsSync(indexHtml)) {
  app.use(
    express.static(config.clientDist, {
      index: false,
      setHeaders(res, file) {
        // Vite fingerprints everything under /assets.
        if (file.includes(`${path.sep}assets${path.sep}`)) res.set('Cache-Control', 'public, max-age=31536000, immutable');
      },
    })
  );
  app.use((req, res, next) => {
    if (req.method !== 'GET' || path.extname(req.path)) return next();
    res.set('Cache-Control', 'no-cache').sendFile(indexHtml);
  });
}

app.use(errorHandler);

app.listen(config.port, config.host, (err) => {
  if (err) {
    console.error(err.code === 'EADDRINUSE' ? `[server] ${config.port} portu kullanımda. Eski süreci kapat ya da PORT değiştir.` : err);
    process.exit(1);
  }
  console.log(`[server] http://localhost:${config.port}${fs.existsSync(indexHtml) ? ' (API + client)' : ' (API)'}`);
});
