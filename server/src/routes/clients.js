import { Router } from 'express';
import { one, many, run, insert } from '../db/index.js';
import { AppError, notFound } from '../lib/errors.js';
import { centsFromDollarsInput, lineAmountCents } from '../lib/money.js';
import {
  requireNonEmptyString,
  validateEmail,
  requirePositiveNumber,
  optionalString,
} from '../lib/validation.js';
import { h } from '../lib/asyncHandler.js';

const router = Router();

async function pendingSummaryForClient(clientId, accountId) {
  const rows = await many(
    `SELECT te.duration_hours, te.rate_cents_applied
     FROM time_entries te
     WHERE te.account_id = ? AND te.invoice_id IS NULL
       AND te.project_id IN (SELECT id FROM projects WHERE client_id = ?)`,
    [accountId, clientId]
  );
  const hours = rows.reduce((s, r) => s + r.duration_hours, 0);
  const amountCents = rows.reduce((s, r) => s + lineAmountCents(r.duration_hours, r.rate_cents_applied), 0);
  return { pendingHours: hours, pendingAmountCents: amountCents };
}

router.get('/', h(async (req, res) => {
  const includeArchived = req.query.status === 'all';
  const clients = includeArchived
    ? await many('SELECT * FROM clients WHERE account_id = ? ORDER BY name', [req.account.id])
    : await many("SELECT * FROM clients WHERE account_id = ? AND status = 'active' ORDER BY name", [req.account.id]);

  const withSummary = [];
  for (const c of clients) withSummary.push({ ...c, ...(await pendingSummaryForClient(c.id, req.account.id)) });
  res.json(withSummary);
}));

router.post('/', h(async (req, res) => {
  const name = requireNonEmptyString(req.body.name, 'El nombre del cliente');
  const email = validateEmail(req.body.email);
  const phone = optionalString(req.body.phone);
  const ci = optionalString(req.body.ci);
  const hourlyRate = requirePositiveNumber(req.body.hourly_rate, 'La tarifa horaria');

  if (await one('SELECT id FROM clients WHERE account_id = ? AND name = ?', [req.account.id, name])) {
    throw new AppError('Ya existe un cliente con ese nombre.');
  }
  if (email && (await one('SELECT id FROM clients WHERE account_id = ? AND email = ?', [req.account.id, email]))) {
    throw new AppError('Ya existe un cliente con ese correo.');
  }

  const id = await insert(
    'INSERT INTO clients (account_id, name, email, phone, ci, hourly_rate_cents) VALUES (?, ?, ?, ?, ?, ?)',
    [req.account.id, name, email, phone, ci, centsFromDollarsInput(hourlyRate)]
  );
  res.status(201).json(await one('SELECT * FROM clients WHERE id = ?', [id]));
}));

async function getClientOr404(id, accountId) {
  const client = await one('SELECT * FROM clients WHERE id = ? AND account_id = ?', [id, accountId]);
  if (!client) throw notFound('Cliente');
  return client;
}

router.get('/:id', h(async (req, res) => {
  const client = await getClientOr404(req.params.id, req.account.id);
  const projects = await many('SELECT * FROM projects WHERE client_id = ? ORDER BY name', [client.id]);
  const invoices = await many('SELECT * FROM invoices WHERE client_id = ? ORDER BY issue_date DESC, id DESC', [client.id]);
  res.json({ ...client, ...(await pendingSummaryForClient(client.id, req.account.id)), projects, invoices });
}));

router.get('/:id/pending-entries', h(async (req, res) => {
  const client = await getClientOr404(req.params.id, req.account.id);
  const entries = await many(
    `SELECT te.*, p.name as project_name
     FROM time_entries te
     JOIN projects p ON p.id = te.project_id
     WHERE p.client_id = ? AND te.invoice_id IS NULL
     ORDER BY te.work_date`,
    [client.id]
  );
  res.json(entries);
}));

router.put('/:id', h(async (req, res) => {
  const client = await getClientOr404(req.params.id, req.account.id);

  const name = req.body.name !== undefined ? requireNonEmptyString(req.body.name, 'El nombre del cliente') : client.name;
  const email = req.body.email !== undefined ? validateEmail(req.body.email) : client.email;
  const phone = req.body.phone !== undefined ? optionalString(req.body.phone) : client.phone;
  const ci = req.body.ci !== undefined ? optionalString(req.body.ci) : client.ci;
  const hourlyRateCents =
    req.body.hourly_rate !== undefined
      ? centsFromDollarsInput(requirePositiveNumber(req.body.hourly_rate, 'La tarifa horaria'))
      : client.hourly_rate_cents;

  if (name !== client.name && (await one('SELECT id FROM clients WHERE account_id = ? AND name = ? AND id != ?', [req.account.id, name, client.id]))) {
    throw new AppError('Ya existe un cliente con ese nombre.');
  }
  if (email && email !== client.email && (await one('SELECT id FROM clients WHERE account_id = ? AND email = ? AND id != ?', [req.account.id, email, client.id]))) {
    throw new AppError('Ya existe un cliente con ese correo.');
  }

  await run('UPDATE clients SET name = ?, email = ?, phone = ?, ci = ?, hourly_rate_cents = ? WHERE id = ?', [
    name,
    email,
    phone,
    ci,
    hourlyRateCents,
    client.id,
  ]);
  res.json(await one('SELECT * FROM clients WHERE id = ?', [client.id]));
}));

router.post('/:id/archive', h(async (req, res) => {
  const client = await getClientOr404(req.params.id, req.account.id);
  await run("UPDATE clients SET status = 'archived' WHERE id = ?", [client.id]);
  res.json(await one('SELECT * FROM clients WHERE id = ?', [client.id]));
}));

router.post('/:id/unarchive', h(async (req, res) => {
  const client = await getClientOr404(req.params.id, req.account.id);
  await run("UPDATE clients SET status = 'active' WHERE id = ?", [client.id]);
  res.json(await one('SELECT * FROM clients WHERE id = ?', [client.id]));
}));

router.post('/:id/projects', h(async (req, res) => {
  const client = await getClientOr404(req.params.id, req.account.id);
  if (client.status !== 'active') {
    throw new AppError('No se pueden crear proyectos para un cliente archivado.');
  }

  const name = requireNonEmptyString(req.body.name, 'El nombre del proyecto');
  const hourlyRateCents =
    req.body.hourly_rate !== undefined && req.body.hourly_rate !== null && req.body.hourly_rate !== ''
      ? centsFromDollarsInput(requirePositiveNumber(req.body.hourly_rate, 'La tarifa horaria del proyecto'))
      : null;
  const trackingMode = req.body.tracking_mode === 'manual' ? 'manual' : 'auto';

  if (await one('SELECT id FROM projects WHERE client_id = ? AND name = ?', [client.id, name])) {
    throw new AppError('Ya existe un proyecto con ese nombre para este cliente.');
  }

  const id = await insert(
    'INSERT INTO projects (account_id, client_id, name, hourly_rate_cents, tracking_mode) VALUES (?, ?, ?, ?, ?)',
    [req.account.id, client.id, name, hourlyRateCents, trackingMode]
  );
  res.status(201).json(await one('SELECT * FROM projects WHERE id = ?', [id]));
}));

export default router;
