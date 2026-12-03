export const schema = `
CREATE TABLE IF NOT EXISTS admins (
 id UUID PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password_hash TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash TEXT PRIMARY KEY, admin_id UUID NOT NULL REFERENCES admins(id),
 expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS login_attempts (
 id BIGSERIAL PRIMARY KEY, identifier TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS login_attempts_idx ON login_attempts(identifier, created_at);
CREATE TABLE IF NOT EXISTS stock (
 id UUID PRIMARY KEY, game TEXT NOT NULL CHECK (game IN ('pokemon','one-piece')),
 source TEXT NOT NULL CHECK (source IN ('tcgdex','optcg','manual')), external_id TEXT NOT NULL DEFAULT '',
 name TEXT NOT NULL, code TEXT NOT NULL DEFAULT '', set_name TEXT NOT NULL DEFAULT '',
 rarity TEXT NOT NULL DEFAULT '', image_url TEXT NOT NULL DEFAULT '',
 variant TEXT NOT NULL, language TEXT NOT NULL,
 condition TEXT NOT NULL CHECK (condition IN ('NM','LP','MP','HP','DMG')),
 price INTEGER NOT NULL CHECK (price >= 0), quantity INTEGER NOT NULL CHECK (quantity >= 0),
 active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS stock_variant_idx ON stock(game, source, external_id, variant, language, condition) WHERE external_id <> '';
CREATE INDEX IF NOT EXISTS stock_catalog_idx ON stock(active, game);
CREATE TABLE IF NOT EXISTS tickets (
 id UUID PRIMARY KEY, number SERIAL UNIQUE NOT NULL,
 request_key UUID UNIQUE NOT NULL, request_hash TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','cancelled')),
 customer TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
 total INTEGER NOT NULL DEFAULT 0 CHECK (total >= 0),
 admin_id UUID NOT NULL REFERENCES admins(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), cancelled_at TIMESTAMPTZ, cancel_reason TEXT
);
CREATE TABLE IF NOT EXISTS ticket_lines (
 id UUID PRIMARY KEY, ticket_id UUID NOT NULL REFERENCES tickets(id), stock_id UUID NOT NULL REFERENCES stock(id),
 name TEXT NOT NULL, code TEXT NOT NULL, game TEXT NOT NULL, variant TEXT NOT NULL, language TEXT NOT NULL,
 condition TEXT NOT NULL, quantity INTEGER NOT NULL CHECK (quantity > 0),
 unit_price INTEGER NOT NULL CHECK (unit_price >= 0), subtotal INTEGER NOT NULL CHECK (subtotal >= 0)
);
CREATE INDEX IF NOT EXISTS ticket_lines_ticket_idx ON ticket_lines(ticket_id);
CREATE TABLE IF NOT EXISTS stock_movements (
 id UUID PRIMARY KEY, stock_id UUID NOT NULL REFERENCES stock(id), admin_id UUID NOT NULL REFERENCES admins(id),
 ticket_id UUID REFERENCES tickets(id), kind TEXT NOT NULL,
 delta INTEGER NOT NULL, previous_quantity INTEGER NOT NULL, resulting_quantity INTEGER NOT NULL CHECK (resulting_quantity >= 0),
 reason TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS stock_movements_stock_idx ON stock_movements(stock_id, created_at DESC);
`;

// The app uses the owner connection on the server. Anonymous Supabase Data API roles get no policies.
export const migrations = [
  { version: 1, sql: schema },
  {
    version: 2,
    sql: `
    ALTER TABLE admins ENABLE ROW LEVEL SECURITY;
    ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
    ALTER TABLE login_attempts ENABLE ROW LEVEL SECURITY;
    ALTER TABLE stock ENABLE ROW LEVEL SECURITY;
    ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
    ALTER TABLE ticket_lines ENABLE ROW LEVEL SECURITY;
    ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
    ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY;
  `,
  },
  {
    version: 3,
    sql: `
    ALTER TABLE stock DROP CONSTRAINT stock_source_check;
    ALTER TABLE stock ADD CONSTRAINT stock_source_check CHECK (source IN ('tcgdex','optcg','tcgcsv','manual'));
    CREATE TABLE tcgcsv_catalog_groups (
      group_id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      modified_on TEXT NOT NULL DEFAULT '',
      cards JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(cards)='array'),
      active BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ,
      pending_cards JSONB CHECK (pending_cards IS NULL OR jsonb_typeof(pending_cards)='array'),
      pending_name TEXT,
      pending_modified_on TEXT,
      pending_version TEXT
    );
    CREATE TABLE tcgcsv_catalog_sync (
      id INTEGER PRIMARY KEY CHECK (id=1),
      source_version TEXT,
      checked_at TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      attempted_at TIMESTAMPTZ,
      pending_version TEXT,
      pending_groups JSONB CHECK (pending_groups IS NULL OR jsonb_typeof(pending_groups)='array'),
      lease_token UUID,
      lease_until TIMESTAMPTZ,
      last_error TEXT NOT NULL DEFAULT '',
      group_count INTEGER NOT NULL DEFAULT 0 CHECK (group_count>=0),
      card_count INTEGER NOT NULL DEFAULT 0 CHECK (card_count>=0)
    );
    ALTER TABLE tcgcsv_catalog_groups ENABLE ROW LEVEL SECURITY;
    ALTER TABLE tcgcsv_catalog_sync ENABLE ROW LEVEL SECURITY;
    `,
  },
];
