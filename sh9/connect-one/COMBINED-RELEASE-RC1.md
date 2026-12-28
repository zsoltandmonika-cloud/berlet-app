# Connect One Calendar + Mail release candidate

- Scope freeze: no voice, native OTA or new notification transport.
- Calendar source: 2b675760c83dc024803c482daf70da12d990105d
- Mail source: c05de7b659ea279849b0a763a2e45eaecdc6b7d0
- Runtime candidate: ccd39f0fb55345b8d44c57913ad4778ea6579e2e
- Both new functional feature gates remain false until combined QA and provider UAT. Do not merge this draft as a partial release.
- Limitations: Google Calendar binary attachments unsupported; secondary calendar meetings, attachments and departure excluded; existing complex or attached drafts protected; outbound files 2 MiB aggregate, 10 files; address book requires optional provider consent; live UAT and ingress request-size check outstanding. Future-series split and complete unrestricted recurrence not certified.
