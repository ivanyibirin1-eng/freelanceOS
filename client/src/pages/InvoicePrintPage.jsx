import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { formatCents, formatHours, formatDate } from '../lib/money.js';

export default function InvoicePrintPage() {
  const { invoiceId } = useParams();
  const [invoice, setInvoice] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/invoices/${invoiceId}`).then(setInvoice).catch((e) => setError(e.message));
  }, [invoiceId]);

  if (error) return <div className="p-10 text-red-600">{error}</div>;
  if (!invoice) return null;

  return (
    <div className="min-h-screen bg-slate-100 py-10 print:bg-white print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-2xl justify-end">
        <button onClick={() => window.print()} className="btn-primary">
          Imprimir / Guardar como PDF
        </button>
      </div>

      <div className="mx-auto max-w-2xl bg-white p-10 shadow-sm print:shadow-none">
        <div className="mb-10 flex items-start justify-between">
          <div>
            <div className="text-2xl font-semibold tracking-tight text-slate-900">Factura</div>
            <div className="mt-1 text-sm text-slate-500">Número {invoice.number}</div>
          </div>
          <div className="text-right text-sm text-slate-600">
            <div>Emisión: {formatDate(invoice.issue_date)}</div>
            <div>Vencimiento: {formatDate(invoice.due_date)}</div>
          </div>
        </div>

        <div className="mb-10">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-400">Facturado a</div>
          <div className="mt-1 text-base font-medium text-slate-900">{invoice.client_name}</div>
          {invoice.client_email && <div className="text-sm text-slate-500">{invoice.client_email}</div>}
        </div>

        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-300 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="pb-2 font-medium">Descripción</th>
              <th className="pb-2 text-right font-medium">Horas</th>
              <th className="pb-2 text-right font-medium">Tarifa</th>
              <th className="pb-2 text-right font-medium">Importe</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((l) => (
              <tr key={l.id} className="border-b border-slate-100">
                <td className="py-2 pr-4">{l.description}</td>
                <td className="py-2 text-right tabular-nums">{formatHours(l.hours)}</td>
                <td className="py-2 text-right tabular-nums">{formatCents(l.rate_cents)}</td>
                <td className="py-2 text-right tabular-nums">{formatCents(l.amount_cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ml-auto mt-6 w-56 space-y-1 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Subtotal</span>
            <span className="tabular-nums">{formatCents(invoice.subtotal_cents)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Impuesto ({invoice.tax_percent}%)</span>
            <span className="tabular-nums">{formatCents(invoice.tax_cents)}</span>
          </div>
          <div className="flex justify-between border-t border-slate-300 pt-1 text-base font-semibold text-slate-900">
            <span>Total</span>
            <span className="tabular-nums">{formatCents(invoice.total_cents)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
