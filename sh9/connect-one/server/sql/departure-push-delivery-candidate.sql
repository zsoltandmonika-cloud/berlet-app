-- Hosted candidate, NOT applied. Existing private resolver must be installed first.
-- Provision a separate login out-of-band with membership ONLY in this group role.
BEGIN;
DO $role$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='sho_departure_push_check') THEN
  CREATE ROLE sho_departure_push_check NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT NOBYPASSRLS;
 END IF;
END $role$;
GRANT USAGE ON SCHEMA sho_connect_one_private TO sho_departure_push_check;
GRANT EXECUTE ON FUNCTION sho_connect_one_private.resolve_mail_push_device(uuid,uuid,text,text,uuid) TO sho_departure_push_check;
CREATE TABLE IF NOT EXISTS public.sho_connect_one_departure_push_receipts (
 event_id uuid PRIMARY KEY,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.sho_connect_one_departure_push_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sho_connect_one_departure_push_receipts FROM PUBLIC,anon,authenticated;
GRANT INSERT,SELECT,DELETE ON public.sho_connect_one_departure_push_receipts TO service_role;
COMMIT;
