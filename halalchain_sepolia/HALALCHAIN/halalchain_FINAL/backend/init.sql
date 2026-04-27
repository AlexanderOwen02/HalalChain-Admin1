-- ================================================================
--  HalalChain — Database Schema (schema only, no seed data)
--  Seed data is handled programmatically in src/db_setup.js
--  Safe to re-run: all statements use IF NOT EXISTS / DO blocks
-- ================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── ENUM types ───────────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('admin', 'user');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE product_status AS ENUM (
    'pending', 'under_review', 'approving', 'active', 'rejected', 'expired', 'resubmitted'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE report_status AS ENUM (
    'pending', 'approved', 'rejected', 'resubmission_requested'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE log_action AS ENUM (
    'product_submitted', 'review_started', 'product_approved', 'product_rejected',
    'product_expired',   'product_resubmitted', 'certificate_generated',
    'blockchain_stored', 'qr_scanned', 'product_renewed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── users ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  name          VARCHAR(150) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT         NOT NULL,
  role          user_role    NOT NULL DEFAULT 'user',
  is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
  organization  VARCHAR(200) NULL,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- ── product_code_counters ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS product_code_counters (
  country_code CHAR(2)  NOT NULL,
  year         SMALLINT NOT NULL,
  last_seq     INTEGER  NOT NULL DEFAULT 0,
  PRIMARY KEY (country_code, year)
);

-- ── products ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS products (
  id             UUID           PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_code   VARCHAR(30)    UNIQUE,
  name           VARCHAR(255)   NOT NULL,
  brand          VARCHAR(150)   NOT NULL,
  category       VARCHAR(100)   NOT NULL,
  description    TEXT,
  ingredients    TEXT,
  manufacturer   VARCHAR(255)   NOT NULL,
  country_code   CHAR(2)        NOT NULL DEFAULT 'ID',
  user_id        UUID           NOT NULL REFERENCES users(id),
  reviewer_id    UUID           REFERENCES users(id),
  status         product_status NOT NULL DEFAULT 'pending',
  rejection_note TEXT,
  validity_years SMALLINT        NOT NULL DEFAULT 2,
  submitted_at   TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  reviewed_at    TIMESTAMPTZ,
  updated_at     TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_products_code   ON products(product_code);
CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);
CREATE INDEX IF NOT EXISTS idx_products_sub    ON products(user_id);

-- ── certifications ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS certifications (
  id           UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id   UUID        NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  product_code VARCHAR(30) NOT NULL,
  version      SMALLINT    NOT NULL DEFAULT 1,
  issued_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expired_at   TIMESTAMPTZ NOT NULL,
  issued_by    UUID        NOT NULL REFERENCES users(id),
  is_active    BOOLEAN     NOT NULL DEFAULT TRUE,
  cert_hash    TEXT        NOT NULL,
  digital_sig  TEXT,
  pdf_path     TEXT,
  qr_path      TEXT,
  renewal_of   UUID        REFERENCES certifications(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, version)
);
CREATE INDEX IF NOT EXISTS idx_certs_product ON certifications(product_id);
CREATE INDEX IF NOT EXISTS idx_certs_active  ON certifications(is_active);
CREATE INDEX IF NOT EXISTS idx_certs_expired ON certifications(expired_at);
CREATE INDEX IF NOT EXISTS idx_certs_code    ON certifications(product_code);

-- ── blockchain_records ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS blockchain_records (
  id               UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  certification_id UUID         NOT NULL REFERENCES certifications(id) ON DELETE CASCADE,
  product_code     VARCHAR(30)  NOT NULL,
  hash_hex         TEXT         NOT NULL UNIQUE,
  txid             VARCHAR(100) NOT NULL UNIQUE,
  block_number     BIGINT,
  contract_address VARCHAR(50),
  network          VARCHAR(30)  NOT NULL DEFAULT 'sepolia',
  gas_used         TEXT,
  stored_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bc_cert ON blockchain_records(certification_id);
CREATE INDEX IF NOT EXISTS idx_bc_hash ON blockchain_records(hash_hex);

-- ── reports ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reports (
  id           UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id   UUID          NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id      UUID          NOT NULL REFERENCES users(id),
  message      TEXT          NOT NULL,
  status       report_status NOT NULL DEFAULT 'pending',
  admin_note   TEXT,
  reviewed_by  UUID          REFERENCES users(id),
  reviewed_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reports_product   ON reports(product_id);
CREATE INDEX IF NOT EXISTS idx_reports_submitter ON reports(user_id);
CREATE INDEX IF NOT EXISTS idx_reports_status    ON reports(status);

-- ── verification_logs ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS verification_logs (
  id               UUID           PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id       UUID           REFERENCES products(id),
  certification_id UUID           REFERENCES certifications(id),
  actor_id         UUID           REFERENCES users(id),
  action           log_action     NOT NULL,
  prev_status      product_status,
  new_status       product_status,
  notes            TEXT,
  ip_address       TEXT,
  created_at       TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_logs_product ON verification_logs(product_id);
CREATE INDEX IF NOT EXISTS idx_logs_created ON verification_logs(created_at DESC);

-- ── refresh_tokens ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id         UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT        NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked    BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── product_documents ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS product_documents (
  id          UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id  UUID         NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  filename    VARCHAR(300) NOT NULL,
  web_path    TEXT         NOT NULL,
  uploaded_by UUID         NOT NULL REFERENCES users(id),
  uploaded_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_docs_product ON product_documents(product_id);

-- ── Function: generate_product_code ──────────────────────────
CREATE OR REPLACE FUNCTION generate_product_code(p_country CHAR(2), p_year SMALLINT)
RETURNS VARCHAR(30) LANGUAGE plpgsql AS $$
DECLARE v_seq INTEGER;
BEGIN
  INSERT INTO product_code_counters(country_code, year, last_seq)
    VALUES (p_country, p_year, 1)
  ON CONFLICT (country_code, year)
  DO UPDATE SET last_seq = product_code_counters.last_seq + 1
  RETURNING last_seq INTO v_seq;
  RETURN 'HL-' || p_year || '-' || LPAD(v_seq::TEXT, 6, '0');
END;
$$;

-- ── Function: expire_old_certifications ──────────────────────
CREATE OR REPLACE FUNCTION expire_old_certifications()
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  r RECORD;
BEGIN
  UPDATE certifications
     SET is_active = FALSE
   WHERE expired_at < NOW()
     AND is_active  = TRUE;

  FOR r IN
    SELECT DISTINCT c.product_id, c.id AS certification_id
      FROM certifications c
     WHERE c.expired_at < NOW()
       AND EXISTS (
         SELECT 1 FROM products p
          WHERE p.id     = c.product_id
            AND p.status = 'active'
       )
  LOOP
    UPDATE products
       SET status     = 'expired',
           updated_at = NOW()
     WHERE id     = r.product_id
       AND status  = 'active';

    INSERT INTO verification_logs
      (product_id, certification_id, actor_id, action,
       prev_status, new_status, notes)
    VALUES
      (r.product_id, r.certification_id, NULL,
       'product_expired', 'active', 'expired',
       'Automatically expired by scheduled job');
  END LOOP;
END;
$$;