# HealthHub · Living Architecture & Development Documentation
**Utolsó karbantartás: 2026-12-01** · **Architecture Grand Design v1.0** · minden műszaki dokumentum nyilvános, betegadat és token nélkül.

**Golden Standard UX alapelv:** [Csendes prémium: a minőség nem reklámfelirat](./GOLDEN-STANDARD-RULE.md#quiet-prestige--the-golden-standard-must-not-advertise-itself-2026-10-29). Minden HH/SH9 fejlesztésnél kötelező ellenőrzési pont.

## 2026. december 1. · Aktuális checkpoint

- **[Központi projektlogbook · november 16 – december 1](./SHO_HEALTHHUB_PROJECT_LOGBOOK_2026-12-01.md):** Responsive Journey vizuálisan elfogadva mobilon, tableten és PC-n; main checkpoint `9d404a773883`. Mérföldkőszintű catch-up, nem teljes CI-audit.
- **[Project Control](../project-control.json):** új responsive elfogadási mérföldkő, december 2-i Stabilization & Quality Assurance terv. Korábbi blokkolók és funkcionális regresszió külön nyitva.
- **Vibe Coded Hours:** privát Project Control időnapló. Hiteles export hiányában nincs automatikus óraszám-backfill.

---

## 2026. november 12. · Történeti átadás / projektlogbook

- **[SHO / HealthHub 2026-10-28 – 2026-11-12 · Központi projektlogbook](./SHO_HEALTHHUB_PROJECT_LOGBOOK_2026-11-12.md):** a november 10-i Outlook Dropbox / natív GPS migráció, a még nyitott Health/Activity/Sleep adategyeztetés, Smart Trip V5, Smart Match, Family Guard és a két Smart Action teljes, PR-hivatkozásos változásnaplója.
- **[Project Control · központi master](../project-control.json):** a `changeLog` és az új migrációs/Smart Action QA-tételek 2026-11-12-ig szinkronizálva. A régi `liveBuild=v380` változatlan, történeti gyűjtőcímke, nem jelenlegi éles buildszám.
- **Nyitott P0:** régi Gmail nem GPS Vault-fájljainak teljes egyeztetése, tartós backup, Activity/Sleep forráshiány vizsgálata; nincs engedélyezett automatikus legacy-adattörlés. A Smart Lunch és az Interfood Ételeim mobilfelülete a felhasználó által jóváhagyott, a teljes Level 3/Timeline CI még nyitott.

---

## 🏛️ A rendszer jelenlegi műszaki kiindulópontja
- **[Universal AI Intelligence Core · Golden Standard v1](./SH9_AI_INTELLIGENCE_CORE_GOLDEN_STANDARD_V1.md)**: minden új projekt AI / Usage / Reporting / Self-Health / Self-Healing / Self-Improvement alapja, Lite/Standard/Critical. Backlog.
- **[Guardian Intelligence v1.1 · három intelligens motor + AI Squad](./SH9_GUARDIAN_INTELLIGENCE_EPIC_V1.md)**: külső read-only Technology Scout, scope-hoz kötött Mehet és külön release gate. Backlog.
- **[Smart Shopping: Tesco/Auchan + Universal Price Hunter](./SH9_SMART_SHOPPING_EPIC_V1.md)**: bruttó termék+shipping végár, három kosár, Price Watch. Backlog.
- **[SH9 Tömegközlekedés: BKK / MÁV / Volán önálló page](./SH9_MAV_BKK_ROUTE_EPIC_V1.md)**: BKK közel kész, MÁV és Volán 2026-10-28 kiemelt prioritás; később közös útvonaltervezés. Backlog.
- **[Connected Wearables](./SH9_CONNECTED_WEARABLES_EPIC_V1.md)**: Health Connect mérések forrása vs konkrét eszköz és valós online státusz. Backlog.
- **[SH9 Guardian Intelligence · Quality Guardian Epic v1.0](./SH9_GUARDIAN_INTELLIGENCE_EPIC_V1.md)**: ONBOARD alacsony terhelésű diagnosztika, EXTERNAL QA + Golden Standard pixelteszt, Supabase/GitHub/Android Resource Watch, RETURN HOME hibajelentés és emberi release gate. Jóváhagyott terv; még nem éles rendszer.


- **[Architecture Grand Design · Living Blueprint](./HEALTHHUB_ARCHITECTURE_GRAND_DESIGN.md)**: kétprofilos topológia, Android → HealthHub → Dropbox App Folder → ChatGPT Analytics adatáram, Supabase/Ask Léna, jogosultságok, fájlsémák, E2E bizonyítékok és verziók.
- **[Operations & Recovery Runbook](./HEALTHHUB_OPERATIONS_RECOVERY_RUNBOOK.md)**: Project Control gomb eltűnés, Admin renderer, Dropbox 401/403/409, frissességi eltérések, profilizoláció, hibakeresési és rollback lépések.
- **[Adminban megnyitható prémium dokumentumnéző](../architecture-grand-design.html)**: Architecture / Runbook nézet, keresés, nyomtatás.
- **[Project Control · központi master](../project-control.json)**: naprakész epicek, mérföldkövek, státuszok és változásnapló; az Adminban végzett helyi override nem írja át automatikusan a GitHub mastert.
- **[Smart Arrival / Mókuska Notification Studio v1](./SMART_ARRIVAL_MOKUSKA_NOTIFICATION_STUDIO_V1.md)**: jóváhagyott érkezési/távozási értesítés-szerkesztő, öt hang, kézi TESZT-előnézet. v788-ban első beállító UI kódolva; geofencing / valódi Android push és háttérkövetés még nem él.
- **[ChatGPT Dropbox-first architektúra v731](./chatgpt-dropbox-architecture-v731.md)**: történeti kiindulási terv; a v741/v742 megvalósulásról a Grand Design aktuálisabb.
- **[v739 Dropbox külön engedélyezés előfeltételei](./chatgpt-dropbox-bridge-v739-preconditions.md)**: történeti hitelesítési/engedélyezési dokumentum.

### Hiteles állapot · 2026-10-21

A v742 egyszeri, **mindkét profilra LIVE VERIFIED** Dropbox ChatGPT Analytics fájlfeltöltést és connector-olvasást biztosított. A forrás JSON-ok ugyanabból a HealthHub Vaultból származnak, a célmappába külön engedéllyel kerülnek. Ez **nem** 24/7 szinkron. A régi v380-as buildszám a korábbi történeti snapshotokban szerepel; a ténylegesen betöltött modulokat az aktuális healthhub/index.html mutatja. A v743 provenance/státuszjavítás külön PR #388, az itt vizsgált állapotban még nincs élesítve.

---

## Történeti archívum

## Premium Glass Golden Design · 2026-10-14

- [HealthHub Premium Glass Design & Léna Hero Character Playbook v1](./HEALTHHUB_PREMIUM_GLASS_DESIGN_PLAYBOOK_V1.md): az egységes, prémium, mobilbarát Hero / csempe / font / téma szabályai, ugyanaz a Léna minden fő modulban, Home 3×4 (12 csempe: 9 modul + 3 önálló Daily briefing) és Receptár → Nutrition jóváhagyott terv, élesítés előtt ellenőrizendő.
- Ez a design-contract csak dokumentáció. **Nem élesíti** a vizuális átalakítást, receptköltöztetést vagy képcserét; a korábbi jóváhagyott képek és működő adatút változatlanok.

## Következő alkalommal innen indulj
1. [2026-10-11 napzáró átadás](./2026-10-11-end-of-day-handoff-v380.md): tények, v378–v380 hibajavítások, nyitott kockázatok és folytatás.
2. [Intelligence Roadmap & Quality Scorecard](./2026-10-11-intelligence-roadmap-and-quality-scorecard.md): IQ-S1 → IQ-S5, 20 kérdéses tesztcsomag, elfogadási feltételek.
3. [Élő projekttracker](../project-control.json): változásnapló, státusz, HH-IQ-001–008 feladatok.
4. [Ask Léna v331 történeti mérföldkő](./2026-10-09-ask-lena-v331-real-ai-milestone.md): a valós AI-stream kialakításának korabeli műszaki összefoglalója.
5. [Intelligence Context v328](./2026-10-09-intelligence-context-v328.md): forrásadapterek korábbi architektúrája.

## Future Innovation Portfolio · 2026-10-16

- [Ask Léna Voice + HH Language Switch / Guardian / Mental Wellness / Mood Booster / Guided Relaxation / Integrative Care Epic-vízió](./2026-10-16-future-epics-voice-guardian-wellness.md): 13 új stratégiai, **Idea / 0% / Future** tracker-feladat; magyar anyanyelvi, természetes Léna-hang az első nagy hosszú távú álom. **Nem implementáció, nem aktív sprint, nem éles health funkció.**

## Alapszabályok
- Működő v380 megtartása, csak mért minőségjavítás; új UI-funkció jelenleg nem prioritás.
- A régebbi v331/v328 dokumentumok verzióspecifikus deploy/QA állításai nem érvényesek változtatás nélkül a mostani kiadásra.
- **Privát személyes egészségügyi adat, API-kulcs vagy valódi AI-kérdés/válasz ide nem kerülhet.** Teszthez szintetikus/anonimizált adatok.
- Különválasztandó: CI pass, telepítés, telefonos elfogadás, klinikai adatminőség.

**Megjegyzés:** a docs-only módosítás új git commitot és Pages buildet indíthat, de nem jelent új alkalmazás-verziót; az éles app marad v380.

## Aktuális fejlesztési sorrend · 2026-10-13

A fenti v380-as napzáró történeti pillanatkép. A legújabb **jóváhagyott, moduláris FamilyHub-stratégia** és a konkrét következő feladat a [FamilyHub / Sleep Intelligence / Safety terv](./2026-10-13-modular-familyhub-safety-vision.md) dokumentumban, illetve a [Project Control](../project-control.json) HH-SLI és HH-EMERG feladataiban található.

**Aktív fejlesztési fókusz:** Sleep AI Intelligence 2.0 → adatgyűjtés és bizonyítéknyilvántartás → 7/30/90 trendek és személyes Sleep Advisory archívum → Ask Léna integráció. Ezután Safety/CPR-AED tervezési és validációs kör, amely **megelőzi** az új Food/Nutrition funkciókat. HealthRadar legacy cutover nyitott, mert további fontos kiegészítés várható. A v433 Golden Standard Sleep dizájn változatlan; ez csak tervezési frissítés, nem új éles funkció.
