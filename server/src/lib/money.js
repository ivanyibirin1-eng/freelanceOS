// Todo monto se maneja internamente como entero de centavos (regla C1).
// Nunca se opera con decimales de punto flotante para dinero.

export function centsFromDollarsInput(value) {
  const num = typeof value === 'number' ? value : parseFloat(value);
  if (!Number.isFinite(num)) throw new InvalidMoneyError('El monto ingresado no es un número válido.');
  return Math.round(num * 100);
}

// C2: importe de línea = duración * tarifa, redondeado a la unidad mínima (centavo).
export function lineAmountCents(hours, rateCents) {
  return Math.round(hours * rateCents);
}

// C4: el impuesto se calcula sobre el subtotal y se redondea de la misma forma.
export function taxAmountCents(subtotalCents, taxPercent) {
  return Math.round(subtotalCents * (taxPercent / 100));
}

export function formatCents(cents) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export class InvalidMoneyError extends Error {}
