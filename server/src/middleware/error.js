'use strict';

// 404 handler
function notFound(req, res) {
  res.status(404).json({ error: 'Bulunamadı' });
}

// Central error handler
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) console.error('[error]', err);
  res.status(status).json({ error: err.message || 'Sunucu hatası' });
}

// Wrap async route handlers so thrown errors hit errorHandler
function asyncH(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

module.exports = { notFound, errorHandler, asyncH };
