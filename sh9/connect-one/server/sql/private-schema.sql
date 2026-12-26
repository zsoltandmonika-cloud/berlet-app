-- Connect One private PostgreSQL schema, STAGING ONLY.
-- Apply in a disposable database first. Not a Supabase migration.
-- Fail on pre-existing role/schema to avoid altering unrelated resources.
BEGIN;
CREATE ROLE sho_connect_one_broker NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
CREATE SCHEMA sho_connect_one_private;
REVOKE ALL ON SCHEMA sho_connect_one_private FROM PUBLIC;
CREATE TABLE sho_connect_one_private.oauth_transactions (
 state_hash text PRIMARY KEY CHECK (state_hash ~ '^[A-Za-z0-9_-]{43}$'),
 owner_id text NOT NULL CHECK (length(owner_id) BETWEEN 1 AND 512),
 session_id text NOT NULL CHECK (length(session_id) BETWEEN 1 AND 512),
 profile text NOT NULL CHECK (profile IN ('z','m')),
 provider text NOT NULL CHECK (provider IN ('gmail','outlook','m365')),
 verifier text NOT NULL CHECK (verifier ~ '^[A-Za-z0-9_-]{43,128}$'),
 nonce text NOT NULL CHECK (nonce ~ '^[A-Za-z0-9_-]{43}$'),
 redirect_uri text NOT NULL,
 client_id text NOT NULL,
 expires_at_ms bigint NOT NULL
);
CREATE INDEX connect_one_tx_expiry ON sho_connect_one_private.oauth_transactions(expires_at_ms);
CREATE TABLE sho_connect_one_private.connections (
 connection_id uuid PRIMARY KEY,
 owner_id text NOT NULL CHECK (length(owner_id) BETWEEN 1 AND 512),
 profile text NOT NULL CHECK (profile IN ('z','m')),
 provider text NOT NULL CHECK (provider IN ('gmail','outlook','m365')),
 issuer text NOT NULL CHECK (length(issuer) BETWEEN 1 AND 2048),
 subject text NOT NULL CHECK (length(subject) BETWEEN 1 AND 2048),
 status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','reauthentication_required')),
 envelope jsonb NOT NULL CHECK (
   jsonb_typeof(envelope) = 'object'
   AND envelope ?& ARRAY['version','keyId','iv','tag','ciphertext']
   AND NOT (envelope ?| ARRAY['accessToken','refreshToken','idToken'])
 ),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(owner_id,profile,provider,issuer,subject)
);
ALTER TABLE sho_connect_one_private.oauth_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.oauth_transactions FORCE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.connections FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA sho_connect_one_private FROM PUBLIC;
-- Explicitly remove any platform-specific default grants if these roles exist.
DO $$
DECLARE role_name text;
BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
   EXECUTE format('REVOKE ALL ON SCHEMA sho_connect_one_private FROM %I',role_name);
   EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA sho_connect_one_private FROM %I',role_name);
  END IF;
 END LOOP;
END $$;
GRANT USAGE ON SCHEMA sho_connect_one_private TO sho_connect_one_broker;
GRANT SELECT,INSERT,DELETE ON sho_connect_one_private.oauth_transactions TO sho_connect_one_broker;
GRANT SELECT,INSERT,UPDATE,DELETE ON sho_connect_one_private.connections TO sho_connect_one_broker;
-- Only a dedicated, trusted server runtime role may be granted membership.
-- No browser, PostgREST, anon/authenticated, or broad service-role membership.
-- The broker additionally authorizes each owner/profile and filters every query.
CREATE POLICY broker_transactions ON sho_connect_one_private.oauth_transactions
 FOR ALL TO sho_connect_one_broker USING (true) WITH CHECK (true);
CREATE POLICY broker_connections ON sho_connect_one_private.connections
 FOR ALL TO sho_connect_one_broker USING (true) WITH CHECK (true);
COMMIT;
