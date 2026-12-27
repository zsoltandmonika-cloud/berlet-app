-- Additive, private connection settings. No changes to shared push tables or credentials.
BEGIN;
ALTER TABLE sho_connect_one_private.connections
 ADD COLUMN IF NOT EXISTS mail_notification jsonb CHECK (
  mail_notification IS NULL OR (jsonb_typeof(mail_notification)='object' AND octet_length(mail_notification::text)<=1024)
 );
COMMIT;
