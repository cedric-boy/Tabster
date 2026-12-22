# Tabster Scanner

Eine kleine Web-App für selbstgemachte Spielkarten mit QR-Code: QR-Code der Karte
mit der Handykamera scannen, ein kurzer Countdown läuft (Songtitel und Link
bleiben dabei versteckt), danach öffnet sich der Song in Spotify.

Reines HTML, CSS und JavaScript – kein Build-Schritt, keine Internet-Abhängigkeiten
außer Spotify selbst. Der QR-Decoder ([jsQR](https://github.com/cozmo/jsQR),
Apache-2.0) liegt lokal in `vendor/`.

Online: <https://tabster-scanner.netlify.app/> (GitHub Pages: <https://cedric-boy.github.io/Tabster/>)

## So wird gespielt

1. **Karte scannen** tippen und den QR-Code in den Rahmen halten.
2. Der Countdown läuft – mit **Abbrechen** stoppen oder mit **Sofort abspielen** abkürzen.
3. Nach dem Countdown öffnet sich Spotify von selbst, ohne Fingertipp.
   Auf Android-Chrome startet direkt die Spotify-App; auf iPhone und am Computer
   öffnet sich der https-Link (`open.spotify.com`) ohne Rückfrage im Browser
   bzw. in der Spotify-App, wo das System den Link übernimmt. Falls nichts
   aufgeht, auf **In Spotify öffnen** tippen.
4. Zurück in der App: **Nächste Karte**.

Warum öffnet Spotify nicht immer in der App? Browser lassen eine Seite eine App
nicht per Timer ohne Fingertipp starten: Ohne aktuellen Fingertipp zeigen sie
eine Rückfrage („Spotify öffnen?“) oder blockieren das Öffnen. Android-Chrome
übergibt einen `spotify:`-Link aber ohne Rückfrage an die App, wenn er in
dieselbe 15-Sekunden-Kette wie eine Navigation mit Fingertipp fällt. Deshalb
lädt **Karte scannen** die Seite mit Fingertipp neu (`?scan=…`) und startet dann
die Kamera; der Timer nutzt den `spotify:`-Link nur innerhalb dieses Fensters
(etwa 12 Sekunden nach dem Tipp). Dauert das Scannen länger, öffnet er den
https-Link. Bei Countdown 0 Sekunden läuft alles sofort.

Über das Zahnrad lassen sich einstellen:

- Länge des Countdowns (0–15 Sekunden, Standard 5)
- ob „Nächste Karte“ direkt die Kamera startet

Ohne Kamera geht es auch: **Foto vom QR-Code wählen** liest ein Bild aus der Galerie.
Zum Ausprobieren liegt eine Testkarte in `beispiel/test-karte.png`.

### Welche QR-Codes funktionieren?

Alle QR-Codes, die einen Spotify-Link enthalten, zum Beispiel:

- `https://open.spotify.com/track/<id>` (auch mit `?si=…` oder `/intl-de/`)
- `spotify:track:<id>`
- Alben, Playlists und Podcast-Folgen auf die gleiche Weise
- Kurzlinks `https://spotify.link/…`

Steht etwas anderes im Code, zeigt die App „Das ist kein Spotify-Song“.

## Auf dem Handy öffnen

Browser geben die Kamera nur auf Seiten frei, die über **https://** oder
**localhost** laufen. Eine einfach per WLAN-Adresse (`http://192.168.…`) geöffnete
Seite darf die Kamera nicht nutzen – dann bleibt nur „Foto vom QR-Code wählen“.

### Als App auf dem Startbildschirm (Android/Chrome)

Die Seite bringt ein Web-App-Manifest (`manifest.webmanifest`) mit Icon mit, deshalb
bietet Chrome auf Android sie als installierbare App an:

1. <https://tabster-scanner.netlify.app/> in Chrome öffnen.
2. Oben rechts auf das Dreipunkt-Menü tippen und **App installieren** wählen
   (je nach Chrome-Version heißt der Eintrag **Zum Startbildschirm hinzufügen**).
3. **Installieren** bzw. **Hinzufügen** bestätigen.

Auf dem Startbildschirm erscheint das Symbol „Tabster Scanner“; von dort öffnet
sich die App in einem eigenen Fenster ohne Adressleiste. Auf dem iPhone geht es
über **Teilen → Zum Home-Bildschirm**.

### Möglichkeit 1: kostenloser statischer Hoster (am einfachsten)

Den ganzen Ordner (`index.html`, `app.js`, `style.css`, `vendor/`,
`manifest.webmanifest`, `icon-*.png`) bei einem kostenlosen Hoster für statische
Seiten hochladen, der automatisch https liefert, zum Beispiel:

- **Netlify Drop** (app.netlify.com/drop): Ordner ins Browserfenster ziehen, fertig.
- **GitHub Pages**: Dateien in ein Repository legen und Pages aktivieren.
- **Cloudflare Pages** oder **Vercel**: ebenfalls kostenlos für statische Seiten.

Danach die https-Adresse auf dem Handy öffnen und am besten „Zum Startbildschirm
hinzufügen“. Die Seite enthält keine Songs oder Daten – nur den Scanner.

### Möglichkeit 2: lokal mit https im eigenen WLAN

Wer nichts hochladen will, kann die Seite auf dem eigenen Rechner mit einem
selbst erzeugten Zertifikat ausliefern, z. B. mit Node.js:

```sh
npx http-server -S -C cert.pem -K key.pem -p 8443
```

Ein passendes Zertifikat erzeugt etwa [mkcert](https://github.com/FiloSottile/mkcert)
(`mkcert -cert-file cert.pem -key-file key.pem 192.168.x.y`). Auf dem Handy dann
`https://192.168.x.y:8443` öffnen und die Zertifikatswarnung bestätigen (oder die
mkcert-Stammzertifizierungsstelle auf dem Handy installieren).

### Am Rechner testen

```sh
python -m http.server 8000
```

und `http://localhost:8000` öffnen – auf localhost funktioniert auch die Kamera.
