import { Router } from 'express';
import { one, many } from '../db/index.js';
import { lineAmountCents } from '../lib/money.js';
import { h } from '../lib/asyncHandler.js';

const router = Router();

router.get('/summary', h(async (req, res) => {
  const accountId = req.account.id;
  const pendingEntries = await many('SELECT duration_hours, rate_cents_applied FROM time_entries WHERE account_id = ? AND invoice_id IS NULL', [accountId]);
  const pendingAmountCents = pendingEntries.reduce((s, e) => s + lineAmountCents(e.duration_hours, e.rate_cents_applied), 0);
  const pendingHours = pendingEntries.reduce((s, e) => s + e.duration_hours, 0);

  const issuedTotal = Number((await one("SELECT COALESCE(SUM(total_cents), 0) as total FROM invoices WHERE account_id = ? AND status = 'issued'", [accountId])).total);

  const monthPrefix = new Date().toISOString().slice(0, 7);
  const monthHours = Number((await one("SELECT COALESCE(SUM(duration_hours), 0) as total FROM time_entries WHERE account_id = ? AND work_date LIKE ? || '%'", [accountId, monthPrefix])).total);

  res.json({ pendingAmountCents, pendingHours, issuedNotPaidCents: issuedTotal, monthHours });
}));

router.get('/revenue', h(async (req, res) => {
  const accountId = req.account.id;
  const months = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    months.push(d.toISOString().slice(0, 7));
  }

  const rows = await many(
    `SELECT substr(issue_date, 1, 7) as month,
            COALESCE(SUM(CASE WHEN status IN ('issued','paid') THEN total_cents ELSE 0 END), 0) as invoiced_cents,
            COALESCE(SUM(CASE WHEN status = 'paid' THEN total_cents ELSE 0 END), 0) as collected_cents
     FROM invoices
     WHERE account_id = ? AND substr(issue_date, 1, 7) >= ?
     GROUP BY month`,
    [accountId, months[0]]
  );

  const byMonth = new Map(rows.map((r) => [r.month, r]));
  res.json(
    months.map((m) => ({
      month: m,
      invoicedCents: Number(byMonth.get(m)?.invoiced_cents ?? 0),
      collectedCents: Number(byMonth.get(m)?.collected_cents ?? 0),
    }))
  );
}));

router.get('/clients-activity', h(async (req, res) => {
  const accountId = req.account.id;
  const monthPrefix = new Date().toISOString().slice(0, 7);
  const clients = await many("SELECT * FROM clients WHERE account_id = ? AND status = 'active' ORDER BY name", [accountId]);

  const result = [];
  for (const c of clients) {
    const pending = await many(
      `SELECT duration_hours, rate_cents_applied FROM time_entries
       WHERE account_id = ? AND invoice_id IS NULL
         AND project_id IN (SELECT id FROM projects WHERE client_id = ?)`,
      [accountId, c.id]
    );
    const pendingAmountCents = pending.reduce((s, e) => s + lineAmountCents(e.duration_hours, e.rate_cents_applied), 0);

    const monthHours = (await one(
      `SELECT COALESCE(SUM(duration_hours), 0) as h FROM time_entries
       WHERE account_id = ? AND work_date LIKE ? || '%'
         AND project_id IN (SELECT id FROM projects WHERE client_id = ?)`,
      [accountId, monthPrefix, c.id]
    )).h;

    const lastSession = (await one('SELECT MAX(last_heartbeat_at) as last FROM sessions WHERE client_id = ?', [c.id])).last;

    result.push({
      id: c.id,
      name: c.name,
      email: c.email,
      pendingAmountCents,
      monthHours,
      lastActivityAt: lastSession,
    });
  }

  res.json(result);
}));

export default router;
