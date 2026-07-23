import { one, many, run, withTransaction } from '../db/index.js';
import { AppError } from './errors.js';
import { validateEmail } from './validation.js';

const DEFAULT_PROJECT_NAME = 'Uso de la app';
const ACTIVE_GAP_MAX_SECONDS = 90;
const SESSION_TIMEOUT_MS = 8 * 60 * 1000;

function nowIso() {
  return new Date().toISOString();
}

async function ensureClientAndProject(account, email) {
  return withTransaction(async (tx) => {
    let client = await tx.one('SELECT * FROM clients WHERE account_id = ? AND email = ?', [account.id, email]);
    if (!client) {
      const id = await tx.insert('INSERT INTO clients (account_id, name, email, hourly_rate_cents) VALUES (?, ?, ?, ?)', [
        account.id,
        email,
        email,
        account.default_rate_cents,
      ]);
      client = await tx.one('SELECT * FROM clients WHERE id = ?', [id]);
    }

    let project = await tx.one('SELECT * FROM projects WHERE client_id = ? AND name = ?', [client.id, DEFAULT_PROJECT_NAME]);
    if (!project) {
      const id = await tx.insert(
        "INSERT INTO projects (account_id, client_id, name, tracking_mode) VALUES (?, ?, ?, 'auto')",
        [account.id, client.id, DEFAULT_PROJECT_NAME]
      );
      project = await tx.one('SELECT * FROM projects WHERE id = ?', [id]);
    }

    return { client, project };
  });
}

function effectiveRate(project, client) {
  return project.hourly_rate_cents ?? client.hourly_rate_cents;
}

export async function recordHeartbeat(account, rawEmail) {
  const email = validateEmail(rawEmail);
  if (!email) throw new AppError('El heartbeat debe incluir un correo de usuario válido.');

  const { client, project } = await ensureClientAndProject(account, email);
  const now = Date.now();

  let session = await one("SELECT * FROM sessions WHERE account_id = ? AND client_id = ? AND status = 'open'", [
    account.id,
    client.id,
  ]);

  if (!session) {
    const iso = new Date(now).toISOString();
    const id = await one(
      `INSERT INTO sessions (account_id, client_id, project_id, rate_cents_applied, started_at, last_heartbeat_at, active_seconds)
       VALUES (?, ?, ?, ?, ?, ?, 0) RETURNING id`,
      [account.id, client.id, project.id, effectiveRate(project, client), iso, iso]
    ).then((r) => r.id);
    session = await one('SELECT * FROM sessions WHERE id = ?', [id]);
    return sessionState(session);
  }

  const gapSeconds = (now - Date.parse(session.last_heartbeat_at)) / 1000;
  let activeSeconds = session.active_seconds;
  if (gapSeconds > 0 && gapSeconds <= ACTIVE_GAP_MAX_SECONDS) {
    activeSeconds += gapSeconds;
  }
  await run('UPDATE sessions SET last_heartbeat_at = ?, active_seconds = ? WHERE id = ?', [
    new Date(now).toISOString(),
    activeSeconds,
    session.id,
  ]);
  return sessionState(await one('SELECT * FROM sessions WHERE id = ?', [session.id]));
}

function sessionState(session) {
  return {
    sessionId: session.id,
    activeSeconds: Math.round(session.active_seconds),
    rateCents: session.rate_cents_applied,
    startedAt: session.started_at,
  };
}

async function convertSessionToTimeEntry(tx, session) {
  const hours = session.active_seconds / 3600;
  if (hours <= 0) return null;

  const workDate = session.started_at.slice(0, 10);
  const id = await tx.insert(
    `INSERT INTO time_entries (account_id, project_id, work_date, duration_hours, description, rate_cents_applied, source, session_id)
     VALUES (?, ?, ?, ?, ?, ?, 'auto', ?)`,
    [session.account_id, session.project_id, workDate, hours, DEFAULT_PROJECT_NAME, session.rate_cents_applied, session.id]
  );
  await tx.run('UPDATE sessions SET time_entry_id = ? WHERE id = ?', [id, session.id]);
  return id;
}

export function closeSession(sessionId) {
  return withTransaction(async (tx) => {
    const session = await tx.one("SELECT * FROM sessions WHERE id = ? AND status = 'open'", [sessionId]);
    if (!session) return;
    await convertSessionToTimeEntry(tx, session);
    await tx.run("UPDATE sessions SET status = 'closed', closed_at = ? WHERE id = ?", [nowIso(), session.id]);
  });
}

export async function closeClientOpenSession(account, clientId) {
  const session = await one("SELECT id FROM sessions WHERE account_id = ? AND client_id = ? AND status = 'open'", [
    account.id,
    clientId,
  ]);
  if (session) await closeSession(session.id);
}

export async function sweepStaleSessions() {
  const cutoff = new Date(Date.now() - SESSION_TIMEOUT_MS).toISOString();
  const stale = await many("SELECT id FROM sessions WHERE status = 'open' AND last_heartbeat_at < ?", [cutoff]);
  for (const s of stale) await closeSession(s.id);
  return stale.length;
}
