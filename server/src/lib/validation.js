import { AppError } from './errors.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function optionalString(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed.length === 0 ? null : trimmed;
}

export function requireNonEmptyString(value, fieldLabel) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError(`${fieldLabel} es obligatorio.`);
  }
  return value.trim();
}

export function validateEmail(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !EMAIL_RE.test(value)) {
    throw new AppError('El correo no tiene un formato válido.');
  }
  return value;
}

export function requirePositiveNumber(value, fieldLabel) {
  const num = typeof value === 'number' ? value : parseFloat(value);
  if (!Number.isFinite(num) || num <= 0) {
    throw new AppError(`${fieldLabel} debe ser un número mayor a cero.`);
  }
  return num;
}

export function requireDurationHours(value) {
  const num = typeof value === 'number' ? value : parseFloat(value);
  if (!Number.isFinite(num) || num <= 0 || num > 24) {
    throw new AppError('La duración debe ser mayor a cero y no puede superar 24 horas.');
  }
  return num;
}

export function requireDateNotFuture(value, fieldLabel) {
  const str = requireNonEmptyString(value, fieldLabel);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    throw new AppError(`${fieldLabel} debe tener formato YYYY-MM-DD.`);
  }
  return str;
}
