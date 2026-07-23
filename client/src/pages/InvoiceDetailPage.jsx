import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { formatCents, formatHours, formatDate } from '../lib/money.js';
import PageHeader from '../components/PageHeader.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

export default function InvoiceDetailPage() {
  const { invoiceId } = useParams();
  const [invoice, setInvoice] = useState(null);
  const [error, setError] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [taxPercent, setTaxPercent] = useState('');
  const [saving, setSaving] = useState(false);

  function load() {
    api
      .get(`/invoices/${invoiceId}`)
      .then((inv) => {
        setInvoice(inv);
        setDueDate(inv.due_date);
        setTaxPercent(String(inv.tax_percent));
      })
      .catch((e) => setError(e.message));
  }

  useEffect(load, [invoiceId]);

  async function saveDraftChanges() {
    setSaving(true);
    setError('');
    try {
      await api.put(`/invoices/${invoiceId}`, { due_date: dueDate, tax_percent: taxPercent });
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function transition(action, confirmMsg) {
    if (confirmMsg && !confirm(confirmMsg)) return;
    setError('');
    try {
      await api.post(`/invoices/${invoiceId}/${action}`);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  if (!invoice) return <ErrorBanner message={error} />;

  return (
    <div>
      <PageHeader
        title={`Factura ${invoice.number}`}
        subtitle={
          <>
            {invoice.client_name} · <StatusBadge status={invoice.status} />
          </>
        }
        actions={
          <>
            <Link to={`/facturas/${invoice.id}/imprimir`} target="_blank" className="btn-secondary">
              Vista imprimible
            </Link>
            {invoice.status === 'draft' && (
              <button className="btn-primary" onClick={() => transition('issue', '¿Emitir esta factura? Dejará de ser editable.')}>
                Emitir
              </button>
            )}
            {invoice.status === 'issued' && (
              <button className="btn-primary" onClick={() => transition('pay', '¿Marcar esta factura como pagada?')}>
                Marcar pagada
              </button>
            )}
            {(invoice.status === 'draft' || invoice.status === 'issued') && (
              <button className="btn-danger" onClick={() => transition('void', '¿Anular esta factura? Sus horas volverán a estar pendientes.')}>
                Anular
              </button>
            )}
          </>
        }
      />
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-4">
        <InfoCard label="Emisión" value={formatDate(invoice.issue_date)} />
        <InfoCard label="Vencimiento" value={formatDate(invoice.due_date)} />
        <InfoCard label="Impuesto" value={`${invoice.tax_percent}%`} />
        <InfoCard label="Total" value={formatCents(invoice.total_cents)} />
      </div>

      <div className="card mb-8 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Descripción</th>
              <th className="px-4 py-3 font-medium">Horas</th>
              <th className="px-4 py-3 font-medium">Tarifa</th>
              <th className="px-4 py-3 font-medium">Importe</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoice.lines.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-3">{l.description}</td>
                <td className="px-4 py-3 tabular-nums">{formatHours(l.hours)}</td>
                <td className="px-4 py-3 tabular-nums">{formatCents(l.rate_cents)}/h</td>
                <td className="px-4 py-3 tabular-nums">{formatCents(l.amount_cents)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-slate-200 text-sm">
            <tr>
              <td colSpan={3} className="px-4 py-2 text-right text-slate-500">
                Subtotal
              </td>
              <td className="px-4 py-2 tabular-nums">{formatCents(invoice.subtotal_cents)}</td>
            </tr>
            <tr>
              <td colSpan={3} className="px-4 py-2 text-right text-slate-500">
                Impuesto ({invoice.tax_percent}%)
              </td>
              <td className="px-4 py-2 tabular-nums">{formatCents(invoice.tax_cents)}</td>
            </tr>
            <tr>
              <td colSpan={3} className="px-4 py-2 text-right font-semibold text-slate-900">
                Total
              </td>
              <td className="px-4 py-2 font-semibold tabular-nums">{formatCents(invoice.total_cents)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {invoice.status === 'draft' && (
        <div className="card max-w-md p-5">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">Editar borrador</h2>
          <div className="space-y-4">
            <div>
              <label className="label" htmlFor="draft-due-date">Fecha de vencimiento</label>
              <input id="draft-due-date" type="date" className="input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="draft-tax-percent">Porcentaje de impuesto</label>
              <input id="draft-tax-percent" type="number" step="0.01" min="0" max="100" className="input" value={taxPercent} onChange={(e) => setTaxPercent(e.target.value)} />
            </div>
            <button className="btn-primary" onClick={saveDraftChanges} disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoCard({ label, value }) {
  return (
    <div className="card p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-semibold text-slate-900">{value}</div>
    </div>
  );
}
