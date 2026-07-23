import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { formatCents, formatHours } from '../lib/money.js';
import PageHeader from '../components/PageHeader.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';
import Modal from '../components/Modal.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

export default function ClientsPage() {
  const [clients, setClients] = useState([]);
  const [showArchived, setShowArchived] = useState(false);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  function load() {
    api
      .get(`/clients?status=${showArchived ? 'all' : 'active'}`)
      .then(setClients)
      .catch((e) => setError(e.message));
  }

  useEffect(load, [showArchived]);

  return (
    <div>
      <PageHeader
        title="Clientes"
        subtitle="Cada cliente tiene su propia tarifa horaria."
        actions={
          <button className="btn-primary" onClick={() => setShowCreate(true)}>
            Nuevo cliente
          </button>
        }
      />
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <div className="mb-4 flex items-center gap-2 text-sm text-slate-600">
        <label className="inline-flex items-center gap-2">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          Mostrar archivados
        </label>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Nombre</th>
              <th className="px-4 py-3 font-medium">Tarifa</th>
              <th className="px-4 py-3 font-medium">Pendiente</th>
              <th className="px-4 py-3 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {clients.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link to={`/clientes/${c.id}`} className="font-medium text-slate-900 hover:underline">
                    {c.name}
                  </Link>
                  {c.email && <div className="text-xs text-slate-400">{c.email}</div>}
                </td>
                <td className="px-4 py-3 tabular-nums text-slate-600">{formatCents(c.hourly_rate_cents)}/h</td>
                <td className="px-4 py-3 tabular-nums text-slate-600">
                  {formatCents(c.pendingAmountCents)}
                  <div className="text-xs text-slate-400">{formatHours(c.pendingHours)} h</div>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={c.status} />
                </td>
              </tr>
            ))}
            {clients.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-400">
                  Aún no hay clientes registrados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showCreate && (
        <CreateClientModal
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            load();
          }}
        />
      )}
    </div>
  );
}

function CreateClientModal({ onClose, onCreated }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [ci, setCi] = useState('');
  const [rate, setRate] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.post('/clients', {
        name,
        email: email || undefined,
        phone: phone || undefined,
        ci: ci || undefined,
        hourly_rate: rate,
      });
      onCreated();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal title="Nuevo cliente" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBanner message={error} />
        <div>
          <label className="label" htmlFor="new-client-name">Nombre</label>
          <input id="new-client-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </div>
        <div>
          <label className="label" htmlFor="new-client-email">Correo (opcional)</label>
          <input id="new-client-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="new-client-phone">Teléfono (opcional)</label>
            <input id="new-client-phone" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="new-client-ci">CI (opcional)</label>
            <input id="new-client-ci" className="input" value={ci} onChange={(e) => setCi(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="new-client-rate">Tarifa horaria (USD)</label>
          <input
            id="new-client-rate"
            type="number"
            step="0.01"
            min="0.01"
            className="input"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            required
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Guardando…' : 'Crear cliente'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
