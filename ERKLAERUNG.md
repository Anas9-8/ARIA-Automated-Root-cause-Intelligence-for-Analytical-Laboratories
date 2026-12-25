# ARIA: einfach erklärt

## Was macht das Projekt?

Ein Analysegerät im Labor misst jeden Tag viele Blutproben. ARIA passt auf, ob das Gerät noch richtig misst. Dafür gibt es zwei Wege: Kontrollproben mit bekanntem Wert und den Mittelwert der Patienten.

## Schritt für Schritt

1. Das Labor misst eine Kontrollprobe. Der richtige Wert ist bekannt.
2. Sechs feste Regeln prüfen den Wert und die Werte davor. Beispiel: Ein Wert ist mehr als 3 Standardabweichungen weg. Dann heißt es stoppen.
3. Danach werden Patienten gemessen. Nach jedem Patienten rechnet ARIA den Mittelwert der letzten 50 aus.
4. An normalen Tagen bewegt sich dieser Mittelwert kaum. Bewegt er sich zu weit, sagt ARIA: jetzt kontrollieren.
5. Ein Mensch sieht den Grund und entscheidet.

## Warum diese Werkzeuge?

- **Westgard-Regeln:** Viele Labore arbeiten damit, und jeder kann sie nachrechnen.
- **Mittelwert der Patienten:** Er kostet keine extra Probe und passt zwischen den Kontrollen auf.
- **Python und pandas:** Damit kann man Tabellen einfach lesen und rechnen.
- **FastAPI:** macht aus den Funktionen eine Web-Schnittstelle.
- **JavaScript im Browser:** So läuft die Demo ohne Server und ohne Kosten.
- **BPMN:** Der Plan zeigt, wer wann was entscheidet.

## 10 Fragen im Vorstellungsgespräch

**1. Was ist eine Westgard-Regel?**

Eine feste Regel für Kontrollwerte im Labor. Zum Beispiel 1-3s: Ein Wert liegt mehr als 3 Standardabweichungen vom Sollwert weg.

**2. Warum reichen Kontrollproben nicht, und was hilft der Mittelwert?**

Kontrollproben werden nur ein paar Mal am Tag gemessen. Dazwischen kann das Gerät falsch messen. Einzelne Patienten sind sehr verschieden, aber der Mittelwert von 50 ist fast immer gleich. Bewegt er sich, liegt es wahrscheinlich am Gerät.

**3. Wie gut funktioniert das?**

Ein Fehler von 2 mmol/L Natrium wurde an 398 von 400 erfundenen Tagen gefunden. Bei 1 mmol/L waren es nur 226. Kleine Fehler übersieht die Methode oft.

**4. Was macht ein sehr kranker Patient mit dem Mittelwert?**

Sehr hohe und sehr niedrige Werte werden weggelassen. Sonst könnte ein einziger Patient einen falschen Alarm auslösen.

**5. Welchen Fehler gab es?**

Die Regel R-4s hat zuerst zwei Werte nacheinander verglichen. Beim Vergleich mit der Quelle (westgard.com) fiel auf: Das Original vergleicht zwei Kontrollproben im selben Lauf, eine über +2 SD und eine unter −2 SD. Das ist jetzt richtig, und ein Test passt darauf auf.

**6. Ist das künstliche Intelligenz?**

Nein. Es sind feste Regeln und ein Mittelwert. Im Labor ist das gut, denn jeder kann das Ergebnis nachrechnen.

**7. Sind die Daten echt?**

Nein. Ein Skript erzeugt sie. Echte Labordaten sind vertraulich.

**8. Haben Sie das Verfahren erfunden?**

Nein. Es heißt PBRTQC und wird in Laboren erprobt. Ich habe es einfach nachgebaut und ehrlich gemessen.

**9. Was fehlt für ein echtes Labor?**

Grenzen für jeden Test, eine Verbindung zum Laborsystem (LIMS), Anmeldung und eine Validierung.

**10. Welchen Teil hat KI geschrieben?**

Ein großer Teil des Codes entstand mit KI-Werkzeugen. Ich habe die Aufgabe festgelegt, und Tests prüfen das Ergebnis. Die Teile und ihre Grenzen kann ich erklären.

## Vorführung in 2 Minuten

1. Die Seite öffnen und den Rundgang starten. Das Problem nennen: Misst das Gerät noch richtig?
2. „Fehler zwischen zwei Kontrollen“ wählen. Die Linie wächst Patient für Patient, dann wird die Ampel gelb: Kontrolle jetzt.
3. „Ein Wert springt heraus“ zeigen: Welche Regel war es?
4. Eigene Werte eingeben: 1,1 1,2 1,3 1,4. Alle sind klein, trotzdem heißt es stoppen.
5. Ehrlich enden: Die Daten sind erfunden, kleine Fehler werden oft übersehen.
