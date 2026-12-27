# SHO Connect One Premium Widgets v2 — Build 67 batch

Status: implementation in progress; no OTA published or signed. Baseline: signed Build 66 source 949cb25efc018d2fa91c3c3cbec9b78e4d0c1a4f; preserve lease, configuration compatibility and permissions.

## Scope / acceptance
- Identical Rosegold (Mónika) and Silver Platinum (Zsolt) chrome for Mail, Calendar and Mini Communicator. Shared compact header, refresh/settings, radius, typography, spacing. Real authorized SHO profile photo only; no generated placeholder portraits. Photos update from authorized profile sync; fallback initials if unavailable. No public image copies.
- Mail: account filters, actual sender/initials/subject/time, optional snippet explicitly consented, unread and provider-supported priority/star, saved account colors and actual counts; direct row tap via validated first-party item route, no Open buttons. Never expose raw bearer or message bodies in URL.
- Calendar: single widget with Agenda/Month in-widget switch, persisted selection, month navigation, day selection and actual event list, category colors/icons where authoritative, location and direct event detail and map when available. Preserve existing legacy widget configuration. No fabricated events or counters.
- Mini Communicator: same theme, preserve functionality. Find exact source and photo source before integrating.
- Contacts and account removal: separate scoped web/backend/native tasks; no destructive mailbox operations.
- Existing device pairing retained. Widget data remains read-only, scoped to device owner and current auth. Sensitive content remains optional. Test session/profile changes, old protocol, missing data, large counts, resize, refresh.
- Release only after Android compile/unit tests, backend and browser integration tests, signed Samsung-integrated package identity/cert/permissions verification, and Zsolt pilot; Mónika after real device QA.

## First implementation slice
Common native palette and rounded chrome for Mail/Calendar; header refresh/settings controls; persisted Agenda/Month switch using existing widget configuration and read-only endpoints; validated fixed first-party heading route. No changes to permissions or lease. Web calendar route handling, exact item routes, profile photos, full month and mail data expansion and Mini Communicator integration remain pending. Do not sign/publish this partial slice.
