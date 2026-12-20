# MC-002 — route and dependency audit 02

Observed source inspection: 2026-12-20T06:23:09.271Z – 2026-12-20T06:23:10.224Z UTC. Wall-clock inspection interval 953 ms (includes connector wait; not exclusive model compute time). Earlier cumulative timing not measured. No production modification; no functional or visual QA claimed.

## index.html
Blob: cf8754a6f95136f2b85d869be353df1ab7e659e8
Static relative references: ../assets/sh9-icon.png, ../assets/SH9_Smart_Travel_Hero_1402x1122.png, ../../healthhub/guardian/#hhSmartHubDestinationV802, ./public-transport/, ./public-transport/smart-trip/, ./taxi/, ./my-trips/, ../../healthhub/guardian/#hhSmartHubFavoritesV806, ../assets/SH9_Official_Hero_v21.webp.
Named dialog candidates: stModal.
Event registration occurrences: 7 (static count, not coverage).

## public-transport/index.html
Blob: d48aafaf34ed02db8e367243f440f63209837f1f
Static relative references: ../../assets/sh9-icon.png, ./public-transport-smart-trip-golden-v2.css, ./bkk/grand-concept/, ./assets/bkk-approved-card-v5.webp, ./mav/, ./assets/mav-approved-card-v5.webp, ./volan/, ./assets/volan-approved-card-v5.webp, ./assets/smarttrip-approved-card-v5.webp, ../../, ../.
Named dialog candidates: none found by static scan.
Event registration occurrences: 2 (static count, not coverage).

## public-transport/smart-trip/index.html
Blob: 23cd77c1a64a80a45fdc1cecccb94622bc5eb9ab
Static relative references: ../../../assets/sh9-icon.png, ./assets/smart-trip-ai-approved-hero-corky-v1030.avif, /berlet-app/healthhub/guardian/smart-260-connect/, ../../../, ../.
Named dialog candidates: st22ResultDialog, st22MapDialog, st22TripPackDialog, st22TripImportDialog.
Event registration occurrences: 0 (static count, not coverage).

## taxi/index.html
Blob: 42c19183774ef60b75c276fec7e14afe823e741a
Static relative references: ./assets/SHO_Smart_Taxi_approved.png.
Named dialog candidates: calcDialog, taxiDialogScroll, tariffDialog.
Event registration occurrences: 4 (static count, not coverage).

## my-trips/index.html
Blob: 4a193f718f7acf8135581beba038ca76932aaab6
Static relative references: ../../assets/sh9-icon.png, ../../assets/SH9_Smart_Travel_Hero_1402x1122.png, ../public-transport/smart-trip/, ../public-transport/smart-trip/#import, ../../wallet/, ../../, ../.
Named dialog candidates: mtFilesDialog, mtReaderDialog, mtReaderScroll.
Event registration occurrences: 0 (static count, not coverage).

Next: resolve referenced active descendants and dynamic render paths, compare current approved Golden Standard; static scan is not an exhaustive inventory or a functional test. Preserve all business behavior and assets; no private data used or additional spend.
