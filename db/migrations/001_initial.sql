-- 001_initial.sql — PostgreSQL 16 (gen_random_uuid() é nativo desde o 13)

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ===== Pessoas: base + perfis =====
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(160) NOT NULL,
  password_hash TEXT NOT NULL,
  status        VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked')),
  last_login_at TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));

CREATE TABLE customers (
  user_id           UUID PRIMARY KEY REFERENCES users(id),
  accepts_marketing BOOLEAN NOT NULL DEFAULT false,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE affiliates (
  user_id        UUID PRIMARY KEY REFERENCES users(id),
  code           VARCHAR(20) NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9-]{3,20}$'),
  commission_bps INTEGER NOT NULL DEFAULT 1000 CHECK (commission_bps BETWEEN 0 AND 5000),
  status         VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE employees (
  user_id    UUID PRIMARY KEY REFERENCES users(id),
  job_title  VARCHAR(80) NOT NULL,
  hired_at   DATE,
  status     VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ===== Papéis e permissões (só funcionários) =====
CREATE TABLE roles (
  id          SMALLSERIAL PRIMARY KEY,
  name        VARCHAR(40) NOT NULL UNIQUE,
  description TEXT
);

CREATE TABLE permissions (
  id          SMALLSERIAL PRIMARY KEY,
  code        VARCHAR(60) NOT NULL UNIQUE CHECK (code ~ '^[a-z_]+:[a-z_]+$'),
  description TEXT
);

CREATE TABLE role_permissions (
  role_id       SMALLINT NOT NULL REFERENCES roles(id),
  permission_id SMALLINT NOT NULL REFERENCES permissions(id),
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE employee_roles (
  employee_id UUID NOT NULL REFERENCES employees(user_id),
  role_id     SMALLINT NOT NULL REFERENCES roles(id),
  granted_by  UUID REFERENCES employees(user_id),
  granted_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (employee_id, role_id)
);

-- ===== Catálogo e compras =====
CREATE TABLE products (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title       VARCHAR(200) NOT NULL,
  author      VARCHAR(120),
  format      VARCHAR(20) NOT NULL CHECK (format IN ('ebook', 'livro', 'guia', 'apostila')),
  category    VARCHAR(60),
  description TEXT,
  price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  cover_url   TEXT,
  file_key    TEXT NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX products_active_title ON products (active, title);

CREATE TABLE cart_items (
  user_id    UUID NOT NULL REFERENCES customers(user_id),
  product_id UUID NOT NULL REFERENCES products(id),
  added_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE orders (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES customers(user_id),
  affiliate_id UUID REFERENCES affiliates(user_id),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  currency     CHAR(3) NOT NULL DEFAULT 'BRL',
  status       VARCHAR(20) NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'paid', 'cancelled', 'refunded')),
  paid_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (status <> 'paid' OR paid_at IS NOT NULL),
  CHECK (affiliate_id IS NULL OR affiliate_id <> user_id)    -- sem autoindicação
);
CREATE INDEX orders_user_created ON orders (user_id, created_at DESC);
CREATE INDEX orders_affiliate ON orders (affiliate_id) WHERE affiliate_id IS NOT NULL;

CREATE TABLE order_items (
  order_id         UUID NOT NULL REFERENCES orders(id),
  product_id       UUID NOT NULL REFERENCES products(id),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents > 0),
  title            VARCHAR(200) NOT NULL,
  PRIMARY KEY (order_id, product_id)
);
CREATE INDEX order_items_product ON order_items (product_id);

-- ===== Pagamentos =====
CREATE TABLE payments (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id           UUID NOT NULL REFERENCES orders(id),
  gateway            VARCHAR(20) NOT NULL CHECK (gateway IN ('juntossefaz', 'pagsmile')),
  merchant_reference VARCHAR(64) NOT NULL UNIQUE,
  gateway_payment_id VARCHAR(100),
  method             VARCHAR(20) NOT NULL DEFAULT 'pix',
  status             VARCHAR(20) NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'approved', 'declined', 'cancelled', 'expired', 'refunded')),
  amount_cents       INTEGER NOT NULL CHECK (amount_cents > 0),
  currency           CHAR(3) NOT NULL DEFAULT 'BRL',
  pix_code           TEXT,
  pix_qr_url         TEXT,
  expires_at         TIMESTAMPTZ,
  approved_at        TIMESTAMPTZ,
  gateway_response   JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (gateway, gateway_payment_id),
  CHECK (status <> 'approved' OR approved_at IS NOT NULL)
);
CREATE UNIQUE INDEX payments_one_pending_per_order ON payments (order_id) WHERE status = 'pending';
CREATE INDEX payments_order ON payments (order_id);

CREATE TABLE payment_events (
  id             BIGSERIAL PRIMARY KEY,
  payment_id     UUID NOT NULL REFERENCES payments(id),
  event_key      VARCHAR(150) NOT NULL UNIQUE,
  source         VARCHAR(20) NOT NULL CHECK (source IN ('api', 'webhook', 'polling', 'simulation')),
  gateway_status VARCHAR(30),
  from_status    VARCHAR(20),
  to_status      VARCHAR(20) NOT NULL,
  amount_cents   INTEGER,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX payment_events_payment ON payment_events (payment_id, created_at);

-- ===== Comissões =====
CREATE TABLE affiliate_commissions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id   UUID NOT NULL REFERENCES affiliates(user_id),
  order_id       UUID NOT NULL UNIQUE REFERENCES orders(id),
  base_cents     INTEGER NOT NULL CHECK (base_cents > 0),
  commission_bps INTEGER NOT NULL CHECK (commission_bps BETWEEN 0 AND 5000),
  amount_cents   INTEGER NOT NULL CHECK (amount_cents >= 0),
  status         VARCHAR(20) NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'available', 'paid', 'cancelled')),
  available_at   TIMESTAMPTZ NOT NULL,
  paid_by        UUID REFERENCES employees(user_id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX commissions_affiliate_status ON affiliate_commissions (affiliate_id, status);

-- ===== updated_at automático =====
CREATE TRIGGER users_updated_at       BEFORE UPDATE ON users                 FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER customers_updated_at   BEFORE UPDATE ON customers             FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER affiliates_updated_at  BEFORE UPDATE ON affiliates            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER employees_updated_at   BEFORE UPDATE ON employees             FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER products_updated_at    BEFORE UPDATE ON products              FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER orders_updated_at      BEFORE UPDATE ON orders                FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER payments_updated_at    BEFORE UPDATE ON payments              FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER commissions_updated_at BEFORE UPDATE ON affiliate_commissions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- a tabela session é criada pelo connect-pg-simple (createTableIfMissing: true)
