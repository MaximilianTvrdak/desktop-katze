# 🐾 Desktop-Katze

Eine kleine Pixel-Katze, die auf deinem Windows-Desktop lebt. Sie läuft über die Taskleiste, springt auf Fenster, klettert an Fensterkanten hoch, lugt hinter Fenstern hervor, lässt sich streicheln, hochheben und füttern, schaut beim Zocken zu und freut sich über Kills und Siege.

![Fellfarben](previews/1_fellfarben.png)

## ⬇️ Herunterladen & installieren (Windows 10/11)

1. **[Desktop-Katze herunterladen](../../releases/latest/download/Desktop-Katze-Setup.exe)**
2. Die heruntergeladene Datei **Desktop-Katze-Setup.exe** doppelklicken.
   Fragt der Browser, ob du die Datei behalten willst, klicke auf **„Behalten“**.
3. Erscheint **„Der Computer wurde durch Windows geschützt“**, klicke auf **„Weitere Informationen“** und dann auf **„Trotzdem ausführen“**.
   Das erscheint bei jeder App ohne kostenpflichtiges Zertifikat.
4. Auf **Installieren** klicken. Fertig: Die Katze spaziert auf den Bildschirm und startet ab jetzt automatisch mit Windows.

Ohne Installation: [portable Version (ZIP)](../../releases/latest/download/Desktop-Katze-portabel.zip) entpacken und `Desktop-Katze.exe` starten.

## 🐱 Bedienung

| Was | Wie |
|---|---|
| Streicheln | Maus über der Katze hin und her bewegen |
| Hochheben & werfen | Katze mit der linken Maustaste ziehen |
| Menü (Füttern, Wollknäuel, Laserpointer …) | Rechtsklick auf die Katze oder auf das Katzen-Symbol unten rechts neben der Uhr |
| Aussehen ändern (Fell, Mütze, Schal, Name, Größe) | Menü → **Aussehen & Einstellungen …** |
| Katze rufen / ausblenden | **Strg + Alt + K** / **Strg + Alt + H** |
| Beenden | Rechtsklick auf das Katzen-Symbol unten rechts → **Beenden** |

**Spiele (z. B. Fortnite):** im Spiel den Anzeigemodus auf **„Fenster-Vollbild“** stellen, damit die Katze über dem Spiel zu sehen ist.

**Deinstallieren:** Windows-Einstellungen → Apps → Desktop-Katze → Deinstallieren.

## 🔒 Datenschutz

Alles läuft nur auf deinem PC. Die App sendet nichts ins Internet, speichert keine Tastatureingaben und keine Bildschirminhalte. Sie merkt sich nur, *dass* getippt oder geklickt wurde. Im Spiel-Modus liest sie Spielmeldungen wie „ELIMINATED“ direkt auf dem PC.

---

<details>
<summary>Für Entwickler</summary>

- Start im Entwicklungsmodus: `npm install` und dann `npm start`
- Tests: `npm test`
- Windows-Build (unter Linux, braucht NSIS): `npm run dist` erzeugt `dist/Desktop-Katze-Setup-*.exe` und die ZIP
- Neue Katzen-Sprite-Sheets: siehe `NANO-BANANA-PROMPTS.md`, Import mit `python3 tools/import_sheet.py <bild> <skin>`, danach `python3 tools/build_manifest.py`
</details>
