# Connect One native widget pilot (NOT released)

Base: exact HH One 0.15.37/build 64 source 360b90fdad95eaf0035aab98453cfaa1252b2454, verified signed build run 51172752050. Current OTA manifest identifies that version for both profiles; installed device versions have not been independently checked.

New Android AppWidgetProvider and configuration activity, same HH One package. The launcher can place independent instances; each selects Mail / Calendar / Agenda / Combined, sample account selection, visual Rosegold/Silver, opacity, independent frame visibility, custom validated RGB account colors, font, rows, agenda window, titles and week start. Existing ten-field configurations migrate to the expanded format; malformed values are rejected. Android 12+ RemoteCollectionItems supplies scrollable sample lists/grid. Older Android gets an explicit fallback. This prototype does not connect mail/calendar, receive notifications, expose real user data, request new permissions, or synchronize settings with the PWA. No actual on-device validation or authenticated deep links yet.

CI compiles the standard Android source and runs config unit tests; not an integrated Samsung signed build. Do not install a debug APK over HH One. For eventual release, review the exact current signed source again, preserve the existing Samsung SDK integration and permissions, use the existing signing identity, allocate an approved monotonic version, validate physical devices, compare signer and permissions to the existing release, and obtain explicit promotion approval. No OTA manifest or release changes in this pilot.

Native references: https://developer.android.com/develop/ui/views/appwidgets/collections ; https://developer.android.com/reference/android/widget/RemoteViews.RemoteCollectionItems
