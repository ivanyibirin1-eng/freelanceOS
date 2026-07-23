import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { formatCents, formatDate } from '../lib/money.js';
import PageHeader from '../components/PageHeader.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';

function formatDuration(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${formatDate(iso)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function SessionsPage() {
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState('');

  function load() {
    api.get('/sessions').then(setSessions).catch((e) => setError(e.message));
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 10000); // refresco para ver sesiones en vivo
    return () => clearInterval(t);
  }, []);

  return (
    <div>
      <PageHeader
        title="Sesiones de uso"
        subtitle="Cada vez que un cliente usó tu app. El tiempo activo se factura en bloques de media hora."
      />
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Cliente</th>
              <th className="px-4 py-3 font-medium">Inicio</th>
              <th className="px-4 py-3 font-medium">Tiempo activo</th>
              <th className="px-4 py-3 font-medium">Importe</th>
              <th className="px-4 py-3 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sessions.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">{s.client_name}</td>
                <td className="px-4 py-3 text-slate-600">{formatDateTime(s.started_at)}</td>
                <td className="px-4 py-3 tabular-nums">{formatDuration(s.active_seconds)}</td>
                <td className="px-4 py-3 tabular-nums">{formatCents(s.amount_cents)}</td>
                <td className="px-4 py-3">
                  {s.status === 'open' ? (
                    <span className="badge bg-emerald-50 text-emerald-700">● En vivo</span>
                  ) : s.billed ? (
                    <span className="badge bg-slate-100 text-slate-500">Cerrada · facturable</span>
                  ) : (
                    <span className="badge bg-slate-100 text-slate-500">Cerrada</span>
                  )}
                </td>
              </tr>
            ))}
            {sessions.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-400">
                  Aún no hay sesiones de uso registradas.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
