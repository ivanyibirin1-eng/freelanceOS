import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { formatCents, formatHours } from '../lib/money.js';
import PageHeader from '../components/PageHeader.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';
import Modal from '../components/Modal.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

export default function ClientDetailPage() {
  const { clientId } = useParams();
  const navigate = useNavigate();
  const [client, setClient] = useState(null);
  const [error, setError] = useState('');
  const [showCreateProject, setShowCreateProject] = useState(false);
  const [showEdit, setShowEdit] = useState(false);

  function load() {
    api.get(`/clients/${clientId}`).then(setClient).catch((e) => setError(e.message));
  }

  useEffect(load, [clientId]);

  async function archive() {
    if (!confirm('¿Archivar este cliente? Podrás seguir viendo su historial pero no crear proyectos nuevos.')) return;
    try {
      await api.post(`/clients/${clientId}/archive`);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  if (!client) return <ErrorBanner message={error} />;

  return (
    <div>
      <PageHeader
        title={client.name}
        subtitle={client.email || 'Sin correo registrado'}
        actions={
          <>
            <button className="btn-secondary" onClick={() => setShowEdit(true)}>
              Editar
            </button>
            {client.status === 'active' && (
              <button className="btn-danger" onClick={archive}>
                Archivar
              </button>
            )}
            {client.pendingHours > 0 && (
              <button className="btn-primary" onClick={() => navigate(`/clientes/${clientId}/facturar`)}>
                Generar factura
              </button>
            )}
          </>
        }
      />
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <InfoCard label="Estado" value={<StatusBadge status={client.status} />} />
        <InfoCard label="Tarifa horaria" value={`${formatCents(client.hourly_rate_cents)}/h`} />
        <InfoCard label="Pendiente de facturar" value={`${formatCents(client.pendingAmountCents)} · ${formatHours(client.pendingHours)} h`} />
        <InfoCard label="Teléfono" value={client.phone || '—'} />
        <InfoCard label="CI" value={client.ci || '—'} />
      </div>

      <Section
        title="Proyectos"
        actions={
          client.status === 'active' && (
            <button className="btn-secondary" onClick={() => setShowCreateProject(true)}>
              Nuevo proyecto
            </button>
          )
        }
      >
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Proyecto</th>
                <th className="px-4 py-3 font-medium">Tarifa</th>
                <th className="px-4 py-3 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {client.projects.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link to={`/proyectos/${p.id}`} className="font-medium text-slate-900 hover:underline">
                      {p.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-slate-600">
                    {p.hourly_rate_cents ? `${formatCents(p.hourly_rate_cents)}/h` : `${formatCents(client.hourly_rate_cents)}/h (heredada)`}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                </tr>
              ))}
              {client.projects.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-sm text-slate-400">
                    Aún no hay proyectos para este cliente.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Facturas">
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Número</th>
                <th className="px-4 py-3 font-medium">Emisión</th>
                <th className="px-4 py-3 font-medium">Total</th>
                <th className="px-4 py-3 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {client.invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link to={`/facturas/${inv.id}`} className="font-medium text-slate-900 hover:underline">
                      {inv.number}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{inv.issue_date}</td>
                  <td className="px-4 py-3 tabular-nums text-slate-600">{formatCents(inv.total_cents)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={inv.status} />
                  </td>
                </tr>
              ))}
              {client.invoices.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-400">
                    Aún no se han generado facturas para este cliente.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {showCreateProject && (
        <CreateProjectModal
          clientId={clientId}
          onClose={() => setShowCreateProject(false)}
          onCreated={() => {
            setShowCreateProject(false);
            load();
          }}
        />
      )}

      {showEdit && (
        <EditClientModal
          client={client}
          onClose={() => setShowEdit(false)}
          onSaved={() => {
            setShowEdit(false);
            load();
          }}
        />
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

function Section({ title, actions, children }) {
  return (
    <div className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
        {actions}
      </div>
      {children}
    </div>
  );
}

function CreateProjectModal({ clientId, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [rate, setRate] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.post(`/clients/${clientId}/projects`, { name, hourly_rate: rate || undefined });
      onCreated();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal title="Nuevo proyecto" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBanner message={error} />
        <div>
          <label className="label" htmlFor="new-project-name">Nombre</label>
          <input id="new-project-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </div>
        <div>
          <label className="label" htmlFor="new-project-rate">Tarifa propia (opcional — si se deja vacío hereda la del cliente)</label>
          <input id="new-project-rate" type="number" step="0.01" min="0.01" className="input" value={rate} onChange={(e) => setRate(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Guardando…' : 'Crear proyecto'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EditClientModal({ client, onClose, onSaved }) {
  const [name, setName] = useState(client.name);
  const [email, setEmail] = useState(client.email || '');
  const [phone, setPhone] = useState(client.phone || '');
  const [ci, setCi] = useState(client.ci || '');
  const [rate, setRate] = useState((client.hourly_rate_cents / 100).toString());
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.put(`/clients/${client.id}`, {
        name,
        email: email || null,
        phone: phone || null,
        ci: ci || null,
        hourly_rate: rate,
      });
      onSaved();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal title="Editar cliente" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBanner message={error} />
        <div>
          <label className="label" htmlFor="edit-client-name">Nombre</label>
          <input id="edit-client-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="edit-client-email">Correo</label>
          <input id="edit-client-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="edit-client-phone">Teléfono</label>
            <input id="edit-client-phone" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="edit-client-ci">CI</label>
            <input id="edit-client-ci" className="input" value={ci} onChange={(e) => setCi(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="edit-client-rate">Tarifa horaria (USD)</label>
          <input id="edit-client-rate" type="number" step="0.01" min="0.01" className="input" value={rate} onChange={(e) => setRate(e.target.value)} required />
          <p className="mt-1 text-xs text-slate-400">El cambio afecta solo a los registros de horas futuros.</p>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
