# ARIA: einfach erklärt

## Was macht das Projekt?

Ein Labor misst jeden Tag Kontrollproben. Bei diesen Proben ist der richtige Wert bekannt. ARIA prüft, ob das Gerät noch richtig misst. Die Antwort ist: freigeben, beobachten oder stoppen.

## Schritt für Schritt

1. Das Programm liest Kontrollwerte aus einer CSV-Datei.
2. Es rechnet aus, wie weit jeder Wert vom Sollwert weg ist. Die Einheit heißt Standardabweichung (SD).
3. Sechs feste Regeln suchen nach Problemen. Beispiel: Ein Wert ist mehr als 3 SD weg. Dann heißt es stoppen.
4. Das Programm vergleicht auch Bedingungen: Sind die Werte bei warmem Raum im Durchschnitt niedriger?
5. Die Seite zeigt das Ergebnis, die verletzte Regel und die Punkte im Diagramm.

## Warum diese Werkzeuge?

- **Python und pandas:** Damit kann man Tabellen einfach lesen und gruppieren.
- **FastAPI:** Es macht aus den Python-Funktionen eine Web-Schnittstelle.
- **JavaScript im Browser:** So läuft die Demo ohne Server und ohne Kosten.
- **Docker:** Das Projekt startet damit auf jedem Rechner gleich.
- **GitHub Actions:** Die Tests laufen bei jeder Änderung automatisch.

## 10 Fragen im Vorstellungsgespräch

**1. Was ist eine Westgard-Regel?**

Eine feste Regel für Kontrollwerte im Labor. Zum Beispiel 1-3s: Ein Wert liegt mehr als 3 SD vom Sollwert weg.

**2. Warum sechs Regeln und nicht eine?**

Jede Regel findet ein anderes Problem. 1-3s findet einen Ausreißer. 10x findet eine langsame Verschiebung: Zehn Werte liegen auf derselben Seite.

**3. Ist das künstliche Intelligenz?**

Nein. Es sind feste Regeln. Im Labor ist das gut, denn jeder kann das Ergebnis nachrechnen.

**4. Sind die Daten echt?**

Nein. Ein Skript erzeugt sie. Echte Labordaten sind vertraulich.

**5. Findet ARIA die Ursache eines Fehlers?**

Nur einen Hinweis. Es vergleicht Durchschnitte. Ein Muster ist noch kein Beweis.

**6. Warum läuft es nicht mehr auf AWS?**

Die kostenlose Zeit war vorbei. Die Demo braucht keinen Server. Darum läuft sie jetzt im Browser.

**7. Woher wissen Sie, dass die Browser-Version richtig rechnet?**

Ein Test vergleicht sie mit der Python-Version. Alle 72 Messreihen haben das gleiche Ergebnis.

**8. Was haben Sie entfernt und warum?**

Eine Simulation von Ursachen und eine Datenbank. Sie waren schwer zu erklären und haben das Ergebnis nicht verändert.

**9. Was fehlt für ein echtes Labor?**

Anmeldung, ein Protokoll der Freigaben, eine Prüfung mit echten Daten und eine Validierung nach den Regeln des Labors.

**10. Welchen Teil hat KI geschrieben?**

Ein großer Teil des Codes entstand mit KI-Werkzeugen. Tests prüfen das Ergebnis.

## Vorführung in 2 Minuten

1. Seite öffnen und kurz das Problem nennen: Misst das Gerät heute richtig?
2. „Messung abspielen“ drücken. Die Proben werden gemessen, die Kugeln erscheinen, die Ampel zeigt das Ergebnis.
3. Auf die rote Regel klicken. Die Punkte im Diagramm werden markiert.
4. Eigene Werte eingeben: 1,1 1,2 1,3 1,4. Alle sind klein, trotzdem heißt es stoppen. Die Regel 4-1s findet die Verschiebung.
5. Ehrlich schließen: Daten künstlich, kein Einsatz im echten Labor.
