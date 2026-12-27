// Trainingspläne, Übungsauswahl für zuhause und kurze Anleitungen. Wird vor app.js geladen.
// Studio: fertige Pläne. Zuhause: pro Bewegung (Slot) die beste Übung, die mit den vorhandenen Geräten geht.
window.TRAIN = {
  gym: {
    'gym-2': [
      { name: 'Ganzkörper A', ex: [['Kniebeuge', 3, '6–10', 150], ['Bankdrücken', 3, '6–10', 150], ['Rudern am Kabel', 3, '8–12', 120], ['Beinbeuger', 3, '10–15', 90], ['Seitheben', 2, '12–20', 90], ['Wadenheben', 3, '10–15', 90], ['Plank', 3, '30–60 s', 60]] },
      { name: 'Ganzkörper B', ex: [['Rumänisches Kreuzheben', 3, '8–12', 150], ['Latziehen', 3, '8–12', 120], ['Schrägbankdrücken (KH)', 3, '8–12', 120], ['Beinpresse', 3, '10–15', 150], ['Schulterdrücken (KH)', 2, '8–12', 120], ['Bizepscurls', 2, '10–15', 90], ['Trizepsdrücken am Kabel', 2, '10–15', 90]] },
    ],
    'gym-3': [
      { name: 'Ganzkörper A', ex: [['Kniebeuge', 3, '6–10', 150], ['Bankdrücken', 3, '6–10', 150], ['Rudern am Kabel', 3, '8–12', 120], ['Beinbeuger', 3, '10–15', 90], ['Seitheben', 2, '12–20', 90], ['Plank', 2, '30–60 s', 60]] },
      { name: 'Ganzkörper B', ex: [['Rumänisches Kreuzheben', 3, '8–12', 150], ['Latziehen', 3, '8–12', 120], ['Schulterdrücken (KH)', 3, '8–12', 120], ['Ausfallschritte (KH)', 2, '8–12', 90], ['Bizepscurls', 2, '10–15', 90], ['Wadenheben', 3, '10–15', 90]] },
      { name: 'Ganzkörper C', ex: [['Beinpresse', 3, '10–15', 150], ['Schrägbankdrücken (KH)', 3, '8–12', 120], ['Einarmiges Rudern (KH)', 3, '8–12', 90], ['Hip Thrust', 2, '8–12', 120], ['Trizepsdrücken am Kabel', 2, '10–15', 90], ['Wadenheben', 2, '10–15', 90], ['Crunch am Kabel', 2, '10–15', 60]] },
    ],
    'gym-4': [
      { name: 'Oberkörper A', ex: [['Bankdrücken', 3, '6–10', 150], ['Rudern am Kabel', 3, '8–12', 120], ['Schulterdrücken (KH)', 2, '8–12', 120], ['Latziehen', 3, '8–12', 120], ['Seitheben', 2, '12–20', 90], ['Trizepsdrücken am Kabel', 2, '10–15', 90]] },
      { name: 'Unterkörper A', ex: [['Kniebeuge', 3, '6–10', 150], ['Rumänisches Kreuzheben', 3, '8–12', 150], ['Beinpresse', 2, '10–15', 150], ['Beinbeuger', 2, '10–15', 90], ['Wadenheben', 3, '10–15', 90], ['Plank', 3, '30–60 s', 60]] },
      { name: 'Oberkörper B', ex: [['Latziehen', 3, '8–12', 120], ['Schrägbankdrücken (KH)', 3, '8–12', 120], ['Einarmiges Rudern (KH)', 3, '8–12', 90], ['Butterfly', 2, '10–15', 90], ['Seitheben', 2, '12–20', 90], ['Bizepscurls', 3, '10–15', 90]] },
      { name: 'Unterkörper B', ex: [['Hip Thrust', 3, '8–12', 120], ['Beinpresse', 3, '10–15', 150], ['Bulgarische Split Squats (KH)', 2, '8–12', 90], ['Beinbeuger', 3, '10–15', 90], ['Wadenheben', 3, '10–15', 90], ['Crunch am Kabel', 3, '10–15', 60]] },
    ],
    'gym-kurz': [
      { name: 'Kurz A', ex: [['Beinpresse', 2, '10–15', 90], ['Bankdrücken', 2, '6–10', 90], ['Rudern am Kabel', 2, '8–12', 90], ['Beinbeuger', 2, '10–15', 90], ['Plank', 2, '30–60 s', 60]] },
      { name: 'Kurz B', ex: [['Rumänisches Kreuzheben', 2, '8–12', 90], ['Latziehen', 2, '8–12', 90], ['Schrägbankdrücken (KH)', 2, '8–12', 90], ['Beinpresse', 2, '10–15', 90], ['Seitheben', 2, '12–20', 60]] },
    ],
  },
  equip: [['kh', 'Kurzhanteln'], ['kb', 'Kettlebell'], ['band', 'Bänder'], ['klimm', 'Klimmzugstange'], ['bank', 'Bank'], ['lh', 'Langhantel'], ['sling', 'Schlingentrainer']],
  // [Name, braucht, Stufe (0 leichter … 3 geübt), Wiederholungen, Pause, Zusatz: gap = nur Notlösung, sub = Ersatz für Ziehen von oben]
  slots: {
    kniebeuge: [
      ['Kniebeuge (LH)', 'lh rack', 1, '6–10', 150],
      ['Bulgarische Split Squats (KH)', 'kh', 2, '8–12', 90],
      ['Goblet Squat (KH)', 'kh', 1, '8–15', 120],
      ['Goblet Squat (KB)', 'kb', 1, '8–15', 120],
      ['Kniebeuge mit Band', 'band', 1, '10–20', 120],
      ['Bulgarische Split Squats (Körpergewicht)', '', 3, '8–20', 90],
      ['Split Squats (Körpergewicht)', '', 2, '8–20', 90],
      ['Kniebeuge (Körpergewicht)', '', 1, '8–20', 90],
      ['Kniebeuge auf den Stuhl (Körpergewicht)', '', 0, '8–20', 90],
    ],
    huefte: [
      ['Rumänisches Kreuzheben (LH)', 'lh', 1, '8–12', 150],
      ['Rumänisches Kreuzheben (KH)', 'kh', 1, '8–15', 120],
      ['Rumänisches Kreuzheben (KB)', 'kb', 1, '8–15', 120],
      ['Beinbeuger-Curl im Schlingentrainer', 'sling', 2, '6–15', 90],
      ['Rumänisches Kreuzheben mit Band', 'band', 1, '10–20', 120],
      ['Beinbeuger-Slider', '', 3, '5–12', 90],
      ['Einbeinige Glute Bridge (Körpergewicht)', '', 2, '8–20', 90],
      ['Glute Bridge (Körpergewicht)', '', 0, '8–20', 90],
    ],
    druecken_h: [
      ['Bankdrücken (LH)', 'lh rack bank', 1, '6–10', 150],
      ['Bankdrücken (KH)', 'kh bank', 1, '8–15', 120],
      ['Liegestütz im Schlingentrainer', 'sling', 3, '6–15', 120],
      ['Liegestütz mit Band', 'band', 3, '6–15', 120],
      ['Bankdrücken am Boden (KH)', 'kh', 1, '8–15', 120],
      ['Einarmiges Bankdrücken am Boden (KB)', 'kb', 2, '8–15', 90],
      ['Brustdrücken mit Band', 'band anker', 1, '10–20', 120],
      ['Liegestütz mit Füßen erhöht', '', 3, '6–20', 120],
      ['Liegestütz', '', 2, '6–20', 120],
      ['Liegestütz erhöht', '', 1, '6–20', 90],
      ['Wandliegestütz', '', 0, '8–20', 90],
    ],
    druecken_v: [
      ['Schulterdrücken (LH)', 'lh', 2, '6–10', 150],
      ['Schulterdrücken (KH)', 'kh', 0, '8–12', 120],
      ['Einarmiges Schulterdrücken (KB)', 'kb', 1, '8–15', 90],
      ['Schulterdrücken mit Band', 'band', 0, '10–20', 120],
      ['Pike Push-up mit Füßen erhöht', '', 3, '5–15', 120],
      ['Pike Push-up', '', 2, '5–15', 120],
      ['Pike Push-up mit Händen erhöht', '', 0, '6–15', 120],
    ],
    ziehen_h: [
      ['Rudern vorgebeugt (LH)', 'lh', 1, '8–12', 150],
      ['Einarmiges Rudern (KH)', 'kh', 0, '8–12', 90],
      ['Einarmiges Rudern (KB)', 'kb', 0, '8–15', 90],
      ['Rudern im Schlingentrainer', 'sling', 0, '8–20', 120],
      ['Rudern mit Band', 'band', 0, '10–20', 120],
      ['Rudern mit Rucksack', 'rucksack', 0, '8–20', 90],
      ['Handtuch-Rudern halten', '', 0, '20–40 s', 60, 'gap'],
    ],
    ziehen_v: [
      ['Klimmzüge', 'klimm', 3, '3–10', 150],
      ['Klimmzug mit Bandhilfe', 'klimm band', 2, '5–12', 150],
      ['Negative Klimmzüge', 'klimm', 2, '3–6', 150],
      ['Klimmzug mit Fußhilfe', 'klimm', 0, '6–12', 120],
      ['Latziehen mit Band', 'band anker', 0, '10–20', 120],
      ['Klimmzug im Schlingentrainer mit Fußhilfe', 'sling', 1, '6–15', 120],
      ['Einarmiges Latziehen mit Band', 'band', 0, '10–20', 90],
      ['Pullover am Boden (KH)', 'kh', 1, '10–15', 90, 'sub'],
      ['Pullover am Boden (KB)', 'kb', 1, '10–15', 90, 'sub'],
      ['Pullover am Boden mit Rucksack', 'rucksack', 0, '10–20', 90, 'sub'],
      ['Handtuch-Zug nach unten halten', '', 0, '20–40 s', 60, 'gap'],
    ],
    rumpf: [
      ['Beinheben an der Klimmzugstange', 'klimm', 3, '6–15', 90],
      ['Plank im Schlingentrainer', 'sling', 3, '20–45 s', 60],
      ['Seitliche Plank', '', 2, '20–45 s', 60],
      ['Plank', '', 1, '30–60 s', 60],
      ['Knie-Plank', '', 0, '20–45 s', 60],
    ],
    arme: [
      ['Bizepscurls (LH)', 'lh', 1, '8–15', 90],
      ['Bizepscurls (KH)', 'kh', 0, '10–15', 90],
      ['Bizepscurls (KB)', 'kb', 1, '10–15', 90],
      ['Bizepscurls mit Band', 'band', 0, '10–20', 90],
      ['Bizepscurls im Schlingentrainer', 'sling', 2, '8–15', 90],
      ['Enge Liegestütz', '', 2, '6–20', 90],
      ['Enge Liegestütz erhöht', '', 0, '6–20', 90],
    ],
    waden: [
      ['Wadenheben (KH)', 'kh', 2, '10–20', 90],
      ['Einbeiniges Wadenheben (Körpergewicht)', '', 1, '8–20', 60],
      ['Wadenheben (Körpergewicht)', '', 0, '10–25', 60],
    ],
  },
  // von leicht nach schwer: Vorschlag, sobald eine Stufe sitzt
  ladders: [
    ['Kniebeuge auf den Stuhl (Körpergewicht)', 'Kniebeuge (Körpergewicht)', 'Split Squats (Körpergewicht)', 'Bulgarische Split Squats (Körpergewicht)'],
    ['Glute Bridge (Körpergewicht)', 'Einbeinige Glute Bridge (Körpergewicht)', 'Beinbeuger-Slider'],
    ['Wandliegestütz', 'Liegestütz erhöht', 'Liegestütz', 'Liegestütz mit Füßen erhöht', 'Liegestütz mit Band'],
    ['Pike Push-up mit Händen erhöht', 'Pike Push-up', 'Pike Push-up mit Füßen erhöht'],
    ['Klimmzug mit Fußhilfe', 'Negative Klimmzüge', 'Klimmzüge'],
    ['Knie-Plank', 'Plank', 'Seitliche Plank'],
    ['Enge Liegestütz erhöht', 'Enge Liegestütz'],
    ['Wadenheben (Körpergewicht)', 'Einbeiniges Wadenheben (Körpergewicht)'],
  ],
  home: [
    ['Zuhause A', [['kniebeuge', 3], ['druecken_h', 3], ['ziehen_h', 3], ['huefte', 2], ['rumpf', 2], ['arme', 2]]],
    ['Zuhause B', [['huefte', 3], ['ziehen_v', 3], ['druecken_v', 3], ['kniebeuge', 2], ['druecken_h', 2], ['rumpf', 2], ['waden', 3]]],
  ],
  homeShort: [
    ['Zuhause Kurz A', [['kniebeuge', 2], ['druecken_h', 2], ['ziehen_h', 2], ['huefte', 2], ['rumpf', 2]]],
    ['Zuhause Kurz B', [['huefte', 2], ['ziehen_v', 2], ['druecken_v', 2], ['kniebeuge', 2], ['druecken_h', 2]]],
  ],
  swaps: {
    'Kniebeuge': ['Goblet Squat (KH)', 'Beinpresse'],
    'Bankdrücken': ['Brustpresse', 'Liegestütz erhöht'],
    'Rumänisches Kreuzheben': ['Rumänisches Kreuzheben (KH)', 'Hip Thrust'],
    'Schulterdrücken (KH)': ['Schulterpresse'],
    'Ausfallschritte (KH)': ['Beinpresse'],
    'Bulgarische Split Squats (KH)': ['Beinpresse'],
    'Schrägbankdrücken (KH)': ['Brustpresse'],
    'Einarmiges Rudern (KH)': ['Rudern am Kabel'],
    'Hip Thrust': ['Glute Bridge (Körpergewicht)', 'Beinbeuger'],
    'Latziehen': ['Klimmzug mit Fußhilfe'],
    'Plank': ['Knie-Plank', 'Dead Bug'],
    'Crunch am Kabel': ['Dead Bug'],
  },
  // [So geht's, häufiger Fehler]
  cues: {
    'Kniebeuge': ['Stange auf dem oberen Rücken, Füße etwa schulterbreit. Tief gehen, soweit der Rücken stabil bleibt, dann über den ganzen Fuß hochdrücken.', 'Fersen heben ab oder die Knie fallen nach innen.'],
    'Kniebeuge (LH)': ['Sicherheitsablagen knapp unter deine tiefste Position stellen. Rumpf anspannen, kontrolliert absenken, über den ganzen Fuß hochdrücken.', 'Ohne Sicherheitsablagen allein schwer trainieren.'],
    'Goblet Squat (KH)': ['Gewicht eng vor der Brust halten, zwischen die Knie absenken. Brust bleibt aufrecht.', 'Das Gewicht wandert nach vorne und zieht den Rücken rund.'],
    'Goblet Squat (KB)': ['Gewicht eng vor der Brust halten, zwischen die Knie absenken. Brust bleibt aufrecht.', 'Das Gewicht wandert nach vorne und zieht den Rücken rund.'],
    'Kniebeuge mit Band': ['Auf dem Band stehen, Enden auf Schulterhöhe halten. Gleichmäßig absenken und hochdrücken.', 'Das Band liegt nur unter den Zehen und kann wegrutschen.'],
    'Kniebeuge (Körpergewicht)': ['Hüfte nach hinten unten, 2–3 Sekunden absenken. Knie zeigen in Richtung Zehen.', 'Zu schnell und nur halb hinuntergehen.'],
    'Kniebeuge auf den Stuhl (Körpergewicht)': ['Stuhl an die Wand stellen, langsam hinsetzen, ohne Schwung aufstehen. Ein Kissen macht es leichter.', 'Auf den Stuhl fallen lassen.'],
    'Split Squats (Körpergewicht)': ['Schrittstellung halten, das hintere Knie gerade nach unten senken. Eine Hand an der Wand hilft beim Gleichgewicht.', 'Füße auf einer Linie, dadurch wackelig.'],
    'Bulgarische Split Squats (Körpergewicht)': ['Hinteren Fuß auf einem festen Stuhl oder einer Bank ablegen. Das vordere Bein macht die Arbeit.', 'Mit dem hinteren Bein hochdrücken.'],
    'Bulgarische Split Squats (KH)': ['Hinteren Fuß auf einem festen Stuhl oder einer Bank ablegen. Das vordere Bein macht die Arbeit.', 'Mit dem hinteren Bein hochdrücken.'],
    'Ausfallschritte (KH)': ['Schritt nach hinten, hinteres Knie Richtung Boden, über den vorderen Fuß zurück in den Stand.', 'Zu kurzer Schritt, die vordere Ferse hebt ab.'],
    'Beinpresse': ['Füße hüftbreit auf die Mitte der Platte. So tief, wie das Becken auf dem Polster bleibt.', 'Das Becken rollt unten ein oder die Knie werden oben hart durchgestreckt.'],
    'Beinbeuger': ['Polster knapp über der Ferse, Knie auf Höhe der Drehachse. Langsam zurücklassen.', 'Die Hüfte hebt vom Polster ab.'],
    'Wadenheben': ['Ferse tief sinken lassen, kurz halten, ganz hochdrücken und oben eine Sekunde bleiben.', 'Kurze, federnde Bewegungen.'],
    'Wadenheben (KH)': ['Mit dem Vorfuß auf eine Stufe, an der Wand festhalten. Tief sinken und ganz hochdrücken.', 'Mit Schwung wippen.'],
    'Wadenheben (Körpergewicht)': ['Mit dem Vorfuß auf eine Stufe, an der Wand festhalten. Tief sinken und ganz hochdrücken.', 'Mit Schwung wippen.'],
    'Einbeiniges Wadenheben (Körpergewicht)': ['Mit dem Vorfuß auf eine Stufe, an der Wand festhalten. Tief sinken und ganz hochdrücken.', 'Mit Schwung wippen.'],
    'Rumänisches Kreuzheben': ['Knie leicht gebeugt, Hüfte weit nach hinten schieben, Stange nah am Bein. Umkehren, sobald du den Zug hinten im Oberschenkel spürst.', 'Runder Rücken, weil zu tief gegangen wird.'],
    'Rumänisches Kreuzheben (LH)': ['Hüfte nach hinten schieben, Gewicht nah am Bein führen, Rücken lang lassen. Mit dem Gesäß wieder aufrichten.', 'Eine Kniebeuge daraus machen statt die Hüfte zu beugen.'],
    'Rumänisches Kreuzheben (KH)': ['Hüfte nach hinten schieben, Gewicht nah am Bein führen, Rücken lang lassen. Mit dem Gesäß wieder aufrichten.', 'Eine Kniebeuge daraus machen statt die Hüfte zu beugen.'],
    'Rumänisches Kreuzheben (KB)': ['Hüfte nach hinten schieben, Gewicht nah am Bein führen, Rücken lang lassen. Mit dem Gesäß wieder aufrichten.', 'Eine Kniebeuge daraus machen statt die Hüfte zu beugen.'],
    'Rumänisches Kreuzheben mit Band': ['Auf dem Band stehen, Enden kurz fassen, damit es schon unten spannt. Hüfte zurück, dann aufrichten.', 'Das Band ist zu lang und unten ohne Spannung.'],
    'Hip Thrust': ['Schulterblätter an der Bankkante, Kinn zur Brust. Hüfte strecken, bis der Körper gerade ist, kurz halten.', 'Oben ins Hohlkreuz drücken.'],
    'Glute Bridge (Körpergewicht)': ['Rückenlage, Fersen nah am Gesäß. Hüfte heben und oben zwei Sekunden anspannen.', 'Aus dem unteren Rücken statt aus dem Gesäß heben.'],
    'Einbeinige Glute Bridge (Körpergewicht)': ['Ein Fuß am Boden, das andere Bein gebeugt halten. Das Becken bleibt waagrecht.', 'Das Becken kippt zur Seite.'],
    'Beinbeuger-Slider': ['Rückenlage, Fersen auf dem Handtuch, Hüfte oben. Beine langsam ausstrecken und wieder heranziehen; anfangs nur das Ausstrecken.', 'Die Hüfte sinkt ab.'],
    'Beinbeuger-Curl im Schlingentrainer': ['Fersen in die Schlaufen, Hüfte heben und oben halten. Fersen zum Gesäß ziehen.', 'Die Hüfte sinkt beim Heranziehen ab.'],
    'Bankdrücken': ['Schulterblätter zusammen, Füße fest am Boden. Stange zur unteren Brust führen, dann hochdrücken; schwer nur mit Ablagen oder Hilfe.', 'Ellbogen ganz nach außen und Abprallen von der Brust.'],
    'Bankdrücken (LH)': ['Sicherheitsablagen knapp unter Brusthöhe einstellen. Schulterblätter zusammen, Stange kontrolliert zur unteren Brust.', 'Allein ohne Ablagen bis zum Limit drücken.'],
    'Bankdrücken (KH)': ['Schulterblätter zusammen, Hanteln neben die Brust senken, darüber zusammenführen.', 'Handgelenke knicken nach hinten.'],
    'Schrägbankdrücken (KH)': ['Lehne etwa 30 Grad. Hanteln neben die obere Brust senken und gerade hochdrücken.', 'Lehne zu steil, dann arbeitet fast nur die Schulter.'],
    'Brustpresse': ['Griffe auf Höhe der mittleren Brust einstellen, Schultern bleiben am Polster.', 'Schultern rollen beim Drücken nach vorne.'],
    'Butterfly': ['Arme leicht gebeugt, Griffe vor der Brust zusammenführen, langsam öffnen.', 'Zu weit nach hinten öffnen, bis es in der Schulter zieht.'],
    'Bankdrücken am Boden (KH)': ['Rückenlage, Knie gebeugt. Senken, bis der Oberarm den Boden sanft berührt, dann hochdrücken.', 'Ellbogen auf den Boden fallen lassen.'],
    'Einarmiges Bankdrücken am Boden (KB)': ['Rückenlage, Knie gebeugt. Senken, bis der Oberarm den Boden sanft berührt, dann hochdrücken.', 'Ellbogen auf den Boden fallen lassen.'],
    'Brustdrücken mit Band': ['Türanker auf Brusthöhe, Schritt nach vorne, gerade wegdrücken. Auf der Seite stehen, auf der dein Zug die Tür zudrückt.', 'Das Band zieht die Arme unkontrolliert zurück.'],
    'Liegestütz': ['Körper eine Linie, Ellbogen etwa 45 Grad zum Körper. Brust knapp über den Boden.', 'Hüfte hängt durch.'],
    'Liegestütz mit Füßen erhöht': ['Körper eine Linie, Ellbogen etwa 45 Grad zum Körper. Brust knapp über den Boden.', 'Hüfte hängt durch.'],
    'Liegestütz erhöht': ['Hände auf etwas Festem, je höher, desto leichter. Körper bleibt gerade, Brust zur Kante.', 'Ein rutschender Tisch oder Stuhl als Auflage.'],
    'Wandliegestütz': ['Armlang vor die Wand stellen, Brust zur Wand, wegdrücken. Füße weiter weg macht es schwerer.', 'Nur der Kopf geht nach vorne.'],
    'Liegestütz mit Band': ['Band über den oberen Rücken, Enden unter den Handflächen. Wie ein normaler Liegestütz.', 'Das Band rutscht Richtung Nacken.'],
    'Liegestütz im Schlingentrainer': ['Griffe unter den Schultern ruhig halten. Je aufrechter du stehst, desto leichter.', 'Die Griffe wandern nach außen.'],
    'Enge Liegestütz': ['Hände schulterbreit, Ellbogen nah am Körper. Körper bleibt eine Linie.', 'Ellbogen wandern nach außen.'],
    'Enge Liegestütz erhöht': ['Hände schulterbreit auf einer festen, hohen Kante, Ellbogen nah am Körper.', 'Die Auflage rutscht oder ist zu niedrig.'],
    'Schulterdrücken (KH)': ['Hanteln neben den Ohren, Rumpf fest, gerade nach oben drücken.', 'Ins Hohlkreuz ausweichen.'],
    'Schulterdrücken (LH)': ['Stange vom Schlüsselbein nach oben drücken, Kopf kurz zurücknehmen. Gewicht muss sauber vom Boden zur Schulter gehen.', 'Mit den Beinen Schwung holen und ins Hohlkreuz gehen.'],
    'Einarmiges Schulterdrücken (KB)': ['Kugel liegt am Unterarm, Handgelenk gerade. Rumpf fest und senkrecht hochdrücken.', 'Zur Seite lehnen.'],
    'Schulterpresse': ['Sitz so einstellen, dass die Griffe auf Schulterhöhe starten. Rücken am Polster lassen.', 'Der untere Rücken löst sich vom Polster.'],
    'Schulterdrücken mit Band': ['Auf dem Band stehen, Hände auf Schulterhöhe, gerade nach oben drücken.', 'Das Band läuft vor dem Gesicht oder hat Risse.'],
    'Pike Push-up': ['Hüfte hoch, Körper wie ein umgedrehtes V. Kopf schräg vor die Hände senken, zurückdrücken.', 'Die Hüfte sinkt und es wird ein normaler Liegestütz.'],
    'Pike Push-up mit Füßen erhöht': ['Hüfte hoch, Körper wie ein umgedrehtes V. Kopf schräg vor die Hände senken, zurückdrücken.', 'Die Hüfte sinkt und es wird ein normaler Liegestütz.'],
    'Pike Push-up mit Händen erhöht': ['Hände auf eine feste Kante, Hüfte hoch. Kopf Richtung Kante senken und wegdrücken.', 'Zu weit von der Kante stehen und die Hüfte absenken.'],
    'Seitheben': ['Arme leicht gebeugt, seitlich bis Schulterhöhe heben, langsam senken.', 'Mit dem Oberkörper Schwung holen.'],
    'Rudern am Kabel': ['Aufrecht sitzen, Griff zum Bauch ziehen, Schulterblätter zusammen.', 'Mit dem Oberkörper vor- und zurückschaukeln.'],
    'Rudern vorgebeugt (LH)': ['Hüfte zurück, Rücken lang, Stange zum Bauchnabel ziehen.', 'Mit jeder Wiederholung aufrichten.'],
    'Einarmiges Rudern (KH)': ['Eine Hand abstützen, Ellbogen Richtung Hüfte ziehen, langsam ablassen.', 'Den Oberkörper mitdrehen.'],
    'Einarmiges Rudern (KB)': ['Eine Hand abstützen, Ellbogen Richtung Hüfte ziehen, langsam ablassen.', 'Den Oberkörper mitdrehen.'],
    'Rudern im Schlingentrainer': ['Körper gerade nach hinten lehnen, Brust zu den Griffen. Je flacher, desto schwerer.', 'Hüfte hängt durch.'],
    'Rudern mit Band': ['Mit gestreckten Beinen sitzen, Band sicher um beide Fußsohlen. Ellbogen eng nach hinten ziehen, eine Sekunde halten.', 'Das Band liegt nur an den Zehen und kann abrutschen.'],
    'Rudern mit Rucksack': ['Vorgebeugt, Rücken lang, Rucksack an Griff oder Trägern zum Bauch ziehen. Mit Büchern oder Flaschen schwerer machen.', 'Zu leicht laden und mit Schwung reißen.'],
    'Handtuch-Rudern halten': ['Sitzend das Handtuch um einen Fuß legen, ziehen und mit dem Fuß dagegenhalten. Gleichmäßig weiteratmen.', 'Luft anhalten und pressen.'],
    'Latziehen': ['Brust hoch, Stange zum oberen Brustbein ziehen, Ellbogen nach unten.', 'Weit zurücklehnen oder hinter den Nacken ziehen.'],
    'Klimmzüge': ['Aus gestreckten Armen Brust Richtung Stange ziehen, langsam ablassen. Stange vorher belasten und prüfen.', 'Halbe Wiederholungen mit Schwung.'],
    'Klimmzug mit Bandhilfe': ['Band an der Stange befestigen, Knie oder Fuß hinein. Dünneres Band macht es schwerer.', 'Beim Absteigen schnalzt das Band hoch.'],
    'Negative Klimmzüge': ['Mit einem festen Hocker nach oben, dann 3–5 Sekunden ablassen.', 'Fallen lassen statt bremsen.'],
    'Klimmzug mit Fußhilfe': ['Füße auf einem festen Stuhl unter der Stange. Die Beine helfen nur so viel wie nötig.', 'Die Beine machen die ganze Arbeit.'],
    'Klimmzug im Schlingentrainer mit Fußhilfe': ['Unter den Griffen sitzen, Füße am Boden, Brust nach oben ziehen. Befestigung vorher mit vollem Gewicht prüfen.', 'Sich mit den Beinen hochdrücken.'],
    'Latziehen mit Band': ['Türanker oben, davor knien, Ellbogen zu den Rippen ziehen. Der Zug muss die Tür zudrücken, nicht öffnen.', 'Zu nah am Anker, dann fehlt unten die Spannung.'],
    'Einarmiges Latziehen mit Band': ['Eine Hand hält das Band oben ruhig, die andere zieht seitlich zur Schulter. Dann wechseln.', 'Der haltende Arm gibt nach.'],
    'Pullover am Boden (KH)': ['Rückenlage, Gewicht mit leicht gebeugten Armen über den Kopf senken und zurückholen. Leicht beginnen, sicher greifen.', 'Ins Hohlkreuz gehen, um tiefer zu kommen.'],
    'Pullover am Boden (KB)': ['Rückenlage, Gewicht mit leicht gebeugten Armen über den Kopf senken und zurückholen. Leicht beginnen, sicher greifen.', 'Ins Hohlkreuz gehen, um tiefer zu kommen.'],
    'Pullover am Boden mit Rucksack': ['Rückenlage, Gewicht mit leicht gebeugten Armen über den Kopf senken und zurückholen. Leicht beginnen, sicher greifen.', 'Ins Hohlkreuz gehen, um tiefer zu kommen.'],
    'Handtuch-Zug nach unten halten': ['Handtuch über dem Kopf straff auseinanderziehen, Ellbogen Richtung Rippen führen und halten. Weiteratmen.', 'Schultern zu den Ohren ziehen.'],
    'Plank': ['Unterarme am Boden, Bauch und Gesäß fest, ruhig atmen.', 'Hüfte hängt durch.'],
    'Knie-Plank': ['Wie die Plank, aber Knie am Boden. Von Schulter bis Knie eine Linie.', 'Das Gesäß schiebt nach oben.'],
    'Seitliche Plank': ['Ellbogen unter der Schulter, Hüfte hoch, Körper gerade. Leichter mit gebeugten Knien.', 'Die Hüfte sinkt oder dreht nach hinten.'],
    'Plank im Schlingentrainer': ['Füße in die Schlaufen, Unterarme am Boden, Bauch fest.', 'Ins Hohlkreuz sinken.'],
    'Beinheben an der Klimmzugstange': ['Knie oder Beine heben und das Becken dabei einrollen, langsam senken.', 'Pendeln.'],
    'Dead Bug': ['Rückenlage, unterer Rücken am Boden. Gegenüberliegenden Arm und Bein langsam strecken.', 'Der untere Rücken hebt ab.'],
    'Crunch am Kabel': ['Vor dem Kabel knien, Rippen Richtung Becken einrollen, langsam zurück.', 'Nur aus der Hüfte beugen.'],
    'Bizepscurls': ['Ellbogen bleiben am Körper, langsam ablassen.', 'Mit dem Rücken Schwung holen.'],
    'Bizepscurls (LH)': ['Ellbogen am Körper, Gewicht ohne Schwung heben, 2–3 Sekunden ablassen.', 'Ellbogen wandern nach vorne.'],
    'Bizepscurls (KH)': ['Ellbogen am Körper, Gewicht ohne Schwung heben, 2–3 Sekunden ablassen.', 'Ellbogen wandern nach vorne.'],
    'Bizepscurls (KB)': ['Ellbogen am Körper, Gewicht ohne Schwung heben, 2–3 Sekunden ablassen.', 'Ellbogen wandern nach vorne.'],
    'Bizepscurls mit Band': ['Auf dem Band stehen, Ellbogen fix, oben kurz halten.', 'Das Band zurückschnalzen lassen.'],
    'Bizepscurls im Schlingentrainer': ['Zurücklehnen, Handflächen nach oben, Hände zur Stirn ziehen. Körper bleibt gerade.', 'Mit der Hüfte nachhelfen.'],
    'Trizepsdrücken am Kabel': ['Ellbogen am Körper, Unterarme nach unten strecken, langsam zurück.', 'Mit den Schultern nach unten drücken.'],
  },
};
// Andere Schreibweisen derselben Übung
const TRAIN_ALIAS = { 'farmers walk': 'Farmer Carry (KH)', 'farmer’s walk': 'Farmer Carry (KH)', 'farmer walk': 'Farmer Carry (KH)', liegestütze: 'Liegestütz', 'push-ups': 'Liegestütz', 'push-up': 'Liegestütz', klimmzug: 'Klimmzüge', unterarmstütz: 'Plank', 'brustpresse maschine': 'Brustpresse', 'schulterpresse maschine': 'Schulterpresse' };
const trainName = (name) => TRAIN_ALIAS[String(name).toLowerCase()] || name;
const trainCue = (name) => TRAIN.cues[trainName(name)] || null;
const trainHas = (equip, need) => !need || need.split(' ').every((n) => equip.includes(n));
// Standard-Wiederholungen und Pause einer bekannten Übung
function trainStd(name) {
  const n = trainName(name);
  for (const k in TRAIN.slots) { const o = TRAIN.slots[k].find((x) => x[0] === n); if (o) return { reps: o[3], rest: o[4] }; }
  for (const k in TRAIN.gym) for (const p of TRAIN.gym[k]) { const o = p.ex.find((x) => x[0] === n); if (o) return { reps: o[2], rest: o[3] }; }
  return null;
}
// Beste Übung für eine Bewegung: vorhandene Geräte, höchstens die eigene Stufe
function trainPick(slot, equip, level) {
  let f = TRAIN.slots[slot].filter((o) => trainHas(equip, o[1]));
  if (f.some((o) => o[5] !== 'gap')) f = f.filter((o) => o[5] !== 'gap');
  return f.find((o) => o[2] <= level) || f.reduce((a, b) => (b[2] < a[2] ? b : a));
}
function trainHome({ equip = [], level = 1, short = false }) {
  const H = trainPick('ziehen_h', equip, level); const V = trainPick('ziehen_v', equip, level);
  return (short ? TRAIN.homeShort : TRAIN.home).map(([name, slots]) => {
    const list = slots.map(([k, n]) => {
      let o = trainPick(k, equip, level);
      if (k === 'ziehen_h' && H[5] === 'gap' && V[5] !== 'gap') o = V;
      if (k === 'ziehen_v' && H[5] !== 'gap' && (V[5] === 'gap' || (V[5] === 'sub' && short))) o = H;
      return [o, n];
    });
    if (!short && V[5] === 'sub' && H[5] !== 'gap' && list.some(([o]) => o === V)) list.push([H, 2]);   // Pullover ersetzt Ziehen von oben nur teilweise
    return { name, exercises: list.map(([o, n]) => ({ name: o[0], sets: n, reps: o[3], rest: short ? Math.min(o[4], exKind(o[0]).side ? 45 : 75) : o[4], gap: o[5] === 'gap' })) };
  });
}
function trainGym({ days = 3, short = false }) {
  return TRAIN.gym[short ? 'gym-kurz' : `gym-${days}`].map((p) => ({ name: p.name, exercises: p.ex.map(([name, sets, reps, rest]) => ({ name, sets, reps, rest })) }));
}
// Grobe Dauer: Aufwärmen, 40 s pro Satz (pro Seite), Pausen, Umbau
const trainMinutes = (p) => Math.round((360 + p.exercises.reduce((t, x) => t + x.sets * (40 * (exKind(x.name, x.reps).side ? 2 : 1) + x.rest) + 45, 0)) / 60);
// Nächste bzw. leichtere Stufe derselben Bewegung
function trainLadder(name, dir, equip) {
  const n = trainName(name); const l = TRAIN.ladders.find((x) => x.includes(n)); if (!l) return null;
  const opts = Object.values(TRAIN.slots).flat();
  for (let i = l.indexOf(n) + dir; i >= 0 && i < l.length; i += dir) { const o = opts.find((x) => x[0] === l[i]); if (!equip || trainHas(equip, o[1])) return l[i]; }
  return null;
}
