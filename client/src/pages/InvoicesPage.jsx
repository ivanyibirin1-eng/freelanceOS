import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { formatCents, formatDate } from '../lib/money.js';
import PageHeader from '../components/PageHeader.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const STATUSES = [
  { value: '', label: 'Todos' },
  { value: 'draft', label: 'Borrador' },
  { value: 'issued', label: 'Emitida' },
  { value: 'paid', label: 'Pagada' },
  { value: 'void', label: 'Anulada' },
];

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState([]);
  const [clients, setClients] = useState([]);
  const [status, setStatus] = useState('');
  const [clientId, setClientId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/clients?status=all').then(setClients).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (clientId) params.set('client_id', clientId);
    api
      .get(`/invoices?${params.toString()}`)
      .then(setInvoices)
      .catch((e) => setError(e.message));
  }, [status, clientId]);

  return (
    <div>
      <PageHeader title="Facturas" subtitle="Todas las facturas generadas, con su estado actual." />
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <div className="mb-4 flex gap-3">
        <select className="input max-w-[10rem]" value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <select className="input max-w-[14rem]" value={clientId} onChange={(e) => setClientId(e.target.value)}>
          <option value="">Todos los clientes</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Número</th>
              <th className="px-4 py-3 font-medium">Cliente</th>
              <th className="px-4 py-3 font-medium">Emisión</th>
              <th className="px-4 py-3 font-medium">Total</th>
              <th className="px-4 py-3 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoices.map((inv) => (
              <tr key={inv.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link to={`/facturas/${inv.id}`} className="font-medium text-slate-900 hover:underline">
                    {inv.number}
                  </Link>
                </td>
                <td className="px-4 py-3">{inv.client_name}</td>
                <td className="px-4 py-3">{formatDate(inv.issue_date)}</td>
                <td className="px-4 py-3 tabular-nums">{formatCents(inv.total_cents)}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={inv.status} />
                </td>
              </tr>
            ))}
            {invoices.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-400">
                  No hay facturas que coincidan con el filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
