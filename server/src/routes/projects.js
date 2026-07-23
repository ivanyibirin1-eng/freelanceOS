import { Router } from 'express';
import { one, many, run } from '../db/index.js';
import { AppError, notFound } from '../lib/errors.js';
import { centsFromDollarsInput, lineAmountCents } from '../lib/money.js';
import { requireNonEmptyString, requirePositiveNumber } from '../lib/validation.js';
import { effectiveRateCents } from '../lib/rates.js';
import { h } from '../lib/asyncHandler.js';

const router = Router();

async function getProjectOr404(id, accountId) {
  const project = await one('SELECT * FROM projects WHERE id = ? AND account_id = ?', [id, accountId]);
  if (!project) throw notFound('Proyecto');
  return project;
}

router.get('/:id', h(async (req, res) => {
  const project = await getProjectOr404(req.params.id, req.account.id);
  const client = await one('SELECT * FROM clients WHERE id = ?', [project.client_id]);

  const entries = await many('SELECT * FROM time_entries WHERE project_id = ? ORDER BY work_date DESC, id DESC', [project.id]);

  const totalAmountCents = entries.reduce((s, e) => s + lineAmountCents(e.duration_hours, e.rate_cents_applied), 0);
  const pending = entries.filter((e) => e.invoice_id === null);
  const pendingHours = pending.reduce((s, e) => s + e.duration_hours, 0);
  const pendingAmountCents = pending.reduce((s, e) => s + lineAmountCents(e.duration_hours, e.rate_cents_applied), 0);

  res.json({
    ...project,
    client_name: client.name,
    effective_rate_cents: effectiveRateCents(project, client),
    entries,
    totalHours: entries.reduce((s, e) => s + e.duration_hours, 0),
    totalAmountCents,
    pendingHours,
    pendingAmountCents,
  });
}));

router.put('/:id', h(async (req, res) => {
  const project = await getProjectOr404(req.params.id, req.account.id);

  const name = req.body.name !== undefined ? requireNonEmptyString(req.body.name, 'El nombre del proyecto') : project.name;
  let hourlyRateCents = project.hourly_rate_cents;
  if (req.body.hourly_rate !== undefined) {
    hourlyRateCents =
      req.body.hourly_rate === null || req.body.hourly_rate === ''
        ? null
        : centsFromDollarsInput(requirePositiveNumber(req.body.hourly_rate, 'La tarifa horaria del proyecto'));
  }
  const trackingMode =
    req.body.tracking_mode !== undefined ? (req.body.tracking_mode === 'manual' ? 'manual' : 'auto') : project.tracking_mode;

  if (name !== project.name && (await one('SELECT id FROM projects WHERE client_id = ? AND name = ? AND id != ?', [project.client_id, name, project.id]))) {
    throw new AppError('Ya existe un proyecto con ese nombre para este cliente.');
  }

  await run('UPDATE projects SET name = ?, hourly_rate_cents = ?, tracking_mode = ? WHERE id = ?', [
    name,
    hourlyRateCents,
    trackingMode,
    project.id,
  ]);
  res.json(await one('SELECT * FROM projects WHERE id = ?', [project.id]));
}));

router.post('/:id/close', h(async (req, res) => {
  const project = await getProjectOr404(req.params.id, req.account.id);
  await run("UPDATE projects SET status = 'closed' WHERE id = ?", [project.id]);
  res.json(await one('SELECT * FROM projects WHERE id = ?', [project.id]));
}));

router.post('/:id/reopen', h(async (req, res) => {
  const project = await getProjectOr404(req.params.id, req.account.id);
  await run("UPDATE projects SET status = 'active' WHERE id = ?", [project.id]);
  res.json(await one('SELECT * FROM projects WHERE id = ?', [project.id]));
}));

export default router;
