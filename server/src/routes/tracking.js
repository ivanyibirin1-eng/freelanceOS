import { Router } from 'express';
import { requireApiKey } from '../lib/auth.js';
import { recordHeartbeat, closeClientOpenSession } from '../lib/sessions.js';
import { one } from '../db/index.js';
import { h } from '../lib/asyncHandler.js';

// Ingesta de uso desde la web app del freelance. Autenticado por API key.
const router = Router();

router.post('/heartbeat', requireApiKey, h(async (req, res) => {
  const state = await recordHeartbeat(req.account, req.body?.email);
  res.json(state);
}));

// Se invoca al cerrar la pestaña (navigator.sendBeacon).
router.post('/end', requireApiKey, h(async (req, res) => {
  const email = req.body?.email;
  if (email) {
    const client = await one('SELECT id FROM clients WHERE account_id = ? AND email = ?', [req.account.id, email]);
    if (client) await closeClientOpenSession(req.account, client.id);
  }
  res.json({ ok: true });
}));

export default router;
