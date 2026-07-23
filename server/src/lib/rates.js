// Tarifa efectiva: la del proyecto si existe; si no, la del cliente (glosario).
export function effectiveRateCents(project, client) {
  return project.hourly_rate_cents ?? client.hourly_rate_cents;
}
