// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-orange; icon-glyph: bolt;

/* ============================================================
   Ideal – Motivations-Widget für Scriptable (iOS)
   ------------------------------------------------------------
   Einrichtung:
   1. "Scriptable" gratis aus dem App Store laden.
   2. In Scriptable auf "+" tippen, diesen ganzen Text einfügen,
      oben den Namen auf "Motivation" ändern.
   3. Home-Bildschirm lange drücken → "+" → Scriptable → Widget-Größe
      wählen → Widget antippen → bei "Script" "Motivation" wählen.
   Funktioniert auch am Sperrbildschirm (rechteckiges Widget).
   ============================================================ */

// ---- Einstellungen -----------------------------------------
// Optional: Adresse deiner Ideal-App. Dann kommen die Sprüche aus
// quotes.json (dort zentral bearbeiten) und ein Tipp aufs Widget öffnet die App.
// Beispiel: "https://deinname.github.io/ideal/"
const APP_URL = "";

// Alle wie viele Stunden ein neuer Spruch kommt (iOS aktualisiert ungefähr so oft)
const WECHSEL_STUNDEN = 3;

// Farben (Verlauf)
const FARBE_1 = "#ff6a3d";
const FARBE_2 = "#ff9f43";

// Eigene Sprüche (werden verwendet, wenn APP_URL leer ist oder offline)
const SPRUECHE = [
  { t: "Disziplin ist, sich daran zu erinnern, was du wirklich willst." },
  { t: "Du musst nicht perfekt sein. Du musst nur heute dranbleiben." },
  { t: "Jeder Tag im Plan ist eine Stimme für die Person, die du werden willst." },
  { t: "Motivation bringt dich zum Start. Gewohnheit bringt dich ans Ziel." },
  { t: "Kleine Schritte, jeden Tag. Das ist das ganze Geheimnis." },
  { t: "Erst Eiweiß, dann der Rest." },
  { t: "Schwere Gewichte halten deine Muskeln. Das Defizit nimmt nur das Fett." },
  { t: "Ein schlechter Tag ruiniert keine Woche – außer du lässt ihn." },
  { t: "Fortschritt, nicht Perfektion." },
  { t: "Die Waage schwankt. Der Trend lügt nicht." },
  { t: "Konstanz schlägt Intensität." },
  { t: "Niemand bereut ein Training, das er gemacht hat." },
  { t: "Du bist stärker als deine Ausreden." },
  { t: "Dein einziger Gegner ist dein Ich von gestern." },
  { t: "Langsam abnehmen heißt: Muskeln behalten." },
  { t: "Du bist nicht im Verzicht. Du bist im Aufbau." },
  { t: "Plane dein Essen, bevor dein Hunger es plant." },
  { t: "Hol dir heute einen kleinen Sieg." },
  { t: "Wir sind, was wir wiederholt tun.", a: "nach Aristoteles" },
  { t: "Nicht weil es schwer ist, wagen wir es nicht, sondern weil wir es nicht wagen, ist es schwer.", a: "Seneca" },
  { t: "Auch der längste Weg beginnt mit dem ersten Schritt.", a: "Laozi" },
  { t: "Ein Spaziergang ist besser als kein Spaziergang." },
];
// ------------------------------------------------------------

const fm = FileManager.local();
const cachePath = fm.joinPath(fm.documentsDirectory(), "ideal-quotes.json");

async function ladeSprueche() {
  if (APP_URL) {
    try {
      const req = new Request(APP_URL.replace(/\/?$/, "/") + "quotes.json");
      req.timeoutInterval = 6;
      const q = await req.loadJSON();
      if (Array.isArray(q) && q.length) {
        fm.writeString(cachePath, JSON.stringify(q));
        return q;
      }
    } catch (e) { /* offline → Cache */ }
    if (fm.fileExists(cachePath)) {
      try { return JSON.parse(fm.readString(cachePath)); } catch (e) {}
    }
  }
  return SPRUECHE;
}

function waehleSpruch(liste) {
  // Gleicher Spruch innerhalb eines Zeitfensters, gut gemischt
  const slot = Math.floor(Date.now() / (WECHSEL_STUNDEN * 3600 * 1000));
  const idx = (slot * 2654435761) % 4294967296 % liste.length;
  return liste[idx];
}

function schriftGroesse(text, family) {
  const n = text.length;
  const basis = { small: [20, 17, 14, 12], medium: [24, 20, 17, 15], large: [30, 26, 22, 19] }[family] || [20, 17, 14, 12];
  return n < 40 ? basis[0] : n < 70 ? basis[1] : n < 110 ? basis[2] : basis[3];
}

async function baueWidget() {
  const family = config.widgetFamily || "medium";
  const q = waehleSpruch(await ladeSprueche());
  const w = new ListWidget();
  if (APP_URL) w.url = APP_URL;
  w.refreshAfterDate = new Date(Date.now() + WECHSEL_STUNDEN * 3600 * 1000);

  // Sperrbildschirm-Widgets (einfarbig, klein)
  if (family === "accessoryRectangular") {
    const t = w.addText(q.t);
    t.font = Font.semiboldSystemFont(12);
    t.minimumScaleFactor = 0.6;
    return w;
  }
  if (family === "accessoryInline") {
    w.addText("⚡ " + q.t);
    return w;
  }
  if (family === "accessoryCircular") {
    const t = w.addText("⚡");
    t.font = Font.boldSystemFont(26);
    t.centerAlignText();
    return w;
  }

  const g = new LinearGradient();
  g.colors = [new Color(FARBE_1), new Color(FARBE_2)];
  g.locations = [0, 1];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(1, 1);
  w.backgroundGradient = g;
  w.setPadding(14, 16, 14, 16);

  const kopf = w.addText("⚡ IDEAL");
  kopf.font = Font.heavySystemFont(11);
  kopf.textColor = new Color("#ffffff", 0.75);
  w.addSpacer();

  const text = w.addText(q.t);
  text.font = Font.boldSystemFont(schriftGroesse(q.t, family));
  text.textColor = Color.white();
  text.minimumScaleFactor = 0.5;

  if (q.a) {
    w.addSpacer(4);
    const a = w.addText("— " + q.a);
    a.font = Font.systemFont(family === "small" ? 11 : 13);
    a.textColor = new Color("#ffffff", 0.85);
  }
  w.addSpacer();
  return w;
}

const widget = await baueWidget();
if (config.runsInWidget || config.runsInAccessoryWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentMedium(); // Vorschau beim Ausführen in der App
}
Script.complete();
