-- Additive, reviewable upgrade for the existing private Connect One schema.
-- Run only through the authorized database administrator, after staging QA.
-- No token changes, no public API grants; existing connection RLS remains enforced.
BEGIN;
ALTER TABLE sho_connect_one_private.connections
 ADD COLUMN IF NOT EXISTS display_name text NOT NULL DEFAULT '' CHECK (length(display_name)<=80),
 ADD COLUMN IF NOT EXISTS display_color text NOT NULL DEFAULT '' CHECK (display_color='' OR display_color ~ '^#[0-9a-f]{6}$'),
 ADD COLUMN IF NOT EXISTS mail_signature text NOT NULL DEFAULT '' CHECK (length(mail_signature)<=2000);
COMMIT;
