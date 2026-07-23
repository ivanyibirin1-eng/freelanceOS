import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { formatCents, formatHours } from '../lib/money.js';
import PageHeader from '../components/PageHeader.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';

const MONTH_LABELS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function monthLabel(ym) {
  const m = Number(ym.slice(5, 7));
  return MONTH_LABELS[m - 1] || ym;
}

export default function DashboardPage() {
  const [summary, setSummary] = useState(null);
  const [revenue, setRevenue] = useState([]);
  const [clients, setClients] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/dashboard/summary').then(setSummary).catch((e) => setError(e.message));
    api.get('/dashboard/revenue').then(setRevenue).catch((e) => setError(e.message));
    api.get('/dashboard/clients-activity').then(setClients).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <PageHeader
        title="Resumen"
        subtitle="Cuánto has trabajado y cuánto tienes por cobrar."
        actions={
          <Link to="/clientes" className="btn-primary">
            Registrar horas
          </Link>
        }
      />
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Pendiente de facturar" value={formatCents(summary.pendingAmountCents)} hint={`${formatHours(summary.pendingHours)} h sin facturar`} />
          <StatCard label="Emitido sin cobrar" value={formatCents(summary.issuedNotPaidCents)} hint="Facturas emitidas, aún no pagadas" />
          <StatCard label="Horas este mes" value={formatHours(summary.monthHours)} hint="Registradas en el mes actual" />
        </div>
      )}

      <div className="mt-8">
        <RevenueChart data={revenue} />
      </div>

      <div className="mt-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Clientes · actividad reciente</h2>
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="px-4 py-3 font-medium">Última actividad</th>
                <th className="px-4 py-3 font-medium">Horas este mes</th>
                <th className="px-4 py-3 font-medium">Pendiente</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clients.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link to={`/clientes/${c.id}`} className="font-medium text-slate-900 hover:underline">
                      {c.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {c.lastActivityAt ? new Date(c.lastActivityAt).toLocaleDateString('es') : '—'}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{formatHours(c.monthHours)} h</td>
                  <td className="px-4 py-3 tabular-nums">{formatCents(c.pendingAmountCents)}</td>
                </tr>
              ))}
              {clients.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-400">
                    Aún no hay clientes con actividad.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, hint }) {
  return (
    <div className="card p-5">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-400">{hint}</div>}
    </div>
  );
}

function RevenueChart({ data }) {
  const max = Math.max(1, ...data.map((d) => Math.max(d.invoicedCents, d.collectedCents)));
  return (
    <div className="card p-5">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Ingresos · últimos 6 meses</h2>
        <div className="flex items-center gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-800" /> Facturado</span>
          <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-400" /> Cobrado</span>
        </div>
      </div>
      <div className="mt-4 flex h-48 items-end justify-between gap-3">
        {data.map((d) => (
          <div key={d.month} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex h-40 w-full items-end justify-center gap-1">
              <div
                className="w-1/2 rounded-t bg-slate-800"
                style={{ height: `${(d.invoicedCents / max) * 100}%` }}
                title={`Facturado: ${formatCents(d.invoicedCents)}`}
              />
              <div
                className="w-1/2 rounded-t bg-emerald-400"
                style={{ height: `${(d.collectedCents / max) * 100}%` }}
                title={`Cobrado: ${formatCents(d.collectedCents)}`}
              />
            </div>
            <div className="text-xs text-slate-500">{monthLabel(d.month)}</div>
          </div>
        ))}
        {data.length === 0 && <div className="w-full py-12 text-center text-sm text-slate-400">Sin datos todavía.</div>}
      </div>
    </div>
  );
}
