CREATE POLICY profile_account_order_owner_isolation
ON sho_connect_one_private.profile_account_order
FOR ALL
TO authenticated
USING (owner_id = (select auth.uid()))
WITH CHECK (owner_id = (select auth.uid()));
