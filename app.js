/* Hitster Scanner – QR-Code scannen, Countdown, dann Spotify öffnen. */
(function () {
  "use strict";

  var SETTINGS_KEY = "hitster-scanner-settings";
  var settings = loadSettings();

  var $ = function (id) { return document.getElementById(id); };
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
    // Link fürs spätere manuelle Öffnen vorbereiten; er bleibt bis zum Ende unsichtbar.
    $("link-open").href = targetUrl();
    startCountdown(settings.delay);
  }

  function targetUrl() {
    return settings.openWeb ? current.webUrl : current.appUrl;
  }

  function startCountdown(seconds) {
    clearCountdown();
    if (seconds <= 0) { openSpotify(); return; }
    var left = seconds;
    renderCount(left);
    show("countdown");
    countdownTimer = setInterval(function () {
      left -= 1;
      if (left <= 0) {
        clearCountdown();
        openSpotify();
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

  function openSpotify() {
    clearCountdown();
    if (!current) return;
    show("done");
    // Manche Browser blockieren das automatische Öffnen ohne Fingertipp –
    // dann bleibt der grüne Button "In Spotify öffnen".
    window.location.href = targetUrl();
  }

  function nextCard() {
    current = null;
    $("link-open").href = "#";
    if (settings.autoScan) startScan();
    else show("start");
  }

  // ---------- Einstellungen ----------

  function loadSettings() {
    var defaults = { delay: 5, openWeb: false, autoScan: true };
    try {
      var saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
      return {
        delay: typeof saved.delay === "number" ? saved.delay : defaults.delay,
        openWeb: typeof saved.openWeb === "boolean" ? saved.openWeb : defaults.openWeb,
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
    $("open-web").checked = settings.openWeb;
    $("auto-scan").checked = settings.autoScan;
  }

  // ---------- Ereignisse ----------

  $("btn-start").addEventListener("click", startScan);
  $("file-input").addEventListener("change", function (e) {
    scanFile(e.target.files && e.target.files[0]);
    e.target.value = "";
  });
  $("btn-scan-cancel").addEventListener("click", function () { stopCamera(); show("start"); });
  $("btn-now").addEventListener("click", openSpotify);
  $("btn-cancel").addEventListener("click", function () { clearCountdown(); current = null; show("start"); });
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
  $("open-web").addEventListener("change", function (e) {
    settings.openWeb = e.target.checked;
    if (current) $("link-open").href = targetUrl();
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

  // Für Tests in der Konsole.
  window.hitsterScanner = { parseSpotify: parseSpotify };
})();
