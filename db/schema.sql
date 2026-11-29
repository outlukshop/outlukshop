CREATE TABLE IF NOT EXISTS app_users (
  id TEXT PRIMARY KEY CHECK (id = 'owner'),
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  shop_name TEXT NOT NULL DEFAULT 'OUTLUK',
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS owner_workspaces (
  owner_id TEXT PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
  data JSONB NOT NULL,
  revision BIGINT NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS login_rate_limits (
  key_hash TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  blocked_until TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS owner_workspaces_updated_at_idx ON owner_workspaces(updated_at);

-- The JSONB workspace above remains the versioned save/restore snapshot. These
-- tables mirror each collection as queryable Postgres rows for reporting and
-- direct inspection in Neon.
CREATE TABLE IF NOT EXISTS shop_settings (
  owner_id TEXT PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
  shop_name TEXT NOT NULL DEFAULT 'OUTLUK',
  owner_name TEXT NOT NULL DEFAULT 'Owner',
  currency TEXT NOT NULL DEFAULT 'LKR',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  specialty TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  lead_days INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Other',
  sku TEXT NOT NULL DEFAULT '',
  size TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  threshold INTEGER NOT NULL DEFAULT 0 CHECK (threshold >= 0),
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
  location TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  updated_at DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  purchase_date DATE NOT NULL DEFAULT CURRENT_DATE,
  item_name TEXT NOT NULL,
  inventory_id TEXT REFERENCES inventory_items(id) ON DELETE SET NULL,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  total NUMERIC(14,2) NOT NULL DEFAULT 0,
  supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'Received',
  add_to_stock BOOLEAN NOT NULL DEFAULT FALSE,
  stock_applied BOOLEAN NOT NULL DEFAULT FALSE,
  reference TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Other',
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  paid_via TEXT NOT NULL DEFAULT 'Cash',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shop_notes (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Research',
  content TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  note_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS improvements (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  area TEXT NOT NULL DEFAULT 'Shop operations',
  priority TEXT NOT NULL DEFAULT 'Medium',
  status TEXT NOT NULL DEFAULT 'Open',
  due_date DATE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS suppliers_owner_idx ON suppliers(owner_id);
CREATE INDEX IF NOT EXISTS inventory_items_owner_idx ON inventory_items(owner_id);
CREATE INDEX IF NOT EXISTS purchases_owner_date_idx ON purchases(owner_id, purchase_date DESC);
CREATE INDEX IF NOT EXISTS expenses_owner_date_idx ON expenses(owner_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS shop_notes_owner_date_idx ON shop_notes(owner_id, note_date DESC);
CREATE INDEX IF NOT EXISTS improvements_owner_status_idx ON improvements(owner_id, status, due_date);

CREATE TABLE IF NOT EXISTS app_schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION save_owner_workspace(p_owner_id TEXT, p_expected_revision BIGINT, p_data JSONB)
RETURNS BIGINT
LANGUAGE plpgsql
AS $$
DECLARE
  v_revision BIGINT;
BEGIN
  INSERT INTO owner_workspaces (owner_id, data, revision, updated_at)
  VALUES (p_owner_id, p_data, 1, NOW())
  ON CONFLICT (owner_id) DO UPDATE SET
    data = EXCLUDED.data,
    revision = owner_workspaces.revision + 1,
    updated_at = NOW()
  WHERE owner_workspaces.revision = p_expected_revision
  RETURNING revision INTO v_revision;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  DELETE FROM purchases WHERE owner_id = p_owner_id;
  DELETE FROM inventory_items WHERE owner_id = p_owner_id;
  DELETE FROM suppliers WHERE owner_id = p_owner_id;
  DELETE FROM expenses WHERE owner_id = p_owner_id;
  DELETE FROM shop_notes WHERE owner_id = p_owner_id;
  DELETE FROM improvements WHERE owner_id = p_owner_id;
  DELETE FROM shop_settings WHERE owner_id = p_owner_id;

  INSERT INTO shop_settings (owner_id, shop_name, owner_name, currency, updated_at)
  VALUES (
    p_owner_id,
    COALESCE(p_data #>> '{settings,shopName}', 'OUTLUK'),
    COALESCE(p_data #>> '{settings,ownerName}', 'Owner'),
    COALESCE(p_data #>> '{settings,currency}', 'LKR'),
    NOW()
  );

  INSERT INTO suppliers (id, owner_id, name, specialty, contact, phone, email, lead_days, notes)
  SELECT value->>'id', p_owner_id, COALESCE(value->>'name',''), COALESCE(value->>'specialty',''),
         COALESCE(value->>'contact',''), COALESCE(value->>'phone',''), COALESCE(value->>'email',''),
         NULLIF(value->>'leadDays','')::INTEGER, COALESCE(value->>'notes','')
  FROM jsonb_array_elements(COALESCE(p_data->'suppliers','[]'::JSONB)) AS rows(value);

  INSERT INTO inventory_items (id, owner_id, name, category, sku, size, quantity, threshold, unit_cost, supplier_id, location, notes, updated_at)
  SELECT value->>'id', p_owner_id, COALESCE(value->>'name',''), COALESCE(value->>'category','Other'),
         COALESCE(value->>'sku',''), COALESCE(value->>'size',''),
         COALESCE(NULLIF(value->>'quantity','')::INTEGER,0),
         COALESCE(NULLIF(value->>'threshold','')::INTEGER,0),
         COALESCE(NULLIF(value->>'unitCost','')::NUMERIC,0), NULLIF(value->>'supplierId',''),
         COALESCE(value->>'location',''), COALESCE(value->>'notes',''),
         COALESCE(NULLIF(value->>'updatedAt','')::DATE,CURRENT_DATE)
  FROM jsonb_array_elements(COALESCE(p_data->'inventory','[]'::JSONB)) AS rows(value);

  INSERT INTO purchases (id, owner_id, purchase_date, item_name, inventory_id, quantity, unit_cost, total, supplier_id, status, add_to_stock, stock_applied, reference, notes)
  SELECT value->>'id', p_owner_id, COALESCE(NULLIF(value->>'date','')::DATE,CURRENT_DATE),
         COALESCE(value->>'itemName',''), NULLIF(value->>'inventoryId',''),
         COALESCE(NULLIF(value->>'quantity','')::INTEGER,0), COALESCE(NULLIF(value->>'unitCost','')::NUMERIC,0),
         COALESCE(NULLIF(value->>'total','')::NUMERIC,0), NULLIF(value->>'supplierId',''),
         COALESCE(value->>'status','Received'),
         COALESCE(NULLIF(value->>'addToStock','')::BOOLEAN,NULLIF(value->>'stockApplied','')::BOOLEAN,FALSE),
         COALESCE(NULLIF(value->>'stockApplied','')::BOOLEAN,FALSE),
         COALESCE(value->>'reference',''), COALESCE(value->>'notes','')
  FROM jsonb_array_elements(COALESCE(p_data->'purchases','[]'::JSONB)) AS rows(value);

  INSERT INTO expenses (id, owner_id, expense_date, description, category, amount, paid_via, notes)
  SELECT value->>'id', p_owner_id, COALESCE(NULLIF(value->>'date','')::DATE,CURRENT_DATE),
         COALESCE(value->>'description',''), COALESCE(value->>'category','Other'),
         COALESCE(NULLIF(value->>'amount','')::NUMERIC,0), COALESCE(value->>'paidVia','Cash'), COALESCE(value->>'notes','')
  FROM jsonb_array_elements(COALESCE(p_data->'expenses','[]'::JSONB)) AS rows(value);

  INSERT INTO shop_notes (id, owner_id, title, category, content, tags, note_date)
  SELECT value->>'id', p_owner_id, COALESCE(value->>'title',''), COALESCE(value->>'category','Research'),
         COALESCE(value->>'content',''), COALESCE(value->>'tags',''),
         COALESCE(NULLIF(value->>'date','')::DATE,CURRENT_DATE)
  FROM jsonb_array_elements(COALESCE(p_data->'notes','[]'::JSONB)) AS rows(value);

  INSERT INTO improvements (id, owner_id, title, area, priority, status, due_date, notes)
  SELECT value->>'id', p_owner_id, COALESCE(value->>'title',''), COALESCE(value->>'area','Shop operations'),
         COALESCE(value->>'priority','Medium'), COALESCE(value->>'status','Open'),
         NULLIF(value->>'dueDate','')::DATE, COALESCE(value->>'notes','')
  FROM jsonb_array_elements(COALESCE(p_data->'tasks','[]'::JSONB)) AS rows(value);

  RETURN v_revision;
END;
$$;

-- Backfill collection tables from workspaces created before these tables existed.
DO $$
DECLARE
  workspace_row RECORD;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM app_schema_migrations WHERE version = 2) THEN
    FOR workspace_row IN SELECT owner_id, revision, data FROM owner_workspaces LOOP
      PERFORM save_owner_workspace(workspace_row.owner_id, workspace_row.revision, workspace_row.data);
    END LOOP;
    INSERT INTO app_schema_migrations (version) VALUES (2);
  END IF;
END;
$$;
