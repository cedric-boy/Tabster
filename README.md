# Hitster Scanner

Eine kleine Web-App für selbstgemachte Hitster-Karten: QR-Code der Karte mit der
Handykamera scannen, ein kurzer Countdown läuft (Songtitel und Link bleiben dabei
versteckt), danach öffnet ein Fingertipp den Song in Spotify.

Reines HTML, CSS und JavaScript – kein Build-Schritt, keine Internet-Abhängigkeiten
außer Spotify selbst. Der QR-Decoder ([jsQR](https://github.com/cozmo/jsQR),
Apache-2.0) liegt lokal in `vendor/`.

Online: <https://cedric-boy.github.io/Tabster/>

## So wird gespielt

1. **Karte scannen** tippen und den QR-Code in den Rahmen halten.
2. Der Countdown läuft – mit **Abbrechen** stoppen oder mit **Sofort abspielen** abkürzen.
3. Nach dem Countdown auf **In Spotify öffnen** tippen. Auf dem Handy öffnet der
   Link die Spotify-App direkt (Android App Links bzw. iOS Universal Links), ohne
   dass der Browser nachfragt. Am Computer öffnet sich der Spotify-Web-Player in
   einem neuen Tab.
4. Zurück in der App: **Nächste Karte**.

Warum öffnet Spotify nicht von selbst? Browser erlauben einer Seite nicht, eine
App per Timer ohne Fingertipp zu starten – sie zeigen stattdessen eine Rückfrage
(„Spotify öffnen?“) oder blockieren das Öffnen. Deshalb endet der Countdown mit
dem Button **In Spotify öffnen**; erst dieser Fingertipp öffnet Spotify ohne
Rückfrage. Bei Countdown 0 Sekunden erscheint der Button sofort.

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

### Möglichkeit 1: kostenloser statischer Hoster (am einfachsten)

Den ganzen Ordner (`index.html`, `app.js`, `style.css`, `vendor/`) bei einem
kostenlosen Hoster für statische Seiten hochladen, der automatisch https liefert,
zum Beispiel:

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
