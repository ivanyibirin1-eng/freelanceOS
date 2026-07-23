import pg from 'pg';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Cargar .env en desarrollo (en producción las variables vienen del entorno).
try {
  process.loadEnvFile(path.join(__dirname, '..', '..', '.env'));
} catch {
  /* sin .env: se usan las variables del entorno */
}

if (!process.env.DATABASE_URL) {
  throw new Error('Falta DATABASE_URL. Configura la conexión a Postgres (Supabase).');
}

// Los BIGINT (int8, OID 20) llegan como string por defecto; los parseamos a
// número para que los IDs se comporten igual que en SQLite (comparaciones ===,
// JSON numérico). Los IDs de esta app no superan 2^53.
pg.types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 8,
});

// Traduce placeholders estilo SQLite (?) a estilo Postgres ($1, $2, ...).
function toPg(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

export async function one(sql, params = []) {
  const r = await pool.query(toPg(sql), params);
  return r.rows[0];
}
export async function many(sql, params = []) {
  const r = await pool.query(toPg(sql), params);
  return r.rows;
}
export async function run(sql, params = []) {
  return pool.query(toPg(sql), params);
}
// Ejecuta un INSERT y devuelve el id generado (agrega RETURNING id).
export async function insert(sql, params = []) {
  const r = await pool.query(toPg(sql) + ' RETURNING id', params);
  return r.rows[0].id;
}

// Transacción: pasa a fn un objeto tx con los mismos helpers, todos ligados al
// MISMO cliente para que las operaciones ocurran dentro de la transacción.
export async function withTransaction(fn) {
  const client = await pool.connect();
  const tx = {
    one: async (s, p = []) => (await client.query(toPg(s), p)).rows[0],
    many: async (s, p = []) => (await client.query(toPg(s), p)).rows,
    run: async (s, p = []) => client.query(toPg(s), p),
    insert: async (s, p = []) => (await client.query(toPg(s) + ' RETURNING id', p)).rows[0].id,
  };
  try {
    await client.query('BEGIN');
    const result = await fn(tx);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export function generateApiKey() {
  return `fos_live_${crypto.randomBytes(24).toString('hex')}`;
}

const DEV_EMAIL = 'dev@freelanceos.local';

// En desarrollo local operamos con una cuenta auto-autenticada. En producción,
// la cuenta se resuelve desde el JWT de Supabase (ver lib/auth.js).
export async function ensureDevAccount() {
  const existing = await one('SELECT * FROM accounts WHERE email = ?', [DEV_EMAIL]);
  if (existing) return existing;
  await run('INSERT INTO accounts (email, api_key) VALUES (?, ?)', [DEV_EMAIL, generateApiKey()]);
  return one('SELECT * FROM accounts WHERE email = ?', [DEV_EMAIL]);
}

// Crea el esquema si no existe. Se ejecuta una vez al importar el módulo.
const schema = fs.readFileSync(path.join(__dirname, 'schema.postgres.sql'), 'utf8');
await pool.query(schema);
await ensureDevAccount();

export default pool;
