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
// Deine Adresse: "https://tsubasasworld.github.io/Ideal/"
const APP_URL = "https://tsubasasworld.github.io/Ideal/";

// Alle wie viele Minuten das Widget einen neuen Spruch anfordert.
// iOS entscheidet selbst, wann es wirklich aktualisiert (meist 15–60 Min).
const WECHSEL_MINUTEN = 15;

// Farben (Verlauf)
const FARBE_1 = "#ff6a3d";
const FARBE_2 = "#ff9f43";

// Eigene Sprüche (werden verwendet, wenn APP_URL leer ist oder offline)
const SPRUECHE = [
  {"t": "Disziplin ist, sich daran zu erinnern, was du wirklich willst."},
  {"t": "Du musst nicht perfekt sein. Du musst nur heute dranbleiben."},
  {"t": "Jeder Tag im Plan ist eine Stimme für die Person, die du werden willst."},
  {"t": "Motivation bringt dich zum Start. Gewohnheit bringt dich ans Ziel."},
  {"t": "Kleine Schritte, jeden Tag. Das ist das ganze Geheimnis."},
  {"t": "Der Körper erreicht, woran der Kopf glaubt."},
  {"t": "Hunger ist kein Notfall. Er ist ein Zeichen, dass es funktioniert."},
  {"t": "Erst Eiweiß, dann der Rest."},
  {"t": "Schwere Gewichte halten deine Muskeln. Das Defizit nimmt nur das Fett."},
  {"t": "Ein schlechter Tag ruiniert keine Woche – außer du lässt ihn."},
  {"t": "Fortschritt, nicht Perfektion."},
  {"t": "In einem Jahr wirst du dir wünschen, heute angefangen zu haben. Also: heute."},
  {"t": "Du trainierst nicht für heute. Du trainierst für dein zukünftiges Ich."},
  {"t": "Die Waage schwankt. Der Trend lügt nicht."},
  {"t": "Konstanz schlägt Intensität."},
  {"t": "Niemand bereut ein Training, das er gemacht hat."},
  {"t": "Du bist stärker als deine Ausreden."},
  {"t": "Mach es so einfach, dass du es nicht auslassen kannst."},
  {"t": "Schlaf ist Training, das du im Bett machst."},
  {"t": "Wer sich bewegt, gewinnt. Wer wartet, wartet."},
  {"t": "Zähle nicht die Tage. Mach, dass die Tage zählen."},
  {"t": "Das Gefühl nach dem Training ist es immer wert."},
  {"t": "Langsam abnehmen heißt: Muskeln behalten."},
  {"t": "Dein einziger Gegner ist dein Ich von gestern."},
  {"t": "Hol dir heute einen kleinen Sieg."},
  {"t": "Erfolg ist die Summe kleiner Anstrengungen, Tag für Tag wiederholt.", "a": "nach Robert Collier"},
  {"t": "Wenn es dich nicht fordert, verändert es dich nicht."},
  {"t": "Nicht aufgeben. Der Anfang ist immer das Schwerste."},
  {"t": "Du hast schon so viel geschafft. Hör jetzt nicht auf."},
  {"t": "Ein Gramm Disziplin wiegt mehr als ein Kilo Reue."},
  {"t": "Plane dein Essen, bevor dein Hunger es plant."},
  {"t": "Jede Wiederholung zählt. Auch die letzte."},
  {"t": "Geduld ist auch eine Form von Stärke."},
  {"t": "Du bist nicht im Verzicht. Du bist im Aufbau."},
  {"t": "Wir sind, was wir wiederholt tun.", "a": "nach Aristoteles"},
  {"t": "Nicht weil es schwer ist, wagen wir es nicht, sondern weil wir es nicht wagen, ist es schwer.", "a": "Seneca"},
  {"t": "Es ist nicht wenig Zeit, die wir haben, sondern viel Zeit, die wir nicht nutzen.", "a": "Seneca"},
  {"t": "Steter Tropfen höhlt den Stein.", "a": "Sprichwort"},
  {"t": "Auch der längste Weg beginnt mit dem ersten Schritt.", "a": "Laozi"},
  {"t": "Wer immer tut, was er schon kann, bleibt immer das, was er schon ist."},
  {"t": "Trink ein Glas Wasser. Dann entscheide, ob du wirklich hungrig bist."},
  {"t": "Heute ist ein guter Tag, um stolz auf dich zu sein."},
  {"t": "Stark werden ist kein Ziel. Es ist ein Weg."},
  {"t": "Der beste Plan ist der, den du durchziehst."},
  {"t": "Du schuldest es dir selbst."},
  {"t": "Weniger Ausreden, mehr Wiederholungen."},
  {"t": "Das Ziel bleibt. Nur der Weg wird manchmal anders."},
  {"t": "Du kannst nicht alles kontrollieren. Aber deinen nächsten Bissen schon."},
  {"t": "Wer heute aufsteht und trainiert, hat schon gewonnen."},
  {"t": "Ein Spaziergang ist besser als kein Spaziergang."},
  {"t": "Motivation is what gets you started. Habit is what keeps you going.", "a": "Jim Ryun"},
  {"t": "Take care of your body. It's the only place you have to live.", "a": "Jim Rohn"},
  {"t": "Strength does not come from physical capacity. It comes from an indomitable will.", "a": "Mahatma Gandhi"},
  {"t": "Suffer now and live the rest of your life as a champion.", "a": "Muhammad Ali"},
  {"t": "Don't count the days, make the days count.", "a": "Muhammad Ali"},
  {"t": "The last three or four reps is what makes the muscle grow.", "a": "Arnold Schwarzenegger"},
  {"t": "The mind is the limit. As long as the mind can envision the fact that you can do something, you can do it.", "a": "Arnold Schwarzenegger"},
  {"t": "Success isn't always about greatness. It's about consistency.", "a": "Dwayne Johnson"},
  {"t": "Everybody wants to be a bodybuilder, but nobody wants to lift no heavy-ass weights.", "a": "Ronnie Coleman"},
  {"t": "Light weight, baby!", "a": "Ronnie Coleman"},
  {"t": "The Iron never lies to you.", "a": "Henry Rollins"},
  {"t": "If it doesn't challenge you, it doesn't change you.", "a": "Fred DeVito"},
  {"t": "Hard work beats talent when talent doesn't work hard.", "a": "Tim Notke"},
  {"t": "Don't stop when you're tired. Stop when you're done.", "a": "David Goggins"},
  {"t": "I fear not the man who has practiced 10,000 kicks once, but I fear the man who has practiced one kick 10,000 times.", "a": "Bruce Lee"},
  {"t": "Strength and growth come only through continuous effort and struggle.", "a": "Napoleon Hill"},
  {"t": "The hard days are what make you stronger.", "a": "Aly Raisman"},
  {"t": "Champions keep playing until they get it right.", "a": "Billie Jean King"},
  {"t": "You miss 100% of the shots you don't take.", "a": "Wayne Gretzky"},
  {"t": "It is a shame for a man to grow old without seeing the beauty and strength of which his body is capable.", "a": "Sokrates (nach Xenophon)"},
  {"t": "The clock is ticking. Are you becoming the person you want to be?", "a": "Greg Plitt"},
  {"t": "You do not rise to the level of your goals. You fall to the level of your systems.", "a": "James Clear"},
  {"t": "Every action you take is a vote for the type of person you wish to become.", "a": "James Clear"},
  {"t": "We are what we repeatedly do. Excellence, then, is not an act, but a habit.", "a": "Will Durant"},
  {"t": "Small daily improvements over time lead to stunning results.", "a": "Robin Sharma"},
  {"t": "A year from now you may wish you had started today.", "a": "Karen Lamb"},
  {"t": "Do something today that your future self will thank you for.", "a": "Sean Patrick Flanery"},
  {"t": "Never give up on a dream just because of the time it will take to accomplish it. The time will pass anyway.", "a": "Earl Nightingale"},
  {"t": "Our greatest glory is not in never falling, but in rising every time we fall.", "a": "Oliver Goldsmith"},
  {"t": "Do what you can, with what you have, where you are.", "a": "Theodore Roosevelt"},
  {"t": "Act as if what you do makes a difference. It does.", "a": "William James"},
  {"t": "Well done is better than well said.", "a": "Benjamin Franklin"},
  {"t": "Energy and persistence conquer all things.", "a": "Benjamin Franklin"},
  {"t": "Whether you think you can, or you think you can't – you're right.", "a": "Henry Ford zugeschrieben"},
  {"t": "It does not matter how slowly you go as long as you do not stop.", "a": "Konfuzius zugeschrieben"},
  {"t": "The secret of getting ahead is getting started.", "a": "Mark Twain zugeschrieben"},
  {"t": "It always seems impossible until it's done.", "a": "Nelson Mandela zugeschrieben"},
  {"t": "Believe you can and you're halfway there.", "a": "Theodore Roosevelt zugeschrieben"},
  {"t": "Fall seven times, stand up eight.", "a": "Japanisches Sprichwort"},
  {"t": "The best time to plant a tree was 20 years ago. The second best time is now.", "a": "Chinesisches Sprichwort"},
  {"t": "The only bad workout is the one that didn't happen."},
  {"t": "You can't out-train a bad diet."},
  {"t": "Abs are made in the kitchen."},
  {"t": "Excuses don't burn calories."},
  {"t": "Discipline is choosing between what you want now and what you want most."},
  {"t": "The pain you feel today will be the strength you feel tomorrow."},
  {"t": "You don't have to be extreme, just consistent."},
  {"t": "Don't wish for it. Work for it."},
  {"t": "Fitness is not about being better than someone else. It's about being better than you used to be."},
  {"t": "Results happen over time, not overnight. Work hard, stay consistent, be patient."},
  {"t": "Strive for progress, not perfection."},
  {"t": "Train like a beast. Look like a beauty."},
  {"t": "Your body can stand almost anything. It's your mind you have to convince."},
  {"t": "One more rep."},
  {"t": "Es gibt nichts Gutes, außer man tut es.", "a": "Erich Kästner"},
  {"t": "Es ist nicht genug, zu wissen, man muss auch anwenden; es ist nicht genug, zu wollen, man muss auch tun.", "a": "Johann Wolfgang von Goethe"},
  {"t": "Der Mensch ist, was er isst.", "a": "Ludwig Feuerbach"},
  {"t": "Wer aufhört, besser zu werden, hat aufgehört, gut zu sein.", "a": "Philip Rosenthal"},
  {"t": "Wer kämpft, kann verlieren. Wer nicht kämpft, hat schon verloren.", "a": "Bertolt Brecht zugeschrieben"},
  {"t": "Auch aus Steinen, die einem in den Weg gelegt werden, kann man Schönes bauen.", "a": "Goethe zugeschrieben"},
  {"t": "Mens sana in corpore sano – ein gesunder Geist in einem gesunden Körper.", "a": "Juvenal"},
  {"t": "Wer will, findet Wege. Wer nicht will, findet Gründe.", "a": "Sprichwort"},
  {"t": "Übung macht den Meister.", "a": "Sprichwort"},
  {"t": "Ohne Fleiß kein Preis.", "a": "Sprichwort"},
  {"t": "Gewohnheiten sind zuerst Spinnweben, dann Drahtseile.", "a": "Sprichwort"},
  {"t": "Was du heute kannst besorgen, das verschiebe nicht auf morgen.", "a": "Sprichwort"},
  {"t": "Rom wurde auch nicht an einem Tag erbaut.", "a": "Sprichwort"},
  {"t": "Der Muskel wächst nicht im Training, sondern in der Erholung danach."},
  {"t": "Schwitzen ist Fett, das weint."},
  {"t": "Heute tut's weh, morgen bist du stärker."},
  {"t": "Ausreden verbrennen keine Kalorien."},
  {"t": "Das Eisen ist ehrlich: Es wiegt heute genauso viel wie gestern. Nur du wirst stärker."},
  {"t": "Leg das Handy weg und mach den nächsten Satz."},
  {"t": "Bauchmuskeln werden in der Küche gemacht."}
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

const deckPath = fm.joinPath(fm.documentsDirectory(), "ideal-deck.json");

function waehleSpruch(liste) {
  // Zufällig, aber wie ein gemischtes Kartendeck: erst wenn alle Sprüche
  // dran waren, wird neu gemischt – so gibt es keine Wiederholungen.
  let deck = [];
  try { if (fm.fileExists(deckPath)) deck = JSON.parse(fm.readString(deckPath)); } catch (e) {}
  deck = deck.filter((i) => Number.isInteger(i) && i < liste.length);
  if (!deck.length) {
    deck = liste.map((_, i) => i);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
  }
  const idx = deck.shift();
  fm.writeString(deckPath, JSON.stringify(deck));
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
  w.refreshAfterDate = new Date(Date.now() + WECHSEL_MINUTEN * 60 * 1000);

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
