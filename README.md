# FretQuest

[Open FretQuest](https://derhorst.github.io/FretQuest/)

Erkennt live über das Mikrofon, welche Töne und Akkorde auf einer Gitarre gespielt werden – mit
beliebiger Stimmung und Kapodaster. Gedacht als Grundlage für ein Übungsprogramm, das prüft, ob
das Gespielte zum Erwarteten passt.

- reines TypeScript/JavaScript, keine Laufzeit-Abhängigkeiten, ES-Module
- Einzelton mit Cent-Abweichung (Stimmgerät), Mehrklang, Akkordname, Anschlag (Onset)
- Soll-Ist-Abgleich: „klingt gerade dieser Griff / dieser Akkord?“
- Stimmungen als Preset oder frei, Kapodaster auch als Teilkapo, Kammerton einstellbar
- Der Erkennungskern läuft ohne Browser (Node, Worker), die Mikrofon-Anbindung nutzt einen AudioWorklet

## Stand

Geprüft ist die Bibliothek bisher **nur mit synthetischen Saitenklängen**: 124 automatische Tests
sowie Demo und Nachspiel-Prototyp, in denen dieselben Klänge im Browser durch die echte
AudioWorklet-Strecke laufen. Mit
einer echten Gitarre am Mikrofon ist sie noch nicht erprobt. Raumhall, Nebengeräusche und der
Frequenzgang des Mikrofons werden die Schwellwerte verschieben; die wichtigsten sind als Optionen
einstellbar (`minLevelDb`, `minClarity`, `onset.threshold`, `tolerance`, `floorDb`).

## Ausprobieren

```bash
npm install
```

```bash
npm test
```

```bash
npm run demo
```

Die Demo läuft dann unter http://localhost:4173/. „Testsignal statt Mikrofon“ spielt synthetische
Griffe in der gewählten Stimmung ab, sodass sich alles auch ohne Gitarre nachvollziehen lässt. Für
das Mikrofon braucht der Browser `localhost` oder HTTPS.

## Schnellstart

```ts
import { GuitarListener } from 'fretquest';

const listener = new GuitarListener({ tuning: 'dropD', capo: 2 });

listener.on('note', (note) => console.log('Ton', note.name, note.positions));
listener.on('chord', (chord) => console.log('Akkord', chord?.symbol, chord?.shape));
listener.on('onset', (frame) => console.log('Anschlag bei', frame.time));

button.onclick = () => listener.start(); // Browser verlangen dafür eine Nutzeraktion
```

`start()` fragt nach dem Mikrofon und schaltet Echounterdrückung, Rauschfilter und automatische
Pegelregelung ab – die sind für Sprache gebaut und verfälschen ein Instrument.

### Ereignisse

| Ereignis  | Daten                   | Wann                                                         |
| --------- | ----------------------- | ------------------------------------------------------------ |
| `frame`   | `Frame`                 | jede Analyse, etwa 90-mal pro Sekunde                        |
| `onset`   | `Frame`                 | ein Ton oder Akkord wurde angeschlagen                       |
| `note`    | `TrackedNote`           | ein Einzelton beginnt (auch wenn derselbe Ton neu angeschlagen wird) |
| `noteend` | `TrackedNote`           | der Einzelton ist verklungen oder abgelöst                   |
| `chord`   | `DetectedChord \| null` | der gehaltene Akkord hat gewechselt                          |
| `error`   | `Error`                 | Fehler in der Audio-Strecke oder in einem Handler            |

### Das Wichtigste aus einem `Frame`

| Feld                        | Bedeutung                                                                    |
| --------------------------- | ---------------------------------------------------------------------------- |
| `time`                      | Zeit des jüngsten Samples auf der Uhr des `AudioContext` (`currentTime`)     |
| `levelDb`, `silent`         | Pegel in dBFS und ob er unter `minLevelDb` liegt                             |
| `onset`                     | Anschlag in diesem Frame                                                     |
| `pitch`                     | Einzelton: `name`, `midi`, `frequency`, `cents`, `clarity`, `positions`      |
| `notes`                     | gleichzeitig klingende Töne, tiefster zuerst                                 |
| `polyphonic`                | es klingt deutlich mehr als ein Ton                                          |
| `chord`                     | bester Akkord dieses Frames, ungeglättet                                     |
| `activeNote`, `activeChord` | entprellter Einzelton bzw. Akkord – das, was die Ereignisse melden           |
| `chroma`                    | geglättetes Tonklassenprofil (Index 0 = C)                                   |

## Stimmung und Kapodaster

```ts
import { Fretboard, TUNINGS } from 'fretquest';

new GuitarListener({ tuning: 'openG' }); // Preset, siehe Object.keys(TUNINGS)
new GuitarListener({ tuning: ['C2', 'G2', 'D3', 'G3', 'B3', 'D4'] }); // frei, tiefste Saite zuerst
new GuitarListener({ capo: [0, 2, 2, 2, 0, 0] }); // Teilkapo: ein Wert je Saite

listener.setTuning('dadgad'); // geht auch im laufenden Betrieb
listener.setCapo(3);
```

Presets: `standard`, `dropD`, `doubleDropD`, `dropC`, `halfStepDown`, `fullStepDown`, `dadgad`,
`openD`, `openE`, `openG`, `openA`, `openC`, `sevenString`, `baritone`, `bass`, `bass5`, `ukulele`.

Zwei Konventionen gelten überall:

- **Saiten** werden ab 0 von der tiefsten Saite aus gezählt, in der Reihenfolge der Stimmung.
- **Bünde** zählen wie in einer Tabulatur ab dem Kapodaster: Bund 0 ist die leere Saite mit Kapo.

Stimmung und Kapodaster wirken an drei Stellen: Die Erkennung sucht nur Töne, die auf dem Griffbrett
spielbar sind; jeder erkannte Ton bringt seine möglichen `positions` (Saite/Bund) mit; und Akkorde
tragen bei gesetztem Kapo zusätzlich den gegriffenen Namen: Ein G-Griff mit Kapo im 2. Bund ergibt
`symbol: "A"` und `shape: "G"`.

```ts
const board = new Fretboard({ tuning: 'standard', capo: 2 });
board.notesFromShape('320003'); // klingende MIDI-Töne des G-Griffs: A2 C#3 E3 A3 C#4 A4
board.positionsFor(57); // wo A3 liegt: Saite 0/Bund 15, Saite 1/Bund 10, Saite 2/Bund 5, Saite 3/Bund 0
board.midiAt(0, 3); // tiefste Saite, 3. Bund über dem Kapo: 45 (A2)
```

## Für ein Übungsprogramm: Soll-Ist-Abgleich

Blind mitzuschreiben, was gespielt wird, ist deutlich fehleranfälliger als zu prüfen, ob das
Erwartete klingt. Ein Übungsprogramm kennt das Erwartete – dafür gibt es zwei Abfragen, die sich
auf den jüngsten Frame beziehen:

```ts
// Genau dieser Griff (Töne als MIDI-Nummern oder Namen):
const expected = listener.fretboard.notesFromShape('x32010');
const result = listener.match(expected);
result.hit; // alle Töne da?
result.coverage; // Anteil der gefundenen Töne
result.notes; // je Ton: present, score, cents
result.extra; // deutlich hörbare Töne, die nicht erwartet waren

// Dieser Akkord, egal in welcher Lage:
listener.matchChord('Am').hit;
```

Optionen: `minCoverage` (z. B. `0.8`, wenn fünf von sechs Saiten genügen), `strict` (zusätzliche Töne
lassen den Abgleich scheitern), `tolerance` in Cent, `floorDb`.

Ein Treffer im Takt ergibt sich aus Anschlag plus Abgleich:

```ts
let target = { notes: board.notesFromShape('022100'), time: 12.0 }; // Zeit auf der AudioContext-Uhr
let struck = false;

listener.on('onset', (frame) => {
  if (Math.abs(frame.time - target.time) < 0.1) struck = true;
});
listener.on('frame', (frame) => {
  if (struck && frame.time < target.time + 0.3 && listener.match(target.notes).hit) award(target);
});
```

`frame.time` läuft auf derselben Uhr wie ein Playback im selben `AudioContext`
(`new GuitarListener({ audioContext })`). Die Verzögerung des Eingangs selbst steckt nicht darin;
`listener.inputLatency` liefert, was der Browser dazu meldet. Das ist oft unvollständig – ein
Rhythmusspiel sollte den Spieler einmal kalibrieren lassen. Läuft die Begleitung über Lautsprecher,
hört das Mikrofon sie mit: Kopfhörer oder ein Audio-Interface vermeiden das.

## Nachspielen einer Guitar-Pro-Datei (Prototyp)

```bash
npm run player
```

Beim Öffnen von Songs, Tonleitern, Noten oder Akkorden startet das Mikrofon automatisch. Erlaube den Zugriff im Browser und klicke bei Bedarf auf **Mikrofon aktivieren**. Mit **Mikrofon stoppen** oder beim Verlassen der Übung schaltest du es aus. Im Hauptmenü bleibt es aus.

Auf http://localhost:4173/player/ führt **Tonleitern üben** zu elf Tonleitern in allen zwölf Tonarten für Gitarre in Standardstimmung. Über **Ändern** wählst du Grundton, Richtung, Umfang, Tempo und Teilstücke. Jede Änderung startet eine neue Übung. Für die Notenerkennung Mikrofon starten oder das Testsignal wählen.

Ein Klick auf **Als Nächstes** pausiert die Wiedergabe und zeigt den Griff der
angezeigten Note oder des Akkords aus der Tabulatur. Kreise stehen für Leersaiten,
Kreuze für ausgelassene Saiten. Links stehen die Bünde ab dem Kapo. Die Zahlen in den Griffpunkten zeigen die Finger der Greifhand (1 bis 4 vom Zeigefinger bis zum kleinen Finger, D für Daumen). Grün markiert Fingersätze aus der Datei, Gelb berechnete Vorschläge. Ein Fragezeichen bedeutet, dass kein geeigneter Vorschlag gefunden wurde.
Schließe das Diagramm mit Escape oder **Schließen** und setze die Wiedergabe
über **Abspielen** fort.

Unter **Einstellungen** findest du Einzähler, Metronom, Stummschaltung der eigenen Spur und Latenzmessung.
Bei einer lokalen Aufnahme oder YouTube zählt der Player beim Start von vorn einen Takt ein. Mit **Stopp** brichst du das Einzählen ab. Nach einer Pause geht es direkt weiter.
Bei externer Begleitung entfallen die Optionen der synthetischen Spur.
Unter **Debug & Testsignal** kannst du das Mikrofon durch simulierte Anschläge ersetzen.
Die Testtasten erscheinen dann im Spielfeld. **Beenden** schaltet das Testsignal aus.
**Automatisch mitspielen** bewertet im Tempo- und Punktemodus standardmäßig die simulierten MIDI-Anschläge direkt. Aktiviere **Audioerkennung testen**, um das synthetische Signal durch dieselbe Erkennung wie beim Mikrofon zu schicken.
Beim Öffnen eines Menüs pausiert die Wiedergabe. Über **Abspielen** geht es weiter.
**Statistik** zeigt die detaillierte Auswertung.

Unter **Song nachspielen** lädt der Prototyp eine Guitar-Pro-Datei (GP3 bis GP7, auch
MusicXML) und zeigt die Tabulatur; über jedem Akkord steht sein Name. Stimmung und Kapodaster
kommen aus der gewählten Spur. `player/beispiel-kapo.gp` ist eine kleine Testdatei mit Kapo und
Bass-Spur. Es gibt drei Modi.

- **Warten, bis es stimmt:** Das Stück wartet an jeder Note. Ein falscher Anschlag wird benannt
  („gehört A#2, erwartet A2“, bei Akkorden „Es fehlt: G3“), der Cursor bleibt stehen. Ein Klick
  auf eine Note springt dorthin.
- **Im Tempo mitspielen:** alphaTab spielt das Stück mit Einzähler, wahlweise langsamer, mit
  Metronom und mit stummer eigener Spur. Jede Note wird als im Takt, zu früh, zu spät, falsch
  oder ausgelassen gewertet und in der Tabulatur markiert; Anschläge ohne Note zählen als
  zusätzlich. Wiederholungen werden so oft gewertet, wie sie gespielt werden.

- **Auf Punkte spielen** bewertet einen ganzen Durchlauf im Tempo und speichert die Top 10 lokal.

Das Laden, Darstellen, Abspielen und das Notenmodell übernimmt [alphaTab](https://alphatab.net)
(MPL-2.0, nur Entwicklungsabhängigkeit dieses Repos). Die wichtigsten Module sind unten aufgeführt.

| Teil                  | Aufgabe                                                                             |
| --------------------- | ----------------------------------------------------------------------------------- |
| `src/practice.ts`     | `WaitModePractice` und `TempoModePractice`: bewerten Frames gegen eine Zielliste, kennen alphaTab nicht |
| `player/src/score.ts` | alphaTab-Partitur → Griffbrett, Ziellisten (notiert und wie gespielt) und Akkordnamen |
| `player/src/clock.ts` | koppelt die Position des Stücks an die Uhr, die die Mikrofon-Frames stempelt        |
| `player/src/calibration.ts` | Klickspur und Auswertung der Latenz-Messung                                   |
| `player/src/main.ts` | Verbindet Wiedergabe, Eingabe, Taktposition und Übungszustand |
| `player/src/scale-panel.ts` | Tonleiterauswahl, Teilstücke und Übergabe der Übung an den Player |
| `player/src/scales.ts` | Tonfolgen, Tempoautomatik und Bestwerte |
| `player/src/scale-grid.ts` | Übersicht und Auswahl der Bestleistungen |
| `player/src/menus.ts` | Öffnen und Pausieren für Einstellungs- und Übungsdialoge |
| `player/src/test-signal.ts` | Synthese der Testanschläge |
| `player/theme.css` und `player/practice.css` | Gemeinsame Farben und Typografie sowie Layout der Spielansicht |

### Erweiterungen

Die Oberfläche nutzt TypeScript und native HTML-Dialoge. Ein neuer Einstellungsdialog
wird über einen Button mit `data-dialog` und der ID des Dialogs angebunden.
Die Notenerkennung bleibt unabhängig vom DOM. Neue Tonleitern gehören in die
Intervalltabelle in `scales.ts`. Auswahl und Rekordtabelle lesen dieselbe Tabelle.
Die Bezeichnungen sind Teil der gespeicherten Rekordschlüssel. Bei einer Umbenennung
müssen die bestehenden Schlüssel migriert werden.

### Auf Punkte spielen

„Auf Punkte spielen“ auswählen und von vorn abspielen. Jeder Einzelton und jeder
Akkord zählen als je ein Ziel. Ein Treffer im Takt bringt 100 Punkte, ein früher oder später
Treffer 50. Falsche und ausgelassene Ziele geben keine Punkte. Jeder zusätzliche Anschlag kostet
25 Punkte. Der angezeigte Gesamtwert beträgt mindestens null.

Die zehn besten abgeschlossenen Läufe mit Datum bleiben im lokalen Browserspeicher. Stück,
gespielte Notenfolge, Spur, Tempo und Eingangsart bestimmen die Liste. Das Testsignal hat seine
eigene Wertung. Ein Tempowechsel startet die Wertung neu. Löschen der Websitedaten entfernt die
Bestenlisten. Die Berechnung steht in `player/src/ranking.ts`.

### Warten

```ts
import { GuitarListener, WaitModePractice } from 'fretquest';

const targets = [{ notes: [40] }, { notes: [43] }, { notes: [40, 47, 52] }]; // klingende MIDI-Töne
const practice = new WaitModePractice(listener, targets);

listener.on('frame', (frame) => {
  for (const event of practice.process(frame)) {
    if (event.type === 'hit') console.log('richtig', event.index, 'im', event.attempts, 'Versuch');
    if (event.type === 'miss') console.log('falsch, gehört', event.heard, 'es fehlt', event.missing);
    if (event.type === 'finished') console.log(event.hits, 'Treffer,', event.misses, 'Fehlversuche');
  }
});
```

### Im Tempo

```ts
import { TempoModePractice } from 'fretquest';

const targets = [{ notes: [40], time: 0 }, { notes: [43], time: 0.5 }]; // time: Sekunden im Stück
const practice = new TempoModePractice(listener, targets);

listener.on('frame', (frame) => {
  const songTime = positionOfThePieceAt(frame.time - inputLatency); // Sekunden im Stück
  for (const event of practice.process(frame, songTime, playbackSpeed)) {
    if (event.type === 'hit') console.log(event.timing, Math.round(event.offset * 1000), 'ms');
    if (event.type === 'wrong') console.log('falsch, gehört', event.heard);
    if (event.type === 'missed') console.log('ausgelassen', event.index);
    if (event.type === 'extra') console.log('zusätzlicher Anschlag', event.heard);
  }
});
practice.stats; // onTime, early, late, wrong, missed, extra, meanOffset
```

Ein Anschlag gilt der nächstgelegenen offenen Note innerhalb von ±250 ms und ist bis ±90 ms im
Takt. Beide Fenster zählen in den Sekunden des Spielers: Bei halbem Tempo bleiben es 90 ms.

Die Zeitkopplung im Prototyp: alphaTab meldet seine Position etwa alle 64 ms; `SongClock` leitet
daraus den Startzeitpunkt des Stücks auf der Uhr des `AudioContext` ab, der auch die Frames
stempelt. Was dann noch fehlt, ist die Verzögerung von Ausgabe und Eingang.

### Latenz messen

„Latenz messen“ im Tempo-Modus spielt 16 Klicks. Die ersten vier hört man nur an, bei den zwölf
folgenden schlägt man jeweils eine Saite an (welche, ist egal). Der Median der Verzögerungen wird
als Latenz-Ausgleich übernommen und im Browser gespeichert; ein paar verpatzte Anschläge ändern
ihn nicht. Bei weniger als sechs erkannten Anschlägen oder mehr als ±60 ms Streuung gibt es kein
Ergebnis, sondern die Bitte, noch einmal zu messen.

Die Klicks kommen aus einem zweiten, unsichtbaren alphaTab, also über denselben Weg wie später
die Begleitung. Damit steckt alles in der Messung, was der Tempo-Modus ausgleichen muss:
Audio-Ausgabe, Kopfhörer (bei Bluetooth leicht 200 ms), Mikrofon und Anschlagserkennung. Wer
Ausgabegerät oder Mikrofon wechselt, misst neu. `player/src/calibration.ts` enthält die
Auswertung.

### So wird bewertet

- Jedes Ziel braucht einen **neuen Anschlag**; ein lang klingender Ton erfüllt keine Wiederholung.
- **Einzeltöne** entscheidet die Tonhöhenerkennung: schnell (unter 100 ms) und oktavgenau.
- **Akkorde** werden erst 180 ms nach dem Anschlag endgültig geprüft, weil die tiefen Töne vorher
  nicht sauber getrennt sind. Kommt im Tempo-Modus der nächste Anschlag früher, zählt der erste
  Eindruck.
- **Nachklingende Saiten** stören nicht: Dominiert ein Ton, der schon vor dem Anschlag klang,
  entscheidet der Soll-Ist-Abgleich.
- Ziele mit `legato: true` (Hammer-on, Pull-off, Legato-Slide) brauchen keinen Anschlag.
- Haltebögen und Pausen erzeugen kein Ziel, Dead Notes werden übersprungen.

Die **Akkordnamen** über der Tabulatur benennen den klingenden Akkord: Ein G-Griff mit Kapo im
2. Bund heißt dort „A“. Namen, die die Datei selbst mitbringt, bleiben unverändert.

Noch nicht enthalten: eine Schleife über ausgewählte Takte und die Bewertung von Bendings und
Vibrato. Im Wartemodus folgen die Ziele der Notation, jede Stelle
kommt dort einmal.

## Ohne Browser

`GuitarAnalyzer` ist die Erkennung ohne Audio-Anbindung. Er nimmt Mono-Samples aus beliebiger
Quelle und liefert die fertigen Frames:

```ts
import { GuitarAnalyzer } from 'fretquest';

const analyzer = new GuitarAnalyzer({ sampleRate: 48000, tuning: 'standard', capo: 0 });
for (const frame of analyzer.push(float32Samples)) {
  if (frame.noteStarted) console.log(frame.noteStarted.name);
}
analyzer.match(['E2', 'B2', 'E3']);
```

Die Bausteine sind auch einzeln exportiert: `PitchDetector`, `Spectrum`, `estimateNotes`,
`matchNotes`, `detectChord`, `identifyChord`, `parseChord`, `OnsetDetector`.

## Wie es funktioniert

| Aufgabe   | Verfahren                                                                                             |
| --------- | ----------------------------------------------------------------------------------------------------- |
| Einzelton | McLeod-Methode (normierte Differenzfunktion über FFT-Autokorrelation), verfeinert über mehrere Perioden |
| Mehrklang | Spektralgipfel über einer lokalen Rauschschwelle; je spielbarem Ton eine Obertonsumme; stärksten Ton nehmen, seinen glatten Anteil abziehen, wiederholen |
| Akkord    | Tonklassenprofil der gefundenen Töne gegen Akkordschablonen, der Basston entscheidet Mehrdeutigkeiten (Am7 / C6) |
| Anschlag  | positiver Spektralfluss eines kurzen 20-ms-Fensters gegen seinen gleitenden Median                     |
| Abgleich  | je erwartetem Ton: Grundton vorhanden (bei tiefen Tönen genügen 2. und 3. Oberton)                     |

Tiefe Akkordtöne liegen enger beieinander, als ein kurzes Fenster trennen kann. Deshalb wird der
Bereich unter 600 Hz zusätzlich mit doppelt so langem Fenster auf einem heruntergetakteten Signal
analysiert.

Nach einem Akkordwechsel gilt zweierlei. Erstens beginnen die Analysefenster am Anschlag: Der
vorige Akkord steckt sonst so lange im Spektrum, wie das Fenster lang ist, und würde in den neuen
hineingelesen. Zweitens klingen Saiten weiter, die der neue Griff nicht anschlägt (nach Em die
tiefe E-Saite unter einem D). Bringt ein Anschlag mindestens drei Töne, zählt als nachklingend,
was unter dem tiefsten neuen Ton liegt, schon vorher da war und nicht lauter geworden ist. Diese
Töne tragen `ringing: true` und bleiben beim Akkordnamen außen vor. Ein einzelner Ton über
klingenden Saiten gilt als Zupfmuster; dort zählt alles.

Warum JavaScript und nicht WebAssembly: Ein Analyseschritt braucht rund 0,4 ms, bei 94 Schritten pro
Sekunde also wenige Prozent eines Kerns. Die Zeit steckt fast ganz in drei FFTs. WebAssembly würde
einen Build-Schritt und eine zweite Sprache kosten, ohne dass man es merkt; falls es später doch
nötig wird, sind `fft.ts` und `decimator.ts` die Stellen dafür.

### Gemessen (synthetische Saiten, 48 kHz)

| Größe                                        | Wert                    |
| -------------------------------------------- | ----------------------- |
| Anschlag erkannt nach                        | unter 30 ms             |
| Einzelton gemeldet nach                      | unter 90 ms             |
| erwarteter Griff bestätigt (`match`) nach    | unter 120 ms            |
| Akkordname stabil (`chord`-Ereignis) nach    | bis 200 ms aus der Stille, bis 300 ms nach einem anderen Akkord |
| Stimmgerät-Abweichung                        | unter 3 Cent            |

## Grenzen

- **Oktavverdopplungen** in `notes`: Ein Ton, der genau auf einem Oberton eines tieferen liegt (Oktave,
  Oktave plus Quinte), wird meist dem tieferen zugeschlagen. Für den Akkordnamen ist das egal; wer
  einzelne Saiten prüfen will, nimmt `match`.
- **Eine Oktave zu tief gespielt** besteht `match`, weil der tiefere Ton alle Teiltöne des erwarteten
  enthält. `strict: true` fängt das ab, verbietet dann aber auch nachklingende Saiten. Für
  einstimmige Linien ist der Vergleich mit `frame.pitch` bzw. dem `note`-Ereignis genauer.
- **Dichte Griffe in tiefer Lage** (offenes G, Barré-F) liefern in `notes` gelegentlich einen Ton, der
  nicht gespielt wurde; der Akkordname bleibt davon in den Tests unberührt.
- **Direkt nach einem Anschlag** (70 ms aus der Stille, 120 ms über einem klingenden Akkord) bleibt
  der bisherige Akkord stehen, und `notes` ist unzuverlässig.
- **Nachklingende Saiten** werden nur unterhalb des tiefsten neuen Tons erkannt. Weiter oben lässt
  sich am Pegel nicht unterscheiden, ob eine Saite nachklingt oder neu angeschlagen wurde; sie
  zählt dann zum Akkord.
- **Bendings und Vibrato** folgt `pitch` stufenlos, `notes` und `match` rasten auf Halbtöne ein.
- Verzerrte E-Gitarre, Hall und Störgeräusche sind nicht getestet.

## Entwicklung

```bash
npm run build
```

```bash
npm run typecheck
```

Die Tests laufen direkt auf den TypeScript-Quellen (Node ab 22.18); `npm test` baut vorher, weil
der Player-Adapter die gebaute Bibliothek importiert. `test/synth.ts` erzeugt die
Saitenklänge: abklingende, leicht inharmonische Teiltöne mit Anschlaggeräusch, wahlweise mit
schwachem Grundton wie über ein kleines Mikrofon.

## Meine Songs
 
**Song nachspielen** öffnet die Bibliothek. Unter **+ Song hinzufügen** eine Notendatei und optional eine Aufnahme oder einen YouTube-Link auswählen. Titel und Interpret kommen zuerst aus Guitar Pro, dann aus Audiotags oder Dateinamen. **Bearbeiten** ändert nur den Bibliothekseintrag.

Spielbare Guitar-Pro-Dateien werden beim Öffnen zusammen mit der gewählten Spur lokal
in IndexedDB gespeichert. Nach dem Laden einer Aufnahme oder eines YouTube-Videos
ersetzt die erste Zuordnung den Eintrag ohne Aufnahme. Weitere Aufnahmen und Videos
erhalten eigene Einträge. Gleiche Dateiinhalte teilen sich den Speicherplatz.

Über **Meine Songs** auf der Startseite oder im Player eine Zuordnung anklicken.
Die Tabulatur und die letzte gewählte Spur werden geladen. Lokale Aufnahmen werden
aus dem Browserspeicher geöffnet. Für YouTube speichert der Player die Video-ID und
verbindet sich beim Öffnen mit YouTube. Die Wiedergabe startet über **Abspielen**.

**Entfernen** löscht die Zuordnung und ihre ungenutzten lokalen Kopien. Originaldateien,
Taktmarken und Highscores bleiben erhalten. Die Bibliothek gilt für dasselbe Browserprofil
und dieselbe Adresse einschließlich Port. Beim Löschen der Websitedaten geht sie verloren.
Für frühere Sitzungen mit ausschließlich gespeicherten Taktmarken die Originaldateien
einmal erneut öffnen.

## Synchronisation mit lokalen Aufnahmen

1. Im Player die Guitar-Pro-Datei laden und **Aufnahme öffnen** wählen. MP3, FLAC und
   OGG funktionieren, wenn der Browser den enthaltenen Codec abspielen und dekodieren kann.
2. Bei einem neuen Dateipaar beginnt die Analyse automatisch. Für bereits gespeicherte
   Paare startet **Automatisch synchronisieren** eine neue Berechnung. Manuell fixierte
   Marken bleiben erhalten. **Prüfen** springt zur nächsten gelben oder roten Marke.
   Grün bedeutet gute lokale Übereinstimmung. Die Farben sind Schätzungen.
3. Über **Anhören** kontrollieren und bei Bedarf die Taktnummer auf den ersten Schlag
   ziehen. Alternativ einen Takt wählen und **Hier fixieren** oder **Zeit setzen**
   verwenden. Blaue Marken sind fixiert. Der Abgleich wird nach einer Korrektur neu
   berechnet. **Lösen** entfernt eine einzelne Marke. **Raster zurücksetzen** löscht
   alle Marken des Dateipaars und erlaubt die rein manuelle Bearbeitung.
4. Zum Mitspielen Kopfhörer aufsetzen. Im Tempo- und Punktemodus bestimmt die Aufnahme
   die Zeit für Notencursor und Bewertung. Die Mikrofonkalibrierung bleibt separat.
   Im Tempo-Modus springt ein Klick auf eine Note oder Pause an die entsprechende
   Stelle der Aufnahme. Bei Wiederholungen zählt der zeitlich nächste Durchlauf.
   **Markierung** verschiebt nur die optische Anzeige pro Dateipaar. Positive Werte
   zeigen die Note früher, negative später. Voreingestellt sind +40 ms.
   **Zurück zu MIDI** trennt die Aufnahme.

Die Marken werden bei Änderungen automatisch im lokalen Browserspeicher abgelegt.
Nach einem Neustart das Dateipaar unter **Meine Songs** auswählen. Der Player erkennt sie am Dateiinhalt. Die Audiodatei bleibt lokal und
wird für die Wellenform vollständig im Arbeitsspeicher dekodiert.

### Automatischer Abgleich

Ein Web Worker analysiert mittels WebAssembly die Energie in fünf Oktaven und erfasst
Anschläge anhand von Pegeländerungen. Er speichert die zwölf Tonklassen und die
Anschlagstärke alle 50 ms lokal in IndexedDB, sofern verfügbar. Für die Referenz
verwendet der Player alle Notensysteme in Abspielreihenfolge inklusive Wiederholungen.
Schlagzeugspuren liefern Anschläge. Der Build kompiliert `player/spectrum.wat` mit
`wabt`. Die ausgelieferte Anwendung benötigt keinen externen Analysedienst.

Dynamic Time Warping sucht innerhalb eines begrenzten Zeitbereichs einen passenden
Verlauf zwischen den manuellen Marken. Der Player übernimmt daraus Taktanfänge und
Ende und interpoliert dazwischen. Ein zweiter Durchlauf vergleicht die klingenden
Tonklassen an 32 Stellen je Takt sowie an den Anschlägen. Er optimiert benachbarte
Taktgrenzen gemeinsam anhand der Akkordfolge, der Anschläge und des lokalen Tempos.
Fixierte Marken, Anfang, Ende und als unsicher erkannte Wiederholungen bleiben dabei
unverändert. Korrekturen über 100 ms werden zur Prüfung markiert.
Bei langen Intros, sehr ähnlichen Riffs, stark
abweichenden Arrangements oder einer anderen Tonart können auch grüne Marken falsch
liegen. In solchen Fällen zuerst markante Abschnittsanfänge fixieren. Zusätzliche
Strophen oder fehlende Wiederholungen müssen in der Partitur angepasst werden.

## Mit YouTube mitspielen

Nach dem Laden der Tabulatur **YouTube** öffnen, den Link zu einem eigenen oder
freigegebenen Video einfügen und **Video laden** wählen. Erst dabei lädt die Seite
die [YouTube IFrame Player API](https://developers.google.com/youtube/iframe_api_reference).
Für die Wiedergabe werden eine Internetverbindung und ein einbettbares Video mit
fester Länge benötigt. Ein Zeitparameter im Link wird ignoriert, damit gespeicherte
Marken dieselbe Zeitbasis haben.

1. Im **Synchronisationsassistenten** eine Vorlage wählen. Mit **Guitar Pro** wird
   die Taktfolge einschließlich Wiederholungen und Tempowechseln zunächst auf die
   Videolänge skaliert. Bei einer **lokalen Aufnahme** übernimmt die Vorschau deren
   gespeicherte Taktzeiten. So bleibt ein längerer Videoabspann ohne Einfluss.
2. Falls nötig das Video am ersten Schlag pausieren und Takt 1 bestätigen.
   **Zum Vorschlag** springt zum geschätzten Vergleichstakt. Die Position im Video
   korrigieren und **Hier bestätigen** wählen. Eine Bestätigung verschiebt das
   Raster, zwei passen das Tempo an. Weitere Bestätigungen korrigieren einzelne
   Abschnitte. Erst **Vorschlag übernehmen** speichert das Ergebnis. Gelbe Marken
   sind Schätzungen, blaue Marken bleiben bei der Neuberechnung fixiert.
3. **Zeitleiste ausblenden** schafft Platz für die mitlaufenden Noten. Kopfhörer
   verhindern, dass das Mikrofon die Begleitung mitbewertet.
4. Zum Wechsel auf MIDI **Video schließen** drücken.

YouTube übernimmt die Wiedergabe. Der Player verwendet dessen Zeit und verfügbare
Geschwindigkeiten. Die Taktmarken werden pro Video-ID und Partitur im Browser
gespeichert. Der Tempo-Modus unterstützt Mikrofonfeedback. Die YouTube-Steuerung
erlaubt freie Sprünge, daher sind Highscores deaktiviert. Für Wellenform und
automatische Synchronisation eine lokale Audiodatei öffnen.

### Lokale Vorlagen

Die Auswahl enthält gespeicherte Marken derselben Guitar-Pro-Datei im selben
Browser unter derselben Adresse. Eine Audiodatei muss dafür nicht erneut geöffnet
werden. Ältere Analysen ohne Dateinamen erscheinen mit einer kurzen Kennung.
Erneutes Öffnen der lokalen Aufnahme ergänzt ihren Namen. Die YouTube-Zuordnung
enthält eine Kopie der Taktzeiten und verändert die lokale Analyse nicht.

Das Verfahren vergleicht keine YouTube-Audiosignale. Eine andere Songstruktur,
etwa eine zusätzliche Strophe, lässt sich durch einen Zeitversatz allein nicht
ausgleichen. Außerhalb des Videos liegende Vorschläge werden ausgelassen.

### Abweichende Aufnahmen

Die Reihenfolge der Takte und Wiederholungen stammt aus der Partitur. Bei starken
lokalen Tempoabweichungen zeigt der Player einen Prüfhinweis. Die Synchronisation
ändert nur Zeitpositionen. Alle Takte bleiben im Cursorverlauf und in der Bewertung.
Bei alten Zuordnungen mit ausgelassenen Takten bleiben manuelle Marken erhalten.
Lokale Aufnahmen werden beim Öffnen neu analysiert. Bei YouTube die aktualisierte
lokale Vorlage erneut übernehmen.

### Wiederholungen und Wiedereinstieg

Bei mehreren auffällig gestauchten oder gedehnten Takten sucht der Player nach
ähnlichen Gruppen von einem bis acht Takten. Er prüft die nächste unterscheidbare
Phrase anhand von Tonklassen und Anschlägen in der lokalen Aufnahme. Erst wenn die
neue Position deutlich besser passt, verteilt er die Zeit innerhalb der Wiederholung
neu. Dabei erhält jeder Takt eine positive Dauer. Manuelle Marken haben Vorrang.

**Zur unsicheren Wiederholung** springt zum ersten betroffenen Takt. Die roten
Marken sind Näherungen. Liegen in der Aufnahme weniger Wiederholungen vor, kann
der Cursor hier schneller laufen als der hörbare Puls. Die Markierung bleibt
bei der Übernahme in die YouTube-Vorlage erhalten. Um eine alte Analyse zu
aktualisieren, die lokale Aufnahme öffnen, **Automatisch synchronisieren** wählen
und die aktualisierte Vorlage im Video-Assistenten übernehmen.

Eine zusätzliche Anschlagsanalyse im 5-ms-Raster verschiebt automatische Marken
um höchstens rund 45 ms zum nächsten deutlichen Anschlag. Geschätzt wird nur bei
einem notierten Anschlag am Taktanfang. Ein kleiner zeitlicher Abstand zu einem
Anschlag sagt allein nichts darüber aus, ob der richtige Takt getroffen wurde.

## Fehlende Wiederholungen ergänzen

Nach der automatischen Synchronisation im Aufnahme-Editor **Fehlende Wiederholungen ergänzen**
öffnen. Der Player sucht in unsicheren Abschnitten nach wiederkehrenden Taktmustern und
schätzt anhand des Tempos, wie viele Durchgänge in der Aufnahme fehlen.
Bei Bedarf unter **Abschnitt selbst wählen** den gesamten betroffenen Bereich der Partitur
(einschließlich Endtakt) und die Anzahl der fehlenden Takte angeben.

Der Player merkt sich für jede Kombination aus Tabulatur und Aufnahme, ob du
**Wiederholungen ergänzen** oder **Beim Original bleiben** gewählt hast.
Beim Öffnen entsteht die Übungsfassung automatisch, sofern die Abschnitte noch passen.
**Original wiederherstellen** speichert auch für das nächste Öffnen das Original. Mit
**Kurz vor den Übergang** und **Anhören** die Schnittstelle prüfen. Bei abweichendem Gesang
oder anderen Arrangements kann trotz passender Taktlänge ein hörbarer Schnitt bleiben.
**Original wiederherstellen** gibt die gespeicherten Marken wieder zur Bearbeitung frei.

Lokale Dateien bleiben unverändert. Der Browser erstellt eine temporäre WAV-Fassung
(bis 512 MB PCM). Bei YouTube können die Marken einer analysierten lokalen Aufnahme
übernommen werden. Der eingebettete Player springt für die Wiederholung zurück.
Dabei sind kurze Ladepausen und zeitliche Abweichungen möglich.

### Tempoautomatik für Tonleitern

Im Modus **Im Tempo mitspielen** sind Starttempo und Zieltempo von 30 bis 240 BPM
und die Steigerung von 1 bis 210 BPM einstellbar. Voreingestellt sind 50, 160 und 5 BPM.
Ein Ziel unter dem Starttempo wird auf das Starttempo angehoben.

**Abspielen** wählen. Nach jeder Runde folgen 1,8 Sekunden Pause
und bei aktiviertem Einzähler das Einzählen. Zwei fehlerfreie Runden in Folge erhöhen
das Tempo bis höchstens zum Zieltempo. Bei Fehlern beginnt die Serie beim aktuellen Tempo
von vorn. Nach zwei sauberen Runden am Ziel endet die Übung.

Schon eine vollständige Mikrofonrunde mit allen Tönen im Takt und ohne zusätzliche Anschläge
zählt für das **Besttempo**. Es bleibt im lokalen Browserspeicher je Grundton, Tonleiter,
Oktavumfang und Richtung erhalten. Auch festes Tempo und Punktemodus zählen.
Testsignal und Wartemodus sind ausgeschlossen.

### Besttempo-Übersicht und Teilstücke

Auf der Startseite und im Tonleitertrainer öffnet **Besttempo-Übersicht** eine Tabelle
mit allen Grundtönen und Tonleitern. Jede Zelle zeigt das höchste fehlerfrei gespielte
Tempo der vollständigen Tonleiter über alle Richtungen und Umfänge. Mit einem Klick
lädst du die Variante des Rekords. Bei einem Strich gelten die aktuell gewählte
Richtung und der Umfang. Die Übung beginnt im eingestellten Starttempo.
Ohne Mikrofon dient der Start im Tempo-Modus zum Anhören.

Mit **Teilstück wiederholen** wählst du die erste und letzte Tonstufe inklusive
sowie die Zahl der Durchgänge pro Runde. Stufe 1 ist der tiefste Grundton.
Bei **Auf und ab** teilen sich benachbarte Durchgänge den unteren Wendepunkt.
Die Tempoautomatik bewertet alle Durchgänge zusammen als eine Runde.
Der Filter **Nur aktuelle Übungsvariante** vergleicht dieselben Einstellungen
über alle Grundtöne und Tonleitern. Bei Teilstücken ist er zunächst aktiviert.

### Noten finden

Im Hauptmenü **Noten finden** wählen. Im Minutenmodus oder in zehn Aufgaben ohne Zeitlimit suchst du auf der markierten Saite
den passenden Bund. Wähle Stammtöne, alle Töne oder einen einzelnen Ton wie C.
Bei einem einzelnen Ton deckt das Spiel die Bünde 1 bis 12 ab und fragt zuerst jede
Saite einmal ab. Die Saiten sind wie in der Tabulatur angeordnet. B entspricht H.

Beim Klick prüft das Spiel die genaue Position. Das Mikrofon verwendet die
Einzeltonerkennung mit Oktave. Dieselbe Tonhöhe auf einer anderen Saite kann ebenfalls
als Treffer gelten. Der Bestwert wird pro Stimmung, Tonwahl und Bundbereich lokal gespeichert.
Klicks und Mikrofontreffer zählen für dieselbe Runde. Ein Treffer bringt bis zu 100 Punkte,
jeder Fehlversuch zieht davon 25 ab. **Lösung zeigen** setzt die Punkte dieser Aufgabe auf null.

### Akkorde üben

Im Hauptmenü **Akkorde üben** wählen. Das Spiel setzt eine sechssaitige Gitarre
in Standardstimmung ohne Kapo voraus. Übe einen Einzelakkord,
abwechselnd zwei ausgewählte Griffe oder zufällige Wechsel. Die Übersicht zeigt den
aktuellen Griff und den nächsten Akkord. Zahlen in den Griffpunkten stehen für
die Finger der Greifhand.

Bei aktivem Mikrofon den aktuellen Griff in einem Zug anschlagen. Der Player
wartet auf die Tonhöhen des angezeigten Griffs und prüft auch deutlich hörbare
zusätzliche Töne. Dämpfe beim Wechsel nachklingende Saiten ab. Die Hinweise auf
einzelne Saiten werden aus fehlenden Tonhöhen abgeleitet. Die tatsächliche
Fingerwahl lässt sich damit nicht feststellen.

Der erste richtige Griff startet die Uhr und das Metronom bei 45 BPM. Vier fehlerfreie
Wechsel hintereinander erhöhen das Tempo um 5 BPM bis maximal 150 BPM. Ein Fehler
setzt die Serie zurück. Der Klick ist eine Orientierung, die Anschlagszeit wird nicht
bewertet. Nutze Kopfhörer oder schalte den Ton ab und folge den vier Lichtpunkten.

**1 Minute** zählt ab dem zweiten richtigen Griff 100 Punkte abzüglich 25 pro
Fehlversuch am jeweiligen Griff, mindestens null. Nur vollständig gespielte
Mikrofonrunden speichern den Rekord pro Übung und Akkordauswahl.
**Endlos** läuft bis zum Stoppen ohne Rekord. In beiden Modi merkt sich
**Wechsel auffrischen** die Fehler und Treffer pro Richtung im Browser und bietet
die schwierigsten zuerst an. Ältere Runden ohne gespeicherte Einzelwechsel können
nicht nachträglich ausgewertet werden. **Debug & Testsignal** bleibt ohne Einträge.

## Im Heimnetz spielen

Mit installiertem mkcert über `npm run lan -- 192.168.1.42` starten. Die IP bei Bedarf durch die eigene LAN-Adresse ersetzen. Auf dem Zielgerät https://192.168.1.42:4173/player/ öffnen. Für HTTPS nur das öffentliche Zertifikat `rootCA.pem` aus dem von `mkcert -CAROOT` angezeigten Ordner auf eigene Geräte übertragen und dort als vertrauenswürdig einrichten. Den privaten Schlüssel niemals weitergeben. Die Bibliothek bleibt je Browser und Adresse getrennt.

## Lokaler Abgleich und spätere Community

Beim Öffnen eines Paars aus Tabulatur und Aufnahme erstellt der Player einen Suchdatensatz.
Ältere Paare einmal öffnen, damit sie ebenfalls als Vergleich dienen. Die bisherigen Taktmarken
bleiben dabei erhalten. Im Bereich **Lokaler Abgleich** zeigt der Stern den besten Vorschlag.
Die Prozentzahl bewertet Abdeckung, Dichte und Sicherheit der Marken. Sie ist weder eine
gemessene Trefferwahrscheinlichkeit noch eine Nutzerbewertung.

- Dateiinhalt und YouTube-ID identifizieren exakte Aufnahmen. Das lokale Audiosignal wird
  zusätzlich in 100-ms-Fenstern verglichen. Der Vergleich prüft alle drei Songabschnitte
  und sucht Versätze bis ±2 Sekunden. Bei YouTube wird kein Audio ausgelesen.
- Für verschiedene GP-Dateien zählt die Tonklassen- und Anschlagsfolge pro halbem Takt
  einschließlich gespielter Wiederholungen. Abweichende Taktanzahlen werden abgelehnt.
- Automatische Übernahme erfordert dieselbe GP-Datei, eine sehr ähnliche Aufnahme,
  keinen erkannten Versatz und eine konsistente Karte. Andernfalls bleiben
  **Marken übernehmen** und die eigene Analyse zur Auswahl. Eigene feste Marken
  werden nur mit Bestätigung ersetzt. Zurücksetzen löscht die Vergleichsmarken.
- Der Abgleich ist für verschiedene Kodierungen ausgelegt. Liveversionen, Remixe,
  Schnitte oder Tempoänderungen benötigen meist eine neue Analyse.

Die Datenbank `guitar-detect.songs` (Version 2) enthält Dateien, Zuordnungen,
Bestwerte, Taktmarken und den lokalen Suchindex. Bisherige Werte aus localStorage
werden beim Start übernommen. Der temporäre Analyse-Cache ist separat.
Bibliothek und persönliche Daten bleiben pro Browser und Ursprung getrennt.

### Schnittstellen

- `LibraryProvider` und `setLibraryProvider` in `player/src/song-store.ts` kapseln die Bibliothek.
- `RecordProvider` in `player/src/shared.ts` versorgt die synchrone Ansicht der Bestwerte
  und Taktmarken über `initRecords`. Latenz und Kalibrierung sind gerätespezifisch.
- `MatchProvider.find` in `player/src/matching.ts` liefert Vergleichsdaten der Version 1.
  `Editor.matchProviders` enthält aktuell nur den lokalen Anbieter.
  `CommunityProvider` definiert zusätzlich das Einreichen und Bewerten.
  Eine spätere API muss die Einwilligung einholen, Fingerprints serialisieren,
  Antworten und Stimmen validieren und die Zahl der Ergebnisse begrenzen.
  Als Suchschlüssel eignen sich zunächst Hash-Präfixe. Originaldateien, persönliche
  Bestwerte und lokale Dateinamen gehören nicht in die öffentliche Suche.
  Der lokale Vergleich bleibt auch bei Ausfall eines weiteren Anbieters verfügbar.

### Statisch bereitstellen

`npm run pages` erzeugt `pages-dist/` für das Hosting unter einem Projektpfad.
Nur dieses Verzeichnis veröffentlichen. Die Testaufnahmen und die lokale Bibliothek
sind darin nicht enthalten. Es ist kein Backend und kein API-Schlüssel erforderlich.

Der LAN-Server baut den Player beim Start und nach Änderungen an Quellcode, HTML, CSS, WebAssembly oder Build-Konfiguration automatisch neu. Bis zum erfolgreichen Abschluss bleibt der vorherige Stand erreichbar. Offene Seiten bei Bedarf neu laden, damit laufende Übungen ungestört bleiben.

## Notendateien und Drag-and-drop

In **Meine Songs** oder **Song hinzufügen** die Notendatei und eine optionale
Aufnahme zusammen oder nacheinander ablegen. Im Player öffnet sich ein abgelegtes
Paar sofort. Eine einzelne Aufnahme wird der aktuellen Tabulatur zugeordnet.

Unterstützt werden Guitar Pro, MusicXML (.xml, .musicxml, .mxl), TablEdit (.tef),
Capella XML (.capx, .capxml), alphaTex (.atex, .alphatex) und MIDI (.mid, .midi).
Für Noten ohne Tabulatur versucht der Player, die erste Notenzeile einer Spur
auf eine Gitarre in Standardstimmung mit 24 Bünden zu legen. Griffvorschläge
sind nicht auf Handgröße und Lagenwechsel optimiert. Vorhandene Tabs haben Vorrang.

Der MIDI-Import für Format 0 und 1 benötigt eine musikalische Zeitbasis.
Er erzeugt pro Spur und Instrumentenkanal eine Tabulatur auf einem Sechzehntelraster.
Schlagzeug auf Kanal 10 und vollständig unspielbare oder teilweise außerhalb des
Tonumfangs liegende Kanäle entfallen. Gleichzeitige Anschläge bilden einen Griff.
Überlappende Noten enden spätestens beim nächsten Anschlag, Tempo- und Taktwechsel
werden am Taktanfang unterstützt. Controller, Pedal und Pitch-Bends werden nicht übernommen.

## ASCII-Tabs, Chord Sheets und ChordPro

Unter **Meine Songs → Song hinzufügen** den Text einfügen oder eine UTF-8-Datei auswählen
(`.txt`, `.tab`, `.crd`, `.cho`, `.chopro`, `.chordpro`, `.chords`, `.pro`).
Notendatei und MP3 können auch gemeinsam abgelegt werden. Mit **Speichern & öffnen**
startet bei fehlender Synchronisation die Audioanalyse.

- ASCII-Tabs benötigen sechs Zeilen von der hohen zur tiefen Saite. Spalten bestimmen Anschlag und Dauer. Taktstriche auf allen Saiten gleich setzen. Hammer-ons, Pull-offs und Slides direkt zwischen Bundzahlen schreiben. Ein angehängtes x2 wiederholt den Sechszeilenblock.
- Akkordblätter können Akkorde über Textzeilen oder Taktstriche wie `| Am G | C |` enthalten. Akkorde im selben Takt teilen sich die Zeit gleichmäßig. Bei identischen Akkordfolgen übernimmt der Import die Takteinteilung aus mehrtaktigen Zeilen desselben Blatts. Sonst gilt ohne Taktstriche ein Takt pro Akkord.
- Bei ChordPro stehen Akkorde in eckigen Klammern im Text. Unterstützt werden unter anderem `{title: Übung}`, `{artist: Demo}`, `{tempo: 90}`, `{capo: 2}` und eigene Griffe wie `{define: Am frets x 0 2 2 1 0}`. Bei abweichender Stimmung mit `{tuning: D A D G B E}` passende Griffe selbst definieren.

Der Player schätzt den Rhythmus zunächst in 4/4 bei standardmäßig 90 BPM.
Für den automatischen Abgleich die komplette zur Aufnahme passende Fassung mit ausgeschriebenen
Wiederholungen verwenden. Bei abweichendem Aufbau die Taktmarken im Wellenformeditor korrigieren.

## Svelte UI and GitHub Pages

Open the repository folder in a Dev Containers client and choose **Reopen in Container**.
The Node 22 image includes Git. The repository, including its .git directory, is bind-mounted
at `/workspaces/FretQuest`. Dependencies live in a separate volume. The first launch
runs `npm ci` and `npm run build`. Run `npm run player` and open
`http://localhost:4173/player/` through the forwarded port.
Run `npm ci` again after changing the lockfile.

The home page, language picker, course map and note game live in `player/ui`.
The exercise engine and other screens continue to use TypeScript. Svelte components
use the existing translations and storage keys. Add new Svelte entry points to
`player/build-ui.mjs`. Keep all asset URLs relative to the document or module.
Run `npm run typecheck` for TypeScript and Svelte diagnostics, then `npm test`.

To publish, select **GitHub Actions** in **Settings → Pages** on the GitHub repository.
Push the project root (including the lockfile and workflow) to main or run the workflow
manually. Only the generated `pages-dist/` artifact is deployed. `npm run pages`
produces the same static site locally. The root redirects to `./player/`.
Keep the bundled alphaTab files in the exported node_modules directory.
Songs, practice data and language preferences remain in browser storage per origin.
Moving from a LAN address to GitHub Pages does not transfer that data.
