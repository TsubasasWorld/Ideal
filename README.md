# Ideal – Ernährung, Training & Motivation

Persönliche iPhone-App ohne App Store und ohne Entwickler-Lizenz:

- **Ideal-App (PWA)**: Kalorien- und Makro-Tracker (à la Yazio) + Trainings-Logbuch – ausgelegt auf **Abnehmen bei maximalem Muskelerhalt**.
- **Motivations-Widget** (`widget/motivation-widget.js`) für die Gratis-App *Scriptable* – Home- und Sperrbildschirm.

## Funktionen

**Ziele** – automatisch aus Größe, Alter, Gewicht und Aktivität berechnet:
- Kalorien: Verbrauch (Mifflin-St Jeor × Aktivität) minus Defizit für 0,5–1 % Körpergewicht pro Woche
- Eiweiß: 2 g pro kg (bei BMI > 30 bezogen auf BMI 27) – schützt die Muskeln
- Fett 0,8 g/kg, Rest Kohlenhydrate
- Passen sich an, wenn das Gewicht sinkt; manuell überschreibbar

**Essen** – 7.140 Lebensmittel aus dem BLS 4.0 offline (mit österreichischen Synonymen: Topfen, Erdäpfel, Paradeiser …), rund 74.000 Markenprodukte offline (in Österreich verkauft plus die meistgescannten aus Deutschland – dm, Hofer, Lidl, Spar …), Suche in Open Food Facts, Barcode-Scanner, ~260 Grundnahrungsmittel und Gasthaus-Gerichte offline (Schnitzel, Schweinsbraten, Käsespätzle, Leberkässemmel … als ganze Portion), McDonald's Österreich pro Stück (`chains.js`), eigene Lebensmittel, „Nur kcal“-Schnelleintrag, Vortag übernehmen. **Tellerfoto**: erkennt rund 300 Speisen (auch österreichische) direkt am Gerät, ohne Schnittstelle und ohne dass das Foto das Handy verlässt; auch mehrere am selben Teller, je Stelle ein paar Vorschläge; einmalig rund 115 MB, danach offline; Menge wenig/klein/normal/groß oder in Gramm – Schätzwerte.

**Aussehen** – drei Farben (Dunkelgrün, Gelb, Weiß, dazu nur Grünabstufungen), Schrift Barlow (liegt in `fonts/`, SIL OFL), keine Emojis und keine Kästen, sondern Linien und Abstand. Gelb ist für die Hauptaktion, den Ring und „zu viel“ reserviert. Farben stehen oben in `styles.css`, der Nachtmodus hat eigene.

**Menge vom Foto** – aus demselben Blick wie die Erkennung schätzt ein kleines Modell (`ki-menge.js`, `data/menge.bin`, 146 KB) die Gramm je Speise. Geprüft an 484 gewogenen Tellern, die beim Lernen nicht dabei waren: Gesamtmenge im Schnitt 24 % daneben (vorher 52 %). Eigene Mengen gehen vor; Suppen, Schüsseln und Getränke behalten die übliche Portion. Den Tellerdurchmesser stellt man im Profil ein. Gelernt mit Nutrition5k (US-Kantine), große Portionen werden eher unterschätzt.

**Tellerfoto lernt mit** – zu jeder bestätigten Speise merkt sich die App am Handy, wie sie aussieht (nur Zahlen, kein Foto) und welche Menge du selbst eingestellt hast. Beim nächsten Mal steht sie mit ★ dabei, gleich mit deiner Menge. Unter „gemerkt“ lässt sich jede Speise wieder vergessen.

**Wie immer?** – isst du zu einer Mahlzeit oft dasselbe, steht es unter „Essen“ und beim Eintragen schon als Vorschlag da, mit deiner mittleren Menge. Werktage und Wochenende werden getrennt betrachtet; ein Tipp trägt alles ein, „Zurücknehmen“ macht es rückgängig.

**Jetzt fotografieren, später eintragen** – unter „Essen“ nur schnell das Foto machen; es wartet dort mit Tag und Mahlzeit, bis du Zeit hast. Erkannt wird es erst beim Eintragen, danach wird es gelöscht. Wartende Fotos sind nicht im Backup.

**Training** – Ganzkörper A/B fürs Fitnessstudio (abwechselnd, 3× pro Woche), eigene Pläne, Satz-Logging mit Werten vom letzten Mal, Pausen-Timer mit Ton, Verlauf.

**Wochen-Check-in** – berechnet aus Essen + Gewicht deinen echten Verbrauch und schlägt ein angepasstes Kalorienziel vor.

**Fertige Trainingspläne** (`training.js`) – ein paar Fragen (Studio oder Zuhause, Geräte, vorhandene Gewichte, Erfahrung, Dauer, Tage), dann Vorschau und übernehmen: Studio 2, 3 oder 4 Tage oder kurz, zuhause zwei Einheiten je nach Ausrüstung. Mit kurzer Anleitung je Übung, „nächste Stufe“ beim Körpergewicht und sanftem Einstieg. In der Schwangerschaft (Supplement-Phase) pausieren die Pläne.

**Wie willst du essen?** (`stil.js`) – Ausgewogen, Mediterran, Weniger Kohlenhydrate oder Keto, dazu vegetarisch und vegan. Die Kalorien bleiben gleich, nur Verteilung, Vorschläge und Wochenplan ändern sich. Vor Weniger Kohlenhydrate und Keto kommen Sicherheitsfragen (die Antworten werden nicht gespeichert); in Kinderwunsch, Schwangerschaft und Stillzeit sind beide gesperrt. 46 zusätzliche Gerichte und 20 eigene Keto-Gerichte, gerechnet, nicht nachgekocht.

**War das alles?** – Vor dem Wochen-Check-in fragt die App bei auffällig niedrigen Tagen nach. Einzelne Mahlzeiten lassen sich von jedem Tag übernehmen, Einträge auf einen anderen Tag schieben.

**Pläne zum Aussuchen** (`training2.js`) – 13 weitere Pläne für Studio und zuhause (u. a. Push/Pull/Beine, Kraft, Po und Beine, 20 Minuten, Wieder einsteigen, Kettlebell, Bänder, ab 60) und 68 zusätzliche Übungen mit Anleitung und Sicherheitshinweis. „Wenig Zeit diese Woche?“ macht aus dem eigenen Plan eine kurze Einheit zum Halten. Beim Abnehmen zählt gehaltene Kraft als Erfolg, bei echtem Rückgang nennt die App eine Ursache.

**Mobility** (`mobility.js`, `mobility-ui.js`) – 100 Übungen, 33 geführte Abläufe von 3 bis 20 Minuten, drei 4-Wochen-Programme, Aufwärmen vor und Ausklang nach dem Training, freiwilliger Selbst-Check. Mit gezeichneter Figur, Countdown, Seitenwechsel, Tönen und einer deutschen Stimme, die Übung, Seite und Wechsel ansagt (vom Gerät, ohne Internet; Stimme, nur Töne oder stumm). In der Schwangerschaft schlägt die App keine Abläufe vor.

**Coach** (`coach.js`) – sagt oben im Training, was heute dran ist und warum: Kraft, Beweglichkeit, Abwechslung, Ausdauer oder frei. Feste Regeln am Handy (Wochenziel, Erholung je Muskel, Morgen-Check, Pausen), Knöpfe für wenig Zeit, müde, zuhause und etwas anderes, dazu die Wochenvorschau. In der Schwangerschaft aus.

**Mir zwickt was** (`zwickt.js`) – Stelle antippen, Warnzeichen prüfen, dann tauscht der Coach belastende Übungen und führt in Stufen (halbes, drei Viertel, volles Gewicht) zurück. Kein Ersatz für ärztlichen Rat.

**Soldatentest** (`zwickt.js`) – Liegestütze, Kniebeugen, Unterarmstütz, 2 km Gehen; daraus ein 6-Wochen-Plan im Coach und danach der Vergleich.

**Technik-Check** (`zwickt.js`) – eigenen Satz filmen, in Zeitlupe und Bild für Bild anschauen, mit Hilfslinie. Das Video wird weder gespeichert noch verschickt.

**Was hab ich daheim?** (`kueche.js`) – Zutaten antippen, passende Gerichte sehen, Fehlendes auf die Einkaufsliste.

**Kochplan** (`kueche.js`) – zwei oder drei Gerichte zugleich, Schritt für Schritt mit Uhren, am Ende Boxen einlagern.

**Zwischendurch und Kettlebell-Kurs** (`plus.js`) – 30 Tage (eine Übung, Mengen aus dem eigenen Test, Auslassen kostet nichts), Eine Übung zwischendurch, Übung für einen Muskel (Körper antippen, Kräftigen und Dehnen nach Geräten), Kettlebell-Kurs über sechs Wochen. Angeregt von Darebee, MuscleWiki und dem E-Book von Samuel Coeln; Texte, Mengen und Zeichnungen sind eigene. In der Schwangerschaft aus.

**Shake zusammenstellen** (`plus.js`) – Zutaten antippen, Kalorien und Eiweiß wählen, die App rechnet Küchenmengen aus. Der Wochenplaner kann Zutaten von daheim bevorzugen.

**Eine Box, drei Geschmäcker** (`coach.js`) – nach dem Eintragen einer Box drei kalt gerührte Saucen zur Wahl, zuerst die, die am längsten nicht dran waren.

**Abwechslung und Ausdauer** (`kreativ.js`, `kreativ-ui.js`) – Kettlebell-Flows, Militär-Workouts, „Zehn Minuten“ mit Rundenrekord, Kartenspiel, Tiergang und kleine Proben mit Bestwert. Ausdauer mit Minuten und Redetest, das Wochenziel wächst von 60 bis 150 Minuten. Bringt keine kcal-Gutschrift.

**Training+** – Steigerungsvorschlag pro Übung (doppelte Progression), „Wie war's?“ (Leicht/Gut/Am Limit), Erkennung von Stillstand und Entlastungswoche.

**Gespeicherte Mahlzeiten** – z. B. „Mein Frühstück“ mit einem Tipp eintragen.

**Körpermaße & Fotos** – Bauchumfang u. a. mit Verlauf; Fortschrittsfotos mit Vorher/Nachher-Vergleich (nur lokal am iPhone, nicht im Backup).

**Mikronährstoffe** – Zink, Folat, Vitamin D, B12, Omega-3, Vitamin C/E, Magnesium, Ballaststoffe aus dem BLS + deinen Supplementen, mit EFSA-Obergrenzen.


**Beste Wahl unterwegs** – unter „Was soll ich essen?“: bei 🍔 McDonald's und 🍺 Gasthaus schlägt die App echte Produkte bzw. Gerichte vor, die in deine restlichen kcal passen – meistes Eiweiß pro kcal zuerst, mit Beilage (Karottensticks, Salat) oder halber Portion; ein Tipp trägt alles ein.

**Wochenkonto** (nur unter „Essen“) – die Woche Mo–So als Ganzes: Puffer bis gestern, Rest pro Tag, Mini-Kalender. Extra-Tag einplanen (z. B. Samstag +500 kcal) → die übrigen Tage bekommen automatisch etwas weniger.

**„Heute“ anpassen** – ⚙️ unten auf „Heute“ oder im Profil: Vorlagen (🎯 Abnehmen, 🏋 Training, 💚 Gesund bleiben, 🧘 Minimal), Karten mit ↑↓ sortieren, An/Aus bzw. Auto/Immer/Aus, Zeilen der Tageskarte (Schritte, Naschen, Gewicht, Ziel, Details offen) ein- und ausblenden.

**Heute kurz** – unter dem Ring nur kurze Zeilen: Naschen, Schritte, Gewicht und ein Vorschlag für die nächste Mahlzeit; ein Tipp öffnet die Einzelheiten (Verlauf und Heißhunger, Prognose, Etappen, Verbrauch, Bilanz, „Was soll ich essen?“ mit allen Filtern). „Noch offen“ zeigt Supplemente als eine Zeile und nur, was du selbst abhakst; Erledigtes verschwindet und lässt sich über „x von y erledigt“ zurücknehmen. Hinweise: höchstens einer offen, der Rest auf Tipp. Morgen-Check und Trainingskarte erscheinen erst, wenn du trainierst.

**Profil als Liste** – jeder Punkt öffnet seine Unterseite, darunter bleibt die Liste an derselben Stelle.

**Meal-Prep für 2** – „👥 für 2 Personen“: Einkaufsliste und Kochanleitung doppelt, eingetragen wird nur deine Portion.

**Diät-Pause** – im Profil 1–6 Wochen „Erhaltung“ planen (z. B. rund um die Geburt): Kalorienziel = Verbrauch, Eiweiß bleibt, Banner auf „Heute“, danach automatisch wieder Defizit. Nach 12 Wochen Defizit gibt's einen Hinweis.

**Einnahmezeiten** – Supplemente auf „Heute“ nach Früh / Mittag / Abend / Vor dem Schlafen / Egal wann sortiert, mit Hinweis (z. B. Vitamin D zu einer Mahlzeit mit Fett, Eisen nicht mit Kaffee/Milch, Magnesium abends). Zeit unter „Bearbeiten“ änderbar. Warnung, wenn sich etwas zur selben Zeit stört (Eisen + Kalzium/Zink, Kalzium + Zink, Zink + Magnesium …) – ein Tipp verschiebt es.

**Rhythmus & Dosis** – pro Supplement einstellbar (✎ unter „Bearbeiten“): täglich, jeden 2. / 3. Tag, 1× pro Woche, eigener Abstand, bestimmte Wochentage oder bei Bedarf. Nicht fällige Supplemente stehen klein unter „Heute frei“ (trotzdem abhakbar), zählen nicht im Zähler und brechen keine Serie. Die Dosis wird nach aktueller Studienlage bewertet (Metaanalysen/große Studien statt nur Behörden-Grenzwerte): ℹ️ Hinweis oder ⚠️ Warnung, z. B. Zink ab 25 mg/Tag Kupfer im Auge behalten und ab 40 mg Warnung, Vitamin D ab 3.000 IE Hinweis und über 4.000 IE Warnung (Hyperkalzämie-Metaanalyse 2023), Selen ab 200 µg (NPC/SELECT). Der Rhythmus wird eingerechnet (25 mg Zink jeden 2. Tag ≈ 12,5 mg/Tag). Pro Supplement lässt sich eine eigene Obergrenze eintragen (z. B. vom Arzt nach Blutwert), die dann gilt.

**Blutwerte** – Vitamin D, Ferritin, B12, Kupfer, Zink eintragen (Einheit wählbar, z. B. nmol/l oder ng/ml). Die Dosis-Bewertung richtet sich dann nach deinem Wert (z. B. 5.000 IE Vitamin D ok, wenn der Spiegel 30–60 ng/ml ist), mit Empfehlung bei zu hoch/zu niedrig. Erinnert ans Messen, wenn es zu deinen Supplementen passt (Kupfer bei Zink ≥ 15 mg/Tag, Vitamin D über 2.000 IE, Ferritin bei Eisen).

**Vorrat & Kosten** – pro Supplement Packungsgröße, Stück pro Einnahme, Vorrat und Preis. Zählt beim Abhaken mit, rechnet mit dem Rhythmus aus, wie lange es reicht, und meldet sich ab 7 Tagen Rest („✓ Nachgekauft“ füllt auf). Monatskosten unter „Bearbeiten“.

**Eiweiß pro Mahlzeit** – im Essen-Bereich je Hauptmahlzeit die Eiweißmenge mit Ziel (~0,4 g/kg, 25–45 g) und konkretem Ergänzungsvorschlag; oben „x von y Hauptmahlzeiten ≥ … g“.

**Tempo-Check** – nimmst du mehr als ~1 % pro Woche ab (bzw. deutlich schneller als geplant), erscheint auf „Heute“ eine Karte mit einem Knopf für mehr kcal. Berücksichtigt Eiweiß und Training.

**Supplemente in der Wochenkarte** – wie oft jedes Supplement laut Rhythmus genommen wurde (z. B. Zink 3/4).

**Sattmacher** – in der Lebensmittelsuche „macht satt“ für Lebensmittel, die pro kcal lange satt halten (wenig kcal pro Bissen, viel Eiweiß/Ballaststoffe, Suppen – z. B. Skyr, Erdäpfel, Linsen, Brokkoli) und „macht kaum satt“ für solche, die kaum satt machen (Säfte, Limo, Bier, Schokolade, Öl). Beim Antippen steht, warum. Nach Satiety-Index (Holt 1995) und Energiedichte-Forschung (Rolls).

**Supplement-Check** – „Was brauche ich wirklich?“ für alle: Ziel (Abnehmen / Muskelaufbau / Gesund bleiben), Ernährung (Mischkost / vegetarisch / vegan) und bei Frauen die Phase (Kinderwunsch / schwanger / Stillzeit). Basis / Optional / Nicht nötig, jeweils mit Zweck und Dosis, angepasst an Alter, Jahreszeit und deine Daten (Eiweißziel erreicht? Fisch pro Woche? Training?) – u. a. Vitamin D, B12, Jod, Folsäure, Eisen, Kalzium, Omega-3, Kreatin. Ein Tipp entfernt Unnötiges, der Verlauf bleibt.

**Texteingabe & Rezepte** – „2 Eier, 1 Semmel mit 20 g Butter“ (auch per Diktat); Rezepte aus Zutaten mit Werten pro Portion.

**Tagesübersicht** – Verbrauch (aus Check-in + Schritten), Bilanz, Gewicht morgens, Zielprognose, in Vortage blättern; Wochenbilanz mit ≈ kg Fett.

**Was soll ich essen?** – Vorschläge passend zu den restlichen kcal/Eiweiß: zuhause aus deinen Lebensmitteln & Mahlzeiten, unterwegs mit Tipps für Gasthaus, Bäckerei, Supermarkt, Pizzeria, Hotel.

**Fitbit** (`fitbit.js`, Anleitung und Rückweg in `fitbit.html`) – holt Schritte, Schlaf, Ruhepuls und Ausdauer direkt aus der Google Health API, nur lesend und ohne Server. Jeder legt dafür eine eigene Google-Freigabe an. Der Zugriff gilt etwa eine Stunde und liegt nur im Sitzungsspeicher.

**Schritte aus Apple Health** – per Kurzbefehl „Ideal Schritte“ (Anleitung in `health.html`).

**Morgen-Check** – Schlaf, Energie, Muskelkater, Stress → Bereitschaft; bei wenig Erholung 1 Satz weniger.

**Benachrichtigungen** – Supplemente, Essen eintragen, Training, Wiegen mit eigener Uhrzeit (Profil), auch bei geschlossener App und nur, wenn noch etwas offen ist. `melder.js` verschlüsselt am Handy, ein kleiner Bote bei Cloudflare schickt zur Uhrzeit (Quelltext im Repo Babybauch, `bote/worker.js`).

**Abgleich mit dem Dashboard** (optional, *Profil → Backup und Import*, standardmäßig aus) – nur Gewicht (400 Tage) und erledigte Trainings (60 Tage, Datum und Art) werden Ende-zu-Ende verschlüsselt nach Firebase hochgeladen, in eine Richtung. Der Code ist nicht im Backup (`abgleich.js`).

**Urlaubs-/Krankheitsmodus** – Serien laufen nicht ab.

**Training-Extras** – Empfehlung passt sich pro Satz an, 🏆 Rekorde im Training, Übung tauschen (auch dauerhaft im Plan), Scheibenrechner, Aufwärmsätze, Muskelkarte (Sätze pro Muskel/Woche), Wochenbericht.

**Naschen im Griff** – Nasch-Budget (Süßes wird automatisch erkannt), 🆘 Heißhunger-Knopf mit 10-Minuten-Timer und eiweißreichen Alternativen, Auslöser-Tagebuch mit Muster-Erkennung.

**Training+ (nach openGym-Ideen)** – Körper-Grafik der Muskeln (Volumen / Erholung / Vernachlässigt), Zeit- und Körpergewichts-Übungen, Pause pro Übung, Supersätze, Drop-Sätze, Bildschirm bleibt im Training an, Kraft relativ zum Körpergewicht, Jahres-Übersicht, Module ein-/ausblenden.

**Schneller eintragen** – mehrere Lebensmittel hintereinander: nach jedem Eintrag bleibt das Suchfenster offen (mit Zwischensumme), bis „Fertig“. Außerdem Favoriten-Leiste (häufigste Lebensmittel mit deiner üblichen Menge, ein Tipp) und **Morgen vorplanen** (Einträge für morgen = Plan, am Tag mit einem Tipp bestätigen).

**Mahlzeiten-Empfehlung** – 51 Vorlagen (`meals.js`, davon 14 „Für dich“ nach deinem Geschmack) nach Mahlzeit (Frühstück/Mittag/Abend/Snack) und Stil (schnell, warm, Meal-Prep, vegetarisch, österreichisch, süß), Mengen automatisch auf deine restlichen kcal skaliert; eintragen oder für morgen planen. **Meine**: Kombinationen, die du im letzten Jahr mindestens 3× gegessen hast (z. B. aus dem Yazio-Import), kommen zuerst – sortiert nach Häufigkeit.

**Einkaufsliste** – entsteht aus dem Wochenplan, nach Supermarkt-Bereichen zum Abhaken und Teilen.

**Wochenplaner** – ein Planer für alles: ab morgen oder ab Montag, 3–7 Tage, Mittag/Abend vorgekocht, Frühstück/Snack frisch, 1–4 Personen mit eigener Portionsgröße. Wählt nach Vorlieben Gerichte (jedes einzeln tauschbar, auch gegen eigene Mahlzeiten), rechnet auf ganze Packungen und macht Wochentabelle, Kochanleitung und Einkaufsliste. Vergangene Tage werden nie nachträglich eingetragen.

**Boxen-Vorrat** – nach dem Kochen einlagern (Kühlschrank/Truhe), mit einem Tipp essen; die App zählt mit (auch zu zweit) und zeigt unter „Essen“, was heute aufzubrauchen oder für morgen aufzutauen ist.

**Gerichte** – eigener Reiter und Abschnitt im Eintragen-Dialog: Essensplan, eigene Mahlzeiten und Rezepte als kompakte Liste passend zur Mahlzeit, antippen klappt die Zutaten auf; für heute eintragen oder für morgen planen.

**Gerichte bewerten** – nach dem Essen 👎 😐 👍 🤩; Lieblingsgerichte kommen bei Empfehlung und Meal-Prep zuerst, 👎 wird nicht mehr vorgeschlagen.

**Yazio-Portionen in Gramm** – importierte Lebensmittel einmal umrechnen (Vorschlag aus der Datenbank, eintippen oder Packung scannen), gilt rückwirkend fürs Tagebuch.

**Übersicht im Verlauf** – eine Karte mit Woche / Monat / Jahr: kcal, Eiweiß, Bilanz, Gewicht, Gewohnheiten und Training im Vergleich zum Zeitraum davor; bei Monat und Jahr dazu Muster (Wochentage, Kalorienquellen, Gemüse) und 1–3 konkrete Tipps, beim Jahr der Kästchen-Kalender.

**Backup-Erinnerung** – einmal pro Woche auf „Heute“, mit einem Tipp sichern.

**Verlauf** – geglätteter Gewichtstrend, Tempo-Check („zu schnell → mehr essen“), Kalorien der letzten 7 Tage, Kraftkurve pro Übung (Muskelerhalt im Blick).

Alle Daten bleiben **lokal am iPhone** (Ausnahme nur, wenn eingeschaltet: Abgleich mit dem Dashboard). Backup unter *Profil → Backup und Import*.

## Aufs iPhone bringen

### 1. Hosten (einmalig)
Die App muss unter einer `https://`-Adresse erreichbar sein. Gratis-Optionen:

- **GitHub Pages**: geht gratis nur bei *öffentlichen* Repos. Im Repo enthalten ist nur Code, deine Daten liegen am Handy. → *Settings → Pages → Branch wählen → Save*.
- **Netlify / Cloudflare Pages / Vercel**: funktionieren auch mit privatem Repo (Konto anlegen, Repo verbinden, kein Build-Befehl, Ausgabeordner = Hauptordner).

### 2. Installieren
1. **https://tsubasasworld.github.io/Ideal/** in **Safari** öffnen (großes I – die Adresse unterscheidet Groß-/Kleinschreibung)
2. **Teilen → Zum Home-Bildschirm**
3. Ab jetzt vom Home-Bildschirm starten (Vollbild, offline-fähig)

Updates: Nach Änderungen in `sw.js` die `VERSION` erhöhen, App zweimal öffnen.

### 3. Widget einrichten
1. **Scriptable** aus dem App Store laden
2. Neues Script, Inhalt von `widget/motivation-widget.js` einfügen, Name „Motivation“
3. Optional `APP_URL` auf deine App-Adresse setzen → Sprüche kommen dann aus `quotes.json`, Tippen öffnet die App
4. Home-Bildschirm lange drücken → **+** → Scriptable → Größe wählen → Widget antippen → Script „Motivation“

Sprüche anpassen: `quotes.json` bearbeiten (gilt für App und Widget). Ohne `APP_URL` nutzt das Widget die im Script eingebettete Sammlung (124 Sprüche, Deutsch & Englisch).

## Tests

114 automatische Tests prüfen die Hauptabläufe (Essen, Suche, Etiketten-Parser, Favoriten, Plan für morgen, Naschen, Supplemente, Schritte, Training, Check-in, Wochenplaner, Boxen, Module, Backup, Yazio-Import, Muster, Backup-Erinnerung, Meal-Prep, Portionen, Bewertung, neue Lebensmittellisten, Supplement-Check, Beste Wahl unterwegs, Diät-Pause, Wochenkonto, Meal-Prep für 2, schlankes Dashboard, „Heute“ anpassen, Supplement-Check für alle, Einnahmezeiten, Supplement-Rhythmus, Blutwerte/Vorrat/Eiweiß pro Mahlzeit/Tempo, Sattmacher, Tempo mit einem Jahr Daten) in einem simulierten iPhone:

```bash
npm install
npx playwright install chromium
npm test
```

Auf GitHub laufen sie bei jedem Push automatisch (Actions → Tests).

## Lokal testen
```bash
python3 -m http.server 8000
# → http://localhost:8000
```

Lebensmitteldaten: © Open Food Facts, Lizenz ODbL (Auszug österreichischer Produkte, auch nach Strichcode 90/91, in `data/off_at.json`, meistgescannte Produkte aus Deutschland in `data/off_de.json`) · McDonald's-Werte laut Nährwertrechner auf mcdonalds.at (Dezember 2026) · Bundeslebensmittelschlüssel (BLS), Version 4.0, Max Rubner-Institut (2025), DOI 10.25826/Data20251217-134202-0, Lizenz [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) – Auszug (Energie, Eiweiß, verfügbare Kohlenhydrate, Fett), gerundet, in `data/bls.json`. Nährwerte und Empfehlungen ohne Gewähr – kein Ersatz für ärztliche Beratung.

Körper-Grafik: [MuscleMap](https://github.com/melihcolpan/MuscleMap) von Melih Colpan, MIT-Lizenz (siehe `data/bodymap.LICENSE.txt`); Pfade unverändert, Untergruppen entfernt.

Fotoerkennung: SigLIP 2 (Google, Apache-Lizenz 2.0) und ONNX Runtime Web (Microsoft, MIT-Lizenz), siehe `ki/LIZENZ.md`.
