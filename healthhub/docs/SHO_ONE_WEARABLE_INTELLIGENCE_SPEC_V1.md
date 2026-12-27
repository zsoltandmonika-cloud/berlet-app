# SHO ONE Wearable Intelligence — Product Specification v1.0

**Dátum:** 2026-12-27  
**Státusz:** Approved concept / Backlog / 0% — planning only  
**Célplatform:** Samsung Galaxy Watch9 LTE, 40 mm  
**Projektazonosító:** SHO-WEAR  
**Golden Standard:** GS1 dual-profile

## 1. Termékcél

A SHO ONE Wearable Intelligence a Smart Hub One csuklón viselhető kiterjesztése. Az óra gyors megtekintési, szenzoradat- és adatbeviteli végpont; a telefon és a meglévő SHO backend marad az elsődleges feldolgozási, jogosultságkezelési és szinkronizációs réteg.

Nem cél a teljes SHO mobilfelület kicsinyített másolata, a Samsung Health kiváltása vagy a telefonos funkciók korlátozás nélküli átköltöztetése az órára.

## 2. Célkészülék és vizuális alap

- Elsődleges célkészülék: Galaxy Watch9 LTE, 40 mm.
- A számlap a felhasználó által pontosított 40 mm-es készülékformához igazodik: párna/squircle jellegű óratok, kör alakú kijelző. Nem használható generikus, teljesen kerek tokot ábrázoló mockup.
- **Mónika:** Quiet Luxury Rosegold — meleg Rosegold fémes keretek, Rosegold mutatók, blush/pezsgő árnyalatok, sötét üvegfelületek.
- **Zsolt:** Silver / Platinum — szálcsiszolt platina, ezüst mutatók, jégkék akcentus, azonos szerkezet és komponensméretek.
- Közös alap: Golden Standard 1, Glassy widgetek, jól olvasható tipográfia, nagy érintési célfelületek, HU/EN, visszafogott animációk, energiatakarékos Always-on Display.
- A Rosegold és Silver/Platinum nem két eltérő termék: egyetlen designrendszer két profil-témája.

## 3. Számlapok és kötelező widgetek

Három választható számlapváltozat:

1. **Classic:** tisztán analóg, minimális komplikációkkal.
2. **Hybrid:** analóg mutatók + digitális idő és gyorsinformációk. Alapértelmezett ajánlott nézet.
3. **Intelligence:** analóg alap, nagyobb információs sűrűség és SHO-státuszok.

Mindhárom változatban kötelezően elérhető:
- **Date:** nap, dátum, lokalizált formátum.
- **Weather:** aktuális hőmérséklet és időjárási ikon, forrás/frissesség kezeléssel.
- **Heart rate:** valós, időbélyeggel rendelkező pulzusmérés; elavult vagy hiányzó adat nem jelenhet meg aktuális értékként.
- **Battery gauge:** az óra tényleges akkumulátorszintje, energiatakarékos megjelenítéssel.

Az Always-on Display külön, alacsony energiaigényű változatot kap. AOD állapotban a másodlagos widgetek ritkíthatók vagy elhagyhatók.

## 4. Alkalmazásképernyők — 13 elsődleges nézet

| # | Képernyő | Funkcionális cél |
|---|---|---|
| 00 | Signature Watchface | Classic / Hybrid / Intelligence; Date, Weather, Pulse, Battery |
| 01 | Health 360 | Pulzus, nyugalmi pulzus, alvás, SpO₂ és elérhető egészségügyi összefoglalók |
| 02 | Activity & Fitness | Lépések, aktív idő, távolság, kalória, edzések és célgyűrűk |
| 03 | Nutrition & Hydration | Víz, gyorsétel/ital naplózás, napi tápérték-összefoglaló |
| 04 | Family Guard | Családi státusz, érkezési visszajelzés, engedélyezett helyzet- és SOS-kapcsolatok |
| 05 | Connect One | E-mail előnézet, naptár, prioritásos értesítések, gyors válasz |
| 06 | Smart Daily Hub | Napi feladatok, emlékeztetők, rövid áttekintés |
| 07 | Smart List | Bevásárlólista, elemek kipipálása, gyors hozzáadás |
| 08 | Ask Léna | Felhasználó által indított hang-/szöveges kérdés, rövid válasz |
| 09 | Smart Travel | Következő út/járat, indulási és érkezési értesítés |
| 10 | Rebel Chef | Több konyhai időzítő, lépés- és időzítésjelzés |
| 11 | MecsRadar | Kedvenc mérkőzések kezdése, eredmény- és közvetítési értesítések |
| 12 | Wallet | Hivatalos, platform által támogatott pénztárca- és kártyakapcsolatok |

A képernyők funkciói a kis kijelzőhöz igazított, rövid műveletek. A részletes beállítások, előzmények, összetett elemzések és szerkesztések a telefonon maradnak.

## 5. Health / Activity / Sensor adatmátrix

A projekt célja a lehető legszélesebb, **ténylegesen hozzáférhető és engedélyezett** adatlefedettség. Egyetlen szenzor vagy adatmező sem tekinthető elérhetőnek pusztán azért, mert a készülék hardveresen tartalmazza.

| Adatkategória | Tervezett kezelés | Kötelező korlátozás |
|---|---|---|
| Pulzus / nyugalmi pulzus | Élő edzésmérés vagy szinkronizált előzmény | Forrás és mérési idő kötelező |
| Lépés / távolság / aktív idő / kalória | Health Services / Health Connect / Samsung Health adatút | Duplikációmentes összesítés |
| Edzések | Edzésindítás és összefoglaló, ahol támogatott | Csak támogatott edzéstípusok |
| Alvás és alvásfázisok | Szinkronizált Samsung Health / Health Connect rekordok | Hiányzó adat nem nulla |
| SpO₂ | Csak ténylegesen elérhető mérés | Nem folyamatos orvosi monitorozás |
| HRV / légzésszám / bőrhőmérséklet / stressz | Feasibility és forrásvalidáció után | API-, régió- és jogosultságfüggő |
| Testösszetétel (BIA) | Támogatott Samsung-adatforrásból | Nem minden adat érhető el Health Connecten |
| EKG / vérnyomás | Csak hivatalos, régió- és jogosultságfüggő Samsung útvonalon | Nem ígérhető általános API-hozzáférés |
| Vércukor | Külső kompatibilis mérőeszközből importálva | Az óra önmagában nem mér vércukrot |

Minden egészségügyi rekordnál megőrzendő: személy/profil, adatforrás, mérési idő (observedAt), forrásrekord-azonosító, import/szinkron idő, mértékegység és adatfrissesség. A hiányzó, elavult vagy nem engedélyezett érték **UNKNOWN / STALE**, soha nem kitalált nulla vagy friss adat.

## 6. Nutrition & Hydration

- Egyérintéses vízbevitel előre definiált mennyiségekkel és egyedi mennyiséggel.
- Profilonkénti kedvenc ital- és ételgyorsbevitelek.
- Egyszerű étkezésnaplózás és hangalapú szövegbevitel, ha a platform támogatja.
- Napi kalória-, fehérje-, szénhidrát- és zsírösszefoglaló a HealthHub meglévő adataiból.
- Az óra nem következtet elfogyasztott ételre vagy kalóriára szenzoradatból; minden naplózás felhasználói megerősítéshez kötött.
- Az étkezési és tápértékadatok forrása a HealthHub/Nutrition, nem új, párhuzamos órás adatbázis.

## 7. Technikai architektúra — jelölt, validálandó

- Watchface: hivatalos Wear OS Watch Face Format, ha a célverzió és a kívánt komplikációk ezt lehetővé teszik.
- App UI: natív Wear OS komponensek / Compose for Wear OS.
- Óra–telefon kapcsolat: hivatalos Wear OS Data Layer vagy az adott célkészüléken támogatott, dokumentált kommunikáció.
- Egészségügyi források: meglévő Samsung Health és Health Connect adatút, illetve csak külön validált hivatalos Wear OS Health Services / Samsung SDK képességek.
- Központi adatút: Watch → telefon/HealthHub Connect → meglévő Health Connect / HealthHub adatmodell → jogosultság szerint SHO backend.
- Profilhozzárendelés: explicit Zsolt/Mónika device binding; profilok közötti adatolvasás és -írás tiltott.
- Offline működés: helyi, titkosított vagy platform által védett várólista, későbbi idempotens szinkronnal.
- AI: kizárólag felhasználó által indított kérés; nincs folyamatos mikrofonfigyelés. A meglévő Zero-Credit First / költségkeret-szabályok érvényesek.
- A pontos API-k, engedélyek, Wear OS-verziók, régiós korlátozások és adatforrások a V0 technikai validáció feladatai. A koncepció nem állítja, hogy minden felsorolt szenzor vagy funkció már elérhető.

## 8. Biztonság, adatvédelem és eszközvédelmi kapu

- Valódi egészségügyi, táplálkozási, hely- vagy családi adat nem kerülhet nyilvános GitHub fájlba, issue-ba, logba vagy tesztfixture-be.
- Fejlesztéshez kizárólag szintetikus tesztadat és anonimizált technikai metaadat használható.
- Két profil között nincs adatátjárás; a hozzáférés visszavonása után az adatolvasás megszűnik.
- Nincs állandó, nagy frekvenciájú szenzor-polling; eseményvezérelt és energiatakarékos adatgyűjtés az alapelv.
- A meglévő Samsung Health / Health Connect / HealthHub Connect működő útvonalat nem szabad megkerülni vagy regresszióba vinni.
- **Fizikai Watch9-eszközvédelmi kapu:** a jelenlegi korlátozás érvényben marad. Nincs tesztalkalmazás vagy APK telepítése az órára, nincs sideload, ADB, fejlesztői mód, root vagy firmware-módosítás. A V0 tervezés és emulátoros/forrásalapú vizsgálat lehet; fizikai órára telepítés vagy készülékes pilot csak külön, kifejezett tulajdonosi jóváhagyás után vizsgálható.
- A hivatalos terjesztési/telepítési útvonalat a V0 fázisban kell igazolni; nem feltételezhető előre.

## 9. Roadmap

| Fázis | Tartalom | Kilépési kapu |
|---|---|---|
| V0 — Feasibility | Watch9 40 mm API-, szenzor-, engedély-, energia- és terjesztési mátrix | Dokumentált, bizonyítékos képességmátrix; nincs fizikai telepítés |
| V1 — Signature | Három számlap, két profil-téma, négy kötelező widget, AOD | Golden Standard vizuális és komplikációs QA |
| V2 — Health & Activity | Health 360, szenzorproveniencia, Activity & Fitness | Szintetikus + engedélyezett adatforrás tesztek |
| V3 — Daily Life | Nutrition, Hydration, Daily Hub, Smart List | Naplózási, deduplikációs és offline tesztek |
| V4 — Connected Life | Family Guard, Connect One, Smart Travel, Wallet | Jogosultság, értesítés, adatvédelem és platform-API QA |
| V5 — AI & Lifestyle | Ask Léna, Rebel Chef, MecsRadar | Felhasználói indítás, költségkorlát, energia- és UX QA |
| V6 — Hardening | Kompatibilitás, hozzáférhetőség, energia, sync, kétprofilos UAT | Minden kötelező AC PASS és külön release approval |

## 10. Acceptance Criteria

- **AC-01 — Device geometry:** a 40 mm-es célkészülék kör alakú kijelzőjére és a tényleges tokformára illeszkedő UI készül; nincs levágott szöveg, widget vagy érintési cél.
- **AC-02 — Dual profile GS1:** ugyanaz a komponensrendszer működik Rosegold és Silver/Platinum témában; csak a jóváhagyott színtokenek és profiladatok térnek el.
- **AC-03 — Three watchfaces:** Classic, Hybrid és Intelligence választható; a váltás nem veszít beállítást és nem változtatja meg a felhasználói adatokat.
- **AC-04 — Required widgets:** mindhárom számlapon elérhető Date, Weather, Heart Rate és Battery gauge.
- **AC-05 — Data truth:** a pulzus, időjárás és akkumulátor csak valós forrásból jelenik meg; minden időérzékeny adatnál frissesség kezelve; hiányzó adat nem helyettesíthető becsléssel.
- **AC-06 — AOD:** az Always-on változat olvasható, statikus/ritkán frissülő, és nem indít folyamatos szenzorlekérdezést.
- **AC-07 — Health provenance:** minden egészségügyi adat profilhoz, forráshoz, mérési időhöz és szinkronidőhöz kötött; UNKNOWN és STALE állapot külön látható.
- **AC-08 — Sensor capability:** egyetlen szenzor sem jelenik meg támogatottként, amíg az adott modell/OS/régió/API/engedély útvonal nincs igazolva.
- **AC-09 — Activity accuracy:** lépés, távolság, kalória, aktív idő és edzésadat összege nem duplázódik; Samsung Health / Health Connect eltérések dokumentáltak.
- **AC-10 — Nutrition logging:** a gyorsbevitel egyértelmű felhasználói megerősítést kér; ugyanaz az esemény ismételt szinkronkor sem duplázódik.
- **AC-11 — Family/profile isolation:** Zsolt és Mónika adatai, eszközei, értesítései és beállításai izoláltak; jogosulatlan keresztprofil-hozzáférés negatív tesztje PASS.
- **AC-12 — Offline recovery:** kapcsolatvesztéskor a támogatott műveletek biztonságosan sorba állnak; visszakapcsolódáskor idempotensen szinkronizálnak.
- **AC-13 — Connect One:** csak engedélyezett fiók- és naptáradat látható; küldés/válaszadás előtt a felhasználó egyértelmű művelete szükséges.
- **AC-14 — Ask Léna:** nincs always-on mikrofon; AI-kérés csak felhasználói indításra fut; költségkeret/Zero-Credit First szabályok érvényesek.
- **AC-15 — Battery/performance:** nincs indokolatlan háttérfolyamat vagy folyamatos polling; mért energiahatás és frissítési gyakoriság dokumentált.
- **AC-16 — Privacy:** nyilvános GitHubon nincs valós személyes, egészségügyi, táplálkozási vagy helyadat; tesztek szintetikus adatokkal futnak.
- **AC-17 — Device protection:** nincs fizikai Watch9-re történő telepítés, APK/sideload, ADB, fejlesztői mód, root vagy firmware-módosítás külön tulajdonosi jóváhagyás nélkül.
- **AC-18 — QA evidence:** minden release-kapuhoz build/verzió, tesztkörnyezet, PASS/FAIL/UNKNOWN eredmény és visszakereshető bizonyíték tartozik; UNKNOWN nem számít PASS-nak.
- **AC-19 — Release separation:** a specifikáció GitHubra rögzítése nem jelent implementációs, fizikai telepítési vagy éles release-jóváhagyást.

## 11. Kapcsolódó meglévő SHO-alapok

- `HH-WEAR-001` — Verified watch device metadata feasibility and Device Registry provenance.
- `HH-SH-001…007` — Samsung Health → Health Connect → HealthHub adatút, profilkötés, szinkron és deduplikáció.
- `HH-ACT-001` — meglévő Activity Dashboard; új órás felület ezt használja, nem hoz létre párhuzamos aktivitás-adattárat.
- `HH-REC-001…003` — meglévő Nutrition model / portion log / HealthHub event.
- `COAI-012` — Connect One AI Android / Galaxy Watch Intelligence függőség, a Connect One órás funkcióira.

**Definition of Done:** a projekt csak akkor léphet implementációs vagy fizikai készülékes fázisba, ha a V0 képességmátrix, a profil- és adatvédelmi modell, a Golden Standard vizuális baseline, a mérhető acceptance tesztek és a külön tulajdonosi release-engedély rendelkezésre áll.
