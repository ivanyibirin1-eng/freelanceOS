import { Router } from 'express';
import { many } from '../db/index.js';
import { sweepStaleSessions } from '../lib/sessions.js';
import { lineAmountCents } from '../lib/money.js';
import { h } from '../lib/asyncHandler.js';

const router = Router();

router.get('/', h(async (req, res) => {
  await sweepStaleSessions();

  const { client_id: clientId } = req.query;
  const clauses = ['s.account_id = ?'];
  const args = [req.account.id];
  if (clientId) { clauses.push('s.client_id = ?'); args.push(Number(clientId)); }

  const rows = await many(
    `SELECT s.*, c.name as client_name, p.name as project_name
     FROM sessions s
     JOIN clients c ON c.id = s.client_id
     JOIN projects p ON p.id = s.project_id
     WHERE ${clauses.join(' AND ')}
     ORDER BY s.started_at DESC, s.id DESC
     LIMIT 200`,
    args
  );

  res.json(
    rows.map((s) => {
      const hours = s.active_seconds / 3600;
      return {
        id: s.id,
        client_name: s.client_name,
        project_name: s.project_name,
        started_at: s.started_at,
        last_heartbeat_at: s.last_heartbeat_at,
        active_seconds: Math.round(s.active_seconds),
        active_hours: hours,
        rate_cents_applied: s.rate_cents_applied,
        amount_cents: lineAmountCents(hours, s.rate_cents_applied),
        status: s.status,
        billed: s.time_entry_id !== null,
      };
    })
  );
}));

export default router;
