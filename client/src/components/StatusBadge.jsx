const STYLES = {
  active: 'bg-emerald-50 text-emerald-700',
  archived: 'bg-slate-100 text-slate-500',
  closed: 'bg-slate-100 text-slate-500',
  draft: 'bg-amber-50 text-amber-700',
  issued: 'bg-blue-50 text-blue-700',
  paid: 'bg-emerald-50 text-emerald-700',
  void: 'bg-red-50 text-red-700',
};

const LABELS = {
  active: 'Activo',
  archived: 'Archivado',
  closed: 'Cerrado',
  draft: 'Borrador',
  issued: 'Emitida',
  paid: 'Pagada',
  void: 'Anulada',
};

export default function StatusBadge({ status }) {
  return <span className={`badge ${STYLES[status] || 'bg-slate-100 text-slate-600'}`}>{LABELS[status] || status}</span>;
}
