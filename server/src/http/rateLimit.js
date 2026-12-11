// Small in-memory sliding-window limiter (login / register brute-force guard).
export function rateLimit({ windowMs, max, key = (req) => req.ip }) {
  const hits = new Map();
  setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [k, times] of hits) {
      if (times[times.length - 1] < cutoff) hits.delete(k);
    }
  }, windowMs).unref();

  return (req, res, next) => {
    const k = key(req);
    const now = Date.now();
    const times = (hits.get(k) || []).filter((t) => t > now - windowMs);
    if (times.length >= max) {
      res.set('Retry-After', String(Math.ceil((times[0] + windowMs - now) / 1000)));
      return res.status(429).json({ error: 'Çok fazla deneme. Biraz sonra tekrar dene.' });
    }
    times.push(now);
    hits.set(k, times);
    next();
  };
}
