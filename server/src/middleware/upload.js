'use strict';
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const sanitize = require('sanitize-filename');
const config = require('../config');

function makeStorage(getDir) {
  return multer.diskStorage({
    destination(req, file, cb) {
      const dir = getDir(req);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename(req, file, cb) {
      const ext = path.extname(file.originalname) || '';
      const base = sanitize(path.basename(file.originalname, ext)).slice(0, 40) || 'file';
      const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
      cb(null, `${base}-${unique}${ext.toLowerCase()}`);
    },
  });
}

const avatarUpload = multer({
  storage: makeStorage((req) => path.join(config.avatarsDir, String(req.user.id))),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    cb(null, /image\//.test(file.mimetype));
  },
});

const mangaUpload = multer({
  storage: makeStorage((req) =>
    path.join(config.mangaDir, String(req.user.id), String(req.params.id))
  ),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    cb(null, /image\//.test(file.mimetype));
  },
});

const novelUpload = multer({
  storage: makeStorage((req) => path.join(config.novelsDir, String(req.user.id))),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    cb(null, /\.(pdf|epub|txt)$/i.test(file.originalname));
  },
});

module.exports = { avatarUpload, mangaUpload, novelUpload };
