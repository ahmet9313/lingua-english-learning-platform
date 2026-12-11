import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { fail } from './errors.js';

// Raster formats only: SVG can carry script, and every AI vision API accepts these four.
export const IMAGE_TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};
const NOVEL_EXTS = new Set(['.pdf', '.epub', '.txt']);

const extOf = (file) => path.extname(file.originalname || '').toLowerCase();

function storage(dirFor) {
  return multer.diskStorage({
    destination(req, _file, cb) {
      const dir = dirFor(req);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    // Random names: files are served from /uploads without auth, so URLs must be unguessable.
    filename(_req, file, cb) {
      cb(null, crypto.randomBytes(16).toString('hex') + extOf(file));
    },
  });
}

const imageFilter = (_req, file, cb) =>
  IMAGE_TYPES[extOf(file)] && /^image\//.test(file.mimetype)
    ? cb(null, true)
    : cb(fail(415, 'Yalnızca JPG, PNG, WEBP veya GIF yüklenebilir'));

export const avatarUpload = multer({
  storage: storage((req) => path.join(config.avatarsDir, String(req.user.id))),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: imageFilter,
});

export const mangaUpload = multer({
  storage: storage((req) => path.join(config.mangaDir, String(req.user.id), String(req.params.id))),
  limits: { fileSize: 20 * 1024 * 1024, files: 200 },
  fileFilter: imageFilter,
});

export const novelUpload = multer({
  storage: storage((req) => path.join(config.novelsDir, String(req.user.id))),
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) =>
    NOVEL_EXTS.has(extOf(file)) ? cb(null, true) : cb(fail(415, 'Yalnızca PDF, EPUB veya TXT yüklenebilir')),
});

/** Absolute disk path → public URL under /uploads. */
export function urlFor(absPath) {
  return '/uploads/' + path.relative(config.uploadsDir, absPath).split(path.sep).join('/');
}

/** Public /uploads URL → absolute disk path (null if it escapes the uploads dir). */
export function diskPathFor(url) {
  if (!url || !url.startsWith('/uploads/')) return null;
  const abs = path.resolve(config.uploadsDir, url.slice('/uploads/'.length));
  return abs.startsWith(config.uploadsDir + path.sep) ? abs : null;
}

export function removeUpload(url) {
  const abs = diskPathFor(url);
  if (abs) fs.rm(abs, { force: true }, () => {});
}
