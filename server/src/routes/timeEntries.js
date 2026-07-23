import { Router } from 'express';
import { one, many, run, insert } from '../db/index.js';
import { AppError, notFound } from '../lib/errors.js';
import { requireNonEmptyString, requireDurationHours, requireDateNotFuture } from '../lib/validation.js';
import { effectiveRateCents } from '../lib/rates.js';
import { todayIso } from '../lib/dates.js';
import { h } from '../lib/asyncHandler.js';

// Regla de duplicados (solo entradas manuales): mismo proyecto + fecha + duración.
async function manualDuplicateExists(projectId, workDate, duration, excludeId = null) {
  const base = "SELECT id FROM time_entries WHERE project_id = ? AND source = 'manual' AND work_date = ? AND duration_hours = ?";
  const row =
    excludeId === null
      ? await one(base, [projectId, workDate, duration])
      : await one(`${base} AND id != ?`, [projectId, workDate, duration, excludeId]);
  return !!row;
}

// Montado en /api/projects/:projectId/time-entries
export const projectTimeEntriesRouter = Router({ mergeParams: true });

projectTimeEntriesRouter.get('/', h(async (req, res) => {
  const project = await one('SELECT * FROM projects WHERE id = ? AND account_id = ?', [req.params.projectId, req.account.id]);
  if (!project) throw notFound('Proyecto');
  res.json(await many('SELECT * FROM time_entries WHERE project_id = ? ORDER BY work_date DESC, id DESC', [project.id]));
}));

projectTimeEntriesRouter.post('/', h(async (req, res) => {
  const project = await one('SELECT * FROM projects WHERE id = ? AND account_id = ?', [req.params.projectId, req.account.id]);
  if (!project) throw notFound('Proyecto');
  if (project.status !== 'active') {
    throw new AppError('No se pueden registrar horas nuevas en un proyecto cerrado.');
  }

  const client = await one('SELECT * FROM clients WHERE id = ?', [project.client_id]);
  const rateCents = effectiveRateCents(project, client);
  if (!rateCents || rateCents <= 0) {
    throw new AppError('Este proyecto no tiene una tarifa definida ni el cliente asociado tiene una tarifa válida.');
  }

  const workDate = requireDateNotFuture(req.body.work_date || todayIso(), 'La fecha de trabajo');
  if (workDate > todayIso()) throw new AppError('La fecha de trabajo no puede ser futura.');
  const duration = requireDurationHours(req.body.duration_hours);
  const description = requireNonEmptyString(req.body.description, 'La descripción');

  if (await manualDuplicateExists(project.id, workDate, duration)) {
    throw new AppError('Ya existe un registro de horas para este proyecto con la misma fecha y la misma duración.');
  }

  const id = await insert(
    `INSERT INTO time_entries (account_id, project_id, work_date, duration_hours, description, rate_cents_applied, source)
     VALUES (?, ?, ?, ?, ?, ?, 'manual')`,
    [req.account.id, project.id, workDate, duration, description, rateCents]
  );
  res.status(201).json(await one('SELECT * FROM time_entries WHERE id = ?', [id]));
}));

// Montado en /api/time-entries
export const timeEntriesRouter = Router();

async function getEntryOr404(id, accountId) {
  const entry = await one('SELECT * FROM time_entries WHERE id = ? AND account_id = ?', [id, accountId]);
  if (!entry) throw notFound('Registro de horas');
  return entry;
}

timeEntriesRouter.put('/:id', h(async (req, res) => {
  const entry = await getEntryOr404(req.params.id, req.account.id);
  if (entry.invoice_id !== null) {
    throw new AppError('Este registro de horas ya fue facturado y no puede editarse.');
  }
  if (entry.source === 'auto') {
    throw new AppError('Los registros de uso automático no se editan a mano; puedes eliminarlos si no aplican.');
  }

  const workDate = req.body.work_date !== undefined ? requireDateNotFuture(req.body.work_date, 'La fecha de trabajo') : entry.work_date;
  if (workDate > todayIso()) throw new AppError('La fecha de trabajo no puede ser futura.');
  const duration = req.body.duration_hours !== undefined ? requireDurationHours(req.body.duration_hours) : entry.duration_hours;
  const description = req.body.description !== undefined ? requireNonEmptyString(req.body.description, 'La descripción') : entry.description;

  if (await manualDuplicateExists(entry.project_id, workDate, duration, entry.id)) {
    throw new AppError('Ya existe un registro de horas para este proyecto con la misma fecha y la misma duración.');
  }

  await run('UPDATE time_entries SET work_date = ?, duration_hours = ?, description = ? WHERE id = ?', [
    workDate,
    duration,
    description,
    entry.id,
  ]);
  res.json(await one('SELECT * FROM time_entries WHERE id = ?', [entry.id]));
}));

timeEntriesRouter.delete('/:id', h(async (req, res) => {
  const entry = await getEntryOr404(req.params.id, req.account.id);
  if (entry.invoice_id !== null) {
    throw new AppError('Este registro de horas ya fue facturado y no puede eliminarse.');
  }
  await run('DELETE FROM time_entries WHERE id = ?', [entry.id]);
  res.status(204).end();
}));

export default timeEntriesRouter;
