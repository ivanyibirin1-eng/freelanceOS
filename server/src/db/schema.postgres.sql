-- Esquema Postgres (Supabase). Equivalente al de node:sqlite pero con tipos PG.
-- Las columnas de fecha/hora que la app maneja como cadenas ISO explícitas se
-- guardan como TEXT (started_at, work_date, etc.) para no recibir objetos Date.

CREATE TABLE IF NOT EXISTS accounts (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  api_key TEXT NOT NULL UNIQUE,
  default_rate_cents BIGINT NOT NULL DEFAULT 5000 CHECK (default_rate_cents > 0),
  default_tax_percent DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (default_tax_percent >= 0 AND default_tax_percent <= 100),
  default_due_days INTEGER NOT NULL DEFAULT 30 CHECK (default_due_days > 0),
  invoice_next_value INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clients (
  id BIGSERIAL PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES accounts(id),
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  ci TEXT,
  hourly_rate_cents BIGINT NOT NULL CHECK (hourly_rate_cents > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (account_id, name),
  UNIQUE (account_id, email)
);

CREATE TABLE IF NOT EXISTS projects (
  id BIGSERIAL PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES accounts(id),
  client_id BIGINT NOT NULL REFERENCES clients(id),
  name TEXT NOT NULL,
  hourly_rate_cents BIGINT CHECK (hourly_rate_cents IS NULL OR hourly_rate_cents > 0),
  tracking_mode TEXT NOT NULL DEFAULT 'auto' CHECK (tracking_mode IN ('auto', 'manual')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (client_id, name)
);

CREATE TABLE IF NOT EXISTS invoices (
  id BIGSERIAL PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES accounts(id),
  number TEXT NOT NULL,
  client_id BIGINT NOT NULL REFERENCES clients(id),
  issue_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  subtotal_cents BIGINT NOT NULL,
  tax_percent DOUBLE PRECISION NOT NULL CHECK (tax_percent >= 0 AND tax_percent <= 100),
  tax_cents BIGINT NOT NULL,
  total_cents BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'paid', 'void')),
  issued_at TEXT,
  paid_at TEXT,
  voided_at TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (account_id, number)
);

CREATE TABLE IF NOT EXISTS time_entries (
  id BIGSERIAL PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES accounts(id),
  project_id BIGINT NOT NULL REFERENCES projects(id),
  work_date TEXT NOT NULL,
  duration_hours DOUBLE PRECISION NOT NULL CHECK (duration_hours > 0 AND duration_hours <= 24),
  description TEXT NOT NULL CHECK (length(trim(description)) > 0),
  rate_cents_applied BIGINT NOT NULL CHECK (rate_cents_applied > 0),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'auto')),
  session_id BIGINT,
  invoice_id BIGINT REFERENCES invoices(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoice_lines (
  id BIGSERIAL PRIMARY KEY,
  invoice_id BIGINT NOT NULL REFERENCES invoices(id),
  description TEXT NOT NULL,
  hours DOUBLE PRECISION NOT NULL,
  rate_cents BIGINT NOT NULL,
  amount_cents BIGINT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
  id BIGSERIAL PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES accounts(id),
  client_id BIGINT NOT NULL REFERENCES clients(id),
  project_id BIGINT NOT NULL REFERENCES projects(id),
  rate_cents_applied BIGINT NOT NULL,
  started_at TEXT NOT NULL,
  last_heartbeat_at TEXT NOT NULL,
  active_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  closed_at TEXT,
  time_entry_id BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_clients_account ON clients(account_id);
CREATE INDEX IF NOT EXISTS idx_projects_account ON projects(account_id);
CREATE INDEX IF NOT EXISTS idx_projects_client ON projects(client_id);
CREATE INDEX IF NOT EXISTS idx_time_entries_account ON time_entries(account_id);
CREATE INDEX IF NOT EXISTS idx_time_entries_project ON time_entries(project_id);
CREATE INDEX IF NOT EXISTS idx_time_entries_invoice ON time_entries(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoices_account ON invoices(account_id);
CREATE INDEX IF NOT EXISTS idx_invoices_client ON invoices(client_id);
CREATE INDEX IF NOT EXISTS idx_invoice_lines_invoice ON invoice_lines(invoice_id);
CREATE INDEX IF NOT EXISTS idx_sessions_open ON sessions(account_id, client_id, status);
