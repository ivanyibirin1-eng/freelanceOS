import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { formatCents, formatHours, formatDate, lineAmountCents, taxAmountCents } from '../lib/money.js';
import PageHeader from '../components/PageHeader.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';

function addDaysIso(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function buildPreviewLines(entries, groupByDescription) {
  if (!groupByDescription) {
    return entries
      .slice()
      .sort((a, b) => a.work_date.localeCompare(b.work_date))
      .map((e) => ({
        description: e.description,
        hours: e.duration_hours,
        rate_cents: e.rate_cents_applied,
        amount_cents: lineAmountCents(e.duration_hours, e.rate_cents_applied),
      }));
  }
  const groups = new Map();
  for (const e of entries) {
    const key = `${e.description} ${e.rate_cents_applied}`;
    if (!groups.has(key)) {
      groups.set(key, { description: e.description, hours: 0, rate_cents: e.rate_cents_applied, amount_cents: 0 });
    }
    const g = groups.get(key);
    g.hours += e.duration_hours;
    g.amount_cents += lineAmountCents(e.duration_hours, e.rate_cents_applied);
  }
  return Array.from(groups.values()).sort((a, b) => a.description.localeCompare(b.description));
}

export default function GenerateInvoicePage() {
  const { clientId } = useParams();
  const navigate = useNavigate();
  const [client, setClient] = useState(null);
  const [entries, setEntries] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [groupByDescription, setGroupByDescription] = useState(true);
  const [taxPercent, setTaxPercent] = useState('0');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([api.get(`/clients/${clientId}`), api.get(`/clients/${clientId}/pending-entries`), api.get('/settings')])
      .then(([clientData, pending, settings]) => {
        setClient(clientData);
        setEntries(pending);
        setSelected(new Set(pending.map((e) => e.id)));
        setTaxPercent(String(settings.default_tax_percent));
        setDueDate(addDaysIso(new Date().toISOString().slice(0, 10), settings.default_due_days));
      })
      .catch((e) => setError(e.message));
  }, [clientId]);

  const selectedEntries = useMemo(() => entries.filter((e) => selected.has(e.id)), [entries, selected]);
  const lines = useMemo(() => buildPreviewLines(selectedEntries, groupByDescription), [selectedEntries, groupByDescription]);
  const subtotalCents = lines.reduce((s, l) => s + l.amount_cents, 0);
  const taxCents = taxAmountCents(subtotalCents, parseFloat(taxPercent) || 0);
  const totalCents = subtotalCents + taxCents;

  function toggle(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function submit() {
    if (saving) return;
    if (selectedEntries.length === 0) {
      setError('Selecciona al menos un registro de horas.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const invoice = await api.post(`/clients/${clientId}/invoices`, {
        entry_ids: Array.from(selected),
        group_by_description: groupByDescription,
        tax_percent: taxPercent,
        due_date: dueDate,
      });
      navigate(`/facturas/${invoice.id}`);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  if (!client) return <ErrorBanner message={error} />;

  return (
    <div>
      <PageHeader title={`Generar factura — ${client.name}`} subtitle="Selecciona qué horas pendientes incluir." />
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <div className="card mb-6 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">
                <input
                  type="checkbox"
                  aria-label="Seleccionar todas las horas pendientes"
                  checked={selected.size === entries.length && entries.length > 0}
                  onChange={(e) => setSelected(e.target.checked ? new Set(entries.map((x) => x.id)) : new Set())}
                />
              </th>
              <th className="px-4 py-3 font-medium">Fecha</th>
              <th className="px-4 py-3 font-medium">Proyecto</th>
              <th className="px-4 py-3 font-medium">Descripción</th>
              <th className="px-4 py-3 font-medium">Horas</th>
              <th className="px-4 py-3 font-medium">Importe</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {entries.map((e) => (
              <tr key={e.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label={`Seleccionar horas del ${formatDate(e.work_date)}: ${e.description}`}
                    checked={selected.has(e.id)}
                    onChange={() => toggle(e.id)}
                  />
                </td>
                <td className="px-4 py-3">{formatDate(e.work_date)}</td>
                <td className="px-4 py-3">{e.project_name}</td>
                <td className="px-4 py-3">{e.description}</td>
                <td className="px-4 py-3 tabular-nums">{formatHours(e.duration_hours)}</td>
                <td className="px-4 py-3 tabular-nums">{formatCents(lineAmountCents(e.duration_hours, e.rate_cents_applied))}</td>
              </tr>
            ))}
            {entries.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-400">
                  Este cliente no tiene horas pendientes de facturar.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {entries.length > 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="card p-5">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">Opciones</h2>
            <div className="space-y-4">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={groupByDescription} onChange={(e) => setGroupByDescription(e.target.checked)} />
                Agrupar líneas por descripción idéntica
              </label>
              <div>
                <label className="label" htmlFor="invoice-tax-percent">Porcentaje de impuesto</label>
                <input id="invoice-tax-percent" type="number" step="0.01" min="0" max="100" className="input" value={taxPercent} onChange={(e) => setTaxPercent(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="invoice-due-date">Fecha de vencimiento</label>
                <input id="invoice-due-date" type="date" className="input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">Vista previa</h2>
            <div className="max-h-64 space-y-2 overflow-y-auto text-sm">
              {lines.map((l, i) => (
                <div key={i} className="flex justify-between gap-4 border-b border-slate-100 pb-2">
                  <span className="text-slate-600">
                    {l.description} <span className="text-slate-400">({formatHours(l.hours)} h)</span>
                  </span>
                  <span className="tabular-nums text-slate-900">{formatCents(l.amount_cents)}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Subtotal</span>
                <span className="tabular-nums">{formatCents(subtotalCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Impuesto ({taxPercent || 0}%)</span>
                <span className="tabular-nums">{formatCents(taxCents)}</span>
              </div>
              <div className="flex justify-between text-base font-semibold text-slate-900">
                <span>Total</span>
                <span className="tabular-nums">{formatCents(totalCents)}</span>
              </div>
            </div>
            <button className="btn-primary mt-5 w-full" onClick={submit} disabled={saving}>
              {saving ? 'Generando…' : 'Confirmar y generar factura'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
