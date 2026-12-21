# Coffee Dial — technische audit

> **20 December 2026 · [Current status and next session](#audit-handoff)**
> The original report describes the baseline at `728c8ee`. Its scores, production observations and source links are historical. The handoff below records subsequent work on `codex/audit-night`.

**Mijn oordeel is dat Coffee Dial een goede basis heeft voor een commercieel product, maar dat ik de app in de huidige staat nog niet zou openstellen voor een grote groep betalende gebruikers.**

Je hebt een behoorlijk volwassen applicatie gebouwd. Vooral de hoeveelheid functionaliteit, de modulaire opzet, de integratie met Firebase en de aandacht voor het snel tonen van gegevens zijn sterk.

De grootste risico's zitten in de beveiliging van gebruikersgegevens, de manier waarop data wordt opgehaald, de betrouwbaarheid van schrijfacties en het ontbreken van voorzieningen voor productiebeheer.

Het goede nieuws is dat ik geen reden zie om helemaal opnieuw te beginnen.

Ik heb de repository op `main`, commit `728c8ee`, onderzocht. Daarnaast heb ik enkele productie-instellingen van Firestore gecontroleerd. Ik heb niets gewijzigd.

---

## 1. Rapportcijfer

Dit zijn mijn kwalitatieve beoordelingen op basis van de code en configuratie, geen geautomatiseerde benchmarks.

| Onderdeel | Beoordeling | Oordeel |
|---|---:|---|
| Functionaliteit | 8,5/10 | 🟢 Sterk |
| Architectuur | 7/10 | 🟢 Goede basis |
| Onderhoudbaarheid | 6/10 | 🟠 Toenemende complexiteit |
| Performance bij persoonlijk gebruik | 7/10 | 🟢 Verstandige optimalisaties |
| Schaalbaarheid | 5/10 | 🟠 Te veel volledige dataverzoeken |
| Security | 4/10 | 🔴 Concrete risico's |
| Data-integriteit | 5/10 | 🟠 Kans op inconsistente gegevens |
| Testdekking | 4/10 | 🔴 Kritieke processen onvoldoende afgedekt |
| Back-up en herstel | 2/10 | 🔴 Urgent |
| Monitoring en beheer | 3/10 | 🔴 Onvoldoende voor een betaald product |
| Gereedheid voor abonnementen | 3/10 | 🔴 Belangrijke onderdelen ontbreken |

**Als persoonlijke app zou ik Coffee Dial een 8 geven. Als commerciële SaaS-applicatie momenteel een 5.**

Het verschil zit voornamelijk in de garanties die je aan betalende klanten moet kunnen geven.

---

## 2. Wat ik heb onderzocht

De omvang van de applicatie is inmiddels aanzienlijk.

| Onderdeel | Omvang |
|---|---:|
| JavaScript- en MJS-bestanden in de onderzochte broncode | 210 |
| Regels code daarin | 42.577 |
| Bestanden onder `src` | 197 |
| JavaScriptbundels in productiebuild | 44 |
| Totale gebundelde JavaScript | 852 KB |
| Daarvan gzip-gecomprimeerd | 254 KB |

Ik heb onder andere gekeken naar de frontend, authenticatie, Firestore, Storage, Cloud Functions, MCP-server, sociale functionaliteit, AI-integraties, voorraadberekeningen, caching, service worker, buildproces, tests en GitHub Actions.

Ik heb de codebase breed geïnventariseerd en de belangrijkste processen inhoudelijk gevolgd. Het is geen handmatige review van iedere regel code of een volledige penetratietest.

---

# 3. Security

Hier zou ik als eerste tijd aan besteden.

## 🔴 3.1 De remove.bg API-key kan toegankelijk zijn voor volgers

Dit is de meest urgente concrete bevinding.

De app slaat de API-key van remove.bg op in het algemene gebruikersdocument.

[preferences.js, regel 574](/Users/buzink/DEV/Coffee-Dial/src/features/preferences/preferences.js#L574)

De lokale Firestore-regels geven volgers leesrechten op datzelfde document.

[firebase-firestore.rules, regel 20](/Users/buzink/DEV/Coffee-Dial/cloud/firebase-config/firebase-firestore.rules#L20)

Firestore verleent leesrechten op documentniveau. Je kunt binnen een leesbaar document geen afzonderlijke velden afschermen. [Firebase-documentatie](https://firebase.google.com/docs/firestore/security/rules-fields)

Dat betekent dat, als deze regels ook in productie actief zijn, een volger toegang kan hebben tot de opgeslagen API-key. Daarmee kunnen mogelijk kosten worden gemaakt voor de eigenaar.

Ik kreeg een 403 bij het uitlezen van de actieve productieregels. Ik kan dus niet bevestigen dat er daadwerkelijk sleutels zijn blootgesteld.

**Mijn advies**

- Verplaats integratiegegevens naar een uitsluitend voor de eigenaar toegankelijk document.
- Verwijder de bestaande sleutels uit het algemene profiel via een gecontroleerde migratie.
- Controleer de actieve productieregels en roteer mogelijk blootgestelde sleutels.
- Maak het algemene gebruikersdocument standaard privé.
- Gebruik een afzonderlijk document voor informatie die vrienden mogen zien.

Voor Gemini heb je die scheiding al grotendeels goed gemaakt met `users/{uid}/private/ai`.

## 🔴 3.2 Risico op cross-site scripting

De applicatie bouwt veel HTML dynamisch op.

Ik heb in 54 bronbestanden gebruik van `innerHTML` aangetroffen. Dat is op zichzelf geen beveiligingsprobleem, maar op verschillende plaatsen worden gegevens van gebruikers rechtstreeks in HTML verwerkt.

Een concreet voorbeeld is de verwerking van namen van vrienden en volgers.

- [social-friend-requests.js, regel 368](/Users/buzink/DEV/Coffee-Dial/src/features/social/social-friend-requests.js#L368)
- [social.module.js, regel 276](/Users/buzink/DEV/Coffee-Dial/src/features/social/social.module.js#L276)
- [social.module.js, regel 300](/Users/buzink/DEV/Coffee-Dial/src/features/social/social.module.js#L300)

De naam uit een vriendschapsverzoek wordt opgeslagen en later rechtstreeks in HTML geplaatst.

Daar zit een risico op opgeslagen cross-site scripting (XSS). De impact is extra groot doordat de applicatie ook gebruikerssleutels en andere gegevens lokaal bewaart.

**Mijn advies**

- Gebruik standaard `textContent` voor gebruikersgegevens.
- Centraliseer het veilig aanmaken van dynamische HTML.
- Controleer ook koffiegegevens, geïmporteerde data, opmerkingen en URL's.
- Voeg een Content Security Policy toe.
- Maak automatische regressietests voor deze gegevensstromen.

Zie ook de [OWASP-richtlijnen voor XSS-preventie](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html).

## 🔴 3.3 De Firebase-beveiligingsregels staan buiten Git

De map `cloud/firebase-config/` wordt uitgesloten door `.gitignore`.

Daar staan onder andere je Firestore- en Storage-regels.

Dat vind ik voor een commerciële applicatie een belangrijke tekortkoming. Je kunt hierdoor vanuit Git niet betrouwbaar reconstrueren welke beveiligingsregels bij een bepaalde release horen.

Ook kan een nieuwe checkout de configuratie uit `firebase.json` niet volledig reproduceren.

Ik zou de volgende onderdelen onder versiebeheer brengen.

- Firestore Security Rules
- Storage Security Rules
- Firestore-indexen
- Tests van toegangsrechten
- Deployment van deze configuratie

Eventuele geheime waarden blijven uiteraard buiten Git.

## 🟠 3.4 Onvoldoende validatie en bescherming tegen misbruik

De huidige lokale regels controleren op veel plaatsen vooral of iemand eigenaar is van zijn gegevens.

Dat is een goede eerste stap. Voor een breed toegankelijke applicatie zou ik daarnaast grenzen stellen aan wat iemand kan opslaan en hoeveel resources een account mag gebruiken.

| Onderdeel | Huidige aandachtspunt |
|---|---|
| Storage | Geen zichtbare limiet op bestandsgrootte of bestandstype in de lokale regels |
| Brews en bags | Beperkte validatie van velden en waarden |
| Reacties op foto's | Een gebruiker met toegang kan volgens de lokale regels de volledige reactiemap wijzigen |
| Vriendschapsverzoeken | Beperkte bescherming tegen grote aantallen verzoeken |
| Cloud Functions | Geen uniforme limieten per gebruiker |
| Firebase App Check | Geen implementatie aangetroffen |

Ik zou Firebase App Check invoeren, server-side quota toevoegen en de regels aanscherpen.

De MCP-server heeft al een aantal goede voorbeelden van zulke beperkingen, waaronder limieten op schrijfacties en documentgrootte.

## 🟠 3.5 MCP-server en OAuth

De MCP-server is relatief netjes geïsoleerd. De koppeling aan de Firebase-UID, de validatie van document-ID's en de beperking tot de eigen gegevens zijn goede keuzes.

Wel zou ik vóór bredere beschikbaarstelling de tokenafhandeling verbeteren.

[oauth.js](/Users/buzink/DEV/Coffee-Dial/cloud/mcp-server/src/oauth.js#L19)

- Access tokens zijn een uur geldig.
- Refresh tokens zijn 30 dagen geldig.
- Er is geen individuele intrekking van uitgegeven tokens.
- De huidige implementatie houdt geen verbruikte autorisatiecodes bij.
- Eerder uitgegeven refresh tokens worden bij verversing niet ongeldig gemaakt.

Ik zou sessies per gebruiker en gekoppelde applicatie beheren en intrekbaar maken. Dat sluit beter aan op de [actuele OAuth-beveiligingsrichtlijnen](https://www.rfc-editor.org/rfc/rfc9700.html).

Tot die tijd zou ik de MCP-server beperkt beschikbaar houden.

---

# 4. Performance en schaalbaarheid

Hier zit waarschijnlijk de grootste toekomstige technische en financiële uitdaging.

## 🔴 4.1 Coffee Dial haalt uiteindelijk de volledige historie op

Je hebt al slim gewerkt aan een snelle eerste weergave.

De app heeft onder andere een lokale snapshot, een cloudsnapshot, IndexedDB-caching en een eerste beperkte query van 120 brews.

Daarna gebeurt echter het volgende.

```text
Gebruiker opent Coffee Dial
           │
           ▼
Lokale snapshot tonen
           │
           ▼
Eerste selectie gegevens ophalen
           │
           ▼
Live verbindingen opzetten
           │
           ├── Alle brews
           ├── Alle bags
           ├── Alle coffees
           └── Alle gear
```

Zie [session-auth-view.js, regel 201](/Users/buzink/DEV/Coffee-Dial/src/features/session-auth-view/session-auth-view.js#L201).

Bij een wijziging in de brouwhistorie wordt bovendien de volledige lijst opnieuw opgebouwd, eventueel gesorteerd en opnieuw verwerkt voor de interface.

Dat werkt prima bij een kleine historie. Naarmate iemand Coffee Dial langer gebruikt, wordt het steeds duurder voor de browser.

**Ironisch genoeg krijgen je trouwste klanten hierdoor uiteindelijk de zwaarste gebruikerservaring.**

Het aantal gebruikers en de hoeveelheid gegevens per gebruiker zijn twee afzonderlijke schaalproblemen. Firebase kan veel gebruikers bedienen terwijl een individuele telefoon moeite krijgt met een grote brouwhistorie.

### Wat ik zou veranderen

- Haal standaard alleen recente brews op.
- Gebruik cursor-based pagination voor oudere gegevens.
- Houd alleen relevante gegevens live.
- Verwerk wijzigingen incrementeel via `docChanges()`.
- Haal oudere brews gericht op bij zoeken en filteren.
- Bewaar samenvattingen voor veelgebruikte berekeningen.

Daarbij moet je eerst de voorraadberekeningen en andere functies loskoppelen van de aanname dat alle brews altijd in het geheugen staan.

## 🟠 4.2 De notificaties openen veel live verbindingen

Dit vond ik opvallend.

Bij het aanmelden wordt een notificatiemodule gestart die onder andere luistert naar de volgende gegevens.

| Gegevens | Maximum per query |
|---|---:|
| Eigen foto's | 200 |
| Gedeelde foto's | 200 |
| Inkomende vriendschapsverzoeken | 100 |
| Geaccepteerde uitgaande verzoeken | 100 |
| Afzonderlijke live listeners voor opmerkingen | 40 |

[session-auth-view.js, regel 794](/Users/buzink/DEV/Coffee-Dial/src/features/session-auth-view/session-auth-view.js#L794)

Wanneer de fotolijsten veranderen, kunnen de listeners voor opmerkingen opnieuw worden opgebouwd.

Een gebruiker die alleen snel een espresso wil registreren, krijgt daardoor ook achtergrondwerk voor sociale functionaliteit.

Firestore berekent onder meer kosten voor documenten die via listeners worden gelezen. Caching, gewijzigde documenten en opnieuw verbinden beïnvloeden de uiteindelijke rekening. [Firestore-prijsmodel](https://firebase.google.com/docs/firestore/pricing)

Ik zou hiervoor één samenvattend notificatiedocument per gebruiker introduceren.

```text
users/{uid}/private/notificationSummary
```

Dat document bevat bijvoorbeeld de laatste activiteit, aantallen ongelezen reacties en openstaande verzoeken.

De Cloud Functions kunnen deze gegevens bijwerken. De browser hoeft dan alleen dat document te volgen en haalt details op zodra iemand de betreffende pagina opent.

## 🟠 4.3 Statistics haalt alles opnieuw op

Bij het openen van Statistics worden vier volledige collecties opgehaald.

[stats.js, regel 148](/Users/buzink/DEV/Coffee-Dial/src/features/stats/stats.js#L148)

- Brews
- Gear
- Bags
- Coffees

Pas daarna wordt de gekozen periode toegepast.

Iemand die alleen de afgelopen maand wil bekijken, kan dus alsnog zijn volledige historie verwerken.

Ik zou werken met maandelijkse aggregaties, aangevuld met gerichte queries voor de details.

Dat heeft later ook voordelen voor betaalde functies zoals jaaroverzichten, trends en uitgebreide analyses.

## 🟠 4.4 De MCP-server heeft hetzelfde schaalprobleem

De MCP-server beperkt het aantal resultaten dat wordt teruggegeven. Op verschillende plaatsen worden eerst alle documenten ingelezen.

[store.js, regel 48](/Users/buzink/DEV/Coffee-Dial/cloud/mcp-server/src/store.js#L48) · [entities.js, regel 141](/Users/buzink/DEV/Coffee-Dial/cloud/mcp-server/src/entities.js#L141)

Daardoor kan een verzoek om een kleine selectie alsnog veel databasewerk veroorzaken.

Ik zou de selectie, sortering en paginering zoveel mogelijk in Firestore laten uitvoeren.

## 🟠 4.5 Zoeken naar vrienden stopt bij 300 profielen

Dit is een concreet functioneel schaalprobleem.

De app haalt maximaal 300 openbare profielen op en zoekt vervolgens lokaal in die selectie.

[social-friend-requests.js, regel 129](/Users/buzink/DEV/Coffee-Dial/src/features/social/social-friend-requests.js#L129)

Zodra er meer dan 300 openbare profielen bestaan, kunnen gebruikers buiten die selectie onvindbaar worden.

Hiervoor zou ik geïndexeerd zoeken op een genormaliseerde gebruikersnaam introduceren. Ik zou ook overwegen unieke gebruikersnamen te ondersteunen.

## 🟢 4.6 De omvang van de frontend valt mee

Ik heb de productieconfiguratie van esbuild in het geheugen uitgevoerd, zonder de bestaande build te overschrijven.

De totale gebundelde JavaScript komt gecomprimeerd op ongeveer 254 KB uit, verdeeld over 44 bestanden.

Dat vind ik behoorlijk netjes gezien de hoeveelheid functionaliteit. Externe Firebase-modules, afbeeldingen, fonts, vendorbestanden en dynamisch geladen HTML vallen buiten deze meting.

Je gebruikt al verschillende goede technieken.

- Code splitting
- Lazy loading
- Minificatie
- Lokale caching
- Afzonderlijk laden van weegschaalgrafieken
- Snelle weergave via snapshots

Ik zou voorlopig meer tijd besteden aan databaseverkeer en onnodige herberekeningen dan aan het verkleinen van de JavaScriptbundel.

---

# 5. Data-integriteit en betrouwbaarheid

## 🔴 5.1 Een brew opslaan bestaat uit meerdere afzonderlijke schrijfacties

Dit is voor mij een van de belangrijkste architectuurproblemen.

Bij het opslaan van een brew kunnen achtereenvolgens verschillende dingen gebeuren.

```text
Coffee aanmaken
       ↓
Bag aanmaken of bijwerken
       ↓
Brew opslaan
       ↓
Openingsdatum aanpassen
       ↓
Voorraad berekenen en opslaan
       ↓
Eventueel archiveren
       ↓
Pinned brews bijwerken
```

[brews-actions.js, regel 599](/Users/buzink/DEV/Coffee-Dial/src/features/brews/brews-actions.js#L599)

Een deel van deze acties wordt afzonderlijk naar Firestore geschreven.

Als de verbinding halverwege wegvalt, kan een brew bijvoorbeeld wel zijn opgeslagen terwijl de voorraad nog niet klopt. Een gebruiker kan vervolgens opnieuw proberen op te slaan.

Daarnaast wordt in de voorraadcontroller een fout bij het opslaan voornamelijk naar de console geschreven.

[beans-stock.controller.js, regel 41](/Users/buzink/DEV/Coffee-Dial/src/features/beans/beans-stock.controller.js#L41)

**Wat ik zou invoeren**

- Eén centrale operatie voor het opslaan van een brew.
- Vooraf gegenereerde unieke operatie-ID's om dubbel opslaan te voorkomen.
- Firestore-batches voor samenhangende schrijfacties.
- Transacties waar de actuele databasewaarde bepalend is.
- Expliciete foutmeldingen en herstelmogelijkheden.
- Periodieke controle op inconsistente voorraad.

Firestore ondersteunt hiervoor [transacties en gebundelde schrijfacties](https://firebase.google.com/docs/firestore/manage-data/transactions).

Je gebruikt batches overigens al op verschillende plaatsen. Die aanpak zou ik verder doortrekken.

## 🔴 5.2 Voorraad wordt berekend vanuit lokale gegevens

De resterende voorraad wordt berekend op basis van de brews die de browser op dat moment beschikbaar heeft.

[beans-stock.service.js](/Users/buzink/DEV/Coffee-Dial/src/features/beans/beans-stock.service.js#L1)

Dit wordt kwetsbaar wanneer:

- iemand Coffee Dial op meerdere apparaten gebruikt;
- een ander apparaat nog niet volledig gesynchroniseerd is;
- iemand een brew registreert tijdens het laden;
- gegevens via MCP worden aangepast;
- je straks paginering invoert.

Ik zou de voorraadberekening één centrale verantwoordelijkheid geven, met een betrouwbare manier om de voorraad opnieuw op te bouwen vanuit de onderliggende registraties.

Dat is ook een voorwaarde om de volledige brouwhistorie uit het werkgeheugen te kunnen halen.

## 🔴 5.3 Back-ups en herstel zijn momenteel onvoldoende

Dit heb ik daadwerkelijk in het actieve Firestore-project `coffee-dial-buzink` gecontroleerd.

| Productie-instelling | Huidige situatie |
|---|---|
| Point-in-time recovery | ❌ Uitgeschakeld |
| Bescherming tegen databaseverwijdering | ❌ Uitgeschakeld |
| Beschikbare versiehistorie | 1 uur |
| Ingebouwde geplande Firestore-back-ups | 0 |
| Firestore-regio | eur3 |

Ik heb niet vastgesteld of er buiten Firestore nog afzonderlijke back-ups bestaan.

Stel dat een migratiescript per ongeluk voorraadgegevens overschrijft en je ontdekt dat de volgende ochtend. Dan is de huidige versiehistorie onvoldoende om daarop te kunnen vertrouwen.

**Dit zou ik zelfs voor je huidige persoonlijke gebruik al verbeteren.**

Mijn aanbeveling:

| Maatregel | Gewenste situatie |
|---|---|
| Point-in-time recovery | Ingeschakeld |
| Database delete protection | Ingeschakeld |
| Dagelijkse back-ups | 30 dagen bewaren |
| Wekelijkse back-ups | 12 weken bewaren |
| Hersteltest | Regelmatig uitvoeren |
| Foto's en Storage | Afzonderlijk herstelbeleid |
| Individueel gebruikersherstel | Ondersteunen |

Zie [Firestore point-in-time recovery](https://firebase.google.com/docs/firestore/pitr).

Een synchronisatie tussen apparaten vormt op zichzelf geen bescherming tegen per ongeluk verwijderde of overschreven gegevens.

---

# 6. Architectuur

## Wat je al goed doet

Ik zou de bestaande technologie grotendeels behouden.

| Technologie | Mijn advies |
|---|---|
| Vanilla JavaScript | Behouden |
| Firebase Authentication | Behouden |
| Firestore | Behouden |
| Cloud Storage | Behouden |
| Cloud Functions | Behouden en gerichter inzetten |
| Cloud Run voor MCP | Behouden |
| esbuild | Behouden |
| GitHub Actions | Behouden en uitbreiden |
| GitHub Pages | Voorlopig bruikbaar, hosting later heroverwegen |
| PWA | Behouden |

Ik zie op dit moment geen overtuigende reden voor een volledige overstap naar React, Next.js, PostgreSQL of een eigen backend.

Een grote herschrijving zou veel tijd kosten en introduceert nieuwe regressierisico's.

## 🟠 Sommige modules zijn te groot geworden

| Bestand | Regels code |
|---|---:|
| `gallery.js` | 2.931 |
| `app-composition.js` | 2.834 |
| `scales.js` | 1.988 |
| `brews-actions.js` | 1.077 |
| `brews-table.js` | 1.055 |
| `session-auth-view.js` | 1.051 |
| `gas-card.js` | 1.022 |
| `recipes.js` | 912 |

Vooral [app-composition.js](/Users/buzink/DEV/Coffee-Dial/src/app/composition/app-composition.js) is een centraal punt geworden waarin heel veel functionaliteit aan elkaar wordt geknoopt.

De bestaande opsplitsing in features, repositories, controllers, stores en services is verstandig. De grenzen ertussen zou ik verder aanscherpen.

### Mijn gewenste architectuur

```text
┌──────────────────────────────────────────┐
│               Interface                  │
│   Brews · Bags · Gear · Stats · Social   │
└────────────────────┬─────────────────────┘
                     │
┌────────────────────▼─────────────────────┐
│           Applicatielogica               │
│ Save brew · Update stock · Share photo   │
└────────────────────┬─────────────────────┘
                     │
┌────────────────────▼─────────────────────┐
│             Domeinlogica                 │
│ Berekeningen · Validatie · Bedrijfsregels│
└────────────────────┬─────────────────────┘
                     │
┌────────────────────▼─────────────────────┐
│           Datalaag en caching            │
│  Repositories · Queries · Offline sync   │
└────────────────────┬─────────────────────┘
                     │
┌────────────────────▼─────────────────────┐
│           Firebase / Backend             │
│  Auth · Firestore · Storage · Functions  │
│  Abonnementen · Quota · Autorisatie      │
└──────────────────────────────────────────┘
```

De belangrijkste verandering is dat iedere bedrijfsregel één duidelijke eigenaar krijgt.

Een brew die via de website wordt aangemaakt en een brew die via MCP wordt aangemaakt, moeten dezelfde regels volgen voor voorraad, validatie en gerelateerde gegevens.

## TypeScript

Ik zou geleidelijk TypeScript introduceren.

Begin bij de onderdelen waar een verkeerde waarde of ontbrekend veld daadwerkelijk schade kan veroorzaken.

1. Datamodellen voor Brew, Bag, Coffee, Gear en Recipe.
2. Voorraadberekeningen.
3. Repositories en Firestore-conversies.
4. MCP en Cloud Functions.
5. Betalingen en abonnementsrechten.
6. Geleidelijk de overige frontend.

Je kunt dit ook beginnen met JSDoc en `checkJs`, zodat je de bestaande code stapsgewijs kunt verbeteren.

---

# 7. Testen en deployments

## Wat ik daadwerkelijk heb uitgevoerd

| Controle | Resultaat |
|---|---|
| Feature boundaries | ✅ Geslaagd |
| Command ownership | ✅ Geslaagd |
| Command dispatch coverage | ✅ Geslaagd |
| FetchShopImage-unit tests | ✅ 5 van 5 geslaagd |
| JavaScript-productiebundeling in geheugen | ✅ Geslaagd |
| Firestore-productieconfiguratie herstel | ✅ Uitgelezen |
| Actieve Firebase Security Rules | ⚠️ 403 |
| Volledige Playwright-suite | Niet uitgevoerd |
| Volledige MCP-emulatortests | Niet uitgevoerd |
| Belastbaarheidstest | Niet uitgevoerd |

De bestaande architectuurcontroles zijn een sterk punt.

Je hebt daarnaast vier Playwright-testbestanden voor de frontend en afzonderlijke MCP-tests. De browsertests gebruiken voornamelijk een gesimuleerde beginsituatie via `e2eSeed`.

Dat geeft nog onvoldoende zekerheid over de werking van de volledige productieketen.

### Tests die ik absoluut zou toevoegen

| Test | Waarom |
|---|---|
| Gebruiker A kan privégegevens van B niet lezen | Privacy |
| Een volger kan geen API-keys lezen | Security |
| Twee apparaten registreren gelijktijdig een brew | Data-integriteit |
| Verbinding valt weg tijdens opslaan | Betrouwbaarheid |
| Dezelfde registratie wordt opnieuw geprobeerd | Dubbele gegevens |
| Een brew verandert van bag | Voorraad |
| MCP en webapp wijzigen dezelfde bag | Synchronisatie |
| Een gebruiker importeert een grote historie | Performance |
| Een volger wordt verwijderd | Intrekken van rechten |
| Een account wordt volledig verwijderd | Privacy |
| Een abonnement verloopt | Commerciële werking |
| Een back-up wordt teruggezet | Herstelbaarheid |

## Deployment

Momenteel zijn de browsercontroles en de deployment naar GitHub Pages afzonderlijke workflows.

[deploy.yml](/Users/buzink/DEV/Coffee-Dial/.github/workflows/deploy.yml) · [browser-smoke.yml](/Users/buzink/DEV/Coffee-Dial/.github/workflows/browser-smoke.yml)

Ik zie in de deploymentworkflow geen afhankelijkheid van een geslaagde browsersuite.

Ik zou dit proces invoeren.

```text
Wijziging
    ↓
Typecheck en lint
    ↓
Unit tests
    ↓
Firebase Security Rules-tests
    ↓
Integratietests
    ↓
Browsertests
    ↓
Staging
    ↓
Productie
    ↓
Automatische controle na release
```

Daarnaast zou ik een afzonderlijk Firebase-project voor staging gebruiken, met eigen testaccounts en testdata.

---

# 8. Monitoring en kostenbeheer

Wanneer je betalende klanten krijgt, wil je weten dat iets misgaat voordat zij je mailen.

Momenteel zie ik veel consolelogging en enkele performance-metingen, maar geen complete voorziening voor productieobservatie.

Ik zou minimaal het volgende inrichten.

| Onderdeel | Mogelijke oplossing |
|---|---|
| JavaScript-fouten | Sentry |
| Performance per pagina | Firebase Performance of eigen metingen |
| Backendfouten | Google Cloud Logging en Monitoring |
| Beschikbaarheid | Externe uptime-monitor |
| Kosten | Cloud Billing-budgetten en waarschuwingen |
| Databasegebruik | Firestore reads, writes en opslag per actieve gebruiker |
| Releaseproblemen | Fouten gekoppeld aan commit en versie |
| Support | Interne beheertooling met beperkte toegang |

### Meet vooral deze processen

- Tijd tot het bruikbare startscherm.
- Tijd om een brew op te slaan.
- Percentage mislukte schrijfacties.
- Tijd om Statistics te openen.
- Aantal Firestore-reads per sessie.
- Foto-opslag en netwerkverkeer per gebruiker.
- Kosten per actieve gebruiker.
- Aantal synchronisatiefouten.

Zonder deze gegevens zou ik geen harde uitspraak doen over hoeveel gebruikers de applicatie aankan of wat een abonnement minimaal moet kosten.

---

# 9. Wat er nodig is om abonnementen aan te bieden

Dit zou ik als een afzonderlijke uitbreiding van je architectuur behandelen.

## Abonnementsbeheer

Ik zou kiezen voor Stripe Billing of een vergelijkbare betaaldienst, met server-side verwerking van de abonnementsstatus.

```text
Gebruiker
    │
    ▼
Stripe Checkout
    │
    ▼
Stripe webhook
    │
    ▼
Cloud Function
    │
    ▼
Abonnementsrechten in Firestore
    │
    ├── Website
    ├── Cloud Functions
    └── MCP-server
```

Het belangrijkste principe is dat uitsluitend de backend abonnementsrechten kan toekennen of wijzigen.

De browser mag de abonnementsstatus tonen. Betaalde serverfuncties moeten die rechten zelfstandig controleren.

### Subscription access model

| Phase | Access |
|---|---|
| One free calendar month from the first successful sign-in | Use the basic features, including logging and editing brews, managing bags and inventory, and using basic statistics. |
| Active subscription via Stripe (€4.99 per month) | Continue using the basic features after the trial. |
| After the trial or subscription ends | Keep read-only access to existing personal data. New brews, edits, inventory management and continued use of the basic features require an active subscription. |
| All phases | Export personal data, including after the trial ends or after cancellation. |

The trial starts at the first successful sign-in and ends one calendar month later at the same local time in Europe/Amsterdam. If the corresponding day does not exist, use the last day of the target month. The trial does not automatically convert to a paid subscription. The user must explicitly subscribe through Stripe to continue using basic features at €4.99 per month. Deleting brews does not extend the trial.

**Cancellation.** When a customer cancels through the Stripe customer portal, cancellation takes effect at the end of the paid period. Paid access remains available until then.

**Failed renewal.** Keep paid access for seven days after the first failed renewal payment. Notify the customer and allow Stripe to retry where possible. If payment has not been confirmed by the end of the grace period, switch existing data to read-only and keep export available. Initial paid access starts only after the first payment is confirmed.

**MCP.** MCP is outside the initial €4.99 subscription. Its current access model remains in place while usage and hosting costs are evaluated.

Entitlement enforcement stays disabled for now. Keep `MCP_REQUIRE_ENTITLEMENT` unset and defer the Firestore entitlement rule. This decision describes future product behavior.

### Stripe staging test plan

1. **Isolate the environment.** Use a dedicated [Stripe sandbox](https://docs.stripe.com/sandboxes), a EUR 4.99 monthly test Price, test cards and synthetic customers. Start with a local backend and Firestore emulator and use [Stripe CLI webhook forwarding](https://docs.stripe.com/webhooks) for real sandbox events. Run against hosted staging only after approval for any required cloud resources or billing. Keep sandbox API keys and webhook signing secrets server-side. Reject live Stripe events and production Firebase configuration. Leave enforcement off.
2. **Test Checkout.** The server creates a subscription-mode session with the configured test Price and binds it to the verified Firebase UID. Test successful payment, a declined card, abandoned Checkout and incorrect account mapping. The Checkout return page can show status. Only a verified server-side payment event and matching subscription state grant paid access.
3. **Test webhooks.** Verify Stripe's signature against the raw request body. Test invoice payment success and failure, subscription updates and deletion. Reject invalid signatures, live events and mismatched customer, Price or UID. Process repeat deliveries idempotently and reconcile out-of-order events against current Stripe state so an old event cannot restore expired access. Verify that even two concurrent deliveries produce one entitlement update.
4. **Test entitlement decisions in shadow mode.** Compute and inspect the decision without blocking the preview. Exercise first sign-in through the free calendar month using an injectable application clock, including month-end and the exact expiry boundary. Use [Stripe test clocks](https://docs.stripe.com/billing/testing) with sandbox billing fixtures for renewal and period-end cancellation. Test failed initial payment, seven days of grace from the first failed renewal, retry without restarting the grace window, recovery after payment and read-only access plus export after expiry. MCP access stays outside the billing decision.
5. **Review and clean up.** Compare Stripe events, staging entitlement records and the projected access decision for each case. Record results with synthetic identifiers. Remove test-only records and stop temporary forwarding. Keep the existing entitlement rule deferred and enforcement off until a separate release decision.

## AI-gebruik

Momenteel brengen gebruikers hun eigen Gemini API-key mee.

Dat is praktisch voor persoonlijk gebruik, maar vormt een behoorlijke drempel voor consumenten die een abonnement afsluiten.

Voor een betaald product zou ik AI via een eigen backend aanbieden, met:

- een server-side beheerde API-key;
- een gebruikslimiet per abonnement;
- inzicht in het verbruik;
- begrenzing van invoer en uitvoer;
- bescherming tegen misbruik;
- duidelijke informatie over welke gegevens worden doorgestuurd.

Je wilt voorkomen dat één enthousiaste gebruiker meer AI-kosten veroorzaakt dan zijn abonnement oplevert.

## Privacy en accountbeheer

Je hebt al een [privacyverklaring](/Users/buzink/DEV/Coffee-Dial/privacy.html). Dat is een goed begin.

Ik zou die vóór commerciële uitrol opnieuw laten beoordelen. De remove.bg-integratie verstuurt bijvoorbeeld afbeeldingen naar een externe dienst die ik niet terugvind in de huidige lijst met dienstverleners.

Verder zou ik zorgen voor:

- volledige accountverwijdering;
- export van alle eigen gegevens;
- inzicht in actieve apparaten en gekoppelde applicaties;
- intrekken van toegang;
- bewaartermijnen;
- een proces voor beveiligingsincidenten;
- duidelijke abonnementsvoorwaarden.

---

# 10. Hoeveel gebruikers kan Coffee Dial aan?

Op basis van alleen de code kan ik geen betrouwbare capaciteit vaststellen. Daarvoor ontbreken actuele belastingmetingen, gebruikspatronen en kostenstatistieken.

Mijn inschatting voor de uitrol zou zijn:

| Doelgroep | Mijn advies |
|---|---|
| Eigen gebruik | Prima bruikbaar, herstel en security verbeteren |
| 10–50 bekende testers | Na oplossen urgente beveiligingsproblemen |
| 50–250 bètagebruikers | Na toevoegen monitoring, back-ups en kritieke tests |
| 250–1.000 actieve gebruikers | Eerst queries en notificaties optimaliseren en belasting meten |
| 1.000–10.000 actieve gebruikers | Na aantoonbare schaaltests en kostenbeheersing |
| 10.000+ actieve gebruikers | Opnieuw beoordelen op basis van werkelijk gebruik |

Dit zijn voorgestelde uitrolfasen, geen gemeten capaciteitsgrenzen.

Ik zou een testomgeving vullen met verschillende gebruikersprofielen.

| Testprofiel | Brews | Bags | Foto's |
|---|---:|---:|---:|
| Beginner | 25 | 5 | 5 |
| Regelmatige gebruiker | 500 | 50 | 100 |
| Enthousiasteling | 2.500 | 200 | 500 |
| Langdurige gebruiker | 10.000 | 750 | 2.000 |
| Stresstest | 25.000 | 2.000 | 5.000 |

Daarmee kun je gericht meten hoe de app zich gedraagt op een gewone telefoon, met een matige verbinding, een lege cache en een bestaande cache.

---

# 11. Mijn voorgestelde roadmap

Ik zou de werkzaamheden in onderstaande volgorde uitvoeren. De tijdsinschattingen zijn grove planningsramingen, inclusief testen.

| Fase | Werkzaamheden | Indicatie |
|---|---|---:|
| **1. Beveiliging en herstel** | API-keys isoleren, XSS aanpakken, beveiligingsregels, back-ups | 3–6 dagen |
| **2. Betrouwbare gegevens** | Voorraad, transacties, dubbele registraties, synchronisatie | 5–10 dagen |
| **3. Performance** | Paginering, notificaties, statistieken, MCP-queries | 5–10 dagen |
| **4. Productiekwaliteit** | Staging, monitoring, integratietests, deploymentcontroles | 4–8 dagen |
| **5. Commerciële functies** | Abonnementen, rechten, quota, accountbeheer | 7–15 dagen |
| **6. Onderhoudbaarheid** | TypeScript, kleinere modules, gedeelde domeinlogica | Doorlopend |

Een eerste betaalde bèta lijkt me haalbaar zonder de hele applicatie te herbouwen.

<a id="audit-handoff"></a>

## Mijn persoonlijke top 10

### Handoff · 20 December 2026, 11:32 CET

**Production is still running the existing app.** Production changes include owner-only root user reads and the syncMomentCommentBadge function plus five approved photo metadata corrections. The audit branch was pushed through 570e8e7. No merge, frontend release, MCP release, subscription gate, or index deployment occurred.

**Resume in the existing worktree** at `/Users/buzink/DEV/Coffee-Dial/.worktrees/audit-night` on `codex/audit-night`. Run `git status -sb` and `git log --oneline 728c8ee..HEAD` there. The primary checkout has a pre-existing move of PROJECT_SPEC.md and an untracked copy of this audit. Preserve both. Compare the copies before integrating the tracked audit so that the untracked file does not obstruct a merge. The original source links refer to the primary checkout. Use relative paths inside the worktree to inspect changes.

**Resume at #10 while #1 awaits the scheduled check.** Robert confirmed a successful live Leonardo photo test in the isolated local page after `c1ef734`. The app changes are committed locally. No further paid test is needed to diagnose that error.

### Open decisions for the next session

Work through one item at a time. Present a recommendation and choice buttons in Dutch, with matching lettered text options. Record the outcome in this document. Keep the branch local until Robert explicitly requests a push.

- [ ] **1. Firestore recovery.** Check the result of the one-time read-only check scheduled for 21 December 2026 at 09:00 CET. If READY, ask before a second paid restore exercise and cleanup of its temporary database. Otherwise investigate the schedules and logs.
- [x] **2. Personal keys.** Closed on 20 December 2026. Robert confirmed that remove.bg is no longer available to him and the old keys no longer work. No inventory, deletion or provider action requested.
- [x] **3. HTML safety (local).** Option A completed. Test report-only CSP in staging under #9 before considering enforcement.
- [x] **4. Firebase rules.** Compared on 20 December 2026. Storage differs only in whitespace. Firestore adds only the local owner get on entitlements/current with client writes denied. All seven emulator tests passed. Keep owner-only reads. Option A selected. Defer the entitlement rule until #10. No rules deployed.
- [x] **5. Brew integrity (local).** Option A selected. Keep submitted full-form brews per account in IndexedDB. Recheck on sign-in and reconnect. Require manual Save for pending drafts. Test interrupted saves and simultaneous web and MCP edits in staging under #9.
- [x] **6. History.** Option A selected. Keep the 120 most recent brews and all pins live. Accept delayed external updates to older unpinned rows until refresh or reconnect. Measure reads before considering server-side summaries.
- [x] **7. Notifications (backend).** The approved trigger is active. Five metadata corrections were approved, applied and verified. Test two accounts before releasing the client.
- [ ] **8. Monitoring.** Billing currency confirmed as EUR. The approved Cloud Billing Budgets API is enabled and verified. Option A selected. Activated the approved EUR 5 monthly project budget and verified all four thresholds, project scope and email channel. The active Google account was approved as recipient. Created the Coffee Dial alerts email channel. The approved backend policy is active. Option A selected. Keep browser telemetry off. Delivery check unresolved. The approved one-off test matched one log entry but produced no observed incident or email. The test policy was removed. Obtain new approval before another test.
- [x] **9. Staging.** Temporary Hosting preview, two test accounts, staged Firestore access, brew creation, offline recovery and sharing rules verified. Deferred with owner approval: hosted photo upload and end-to-end comment notification delivery. Keep both tests open before releasing the corresponding functionality.
- [ ] **10. Subscriptions.** Confirmed one free calendar month from the first successful sign-in, followed by an opt-in Stripe subscription at €4.99 per month for basic features. No automatic conversion. Cancellation takes effect at the end of the paid period. Failed renewals receive a seven-day grace period. MCP is outside the initial plan. Existing data remains read-only after access ends and export is always available. Stripe sandbox testing is planned above. Keep enforcement disabled.

### Evidence and remaining work

| # | Priority | Verified result | Remaining work |
|---:|---|---|---|
| 1 | Firestore backup and restore | **Live.** Database deletion protection, seven-day PITR, daily backups retained 30 days, Sunday backups retained 12 weeks. A PITR clone matched collection counts and 52 sample documents. The clone was removed. | At 10:48 CET on 20 December the eur3 backup list was empty. Check again after the first daily cycle. A scheduled-backup restore still needs a separate test. |
| 2 | Protect API keys | **Live containment.** The owner-only profile rule is active. Two of eight profiles had a nonempty remove.bg key and each had two follower records. Access was possible. Actual access is unknown. **Local** Leonardo.Ai uses the synchronous API without a callback. Each user supplies a fresh key in Preferences → Integrations, stored under `users/{uid}/private/leonardo`. | Do not migrate old keys to Leonardo. Legacy keys were left untouched per the decision above. Browser-side access is temporary. Move calls behind a trusted backend before scaling. Offline replay confirmed an HTTP 200 error array reporting BAD_REQUEST (400) because the public flag was missing. The client now sends `public: false`. Four mocked browser tests passed. Robert confirmed live output on the local test page. Verify per-user settings and the complete photo flow in staging before release. |
| 3 | Unsafe HTML | **Local** in `502d08f`. Escaped text, attributes and action arguments across 29 consumers, with HTTP(S) checks for external navigation. Browser tests cover names, quoted IDs, import previews, brew rows and URL handling. | Follow-up review covered HTML insertion patterns across 54 files and both outerHTML renderers. The separate column chooser now assigns labels and IDs through DOM properties. Its definitions are static today. A synthetic regression failed before the fix and passed afterward. Added recipe and decaf label coverage. All 15 browser tests and 11 unit tests passed. Exercise actual login, photos and integrations with report-only CSP in staging. No exhaustive XSS assurance. |
| 4 | Firebase security rules | **Versioned** in `6782c61`. Compared deployed Firestore and Storage rules with the local originals. Tracked both rules and two composite indexes. Emulator tests cover owner, follower, stranger, logged-out, revocation, brew writes and files. | Only the owner-read change shipped. The later entitlement read rule remains local. Review the diff again at #10 before any future deploy. Keep other cloud configuration ignored. |
| 5 | Brew and inventory integrity | **Local** in `d62a55f` and `0664c1c`. Transactions cover brew, graph, affected bags and new type. Tested duplicate draft submission, concurrent clients, edits, bag moves, missing bag, deletion and MCP writes. | Full-form Save persists the submission, reserved IDs and graph before the transaction. New grinder gear joins that transaction. A server read checks for an existing brew or matching edit timestamp. Conflicting edits are blocked. The local draft is removed after confirmation or explicit discard. All 17 browser tests, 11 unit tests and 7 emulator tests passed. The internal browser confirmed manual recovery with a seeded V60. Validate real-device interruption and simultaneous web and MCP edits in staging. Local drafts depend on browser storage and exclude pending photos, pin actions, quick edits and one-click repeats. Imports and legacy clients can still bypass the new transaction. |
| 6 | Target live history queries | **Local** in `fa3be1b`. Subscribe to 120 recent rows and all pins. Older rows load in cursor pages for current totals, filtering and auto-pinning. All 944 source brews had a sort date. A 245-row emulator case covers tied dates and an older pin. | Full archive reads still occur once per view and on refresh. External changes outside the live windows require refresh or reconnect. Review measured reads under #8 before considering server summaries. |
| 7 | Notification listeners | **Local** in `da21e32`. Five listeners replace up to 45. **Live** on 20 December 2026. Only syncMomentCommentBadge was deployed. Verified ACTIVE and the Eventarc destination and written event filter for photos/{photoId}/comments/{commentId}. Post-deploy dry run found 40 matching photos, four missing both timestamp and author, and one stale timestamp. A guarded transaction rechecked all counts and corrected only those five photos. An independent dry run confirmed zero mismatches across 45 photos. | No live comment was created for testing. Test comment creation, deletion and badge clearing between two accounts. |
| 8 | Monitoring and cost control | **Prepared** in `2033507`. Read-only health script tested against production. The 24 hours ending 14:08 UTC on 20 December 2026 showed 4,338 reads, 29 writes and two deletes. Billing currency is EUR. The initial check found no alert policies, notification channels or uptime checks. | One existing EUR 10 monthly budget covers all four billing-enabled projects, including Coffee Dial. Current-spend thresholds are 50%, 90%, 100% and 150%. Default recipients are enabled. The shared budget has no dedicated channel. The active Coffee Dial budget alerts at EUR 2.50, EUR 4 and EUR 5 actual spend and EUR 5 forecast spend. Cloud Monitoring returned exactly one matching enabled email channel after creation. Verification status was unspecified. The shared budget was unchanged after creation. Default recipients are disabled on the project budget. The [backend policy](../cloud/monitoring/backend-errors.template.json) is active. Verified exactly one policy (8804353338119597782), matching Cloud Run revision and Cloud Functions logs at ERROR or higher, with the approved channel, hourly notification limit and 24-hour auto-close. On 20 December the seven-day filter matched zero ERROR or higher entries. A separate sample returned 50 Cloud Run log entries. At 14:43 UTC on 20 December, one synthetic INFO entry matched the isolated Coffee Dial TEST policy filter. After five minutes neither a Monitoring incident nor a matching email in the approved Gmail account was found. Removed only the test policy and verified the original policy remained enabled. Delivery is unconfirmed. The shared email channel test did not simulate a backend failure or billing event. Browser telemetry remains off. |
| 9 | Staging and deployment tests | **Local** in `0e79400`. Pages requires guardrails, unit, Firebase, MCP and browser tests and publishes the same tested artifact. Revision check after deployment. Separate staging build tested with placeholder configuration. | The separate Firebase project coffee-dial-buzink-staging (528723526745) is ACTIVE with exactly one active web app. Staging billing was subsequently linked to the existing Coffee Dial billing account with owner approval and verified. Verified the project, app, sender, auth domain, API key presence and configured bucket name. The first staging preview build uses the registered app configuration with pushEnabled set to false. Verified the empty push key and scanned 253 generated files for production configuration. All 15 unit tests passed. Created the default Firestore database in eur3 with free tier enabled. Initially published deny-all rules, then replaced them with the approved two-account staging rules. Published the audit-preview Hosting channel through 27 December 2026 at 20:19 CET. The preview HTML, bootstrap and Firebase configs matched the local build. The browser displayed the sign-in screen and Firebase confirmed the preview domain was authorized. Hosted sign-in and the brew form were tested. A synthetic V60 appeared in the owner list. The active Firestore rules allowed the owner and denied the second approved account for the exact unshared document. Removed the test brew, bag and coffee type. The active staging rules passed 24 synthetic cases for moment reads, reactions, comments and author spoofing across owner, recipient and unlisted account roles, with and without sharing. The Firebase Rules API test suite did not persist fixture data. Hosted photo uploads and comment notification delivery remain untested. Two hosted interruption attempts did not isolate the active application network and were cleaned up. The local offline/reload and lost acknowledgement Playwright checks passed again. A subsequent hosted Chrome DevTools Offline test passed. Save produced a local draft and no brew row. Reconnecting retained the draft until manual Save, which produced exactly one persisted brew and cleared the draft. Re-enabled networking and removed the synthetic brew, bag and coffee type. No production data was copied. Firebase Authentication and the Google provider are enabled in staging. Verified the provider and OAuth client in the Firebase API. End-to-end login with the two test accounts remains pending. Fixed the project ID prefix collision in both entry points. Verified a temporary build with the registered staging web configuration and a synthetic push key. Checked 253 output files for production identifiers and keys. All 14 unit tests passed. The earlier build with a synthetic key was used only for local validation. Verified localhost is already authorized and opened a loopback-only login fixture configured for staging. Both approved Google accounts signed in. Verified distinct Firebase UIDs and published staging-only rules for these verified Google users. The active rules passed four Firebase Rules API test cases: both owners allowed, another account and an anonymous caller denied. The selected [preview URL](https://firebase.google.com/docs/hosting/test-preview-deploy) is public to anyone with the link. Restrict data access to the approved staging identities and verify denial for a third account before publication. Use synthetic data only. Billing is enabled for staging. Provisioned the Firebase default bucket in EU and published staged Storage rules limited to the two verified Google users and their own photo paths. The active rules passed 64 Firebase Rules API cases for reads, creates, updates and deletes. The bucket policy has no public IAM principals. Both photo URL callables are ACTIVE in staging with an explicit EU staging bucket and a dedicated runtime identity. Both rejected anonymous callable requests with HTTP 401. Verified a synthetic coffee photo upload and one successful Leonardo background removal from the hosted preview. The processed 640-by-640 PNG loaded from the staging bucket and contained transparent pixels. The first attempt failed during the Storage source fetch, so added GET and HEAD CORS only for the staging preview origin. The owner approved one new processing attempt. Both comment functions are ACTIVE with eur3 Firestore triggers and a dedicated staging identity. Only that identity has service-level Run invoker access. The staging preview uses a separate FCM key. The temporary notification build targets the staging preview and uses FCM for the planned Chrome test. Declarative web push was excluded from this test configuration. Shared rendering and end-to-end notification delivery remain pending. The synthetic coffee and processed image remain available for those checks. The dry run resolved the processed image and exactly one approved recipient without writing a moment. Both hosted Moments queries require the two tracked composite indexes, which are absent from staging. The owner browser has default notification permission and zero enabled device records in staging. Both approved staging composite indexes were created and both queries work. The registered owner device and the approved recipient account were verified. The recipient loaded the shared PNG in Chrome. The agreed test comment appeared exactly once among two fixture comments authored by the recipient. The badge fields were not updated and the badge function returned HTTP 500 because photoId was absent in the event parameters. No invocation of the comment push function was observed. Removed the fixture moment, both comments, the synthetic coffee and its PNG and verified deletion. The staging retest resolved the trigger payload issue by using Firebase CLI to deploy the Firestore handlers and resolving the IDs from the document path when params are absent. The second account posted exactly one test comment. Firestore recorded the correct author and timestamp, and the owner saw the unread badge in Chrome. Firebase Cloud Messaging accepted the send for one registered staging device with zero failures. The owner confirmed visible delivery in a macOS Notification Center screenshot showing Chrome, the staging preview origin, the commenter, and the exact test message. The retest comment, moment and PNG were deleted and their absence verified. The release is ready for owner approval. Firebase CLI also configured a one-day Artifact Registry image cleanup policy in staging. The earlier demo-staging fixture did not cover this prefix collision. Include both Firebase entry points, photo URL calls and the shop image function in isolation checks. Workflows parsed locally, not executed on GitHub. No branch protection changes. |
| 10 | Server-side subscription rights | **Local, disabled** in `03804cc`. Trusted grants use a revision and expiry. Clients cannot issue grants. Optional MCP enforcement checks the verified UID per request. Tests cover missing, expired, granted, revoked and out-of-order states. | Price, Stripe, trial timing, opt-in conversion and post-expiry access are decided. Cancellation at period end, the seven-day renewal grace period and MCP exclusion from the initial plan are decided. No checkout, webhook, charges or gates on browser features and other functions. Keep `MCP_REQUIRE_ENTITLEMENT` unset until tested accounts have grants. See [MCP configuration](../cloud/mcp-server/README.md). |

### Verification and release checklist

1. Run `node scripts/cloud-health.mjs` and `gcloud firestore backups list --project=coffee-dial-buzink --location=eur3`. The health script also flags missing alert policies. Inspect individual fields. Retention grows from enablement. Backups and PITR are independent. If the daily cycle passes without a backup, inspect the schedule and Cloud Audit Logs. Do not remove the existing schedules.
2. Keep the active Firestore ruleset `d3c93ee0-583d-49fd-81d8-8111d7bb1880` on `coffee-dial-buzink`. The previous version `391d2c57-fb1b-4c81-aded-8821e717a481` allowed follower reads of credentials. Rolling back that rule would reopen exposure. For a future deployment, compare against the active release and keep its ruleset ID for rollback. Owner brew permissions are unchanged.
3. Test the branch on a separate project with report-only CSP. Supply public web configuration in `COFFEE_DIAL_STAGING_WEB_CONFIG` with `projectId` ending in `-staging`, `apiKey`, `appId`, `authDomain`, `storageBucket`, `messagingSenderId` and either `vapidKey` or `pushEnabled: false`. Run `npm run build:staging` and use only `dist-staging/` for that environment. Test login, brew creation with new and existing bags, replay after disconnect, deletion, private settings and shared comments with test accounts. The regular local browser suite uses synthetic data and mocked brew storage.
4. The comment trigger is deployed and the approved corrections are complete. Before client release, rerun `node scripts/reconcile-comment-badges.mjs` without flags. Only use `--run` after approval and verify the dry run again. Skip the obsolete remove.bg migration. Check cached clients cannot reintroduce obsolete settings. Keep secrets out of logs and chat.
5. Check `MCP_ALLOWED_EMAIL_SECRET` before any push touching the MCP server. A main push can trigger multiple deployment workflows independently. Verify backend prerequisites before Pages. Check remotes and outgoing commits, obtain merge and push approval and retain the prior Pages artifact and Cloud Run revision. If needed, restore the previous frontend and backend revision while retaining owner-only access. Re-enter rotated settings privately on an older client if needed. Avoid whole-database rollback for a UI issue.

### Recovery notes

- **Firestore.** Restore into a new isolated database in `eur3` after approval. Use the incident timestamp or a READY backup. Compare counts, document paths, content and linked bag, brew and graph records. Review a per-user diff before copying anything to production. Verify the destination and delete only the temporary database after approval. The previous exercise used PITR.
- **Photos.** Source soft delete is 30 days. Daily transfer `coffee-dial-photos-daily` mirrors `photos/` into the private `coffee-dial-buzink-photos-backup` bucket with 84 days of soft delete. First copy verified all 175 files, 50.51 MiB. A test copy matched by SHA-256 and was removed. Its deleted generation expires 14 March 2027. For recovery, locate the correct generation, restore to a separate path and compare checksums and Firestore references before replacing any live object. This is a mirror with soft delete in the same project and region. It does not cover loss of the project or photos deleted before their first transfer.

### Reproduce the local checks (historical results)

Use Node 22 in CI. On this Mac add `/opt/homebrew/opt/openjdk/bin` to PATH for Java. Dependencies are installed in the worktree. For a fresh checkout use `npm ci` and `npm ci --prefix cloud/mcp-server`.

| Command | Result |
|---|---|
| `npm run check:stage4` | Passed feature boundaries, command ownership and dispatch checks |
| `npm run test:unit` | 11 passed |
| `npm run test:rules` | 7 passed with local Firestore and Storage emulators |
| `npm test --prefix cloud/mcp-server` | 57 passed with local Firestore and Auth emulators |
| `npm run test:smoke:e2e` | 9 passed in the initial audit, including a new bag and an existing bag |
| `./node_modules/.bin/playwright test tests/playwright/leonardo.spec.js` | 4 passed after the private generation fix, using simulated responses |
| `git diff --check 728c8ee..HEAD` | Passed |

The internal browser showed a saved 15 g V60 brew and 202 g left from 217 g in a seeded bag. The initial smoke test did not cover production login, live writes, a phone, a physical scale or a paid provider. The later user-run Leonardo test was separate. Trail flagged the history snapshot changes. Both first snapshots are applied and the home cache is saved only after confirmed history and the other collections are ready.

---

# Mijn eindconclusie

**Ik zou absoluut doorgaan met Coffee Dial als potentieel commercieel product.**

De technische keuzes die je tot nu toe hebt gemaakt zijn grotendeels verdedigbaar. Je hebt al veel zaken opgelost waar een beginnende ontwikkelaar vaak helemaal niet aan denkt, zoals lazy loading, offline caching, gescheiden grafiekdata, repositories, feature boundaries en een afzonderlijke MCP-server.

De volgende stap is vooral professionalisering.

Ik zou de komende ontwikkelperiode tijdelijk minder nieuwe functionaliteit toevoegen en investeren in de fundering. Vooral beveiliging, herstelbaarheid, betrouwbare voorraad en schaalbare gegevensverwerking verdienen voorrang.

Daarna zou ik met een beperkte groep echte gebruikers starten en op basis van hun daadwerkelijke gebruik bepalen waar verdere investeringen nodig zijn.

**Je hoeft Coffee Dial niet opnieuw te bouwen. Je moet ervoor zorgen dat mensen er jarenlang op kunnen vertrouwen.**

---

*Voor dit onderzoek heb ik ook de wiki-pagina's [Coffee Dial](/Users/buzink/DEV/llm-wiki/wiki/entities/coffee-dial.md) en [Coffee Dial klonen en Firestore-herstel](/Users/buzink/DEV/llm-wiki/wiki/sources/learnings-coffee-dial-klonen-en-herstel.md) geraadpleegd. De werkmap is ongewijzigd en schoon gebleven.*
