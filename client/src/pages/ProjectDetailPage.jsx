import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { formatCents, formatHours, formatDate } from '../lib/money.js';
import PageHeader from '../components/PageHeader.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';
import Modal from '../components/Modal.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function ProjectDetailPage() {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [error, setError] = useState('');
  const [showRegister, setShowRegister] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);

  function load() {
    api.get(`/projects/${projectId}`).then(setProject).catch((e) => setError(e.message));
  }

  useEffect(load, [projectId]);

  async function closeProject() {
    if (!confirm('¿Cerrar este proyecto? No admitirá horas nuevas, pero las pendientes seguirán siendo facturables.')) return;
    try {
      await api.post(`/projects/${projectId}/close`);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function deleteEntry(entry) {
    if (!confirm('¿Eliminar este registro de horas?')) return;
    try {
      await api.del(`/time-entries/${entry.id}`);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  if (!project) return <ErrorBanner message={error} />;

  return (
    <div>
      <PageHeader
        title={project.name}
        subtitle={
          <>
            Cliente:{' '}
            <Link to={`/clientes/${project.client_id}`} className="underline">
              {project.client_name}
            </Link>
          </>
        }
        actions={
          <>
            {project.status === 'active' && (
              <button className="btn-danger" onClick={closeProject}>
                Cerrar proyecto
              </button>
            )}
            {project.status === 'active' && (
              <button className="btn-primary" onClick={() => setShowRegister(true)}>
                Registrar horas
              </button>
            )}
          </>
        }
      />
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-4">
        <InfoCard label="Estado" value={<StatusBadge status={project.status} />} />
        <InfoCard label="Tarifa efectiva" value={`${formatCents(project.effective_rate_cents)}/h`} />
        <InfoCard label="Horas totales" value={formatHours(project.totalHours)} />
        <InfoCard label="Pendiente" value={`${formatCents(project.pendingAmountCents)} · ${formatHours(project.pendingHours)} h`} />
      </div>

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Horas registradas</h2>
      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Fecha</th>
              <th className="px-4 py-3 font-medium">Descripción</th>
              <th className="px-4 py-3 font-medium">Horas</th>
              <th className="px-4 py-3 font-medium">Tarifa</th>
              <th className="px-4 py-3 font-medium">Importe</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 font-medium"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {project.entries.map((e) => {
              const invoiced = e.invoice_id !== null;
              const amount = Math.round(e.duration_hours * e.rate_cents_applied);
              return (
                <tr key={e.id} className={invoiced ? 'bg-slate-50/60 text-slate-400' : 'hover:bg-slate-50'}>
                  <td className="px-4 py-3">{formatDate(e.work_date)}</td>
                  <td className="px-4 py-3">{e.description}</td>
                  <td className="px-4 py-3 tabular-nums">{formatHours(e.duration_hours)}</td>
                  <td className="px-4 py-3 tabular-nums">{formatCents(e.rate_cents_applied)}/h</td>
                  <td className="px-4 py-3 tabular-nums">{formatCents(amount)}</td>
                  <td className="px-4 py-3">
                    {invoiced ? (
                      <span className="badge bg-slate-100 text-slate-500">Facturada</span>
                    ) : (
                      <span className="badge bg-amber-50 text-amber-700">Pendiente</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {!invoiced && (
                      <div className="no-print flex justify-end gap-3">
                        <button className="text-xs font-medium text-slate-500 hover:text-slate-900" onClick={() => setEditingEntry(e)}>
                          Editar
                        </button>
                        <button className="text-xs font-medium text-red-500 hover:text-red-700" onClick={() => deleteEntry(e)}>
                          Eliminar
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {project.entries.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-400">
                  Aún no hay horas registradas en este proyecto.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showRegister && (
        <RegisterHoursModal
          project={project}
          onClose={() => setShowRegister(false)}
          onSaved={() => {
            setShowRegister(false);
            load();
          }}
        />
      )}

      {editingEntry && (
        <EditHoursModal
          entry={editingEntry}
          onClose={() => setEditingEntry(null)}
          onSaved={() => {
            setEditingEntry(null);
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

function RegisterHoursModal({ project, onClose, onSaved }) {
  const [workDate, setWorkDate] = useState(todayIso());
  const [duration, setDuration] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const durationNum = parseFloat(duration);
  const previewAmount = Number.isFinite(durationNum) && durationNum > 0 ? Math.round(durationNum * project.effective_rate_cents) : null;

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.post(`/projects/${project.id}/time-entries`, {
        work_date: workDate,
        duration_hours: duration,
        description,
      });
      onSaved();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal title="Registrar horas" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBanner message={error} />
        <div>
          <label className="label" htmlFor="register-work-date">Fecha</label>
          <input id="register-work-date" type="date" className="input" max={todayIso()} value={workDate} onChange={(e) => setWorkDate(e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="register-duration">Duración (horas)</label>
          <input
            id="register-duration"
            type="number"
            step="0.01"
            min="0.01"
            max="24"
            className="input"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="label" htmlFor="register-description">Descripción</label>
          <textarea id="register-description" className="input" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} required />
        </div>
        <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
          Tarifa a aplicar: <span className="font-medium">{formatCents(project.effective_rate_cents)}/h</span>
          {previewAmount !== null && (
            <>
              {' '}
              → importe: <span className="font-medium">{formatCents(previewAmount)}</span>
            </>
          )}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Guardando…' : 'Registrar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EditHoursModal({ entry, onClose, onSaved }) {
  const [workDate, setWorkDate] = useState(entry.work_date);
  const [duration, setDuration] = useState(entry.duration_hours.toString());
  const [description, setDescription] = useState(entry.description);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.put(`/time-entries/${entry.id}`, { work_date: workDate, duration_hours: duration, description });
      onSaved();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal title="Editar registro de horas" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBanner message={error} />
        <div>
          <label className="label" htmlFor="edit-work-date">Fecha</label>
          <input id="edit-work-date" type="date" className="input" max={todayIso()} value={workDate} onChange={(e) => setWorkDate(e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="edit-duration">Duración (horas)</label>
          <input id="edit-duration" type="number" step="0.01" min="0.01" max="24" className="input" value={duration} onChange={(e) => setDuration(e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="edit-description">Descripción</label>
          <textarea id="edit-description" className="input" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} required />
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
