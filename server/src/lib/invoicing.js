import { withTransaction } from '../db/index.js';
import { AppError, notFound } from './errors.js';
import { lineAmountCents, taxAmountCents } from './money.js';
import { todayIso, addDaysIso } from './dates.js';

// Bloques de media hora, redondeo al más cercano (uso automático).
export function roundToNearestHalfHour(hours) {
  return Math.round(hours * 2) / 2;
}

// Número de factura: prefijo de año + correlativo continuo POR CUENTA.
async function nextInvoiceNumber(tx, accountId) {
  const row = await tx.one('SELECT invoice_next_value FROM accounts WHERE id = ?', [accountId]);
  const value = row.invoice_next_value;
  await tx.run('UPDATE accounts SET invoice_next_value = invoice_next_value + 1 WHERE id = ?', [accountId]);
  const year = new Date().getFullYear();
  return `${year}-${String(value).padStart(4, '0')}`;
}

function buildLines(entries, groupByDescription) {
  const manual = entries.filter((e) => e.source !== 'auto');
  const auto = entries.filter((e) => e.source === 'auto');
  const lines = [];

  if (!groupByDescription) {
    for (const e of manual.slice().sort((a, b) => a.work_date.localeCompare(b.work_date))) {
      lines.push({
        description: e.description,
        hours: e.duration_hours,
        rate_cents: e.rate_cents_applied,
        amount_cents: lineAmountCents(e.duration_hours, e.rate_cents_applied),
      });
    }
  } else {
    const groups = new Map();
    for (const e of manual) {
      const key = `${e.description} ${e.rate_cents_applied}`;
      if (!groups.has(key)) {
        groups.set(key, { description: e.description, hours: 0, rate_cents: e.rate_cents_applied, amount_cents: 0 });
      }
      const g = groups.get(key);
      g.hours += e.duration_hours;
      g.amount_cents += lineAmountCents(e.duration_hours, e.rate_cents_applied);
    }
    lines.push(...Array.from(groups.values()));
  }

  const autoGroups = new Map();
  for (const e of auto) {
    const key = `${e.description} ${e.rate_cents_applied}`;
    if (!autoGroups.has(key)) {
      autoGroups.set(key, { description: e.description, rawHours: 0, rate_cents: e.rate_cents_applied });
    }
    autoGroups.get(key).rawHours += e.duration_hours;
  }
  for (const g of autoGroups.values()) {
    const roundedHours = roundToNearestHalfHour(g.rawHours);
    if (roundedHours <= 0) continue;
    lines.push({
      description: g.description,
      hours: roundedHours,
      rate_cents: g.rate_cents,
      amount_cents: lineAmountCents(roundedHours, g.rate_cents),
    });
  }

  return lines.sort((a, b) => a.description.localeCompare(b.description));
}

export function generateInvoice(params) {
  return withTransaction(async (tx) => {
    const { account, clientId, entryIds, groupByDescription, taxPercent, dueDate } = params;
    const accountId = account.id;

    const client = await tx.one('SELECT * FROM clients WHERE id = ? AND account_id = ?', [clientId, accountId]);
    if (!client) throw notFound('Cliente');

    if (!entryIds || entryIds.length === 0) {
      throw new AppError('Selecciona al menos un registro de horas para generar la factura.');
    }

    const placeholders = entryIds.map(() => '?').join(',');
    const entries = await tx.many(
      `SELECT te.*, p.client_id as project_client_id
       FROM time_entries te
       JOIN projects p ON p.id = te.project_id
       WHERE te.id IN (${placeholders}) AND te.account_id = ?`,
      [...entryIds, accountId]
    );

    if (entries.length !== entryIds.length) {
      throw new AppError('Alguno de los registros de horas seleccionados no existe.');
    }
    for (const e of entries) {
      if (e.invoice_id !== null) {
        throw new AppError(`El registro de horas del ${e.work_date} ya fue incluido en otra factura.`);
      }
      if (e.project_client_id !== client.id) {
        throw new AppError('Todos los registros de horas deben pertenecer al cliente seleccionado.');
      }
    }

    const lines = buildLines(entries, groupByDescription);
    if (lines.length === 0) {
      throw new AppError('El uso seleccionado no alcanza el mínimo facturable de media hora.');
    }
    const subtotalCents = lines.reduce((sum, l) => sum + l.amount_cents, 0);
    const effectiveTaxPercent = taxPercent ?? account.default_tax_percent;
    const taxCents = taxAmountCents(subtotalCents, effectiveTaxPercent);
    const totalCents = subtotalCents + taxCents;

    const issueDate = todayIso();
    const finalDueDate = dueDate || addDaysIso(issueDate, account.default_due_days);
    if (finalDueDate <= issueDate) {
      throw new AppError('La fecha de vencimiento debe ser posterior a la fecha de emisión.');
    }

    const number = await nextInvoiceNumber(tx, accountId);

    const invoiceId = await tx.insert(
      `INSERT INTO invoices (account_id, number, client_id, issue_date, due_date, subtotal_cents, tax_percent, tax_cents, total_cents, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')`,
      [accountId, number, client.id, issueDate, finalDueDate, subtotalCents, effectiveTaxPercent, taxCents, totalCents]
    );

    let sortOrder = 0;
    for (const l of lines) {
      await tx.run(
        `INSERT INTO invoice_lines (invoice_id, description, hours, rate_cents, amount_cents, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [invoiceId, l.description, l.hours, l.rate_cents, l.amount_cents, sortOrder++]
      );
    }

    for (const e of entries) {
      await tx.run('UPDATE time_entries SET invoice_id = ? WHERE id = ? AND account_id = ?', [invoiceId, e.id, accountId]);
    }

    return tx.one('SELECT * FROM invoices WHERE id = ?', [invoiceId]);
  });
}

const ISSUE_TRANSITIONS = {
  draft: ['issued', 'void'],
  issued: ['paid', 'void'],
  paid: [],
  void: [],
};

export function transitionInvoice(account, invoiceId, targetStatus) {
  return withTransaction(async (tx) => {
    const invoice = await tx.one('SELECT * FROM invoices WHERE id = ? AND account_id = ?', [invoiceId, account.id]);
    if (!invoice) throw notFound('Factura');

    const allowed = ISSUE_TRANSITIONS[invoice.status] || [];
    if (!allowed.includes(targetStatus)) {
      throw new AppError(`No se puede pasar una factura de estado "${invoice.status}" a "${targetStatus}".`);
    }

    const now = new Date().toISOString();
    if (targetStatus === 'issued') {
      await tx.run('UPDATE invoices SET status = ?, issued_at = ? WHERE id = ?', ['issued', now, invoiceId]);
    } else if (targetStatus === 'paid') {
      await tx.run('UPDATE invoices SET status = ?, paid_at = ? WHERE id = ?', ['paid', now, invoiceId]);
    } else if (targetStatus === 'void') {
      await tx.run('UPDATE invoices SET status = ?, voided_at = ? WHERE id = ?', ['void', now, invoiceId]);
      await tx.run('UPDATE time_entries SET invoice_id = NULL WHERE invoice_id = ?', [invoiceId]);
    }

    return tx.one('SELECT * FROM invoices WHERE id = ?', [invoiceId]);
  });
}
