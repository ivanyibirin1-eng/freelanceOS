import { one, run, ensureDevAccount, generateApiKey } from '../db/index.js';
import { AppError } from './errors.js';

function bearerToken(req) {
  const header = req.get('authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : null;
}

// Valida un JWT de Supabase llamando al endpoint /auth/v1/user (no requiere el
// secreto del proyecto, solo la publishable key). Devuelve el usuario.
async function verifySupabaseToken(token) {
  const res = await fetch(`${process.env.SUPABASE_URL}/auth/v1/user`, {
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: process.env.SUPABASE_PUBLISHABLE_KEY || '',
    },
  });
  if (!res.ok) throw new AppError('Sesión inválida o expirada. Inicia sesión de nuevo.', 401);
  return res.json();
}

// Busca (o crea en el primer login) la cuenta de FreelanceOS de un usuario de
// Supabase, identificada por su correo.
async function accountForEmail(email) {
  await run('INSERT INTO accounts (email, api_key) VALUES (?, ?) ON CONFLICT (email) DO NOTHING', [email, generateApiKey()]);
  return one('SELECT * FROM accounts WHERE email = ?', [email]);
}

// Middleware del panel del freelance. Si llega un JWT de Supabase, lo valida y
// resuelve la cuenta por correo. Si no hay token y se permite (desarrollo
// local), cae en la cuenta de dev. En producción se pone ALLOW_DEV_ACCOUNT=false
// para exigir login siempre.
export async function requireAccount(req, res, next) {
  try {
    const token = bearerToken(req);
    if (token && process.env.SUPABASE_URL) {
      const user = await verifySupabaseToken(token);
      if (!user?.email) throw new AppError('El usuario de Supabase no tiene correo.', 401);
      req.account = await accountForEmail(user.email);
      return next();
    }
    if (process.env.ALLOW_DEV_ACCOUNT !== 'false') {
      req.account = await ensureDevAccount();
      return next();
    }
    throw new AppError('No autenticado. Inicia sesión.', 401);
  } catch (err) {
    next(err);
  }
}

// Ingesta de heartbeats: autenticada por API key (no por sesión de panel).
export async function requireApiKey(req, res, next) {
  try {
    const bearer = bearerToken(req);
    const key = bearer || req.get('x-api-key') || req.body?.api_key;
    if (!key) throw new AppError('Falta la API key.', 401);

    const account = await one('SELECT * FROM accounts WHERE api_key = ?', [key]);
    if (!account) throw new AppError('API key inválida.', 401);

    req.account = account;
    next();
  } catch (err) {
    next(err);
  }
}
