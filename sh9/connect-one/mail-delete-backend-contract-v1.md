# Connect One · Mail Delete v1 backend contract

**Status:** backend PRs #1357 and #1358 are merged and deployed to Oracle at `6e93a5836033b0ffc09eef762a5ba8078c8a4948`; recoverable-delete server flags are enabled for Gmail and Outlook. PWA delete release is staged in PR #1356; each profile/provider connection still requires live OAuth-scope verification and a recoverable-delete smoke test.

## Existing transport

Use the existing authenticated `POST /connect-one/v1/snapshot` operation with:

```json
{
  "profile": "m",
  "provider": "gmail",
  "connectionId": "…",
  "kind": "mail-action",
  "mailAction": {
    "action": "delete",
    "confirmed": true,
    "expectedSender": "mailbox@example.com",
    "messageId": "provider-message-id"
  }
}
```

For Outlook/Microsoft 365, include the allowlisted source `folder` (for example `inbox`, `sentitems`, or `archive`). Gmail requests must omit `folder`.

Return the same authenticated response envelope used by existing mail actions:

```json
{
  "profile": "m",
  "accountKey": "[\"m\",\"gmail\",\"connection-uuid\"]",
  "kind": "mail-action",
  "result": { "action": "delete", "accepted": true }
}
```

## Provider operation

- **Gmail:** call `POST https://gmail.googleapis.com/gmail/v1/users/me/messages/{messageId}/trash`. Require the existing account's `https://www.googleapis.com/auth/gmail.modify` permission. This adds the message to Trash; do not call the permanent-delete endpoint.
- **Outlook / Microsoft 365:** call `POST https://graph.microsoft.com/v1.0/me/messages/{messageId}/move` with `{"destinationId":"deleteditems"}`. Require Microsoft Graph `Mail.ReadWrite`. This moves the message to Deleted Items; do not issue `DELETE /messages/{id}`.

## Mandatory server checks

1. Revalidate the authenticated SHO owner, session, profile authorization, active provider connection and connection/profile binding exactly as for existing `mail-action` operations.
2. Require `confirmed === true`, a valid provider-specific message ID and a valid `expectedSender`; compare the expected mailbox identity against the identity resolved from the stored provider connection, not against browser-supplied account labels.
3. For Outlook/M365, accept only the fixed folder allowlist already used by Connect One and reject `deleteditems` as a source. Gmail must reject a browser-supplied `folder`.
4. Resolve provider URLs internally from fixed constants. Never accept a provider URL, destination folder ID, token or arbitrary Graph path from the browser.
5. If the required scope is absent, return the existing `insufficient_granted_scopes` / `provider_permission_denied` error and require an explicit provider reauthorization. Do not silently widen OAuth scopes.
6. Treat provider failures and uncertain outcomes safely. Do not claim success until the provider confirms the move-to-trash operation.
7. Do not log access tokens, message bodies, recipients or other private mail content.

## Acceptance tests

- Gmail, Outlook consumer and Microsoft 365 each move a message into their provider's recoverable Trash/Deleted Items folder.
- A message already in Trash/Deleted Items cannot be permanently deleted by this action.
- Missing scope, wrong profile, wrong connection, stale session, invalid ID, invalid folder and provider rejection fail closed.
- The returned result is `{action:"delete", accepted:true}` only after provider confirmation.
- Existing send, reply, forward, mark-read, account isolation, Smart Folders and native widget flows remain unchanged.

The browser deliberately hides the Delete action while the current message is already in Trash/Deleted Items. A future Restore action should be implemented separately; it is not part of this contract.
