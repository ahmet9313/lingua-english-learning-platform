import { Router } from 'express';
import { fail } from '../http/errors.js';
import { dashboard, logActivity } from '../services/stats.js';

const router = Router();

router.get('/dashboard', (req, res) => res.json(dashboard(req.user.id)));

// The client reports active study minutes (tab visible). Nothing else is client-loggable.
router.post('/activity', (req, res) => {
  if (req.body.kind !== 'study_time') throw fail(400, 'Geçersiz etkinlik');
  const minutes = Math.min(30, Math.max(1, Number.parseInt(req.body.amount, 10) || 1));
  logActivity(req.user.id, 'study_time', minutes);
  res.json({ ok: true });
});

export default router;
