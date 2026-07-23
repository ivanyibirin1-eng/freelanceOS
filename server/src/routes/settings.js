import { Router } from 'express';
import { one, run, generateApiKey } from '../db/index.js';
import { AppError } from '../lib/errors.js';
import { centsFromDollarsInput } from '../lib/money.js';
import { requirePositiveNumber } from '../lib/validation.js';
import { h } from '../lib/asyncHandler.js';

const router = Router();

function publicView(acc) {
  return {
    api_key: acc.api_key,
    default_rate_cents: acc.default_rate_cents,
    default_tax_percent: acc.default_tax_percent,
    default_due_days: acc.default_due_days,
  };
}

router.get('/', h(async (req, res) => {
  const acc = await one('SELECT * FROM accounts WHERE id = ?', [req.account.id]);
  res.json(publicView(acc));
}));

router.put('/', h(async (req, res) => {
  const acc = await one('SELECT * FROM accounts WHERE id = ?', [req.account.id]);

  let taxPercent = acc.default_tax_percent;
  if (req.body.default_tax_percent !== undefined) {
    taxPercent = Number(req.body.default_tax_percent);
    if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) {
      throw new AppError('El porcentaje de impuesto por defecto debe estar entre 0 y 100.');
    }
  }

  let dueDays = acc.default_due_days;
  if (req.body.default_due_days !== undefined) {
    dueDays = Number(req.body.default_due_days);
    if (!Number.isInteger(dueDays) || dueDays <= 0) {
      throw new AppError('El plazo de vencimiento por defecto debe ser un número entero de días mayor a cero.');
    }
  }

  let defaultRateCents = acc.default_rate_cents;
  if (req.body.default_rate !== undefined) {
    defaultRateCents = centsFromDollarsInput(requirePositiveNumber(req.body.default_rate, 'La tarifa por defecto'));
  }

  await run('UPDATE accounts SET default_tax_percent = ?, default_due_days = ?, default_rate_cents = ? WHERE id = ?', [
    taxPercent,
    dueDays,
    defaultRateCents,
    acc.id,
  ]);

  res.json(publicView(await one('SELECT * FROM accounts WHERE id = ?', [acc.id])));
}));

router.post('/regenerate-key', h(async (req, res) => {
  const key = generateApiKey();
  await run('UPDATE accounts SET api_key = ? WHERE id = ?', [key, req.account.id]);
  res.json({ api_key: key });
}));

export default router;
