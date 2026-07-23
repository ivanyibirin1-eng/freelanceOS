import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import PageHeader from '../components/PageHeader.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';

export default function SettingsPage() {
  const [apiKey, setApiKey] = useState('');
  const [rate, setRate] = useState('');
  const [taxPercent, setTaxPercent] = useState('');
  const [dueDays, setDueDays] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  function load() {
    api.get('/settings').then((s) => {
      setApiKey(s.api_key);
      setRate((s.default_rate_cents / 100).toString());
      setTaxPercent(String(s.default_tax_percent));
      setDueDays(String(s.default_due_days));
    });
  }

  useEffect(load, []);

  async function save() {
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      await api.put('/settings', {
        default_rate: rate,
        default_tax_percent: taxPercent,
        default_due_days: dueDays,
      });
      setSaved(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function regenerate() {
    if (!confirm('¿Regenerar la API key? La key actual dejará de funcionar de inmediato y tendrás que actualizarla en tu app.')) return;
    setError('');
    try {
      const res = await api.post('/settings/regenerate-key');
      setApiKey(res.api_key);
    } catch (e) {
      setError(e.message);
    }
  }

  function copyKey() {
    navigator.clipboard.writeText(apiKey).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div>
      <PageHeader title="Ajustes" subtitle="API key para el rastreo de uso y valores por defecto de facturación." />
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <div className="mb-6 card p-5">
        <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-slate-500">API key de rastreo</h2>
        <p className="mb-3 text-sm text-slate-500">
          Pega esta clave en el script de rastreo de tu app para que las horas de uso se cobren a esta cuenta.
        </p>
        <div className="flex items-center gap-2">
          <code className="flex-1 overflow-x-auto rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-800">{apiKey}</code>
          <button className="btn-secondary" onClick={copyKey}>
            {copied ? 'Copiada ✓' : 'Copiar'}
          </button>
          <button className="btn-danger" onClick={regenerate}>
            Regenerar
          </button>
        </div>
      </div>

      <div className="card max-w-md p-5">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">Valores por defecto</h2>
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="default-rate">Tarifa por defecto para clientes nuevos (USD/hora)</label>
            <input id="default-rate" type="number" step="0.01" min="0.01" className="input" value={rate} onChange={(e) => setRate(e.target.value)} />
            <p className="mt-1 text-xs text-slate-400">Se aplica a los clientes que se crean solos por rastreo de uso.</p>
          </div>
          <div>
            <label className="label" htmlFor="default-tax-percent">Impuesto por defecto (%)</label>
            <input id="default-tax-percent" type="number" step="0.01" min="0" max="100" className="input" value={taxPercent} onChange={(e) => setTaxPercent(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="default-due-days">Plazo de vencimiento por defecto (días)</label>
            <input id="default-due-days" type="number" step="1" min="1" className="input" value={dueDays} onChange={(e) => setDueDays(e.target.value)} />
          </div>
          <button className="btn-primary" onClick={save} disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar ajustes'}
          </button>
          {saved && <span className="ml-3 text-sm text-emerald-600">Guardado.</span>}
        </div>
      </div>
    </div>
  );
}
