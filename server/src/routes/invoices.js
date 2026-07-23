import { Router } from 'express';
import { one, many, run } from '../db/index.js';
import { AppError, notFound } from '../lib/errors.js';
import { generateInvoice, transitionInvoice } from '../lib/invoicing.js';
import { taxAmountCents } from '../lib/money.js';
import { h } from '../lib/asyncHandler.js';

async function getInvoiceWithLines(id, accountId) {
  const invoice = await one('SELECT * FROM invoices WHERE id = ? AND account_id = ?', [id, accountId]);
  if (!invoice) return null;
  const client = await one('SELECT * FROM clients WHERE id = ?', [invoice.client_id]);
  const lines = await many('SELECT * FROM invoice_lines WHERE invoice_id = ? ORDER BY sort_order', [invoice.id]);
  return { ...invoice, client_name: client.name, client_email: client.email, lines };
}

// Montado en /api/clients/:clientId/invoices
export const clientInvoicesRouter = Router({ mergeParams: true });

clientInvoicesRouter.post('/', h(async (req, res) => {
  const { entry_ids: entryIds, group_by_description: groupByDescription, tax_percent: taxPercent, due_date: dueDate } = req.body;

  const invoice = await generateInvoice({
    account: req.account,
    clientId: Number(req.params.clientId),
    entryIds: Array.isArray(entryIds) ? entryIds.map(Number) : [],
    groupByDescription: Boolean(groupByDescription),
    taxPercent: taxPercent !== undefined && taxPercent !== null && taxPercent !== '' ? Number(taxPercent) : undefined,
    dueDate: dueDate || undefined,
  });

  res.status(201).json(await getInvoiceWithLines(invoice.id, req.account.id));
}));

// Montado en /api/invoices
export const invoicesRouter = Router();

invoicesRouter.get('/', h(async (req, res) => {
  const { status, client_id: clientId, from, to } = req.query;
  const clauses = ['account_id = ?'];
  const args = [req.account.id];
  if (status) { clauses.push('status = ?'); args.push(status); }
  if (clientId) { clauses.push('client_id = ?'); args.push(Number(clientId)); }
  if (from) { clauses.push('issue_date >= ?'); args.push(from); }
  if (to) { clauses.push('issue_date <= ?'); args.push(to); }
  const invoices = await many(`SELECT * FROM invoices WHERE ${clauses.join(' AND ')} ORDER BY issue_date DESC, id DESC`, args);

  const clientRows = await many('SELECT id, name FROM clients WHERE account_id = ?', [req.account.id]);
  const clients = new Map(clientRows.map((c) => [c.id, c.name]));
  res.json(invoices.map((inv) => ({ ...inv, client_name: clients.get(inv.client_id) })));
}));

invoicesRouter.get('/:id', h(async (req, res) => {
  const invoice = await getInvoiceWithLines(req.params.id, req.account.id);
  if (!invoice) throw notFound('Factura');
  res.json(invoice);
}));

invoicesRouter.put('/:id', h(async (req, res) => {
  const invoice = await one('SELECT * FROM invoices WHERE id = ? AND account_id = ?', [req.params.id, req.account.id]);
  if (!invoice) throw notFound('Factura');
  if (invoice.status !== 'draft') {
    throw new AppError('Solo se puede editar una factura mientras está en borrador.');
  }

  const dueDate = req.body.due_date !== undefined ? req.body.due_date : invoice.due_date;
  if (dueDate <= invoice.issue_date) {
    throw new AppError('La fecha de vencimiento debe ser posterior a la fecha de emisión.');
  }

  let taxPercent = invoice.tax_percent;
  let taxCents = invoice.tax_cents;
  let totalCents = invoice.total_cents;
  if (req.body.tax_percent !== undefined) {
    taxPercent = Number(req.body.tax_percent);
    if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) {
      throw new AppError('El porcentaje de impuesto debe estar entre 0 y 100.');
    }
    taxCents = taxAmountCents(invoice.subtotal_cents, taxPercent);
    totalCents = invoice.subtotal_cents + taxCents;
  }

  await run('UPDATE invoices SET due_date = ?, tax_percent = ?, tax_cents = ?, total_cents = ? WHERE id = ?', [
    dueDate,
    taxPercent,
    taxCents,
    totalCents,
    invoice.id,
  ]);

  if (Array.isArray(req.body.lines)) {
    for (const line of req.body.lines) {
      if (line.id && typeof line.description === 'string' && line.description.trim().length > 0) {
        await run('UPDATE invoice_lines SET description = ? WHERE id = ? AND invoice_id = ?', [line.description.trim(), line.id, invoice.id]);
      }
    }
  }

  res.json(await getInvoiceWithLines(invoice.id, req.account.id));
}));

invoicesRouter.post('/:id/issue', h(async (req, res) => {
  await transitionInvoice(req.account, Number(req.params.id), 'issued');
  res.json(await getInvoiceWithLines(req.params.id, req.account.id));
}));

invoicesRouter.post('/:id/pay', h(async (req, res) => {
  await transitionInvoice(req.account, Number(req.params.id), 'paid');
  res.json(await getInvoiceWithLines(req.params.id, req.account.id));
}));

invoicesRouter.post('/:id/void', h(async (req, res) => {
  await transitionInvoice(req.account, Number(req.params.id), 'void');
  res.json(await getInvoiceWithLines(req.params.id, req.account.id));
}));

export default invoicesRouter;
