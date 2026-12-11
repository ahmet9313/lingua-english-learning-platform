export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** throw fail(404) — or `row ?? fail(404)` is not valid JS, so use `must(row)`. */
export const fail = (status, message) => new HttpError(status, message);

export function must(value, message = 'Bulunamadı') {
  if (value == null) throw fail(404, message);
  return value;
}

/** Parse a positive integer route/body id or reject with 400. */
export function toId(raw) {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw fail(400, 'Geçersiz kimlik');
  return n;
}

export function notFound(_req, res) {
  res.status(404).json({ error: 'Bulunamadı' });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message || 'Sunucu hatası';
  if (err.code === 'LIMIT_FILE_SIZE') {
    status = 413;
    message = 'Dosya çok büyük';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'İstek çok büyük';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Geçersiz JSON';
  }
  if (status >= 500) {
    console.error('[error]', err);
    if (!(err instanceof HttpError)) message = 'Sunucu hatası';
  }
  if (res.headersSent) return res.end();
  res.status(status).json({ error: message });
}
