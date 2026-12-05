# SHO / HealthHub · Központi projektlogbook
## 2026-11-16 – 2026-12-01 · Catch-up / Responsive Golden Standard

**Állapot:** 2026-12-01 (Europe/Budapest)  
**Előző checkpoint:** [November 12-i logbook, november 15-i kiegészítésekkel](./SHO_HEALTHHUB_PROJECT_LOGBOOK_2026-11-12.md).  
**Projektelv:** Zero Waste Policy, Golden Standard – Quiet Luxury.  
**Bizonyítékszintek:** GitHub main forrás és célzott kódellenőrzés; felhasználói vizuális elfogadás; teljes funkcionális regresszió/CI külön kapu. A novemberi catch-up mérföldkőszintű, nem minden commit teljes auditja. A nyilvános dokumentum nem tartalmaz egészségügyi adatot, személyes projektórát, címet, fiókazonosítót vagy titkot.

### November 16–28. · Funkcionális mérföldkövek
A korábbi munkamenetekben rögzített státuszok; teljes körű élő regresszió nem történt ebben a checkpointban.

- Activity One: gyors helyi előnézet, majd hiteles felhőellenőrzés; különálló teljes HealthHub Activity útvonal. Profilhatárok és forrásfrissesség megőrzése.
- Family Guard / Smart Match: profilfüggő útvonalak, ritka járatok és csatlakozási kockázat fókusz, automatikus hely- és térképfrissítés. Teljes útvonal-QA továbbra is külön feladat.
- Smart Connect, Smart Notes, Streaming Media: új/finomított belépők, profilfüggő vezérlés. A felhőszinkron és natív eszközök teljes regressziója külön ellenőrzendő.
- Cookbook Studio: receptmigráció, egységes prémium kártyák, keresés és képgenerálás; forrás- és sablonstandardizáció folytatandó. A képgenerálási szolgáltatás kvótái és költségkorlátai külön ellenőrzendők.
- Háztartás / Finance Center: háztartási modulstruktúra; Léna Capital 90 napos tesztkoncepció, nem éles befektetési döntés vagy garantált hozam.
- Infrastruktúra: Dropbox kapacitásprobléma után OneDrive backup útvonal és visszaállítási ellenőrzések; teljes, aktuális DR-próba és költségaudit külön teendő. TV casting kivezetése a stabilitás érdekében.

### November 29–30. · Responsive Wave 6
A közös responsive motor bevezetése és többmodulos rollout, regressziók miatt javítási körök. A november 30-i vizuális minőségi kifogások után a korábbi rolloutot nem tekintjük automatikusan elfogadottnak. December 1-én eszközspecifikus finomhangolás következett.

### December 1. · Responsive Journey lezárása
**Felhasználói végső elfogadás:** mobil, tablet és PC mindhárom eszközkategória kész; a responsive design szakasz lezárva. Ez a vizuális UAT elfogadása, nem a teljes projekt vagy teljes CI lezárása.

| Modul | Változás / állapot | Kiválasztott main commit |
|---|---|---|
| SHO launcher | Tablet és mobil függőleges igazítás, tablet teljes taskbar, info sáv olvashatóság | 19385f911c20, 8f349820cd5b, d6108081aedf, b9c18b08e586, 1f5e01e4c20f |
| Family Guard | Tablet státuszjelzők +40%, széles dock, PC admin panel igazítás | 3b6f1acd2353, f2f92bb68c8c, bad5124030fb |
| Smart Connect | Tablet/desktop széles workspace, mobil megőrizve | e405158b2149 |
| Smart Travel / Tömegközlekedés / Taxi | Méretarányos hero, tablet sávok és kártyák igazítása, PC Taxi térkép/hero workspace | 63042c767197, 5561f30a808e, 116d02b8f664, 47ea7ac6bad8, 6855d226b90e |
| HealthHub Home | Keretmentes shell, 12 csempe, tablet teljes info és quick launch, PC arányos hero és adaptív csempék, teljes alsó sávok | a42d8856f04b, e37dc0e854c9, 19f1af8ae607, bab9592622c5, 777220a2f9b6 |
| Activity One / Activity Cloud | Közös kompakt adatforrás sáv, helyi gyorsbetöltés megőrizve; PC adatközpontú 1:2 layout, quick launch a hero alatt | a4e76fc77c1d, 61fcd2079e64, 526a01541beb |
| Sport Central | PC/tablet teljes szélességű alsó taskbar, MecsRadar iframe érintetlen | cd1de595fd13 |
| Asztrológia, Vezércikk, Napi egészség | PC/tablet teljes taskbar és keretmentes sötét shell | d3e300b6fae2, d68a041074e7 |
| Leletek, Gyógyszerek, Digitális jólét | PC/tablet teljes taskbar; Leletek/Gyógyszerek keretmentes shell és helyreállított smart layout | 1ba92039c0c6, 3962b4fbc243, d2b91d16fee7, a4fb0e40b758, 9d404a773883 |

**Végső responsive checkpoint commit:** [9d404a773883a3f727dc91914d512baee27f1331](https://github.com/zsoltandmonika-cloud/berlet-app/commit/9d404a773883a3f727dc91914d512baee27f1331).

**Névadás:** Háztartás / Household; Digitális tárca / Digital Wallet; Egészségprofil / Health Profile (belső csempe, SHO Egészség változatlan); Aktivitás / Activity (SHO local-first), Aktivitás – Cloud / Activity – Cloud (teljes HealthHub belépő). Mindkét aktivitási útvonal használhat felhőadatot. Útvonalazonosítók megőrizve.

**Cookbook:** kétnyelvű aktív receptcímek egységesítése, loading kép és tablet/PC vizuális igazítás. Az egyszeri képgenerálási kvóta módosítása nem állandó kapacitásbővítés. A receptek teljes sablonauditja és szolgáltatói kvóta ellenőrzése nyitott.

### December 2. · Elfogadott Stabilization & Quality Assurance terv
FREEZE → BACKUP → AUDIT → OPTIMIZE.
1. P0: a jóváhagyott állapot verziózott mentése és helyreállíthatóság ellenőrzése.
2. P1: navigáció, profil/nyelvváltás, szinkron, három eszközkategória regressziója; meglévő CI-hibák elkülönítése.
3. P1: betöltés, cache és hálózati hívások teljesítményvizsgálata.
4. P2: Supabase, Cloudflare, GitHub, OneDrive költség- és infrastruktúra-audit; költségplafonok tiszteletben tartása.
5. P2: Cookbook sablonstandardizáció; P3: Léna Capital pilot ellenőrzése.

**Release freeze:** új modul/architektúraváltás és elfogadott vizuális design módosítása csak külön jóváhagyással. Korábbi P0 adatbiztonsági és QA kockázatok nem záródnak le automatikusan a responsive milestone miatt.

### Project Hours / Vibe Coded Hours
A hivatalos időnapló forrása a Project Control privát böngésző-local könyve és opcionális, hash-ellenőrzött Dropbox exportja (`project-hours.json`). A 2026-12-01-i ellenőrzésben a csatlakoztatott Analytics mappában nem volt ilyen fájl, így a tényleges kumulatív óraértéket és a helyi munkameneteket nem lehetett hitelesíteni. A beszélgetési időablak becslés nem egyenlő a ledolgozott aktív órákkal; nem írjuk automatikusan a hivatalos könyvbe és nem publikáljuk a privát értékeket GitHubon. Nincs kitalált backfill.

### December 5. · Core BKK Route Planner P0 issue registered

**Felhasználói hibajelzés:** a normál BKK útvonaltervező nem működik. Ez nem Smart Match-hiba.

- A kiindulási pont az aktuális GPS-pozíció.
- A célállomás lehet kézzel megadott hely (például Parlament / Kossuth Lajos tér) vagy mentett Smart Place (például „Dávid & Anna Otthona”).
- A megjelenített útvonalak statikus vázlatként jelennek meg.
- Nincs ellenőrzött indulási/érkezési idő, az útvonalkártyák és az indítás szürkítettek, ezért az út nem választható ki és nem indítható.

**Project Control:** `HH-BKK-CORE-001` – Critical / Next P0 – Core BKK Route Planner.  
**Állapot:** Ready for diagnosis; a gyökérok még nem ismert.  
**Scope:** kizárólag a normál BKK útvonaltervező alapfunkciójának helyreállítása, külön a Smart Match-től.  
**Elfogadási feltétel:** current GPS → célállomás útvonal valós, forrással jelölt menetrendi/valós idejű adatokkal; kiválasztható és indítható útvonal; a statikus fallback egyértelműen jelölt, nem megtévesztő és nem blokkolja indokolatlanul a használható útvonalat.

**Biztonsági kapu:** ez a bejegyzés csak tervezési rögzítés. Gyökérok-vizsgálat, dokumentált javítási terv, backup/rollback és külön jóváhagyás nélkül semmilyen kódmódosítás nem történik.

