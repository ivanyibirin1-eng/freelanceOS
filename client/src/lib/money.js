export function formatCents(cents) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format((cents ?? 0) / 100);
}

export function formatHours(hours) {
  return new Intl.NumberFormat('es', { maximumFractionDigits: 2 }).format(hours ?? 0);
}

export function lineAmountCents(hours, rateCents) {
  return Math.round(hours * rateCents);
}

export function taxAmountCents(subtotalCents, taxPercent) {
  return Math.round(subtotalCents * (taxPercent / 100));
}

export function formatDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}
