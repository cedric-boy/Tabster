/* Hitster Scanner – QR-Code scannen, Countdown, dann Spotify öffnen. */
(function () {
  "use strict";

  var SETTINGS_KEY = "hitster-scanner-settings";
  var settings = loadSettings();

  var $ = function (id) { return document.getElementById(id); };
  var ua = navigator.userAgent;
  var isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  var pageStart = Date.now();
  // Chrome auf Android übergibt einen spotify:-Link nur dann ohne Rückfrage an die
  // Spotify-App, wenn er in dieselbe 15-Sekunden-Kette wie ein Fingertipp bzw. ein
  // eingehender Link fällt. Deshalb startet „Karte scannen“ eine echte Navigation
  // mit Fingertipp (?scan=…), und der Timer nutzt den spotify:-Link nur innerhalb
  // dieses Fensters. Außerhalb (und auf iPhone/Computer) öffnet der https-Link.
  var isAndroidChrome = /Android/i.test(ua) && /Chrome\//.test(ua) &&
    !/EdgA\/|OPR\/|SamsungBrowser\/|Firefox\/|; wv\)/.test(ua);
  var APP_LAUNCH_WINDOW_MS = 12000;
  var video = $("video");
  var canvas = $("canvas");
  var ctx = canvas.getContext("2d", { willReadFrequently: true });

  var stream = null;
  var scanning = false;
  var lastScan = 0;
  var countdownTimer = null;
  var current = null; // { appUrl, webUrl }

  // ---------- Spotify-Link erkennen ----------

  // Akzeptiert z. B.:
  //   spotify:track:4uLU6hMCjMI75M1A2tKUQC
  //   https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=...
  //   https://open.spotify.com/intl-de/track/4uLU6hMCjMI75M1A2tKUQC
  //   https://spotify.link/abc123 (Kurzlink, wird unverändert geöffnet)
  function parseSpotify(text) {
    var raw = String(text || "").trim();
    var types = "track|album|playlist|episode|artist";

    var uri = raw.match(new RegExp("^spotify:(" + types + "):([A-Za-z0-9]{22})$"));
    if (uri) return build(uri[1], uri[2]);

    var url;
    try { url = new URL(raw); } catch (e) { return null; }
    var host = url.hostname.toLowerCase();

    if (host === "open.spotify.com" || host === "play.spotify.com") {
      var m = url.pathname.match(new RegExp("^/(?:intl-[a-z-]+/)?(?:embed/)?(" + types + ")/([A-Za-z0-9]{22})"));
      if (m) return build(m[1], m[2]);
      return null;
    }
    if (host === "spotify.link" || host === "spotify.app.link") {
      return { appUrl: url.href, webUrl: url.href };
    }
    return null;
  }

  function build(type, id) {
    return {
      appUrl: "spotify:" + type + ":" + id,
      webUrl: "https://open.spotify.com/" + type + "/" + id
    };
  }

  // ---------- Bildschirme ----------

  function show(name) {
    var screens = document.querySelectorAll(".screen");
    for (var i = 0; i < screens.length; i++) {
      screens[i].classList.toggle("active", screens[i].id === "screen-" + name);
    }
  }

  // ---------- Kamera ----------

  function startScan() {
    $("start-msg").textContent = "";
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      $("start-msg").textContent = window.isSecureContext
        ? "Dieser Browser kann nicht auf die Kamera zugreifen. Wähle stattdessen ein Foto."
        : "Die Kamera geht nur über https:// oder localhost. Siehe README – oder wähle ein Foto.";
      show("start");
      return;
    }
    show("scan");
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    }).then(function (s) {
      stream = s;
      video.srcObject = s;
      return video.play();
    }).then(function () {
      scanning = true;
      requestAnimationFrame(tick);
    }).catch(function (err) {
      stopCamera();
      $("start-msg").textContent = err && err.name === "NotAllowedError"
        ? "Kamera-Zugriff wurde verweigert. Erlaube ihn in den Browser-Einstellungen oder wähle ein Foto."
        : "Kamera konnte nicht gestartet werden. Wähle stattdessen ein Foto.";
      show("start");
    });
  }

  function stopCamera() {
    scanning = false;
    if (stream) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null;
    }
    video.srcObject = null;
  }

  function tick(now) {
    if (!scanning) return;
    if (now - lastScan > 150 && video.readyState >= 2 && video.videoWidth) {
      lastScan = now;
      var code = decodeFrom(video, video.videoWidth, video.videoHeight);
      if (code) {
        stopCamera();
        handleCode(code);
        return;
      }
    }
    requestAnimationFrame(tick);
  }

  // Bild (Video-Frame oder Foto) verkleinert auf die Leinwand und QR suchen.
  function decodeFrom(source, w, h) {
    var scale = Math.min(1, 800 / Math.max(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var result = window.jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" });
    return result && result.data ? result.data : null;
  }

  function scanFile(file) {
    if (!file) return;
    var img = new Image();
    var src = URL.createObjectURL(file);
    img.onload = function () {
      var code = decodeFrom(img, img.naturalWidth, img.naturalHeight);
      URL.revokeObjectURL(src);
      if (code) handleCode(code);
      else $("start-msg").textContent = "Auf dem Foto wurde kein QR-Code gefunden.";
    };
    img.onerror = function () {
      URL.revokeObjectURL(src);
      $("start-msg").textContent = "Das Bild konnte nicht gelesen werden.";
    };
    img.src = src;
  }

  // ---------- Countdown & Öffnen ----------

  function handleCode(text) {
    if (navigator.vibrate) navigator.vibrate(80);
    current = parseSpotify(text);
    if (!current) {
      // Kein Spotify-Link: Inhalt nur gekürzt zeigen, damit man den Fehler versteht.
      var shown = String(text).length > 60 ? String(text).slice(0, 60) + "…" : String(text);
      $("error-detail").textContent = "Gelesen: " + shown;
      show("error");
      return;
    }
    // Links fürs Öffnen vorbereiten; sie bleiben bis zum Ende des Countdowns unsichtbar.
    prepareLinks();
    startCountdown(settings.delay);
  }

  // Links für Fingertipps („Sofort abspielen“, „In Spotify öffnen“) zeigen auf den
  // https-Link (open.spotify.com): Ein Fingertipp öffnet auf dem Handy ohne
  // Rückfrage die Spotify-App (Android App Links / iOS Universal Links), am
  // Computer den Web-Player. Ein spotify:-Link löst beim Antippen die Rückfrage
  // „Spotify öffnen?“ aus.
  function prepareLinks() {
    var url = current ? current.webUrl : "#";
    var target = isMobile ? "_self" : "_blank";
    var ids = ["btn-now", "link-open"];
    for (var i = 0; i < ids.length; i++) {
      $(ids[i]).href = url;
      $(ids[i]).target = target;
    }
  }

  function resetLinks() {
    $("btn-now").href = "#";
    $("link-open").href = "#";
  }

  function startCountdown(seconds) {
    clearCountdown();
    if (seconds <= 0) { finishCountdown(); return; }
    var left = seconds;
    renderCount(left);
    show("countdown");
    countdownTimer = setInterval(function () {
      left -= 1;
      if (left <= 0) {
        clearCountdown();
        finishCountdown();
      } else {
        renderCount(left);
      }
    }, 1000);
  }

  function renderCount(n) {
    var el = $("count");
    el.textContent = String(n);
    el.classList.remove("pop");
    void el.offsetWidth; // Animation neu starten
    el.classList.add("pop");
  }

  function clearCountdown() {
    if (countdownTimer) clearInterval(countdownTimer);
    countdownTimer = null;
  }

  // Am Ende des Countdowns öffnet sich Spotify von selbst – ohne Fingertipp.
  // Android-Chrome bekommt den spotify:-Link, solange die Navigation in der
  // 15-Sekunden-Kette seit dem Tipp auf „Karte scannen“ liegt; Chrome startet die
  // App dann ohne Rückfrage. Sonst (und auf iPhone/Computer) wird der https-Link
  // geöffnet: Er löst keine Rückfrage aus, sondern lädt open.spotify.com bzw.
  // übergibt an die Spotify-App, wo das System den Link übernimmt.
  function autoOpenUrl() {
    if (!current) return null;
    var directApp = isAndroidChrome && Date.now() - pageStart <= APP_LAUNCH_WINDOW_MS;
    return directApp ? current.appUrl : current.webUrl;
  }

  function finishCountdown() {
    clearCountdown();
    if (!current) return;
    show("done");
    window.location.href = autoOpenUrl();
  }

  // Startet die Kamera über eine echte Navigation mit Fingertipp, damit die
  // 15-Sekunden-Kette für Android-Chrome neu beginnt. Beim Laden mit ?scan=…
  // wird die Adresse gleich wieder bereinigt und die Kamera direkt gestartet.
  function goToScan() {
    window.location.href = window.location.pathname + "?scan=" + Date.now();
  }

  function nextCard() {
    current = null;
    resetLinks();
    if (settings.autoScan) goToScan();
    else show("start");
  }

  // ---------- Einstellungen ----------

  function loadSettings() {
    var defaults = { delay: 5, autoScan: true };
    try {
      var saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
      return {
        delay: typeof saved.delay === "number" ? saved.delay : defaults.delay,
        autoScan: typeof saved.autoScan === "boolean" ? saved.autoScan : defaults.autoScan
      };
    } catch (e) {
      return defaults;
    }
  }

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* egal */ }
  }

  function syncSettingsForm() {
    $("delay").value = settings.delay;
    $("delay-out").textContent = settings.delay;
    $("auto-scan").checked = settings.autoScan;
  }

  // ---------- Ereignisse ----------

  $("btn-start").addEventListener("click", goToScan);
  $("file-input").addEventListener("change", function (e) {
    scanFile(e.target.files && e.target.files[0]);
    e.target.value = "";
  });
  $("btn-scan-cancel").addEventListener("click", function () { stopCamera(); show("start"); });
  $("btn-now").addEventListener("click", function () {
    // Der Link selbst öffnet Spotify (mit Fingertipp); hier nur der passende Bildschirm.
    clearCountdown();
    if (current) show("done");
  });
  $("btn-cancel").addEventListener("click", function () { clearCountdown(); current = null; resetLinks(); show("start"); });
  $("btn-next").addEventListener("click", nextCard);
  $("btn-retry").addEventListener("click", nextCard);

  $("btn-settings").addEventListener("click", function () {
    syncSettingsForm();
    $("settings").showModal();
  });
  $("delay").addEventListener("input", function (e) {
    settings.delay = Number(e.target.value);
    $("delay-out").textContent = settings.delay;
    saveSettings();
  });
  $("auto-scan").addEventListener("change", function (e) {
    settings.autoScan = e.target.checked;
    saveSettings();
  });

  // Kamera freigeben, wenn die Seite in den Hintergrund geht (z. B. Spotify offen).
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && scanning) { stopCamera(); show("start"); }
  });

  syncSettingsForm();

  // Von „Karte scannen“ / „Nächste Karte“ kommend: Adresse bereinigen und Kamera starten.
  var startScanOnLoad = /[?&]scan=/.test(window.location.search);
  if (startScanOnLoad && window.history && history.replaceState) {
    try { history.replaceState(null, "", window.location.pathname + window.location.hash); } catch (e) { /* egal */ }
  }
  if (startScanOnLoad) startScan();

  // Für Tests in der Konsole.
  window.hitsterScanner = { parseSpotify: parseSpotify, autoOpenUrl: autoOpenUrl };
})();
