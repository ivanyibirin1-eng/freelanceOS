export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysIso(dateIso, days) {
  const d = new Date(`${dateIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isFutureDate(dateIso) {
  return dateIso > todayIso();
}
