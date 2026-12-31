(() => {
  const STORAGE_KEY = "birthday_gift_custom_config_v3";
  const IDB_NAME = "birthday_gift_admin_db_v3";
  const IDB_STORE = "config";
  const DEFAULT_CFG = JSON.parse(JSON.stringify(window.BIRTHDAY_CONFIG || {}));

  // ---------- IndexedDB Helper (supports large videos, GIFs, photos & songs — no 5MB cap!) ----------
  function openConfigDB() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) return reject(new Error("IndexedDB unavailable"));
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
    });
  }

  async function idbGetConfig() {
    try {
      const db = await openConfigDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(STORAGE_KEY);
        req.onsuccess = () => resolve(req.result && typeof req.result === "object" ? req.result : null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async function idbSaveConfig(obj) {
    const db = await openConfigDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const req = tx.objectStore(IDB_STORE).put(obj, STORAGE_KEY);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error || new Error("IndexedDB save failed"));
    });
  }

  async function idbClearConfig() {
    try {
      const db = await openConfigDB();
      await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).delete(STORAGE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {}
  }

  function applyMemory5DefaultMigration(cfgObj) {
    if (
      Array.isArray(cfgObj.memories) &&
      cfgObj.memories[4] &&
      DEFAULT_CFG.memories &&
      DEFAULT_CFG.memories[4] &&
      DEFAULT_CFG.memories[4].mediaType === "spotify-local"
    ) {
      const m5 = cfgObj.memories[4];
      const isOldDefault =
        !m5.image ||
        m5.mediaType === "spotify" ||
        /open\.spotify\.com\/(?:embed\/)?track\/0nQwS3QokHCfLIdGeWkU1f/i.test(String(m5.image));
      if (isOldDefault) {
        cfgObj.memories[4] = Object.assign({}, m5, {
          image: DEFAULT_CFG.memories[4].image,
          mediaType: "spotify-local",
          cover: DEFAULT_CFG.memories[4].cover,
          trackTitle: DEFAULT_CFG.memories[4].trackTitle,
          artist: DEFAULT_CFG.memories[4].artist,
          spotifyUrl: DEFAULT_CFG.memories[4].spotifyUrl,
        });
      }
    }
    return cfgObj;
  }

  function loadStoredConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }

  let CFG = applyMemory5DefaultMigration(
    Object.assign({}, JSON.parse(JSON.stringify(DEFAULT_CFG)), loadStoredConfig() || {})
  );
  window.BIRTHDAY_CONFIG = CFG;
  let adminOpen = false;

  // ---------- DOM Elements ----------
  const body = document.body;
  const canvas = document.getElementById("fx-canvas");
  const ctx = canvas.getContext("2d");
  const lightBloom = document.getElementById("light-bloom");
  const lighterEl = document.getElementById("lighter");

  const sceneGift = document.getElementById("scene-gift");
  const sceneCake = document.getElementById("scene-cake");
  const sceneMemories = document.getElementById("scene-memories");

  const giftBox = document.getElementById("gift-box");
  const burnSeal = document.getElementById("burn-seal");
  const burnRingFill = document.getElementById("burn-ring-fill");
  const giftCountdownEl = document.getElementById("gift-countdown");
  const cdDaysEl = document.getElementById("cd-days");
  const cdHoursEl = document.getElementById("cd-hours");
  const cdMinsEl = document.getElementById("cd-mins");
  const cdSecsEl = document.getElementById("cd-secs");
  const lockedToastEl = document.getElementById("locked-toast");
  let kissCombo = 0;
  let kissComboResetTimer = null;
  let wasLocked = false;

  const cakeWrap = document.getElementById("cake-wrap");
  const cakeSlotsEl = document.getElementById("cake-slots");
  const trayCandlesEl = document.getElementById("tray-candles");
  const cakeTitleEl = document.getElementById("cake-title");
  const cakeHintEl = document.getElementById("cake-hint");
  const btnSkipMelt = document.getElementById("btn-skip-melt");
  const meltBarFill = document.getElementById("melt-bar-fill");

  const memoriesGrid = document.getElementById("memories-grid");
  const lightbox = document.getElementById("lightbox");
  const lightboxMedia = document.getElementById("lightbox-media");
  const lightboxDate = document.getElementById("lightbox-date");
  const lightboxTitle = document.getElementById("lightbox-title");
  const lightboxCaption = document.getElementById("lightbox-caption");
  const lightboxClose = document.getElementById("lightbox-close");

  const btnSound = document.getElementById("btn-sound");
  const bgMusicEl = document.getElementById("bg-music");
  const btnReplay = document.getElementById("btn-replay");
  const btnReplayBottom = document.getElementById("btn-replay-bottom");
  const progressDots = Array.from(document.querySelectorAll(".progress-dots .dot"));

  // ---------- Constants & State ----------
  const RING_CIRCUMFERENCE = 2 * Math.PI * 44; // 276.46
  const CANDLE_PALETTES = [
    ["#ffe0e7", "#df7f9a"],
    ["#fff0cf", "#d9a354"],
    ["#e6dcff", "#9380d4"],
    ["#ffe3cf", "#df9468"],
    ["#d7f3ec", "#63ab9c"],
    ["#ffd9e2", "#c86c8f"],
    ["#f9ecc7", "#c49b56"],
  ];

  const ICONS = {
    coffee: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>`,
    sunset: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M17 18a5 5 0 0 0-10 0"/><line x1="12" y1="2" x2="12" y2="9"/><line x1="4.22" y1="10.22" x2="5.64" y2="11.64"/><line x1="1" y1="18" x2="3" y2="18"/><line x1="21" y1="18" x2="23" y2="18"/><line x1="18.36" y1="11.64" x2="19.78" y2="10.22"/><line x1="23" y1="22" x2="1" y2="22"/></svg>`,
    stars: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z"/><path d="M19 3l.8 2.2L22 6l-2.2.8L19 9l-.8-2.2L16 6l2.2-.8L19 3z"/></svg>`,
    camera: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
    music: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
    heart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
  };

  let phase = "GIFT"; // "GIFT" | "OPENING" | "CAKE_PLACE" | "CAKE_LIGHT" | "MELTING" | "MEMORIES"
  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let lastTime = performance.now();

  // Lighter spring state
  const pointer = {
    x: width * 0.72,
    y: height * 0.62,
    isTouch: false,
    hasMoved: false,
  };
  const lighter = {
    x: width * 0.72,
    y: height * 0.62,
    vx: 0,
    angle: 0,
    visible: true,
  };

  // Gift burning state
  let burnProgress = 0;

  // Cake candles state
  let slots = []; // { el, xPct, yPct, filled: bool, candle }
  let candles = []; // { id, el, placed, lit, out, meltOffset, meltProgress }
  let dragging = null; // { candle, pointerId, startSlot }
  let meltElapsed = 0;
  let meltDuration = Math.max(4, Number(CFG.meltDurationSeconds) || 8);
  let meltingTransitionDone = false;

  // FX Particles
  let dustMotes = [];
  let particles = []; // sparks, smoke, confetti

  // ---------- Synthesized Audio (No external assets) ----------
  const SoundFX = (() => {
    let audioCtx = null;
    let muted = false;
    let lastSparkTick = 0;

    function ensureCtx() {
      if (muted) return null;
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    }

    function tone(freq, duration = 0.25, type = "sine", gainPeak = 0.08, delay = 0) {
      const ctx = ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    return {
      isMuted: () => muted,
      toggleMute() {
        muted = !muted;
        btnSound.classList.toggle("is-muted", muted);
        syncBackgroundMusic();
        if (!muted) tone(587.33, 0.16, "sine", 0.05);
      },
      spark() {
        const now = performance.now();
        if (now - lastSparkTick < 95) return;
        lastSparkTick = now;
        tone(180 + Math.random() * 240, 0.05, "triangle", 0.025);
      },
      placeCandle() {
        tone(440, 0.18, "sine", 0.06);
        tone(659.25, 0.24, "sine", 0.04, 0.05);
      },
      ignite(index = 0) {
        const scale = [523.25, 587.33, 659.25, 783.99, 880, 987.77, 1046.5];
        const f = scale[index % scale.length];
        tone(f, 0.42, "triangle", 0.065);
        tone(f * 1.5, 0.3, "sine", 0.03, 0.03);
      },
      giftOpen() {
        [392, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => {
          tone(f, 0.85, "sine", 0.06, i * 0.06);
        });
      },
      memoriesReveal() {
        [261.63, 329.63, 392.0, 493.88, 587.33, 783.99].forEach((f, i) => {
          tone(f, 1.4, "sine", 0.045, i * 0.09);
        });
      },
      poof() {
        tone(190, 0.22, "sine", 0.03);
      },
    };
  })();

  // ---------- Background Music Track ----------
  let musicUnlocked = false;

  function syncBackgroundMusic() {
    if (!bgMusicEl) return;
    const music = CFG.music && typeof CFG.music === "object" ? CFG.music : {};
    const src = (music.src || "").trim();
    const vol = Math.max(0, Math.min(1, music.volume === undefined ? 0.55 : Number(music.volume)));
    bgMusicEl.volume = vol;

    if (!src) {
      bgMusicEl.pause();
      if (bgMusicEl.getAttribute("src")) bgMusicEl.removeAttribute("src");
      return;
    }

    if (bgMusicEl.getAttribute("src") !== src) {
      bgMusicEl.setAttribute("src", src);
      bgMusicEl.load();
    }

    if (SoundFX.isMuted() || adminOpen) {
      bgMusicEl.pause();
    } else if (musicUnlocked) {
      bgMusicEl.play().catch(() => {});
    }
  }

  function unlockBackgroundMusic() {
    musicUnlocked = true;
    syncBackgroundMusic();
  }

  // Try gentle autoplay immediately, and retry on every real user gesture until playing
  ["pointerdown", "click", "touchstart", "keydown"].forEach((ev) => {
    window.addEventListener(
      ev,
      () => {
        if (bgMusicEl && bgMusicEl.paused && !SoundFX.isMuted() && !adminOpen) {
          unlockBackgroundMusic();
        }
      },
      { passive: true, capture: true }
    );
  });

  // ---------- Gift Countdown Lock ----------
  function getUnlockTimestamp() {
    const raw = (CFG.unlockTime || "").trim();
    if (!raw) return 0;
    const ms = new Date(raw).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }

  function isLighterLocked() {
    const target = getUnlockTimestamp();
    return target > 0 && Date.now() < target;
  }

  // ---------- Floating Frameless "Haty Bosa !" & Escalating Kiss Storm ----------
  const KISS_EMOJIS = ["💋", "😘", "❤️", "💕", "💗", "💖", "💞"];

  function spawnKissBurst(x, y, intensity = 1) {
    const clamped = Math.max(1, Math.min(8, intensity));
    const count = Math.round(3 + clamped * 2.8);

    // Rosy warm glow flash that intensifies with taps/hold
    const glow = document.createElement("div");
    glow.className = "kiss-glow-flash";
    glow.style.setProperty("--gx", `${x}px`);
    glow.style.setProperty("--gy", `${y}px`);
    glow.style.setProperty("--ga", `${Math.min(0.42, 0.12 + clamped * 0.04).toFixed(2)}`);
    document.body.appendChild(glow);
    setTimeout(() => glow.remove(), 680);

    // Bursting kiss & heart particles around (x, y)
    for (let i = 0; i < count; i++) {
      const p = document.createElement("span");
      p.className = "kiss-particle";
      p.textContent = KISS_EMOJIS[Math.floor(Math.random() * KISS_EMOJIS.length)];
      const spread = 110 + clamped * 46;
      const angle = Math.random() * Math.PI * 2;
      const dist = 45 + Math.random() * spread;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist - (35 + clamped * 12);
      const size = (18 + Math.random() * (14 + clamped * 4)).toFixed(0);
      const scale = (0.9 + Math.random() * 0.55 + clamped * 0.06).toFixed(2);
      const rot = (Math.random() * 44 - 22).toFixed(1);
      const dur = (1.1 + Math.random() * 0.7).toFixed(2);

      p.style.left = `${x}px`;
      p.style.top = `${y}px`;
      p.style.fontSize = `${size}px`;
      p.style.setProperty("--k-dx", `${dx.toFixed(0)}px`);
      p.style.setProperty("--k-dy", `${dy.toFixed(0)}px`);
      p.style.setProperty("--k-scale", scale);
      p.style.setProperty("--k-rot0", `${(-rot).toFixed(1)}deg`);
      p.style.setProperty("--k-rot", `${rot}deg`);
      p.style.setProperty("--k-dur", `${dur}s`);
      document.body.appendChild(p);
      setTimeout(() => p.remove(), Math.ceil(Number(dur) * 1000) + 60);
    }

    // Giant lipstick kiss stamps across the screen as intensity climbs!
    const stampCount = clamped >= 5 ? 3 : clamped >= 3 ? 2 : 1;
    for (let s = 0; s < stampCount; s++) {
      const stamp = document.createElement("span");
      stamp.className = "kiss-stamp";
      stamp.textContent = "💋";
      const sx = s === 0
        ? x + (Math.random() - 0.5) * 80
        : width * (0.18 + Math.random() * 0.64);
      const sy = s === 0
        ? y + (Math.random() - 0.5) * 60
        : height * (0.18 + Math.random() * 0.62);
      stamp.style.left = `${Math.max(40, Math.min(width - 40, sx))}px`;
      stamp.style.top = `${Math.max(40, Math.min(height - 40, sy))}px`;
      stamp.style.fontSize = `${Math.round(38 + clamped * 9 + Math.random() * 14)}px`;
      stamp.style.setProperty("--s-rot", `${(Math.random() * 34 - 17).toFixed(1)}deg`);
      document.body.appendChild(stamp);
      setTimeout(() => stamp.remove(), 1420);
    }

    // Cute soft pop sound
    SoundFX.ignite(Math.min(6, Math.floor(clamped)));
  }

  function showLockedToast(clientX, clientY, customText, onKiss) {
    if (lockedToastEl) lockedToastEl.classList.remove("is-show");

    const x = typeof clientX === "number" && clientX > 0 ? clientX : lighter.x || width * 0.5;
    const y = typeof clientY === "number" && clientY > 0 ? clientY : lighter.y || height * 0.5;

    // Gentle shake on the locked lighter if we're in the Gift scene
    if (phase === "GIFT") {
      lighterEl.classList.remove("is-shake");
      void lighterEl.offsetWidth;
      lighterEl.classList.add("is-shake");
    }

    // Escalate combo if user keeps tapping
    kissCombo = Math.min(8, kissCombo + 1);
    clearTimeout(kissComboResetTimer);
    kissComboResetTimer = setTimeout(() => {
      kissCombo = 0;
    }, 3200);

    const text = (customText || CFG.lockedMessage || "Haty Bosa !").trim() || "Haty Bosa !";
    const el = document.createElement("button");
    el.type = "button";
    el.className = "floating-bosa";
    el.textContent = text;
    el.style.left = `${Math.max(90, Math.min(width - 90, x))}px`;
    el.style.top = `${Math.max(60, Math.min(height - 60, y - 20))}px`;
    el.setAttribute("aria-label", text);

    let removeTimer = null;
    let holdInterval = null;
    let holdPower = kissCombo;
    let kissCallbackFired = false;

    const scheduleRemove = (delay = 3200) => {
      clearTimeout(removeTimer);
      removeTimer = setTimeout(() => {
        clearInterval(holdInterval);
        el.remove();
      }, delay);
    };

    const fireKiss = (ev) => {
      ev.stopPropagation();
      const r = el.getBoundingClientRect();
      const cx = ev.clientX || r.left + r.width / 2;
      const cy = ev.clientY || r.top + r.height / 2;
      holdPower = Math.min(8, holdPower + 1);
      kissCombo = holdPower;
      clearTimeout(kissComboResetTimer);
      kissComboResetTimer = setTimeout(() => { kissCombo = 0; }, 3200);
      spawnKissBurst(cx, cy, holdPower);
      if (!kissCallbackFired && typeof onKiss === "function") {
        kissCallbackFired = true;
        onKiss();
      }
    };

    el.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      el.classList.add("is-holding");
      clearTimeout(removeTimer);
      fireKiss(ev);
      // Continuous escalating kiss shower while holding!
      holdInterval = setInterval(() => {
        const r = el.getBoundingClientRect();
        holdPower = Math.min(8, holdPower + 0.65);
        kissCombo = Math.round(holdPower);
        spawnKissBurst(r.left + r.width / 2, r.top + r.height / 2, holdPower);
      }, 220);
    });

    const stopHold = () => {
      el.classList.remove("is-holding");
      clearInterval(holdInterval);
      holdInterval = null;
      scheduleRemove(1400);
    };
    el.addEventListener("pointerup", stopHold);
    el.addEventListener("pointercancel", stopHold);
    el.addEventListener("pointerleave", stopHold);

    document.body.appendChild(el);
    scheduleRemove(2600);
  }

  function updateCountdownUI() {
    const target = getUnlockTimestamp();
    const diff = target - Date.now();
    const locked = target > 0 && diff > 0;

    if (giftCountdownEl) {
      giftCountdownEl.classList.toggle("is-hidden", !locked || phase !== "GIFT");
    }

    lighterEl.classList.toggle("is-locked", locked && phase === "GIFT");
    if (locked && phase === "GIFT") {
      body.classList.remove("lighter-active");
      const totalSec = Math.max(0, Math.floor(diff / 1000));
      const days = Math.floor(totalSec / 86400);
      const hours = Math.floor((totalSec % 86400) / 3600);
      const mins = Math.floor((totalSec % 3600) / 60);
      const secs = totalSec % 60;
      if (cdDaysEl) cdDaysEl.textContent = String(days).padStart(2, "0");
      if (cdHoursEl) cdHoursEl.textContent = String(hours).padStart(2, "0");
      if (cdMinsEl) cdMinsEl.textContent = String(mins).padStart(2, "0");
      if (cdSecsEl) cdSecsEl.textContent = String(secs).padStart(2, "0");
      const hintEl = document.getElementById("gift-hint");
      if (hintEl) hintEl.textContent = "The lighter unlocks when the countdown hits 0";
      wasLocked = true;
    } else if (wasLocked && phase === "GIFT") {
      wasLocked = false;
      const hintEl = document.getElementById("gift-hint");
      if (hintEl) {
        hintEl.textContent = CFG.giftHint || "Hold the lighter flame on the ribbon seal to unwrap it";
      }
      if (!adminOpen && !pointer.isTouch) body.classList.add("lighter-active");
      SoundFX.ignite(3);
      spawnSpark(lighter.x, lighter.y - 10, 22, 1.3);
    }
  }

  // ---------- Populate Config Text & Memories ----------
  function applyConfig() {
    meltDuration = Math.max(4, Number(CFG.meltDurationSeconds) || 8);
    syncBackgroundMusic();
    updateCountdownUI();
    document.title = `${CFG.ageLabel || "Happy Birthday"} ${CFG.recipientName ? "— " + CFG.recipientName : ""}`;
    document.getElementById("gift-title").textContent = CFG.giftTitle || "A little gift for you";
    document.getElementById("gift-hint").textContent =
      CFG.giftHint || "Hold the lighter flame on the ribbon seal to unwrap it";
    document.getElementById("wish-title").textContent =
      CFG.wishTitle || "Close your eyes & make a wish...";
    document.getElementById("wish-subtitle").textContent =
      CFG.wishSubtitle || "Watch the candles melt to unlock your surprise";
    document.getElementById("memories-eyebrow").textContent =
      CFG.memoriesEyebrow || "Unlocked just for you";
    const memTitleEl = document.getElementById("memories-title");
    const cleanTitle = (CFG.memoriesTitle || `Happy Birthday, ${CFG.recipientName || ""}`).replace(/✨/g, "").trim();
    const heartSvg = `<svg class="title-heart-svg" viewBox="0 0 24 24" aria-hidden="true" style="display:inline-block;width:0.88em;height:0.88em;margin-left:0.22em;vertical-align:-0.08em;fill:url(#qlHeartGrad);filter:drop-shadow(0 0 10px rgba(244,114,182,0.55));"><defs><linearGradient id="qlHeartGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fda4af"/><stop offset="55%" stop-color="#f43f5e"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient></defs><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
    memTitleEl.innerHTML = `${cleanTitle.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]))}${heartSvg}`;
    document.getElementById("memories-subtitle").textContent = CFG.memoriesSubtitle || "";
    document.getElementById("letter-heading").textContent =
      CFG.letterHeading || "A note for your new year";
    document.getElementById("letter-closing").textContent =
      CFG.letterClosing || "With all my love,";
    document.getElementById("letter-sender").textContent = CFG.senderName || "";

    // Letter paragraphs
    const letterBodyEl = document.getElementById("letter-body");
    letterBodyEl.innerHTML = "";
    const paragraphs = Array.isArray(CFG.letterBody) ? CFG.letterBody : [String(CFG.letterBody || "")];
    paragraphs.forEach((text) => {
      const p = document.createElement("p");
      p.textContent = text;
      letterBodyEl.appendChild(p);
    });

    // Memories gallery
    memoriesGrid.innerHTML = "";
    const tilts = [-2.4, 1.8, -1.6, 2.2, -1.9, 1.5];
    const items = Array.isArray(CFG.memories) ? CFG.memories : [];
    items.forEach((m, i) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "polaroid";
      card.style.setProperty("--tilt", `${tilts[i % tilts.length]}deg`);
      card.setAttribute("aria-label", `Open memory: ${m.title}`);

      const photoWrap = document.createElement("div");
      photoWrap.className = "polaroid-photo";
      const spotifyUrl = getSpotifyEmbedUrl(m.image);
      const isSpotifyLocal = m.mediaType === "spotify-local" && Boolean(m.image);
      const isAudio = isAudioMedia(m) && !isSpotifyLocal;
      if (isSpotifyLocal) {
        photoWrap.classList.add("is-spotify-local");
        photoWrap.appendChild(buildSpotifyLocalPlayer(m));
      } else if (isAudio) {
        photoWrap.classList.add("is-audio");
        const player = buildBuiltInAudioPlayer(m);
        photoWrap.appendChild(player);
        card.dataset.hasAudio = "1";
      } else if (spotifyUrl) {
        photoWrap.classList.add("is-spotify");
        const iframe = document.createElement("iframe");
        iframe.src = spotifyUrl;
        iframe.setAttribute("frameborder", "0");
        iframe.setAttribute("allow", "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture");
        iframe.setAttribute("loading", "lazy");
        iframe.setAttribute("title", m.title || "Spotify track");
        photoWrap.appendChild(iframe);
      } else if (m.image) {
        if (isVideoMedia(m)) {
          const video = document.createElement("video");
          video.src = m.image;
          video.autoplay = true;
          video.loop = true;
          video.muted = true;
          video.playsInline = true;
          video.setAttribute("muted", "");
          video.setAttribute("playsinline", "");
          video.setAttribute("aria-label", m.title || "Birthday memory video");
          photoWrap.appendChild(video);
          video.play().catch(() => {});
        } else {
          const img = document.createElement("img");
          img.src = m.image;
          img.alt = m.title || "Birthday memory";
          img.loading = "lazy";
          photoWrap.appendChild(img);
        }
      } else {
        const [c1, c2] = m.palette || ["#f6c1a8", "#d97b93"];
        const placeholder = document.createElement("div");
        placeholder.className = "polaroid-placeholder";
        placeholder.style.background = `linear-gradient(145deg, ${c1} 0%, ${c2} 100%)`;
        placeholder.innerHTML = ICONS[m.icon] || ICONS.heart;
        photoWrap.appendChild(placeholder);
      }

      const meta = document.createElement("div");
      meta.className = "polaroid-meta";
      meta.innerHTML = `
        <span class="polaroid-date">${escapeHtml(m.date || "")}</span>
        <div class="polaroid-title">${escapeHtml(m.title || "")}</div>
        <p class="polaroid-caption">${escapeHtml(m.caption || "")}</p>
      `;

      card.appendChild(photoWrap);
      card.appendChild(meta);
      if (phase === "MEMORIES") {
        card.classList.add("is-revealed");
      }
      if (isAudio || isSpotifyLocal) {
        meta.addEventListener("click", (e) => {
          e.stopPropagation();
          openLightbox(m);
        });
      } else {
        card.addEventListener("click", () => openLightbox(m));
      }
      memoriesGrid.appendChild(card);
    });
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch])
    );
  }

  // ---------- Spotify-Style Local Audio Card (Play MP3 built-in + Hold Cover for Spotify) ----------
  function buildSpotifyLocalPlayer(m) {
    const wrap = document.createElement("div");
    wrap.className = "sp-card";

    const audio = new Audio(m.image);
    audio.preload = "metadata";

    const coverSrc = m.cover || "images/packwoods-cover.jpg";
    const trackTitle = m.trackTitle || m.title || "Track";
    const artist = m.artist || "";
    const spUrl = m.spotifyUrl || "https://open.spotify.com/track/0nQwS3QokHCfLIdGeWkU1f";

    wrap.innerHTML = `
      <div class="sp-top">
        <div class="sp-cover-wrap" role="button" tabindex="0" aria-label="Hold to open on Spotify" title="Hold to open on Spotify">
          <img src="${escapeHtml(coverSrc)}" alt="${escapeHtml(trackTitle)}" draggable="false" />
          <div class="sp-hold-ring"></div>
          <span class="sp-hold-badge">Hold → Spotify</span>
        </div>
        <div class="sp-meta">
          <div class="sp-brand-row">
            <svg class="sp-logo" viewBox="0 0 24 24" fill="currentColor" aria-label="Open on Spotify" title="Open on Spotify">
              <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12S6.2 22.5 12 22.5 22.5 17.8 22.5 12 17.8 1.5 12 1.5zm4.8 15.1c-.2.3-.6.4-.9.2-2.5-1.5-5.6-1.9-9.3-1-.3.1-.7-.1-.8-.5-.1-.3.1-.7.5-.8 4-.9 7.5-.5 10.3 1.2.3.2.4.6.2.9zm1.3-2.9c-.2.4-.7.5-1.1.3-2.8-1.7-7.1-2.2-10.4-1.2-.4.1-.9-.1-1-.5-.1-.4.1-.9.5-1 3.8-1.1 8.5-.6 11.7 1.4.4.2.5.7.3 1zm.1-3c-3.4-2-9-2.2-12.2-1.2-.5.2-1.1-.1-1.2-.6-.2-.5.1-1.1.6-1.2 3.7-1.1 9.9-.9 13.8 1.4.5.3.6.9.4 1.3-.3.4-.9.6-1.4.3z"/>
            </svg>
          </div>
          <div class="sp-titles">
            <div class="sp-track-title">${escapeHtml(trackTitle)}</div>
            <div class="sp-track-artist">${escapeHtml(artist)}</div>
            <span class="sp-hold-hint">Hold cover for Spotify</span>
          </div>
        </div>
      </div>
      <div class="sp-bottom">
        <div class="sp-progress-col">
          <div class="sp-bar" role="progressbar" aria-label="Track progress">
            <div class="sp-bar-fill"></div>
          </div>
          <div class="sp-times">
            <span class="sp-cur">0:00</span>
            <span class="sp-dur">0:00</span>
          </div>
        </div>
        <button type="button" class="sp-play-btn" aria-label="Play or pause ${escapeHtml(trackTitle)}">
          <svg class="icon-play" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
          <svg class="icon-pause" viewBox="0 0 24 24"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>
        </button>
      </div>
    `;

    const curEl = wrap.querySelector(".sp-cur");
    const durEl = wrap.querySelector(".sp-dur");
    const fillEl = wrap.querySelector(".sp-bar-fill");
    const barEl = wrap.querySelector(".sp-bar");
    const playBtn = wrap.querySelector(".sp-play-btn");
    const coverWrap = wrap.querySelector(".sp-cover-wrap");
    const logoEl = wrap.querySelector(".sp-logo");

    audio.addEventListener("loadedmetadata", () => {
      durEl.textContent = formatAudioTime(audio.duration);
    });

    audio.addEventListener("timeupdate", () => {
      curEl.textContent = formatAudioTime(audio.currentTime);
      const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
      fillEl.style.width = `${pct.toFixed(2)}%`;
    });

    audio.addEventListener("ended", () => {
      wrap.classList.remove("is-playing");
      fillEl.style.width = "0%";
      curEl.textContent = "0:00";
      if (activeCardAudio === audio) {
        activeCardAudio = null;
        activeCardUI = null;
        if (bgMusicEl && musicUnlocked && !SoundFX.isMuted() && !adminOpen && bgMusicEl.getAttribute("src")) {
          bgMusicEl.play().catch(() => {});
        }
      }
    });

    const togglePlay = (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (audio.paused) {
        if (activeCardAudio && activeCardAudio !== audio) {
          activeCardAudio.pause();
          if (activeCardUI) activeCardUI.classList.remove("is-playing");
        }
        if (bgMusicEl && !bgMusicEl.paused) {
          bgMusicEl.pause();
        }
        audio.play().then(() => {
          wrap.classList.add("is-playing");
          activeCardAudio = audio;
          activeCardUI = wrap;
        }).catch(() => {});
      } else {
        audio.pause();
        wrap.classList.remove("is-playing");
        if (activeCardAudio === audio) {
          activeCardAudio = null;
          activeCardUI = null;
        }
        if (bgMusicEl && musicUnlocked && !SoundFX.isMuted() && !adminOpen && bgMusicEl.getAttribute("src")) {
          bgMusicEl.play().catch(() => {});
        }
      }
    };

    playBtn.addEventListener("click", togglePlay);
    wrap.addEventListener("click", (e) => e.stopPropagation());

    barEl.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!audio.duration) return;
      const r = barEl.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      audio.currentTime = ratio * audio.duration;
    });

    // Long-press (hold ~550ms) on album cover opens the song on Spotify
    let holdTimer = null;
    let holdTriggered = false;
    const cancelHold = () => {
      clearTimeout(holdTimer);
      holdTimer = null;
      coverWrap.classList.remove("is-holding");
    };

    coverWrap.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      holdTriggered = false;
      coverWrap.classList.add("is-holding");
      holdTimer = setTimeout(() => {
        holdTriggered = true;
        coverWrap.classList.remove("is-holding");
        window.open(spUrl, "_blank", "noopener,noreferrer");
      }, 550);
    });
    coverWrap.addEventListener("pointerup", (e) => {
      e.stopPropagation();
      cancelHold();
    });
    coverWrap.addEventListener("pointerleave", cancelHold);
    coverWrap.addEventListener("pointercancel", cancelHold);
    coverWrap.addEventListener("contextmenu", (e) => {
      if (holdTriggered) e.preventDefault();
    });

    // Clicking the Spotify logo icon also opens Spotify directly
    logoEl.addEventListener("click", (e) => {
      e.stopPropagation();
      window.open(spUrl, "_blank", "noopener,noreferrer");
    });

    return wrap;
  }

  // ---------- Built-in Polaroid Audio Player ----------
  let activeCardAudio = null;
  let activeCardUI = null;

  function formatAudioTime(sec) {
    if (!isFinite(sec) || sec < 0) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function isAudioMedia(m) {
    if (!m || !m.image) return false;
    if (m.mediaType === "audio") return true;
    const src = String(m.image).trim().toLowerCase();
    if (src.startsWith("data:audio/")) return true;
    const clean = src.split("?")[0].split("#")[0];
    return /\.(mp3|m4a|wav|aac|flac|oga|opus)$/.test(clean);
  }

  function stopActiveCardAudio() {
    if (activeCardAudio) {
      activeCardAudio.pause();
      activeCardAudio = null;
    }
    if (activeCardUI) {
      activeCardUI.classList.remove("is-playing");
      activeCardUI = null;
    }
    if (bgMusicEl && musicUnlocked && !SoundFX.isMuted() && !adminOpen && bgMusicEl.getAttribute("src")) {
      bgMusicEl.play().catch(() => {});
    }
  }

  function buildBuiltInAudioPlayer(m) {
    const [c1, c2] = m.palette || ["#f7b5c8", "#c86f99"];
    const wrap = document.createElement("div");
    wrap.className = "audio-card-player";
    wrap.style.background = `linear-gradient(145deg, ${c1} 0%, ${c2} 100%)`;

    const audio = new Audio(m.image);
    audio.preload = "metadata";

    wrap.innerHTML = `
      <div class="audio-disc" aria-hidden="true"></div>
      <button type="button" class="audio-play-btn" aria-label="Play or pause song">
        <svg class="icon-play" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
        <svg class="icon-pause" viewBox="0 0 24 24"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>
      </button>
      <div class="audio-eq" aria-hidden="true">
        <span></span><span></span><span></span><span></span><span></span>
      </div>
      <div class="audio-progress-wrap">
        <span class="audio-cur">0:00</span>
        <div class="audio-progress-bar" role="progressbar" aria-label="Track progress">
          <div class="audio-progress-fill"></div>
        </div>
        <span class="audio-dur">0:00</span>
      </div>
    `;

    const curEl = wrap.querySelector(".audio-cur");
    const durEl = wrap.querySelector(".audio-dur");
    const fillEl = wrap.querySelector(".audio-progress-fill");
    const barEl = wrap.querySelector(".audio-progress-bar");

    audio.addEventListener("loadedmetadata", () => {
      durEl.textContent = formatAudioTime(audio.duration);
    });

    audio.addEventListener("timeupdate", () => {
      curEl.textContent = formatAudioTime(audio.currentTime);
      const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
      fillEl.style.width = `${pct.toFixed(2)}%`;
    });

    audio.addEventListener("ended", () => {
      wrap.classList.remove("is-playing");
      fillEl.style.width = "0%";
      curEl.textContent = "0:00";
      if (activeCardAudio === audio) {
        activeCardAudio = null;
        activeCardUI = null;
        if (bgMusicEl && musicUnlocked && !SoundFX.isMuted() && !adminOpen && bgMusicEl.getAttribute("src")) {
          bgMusicEl.play().catch(() => {});
        }
      }
    });

    const togglePlay = (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (audio.paused) {
        if (activeCardAudio && activeCardAudio !== audio) {
          activeCardAudio.pause();
          if (activeCardUI) activeCardUI.classList.remove("is-playing");
        }
        if (bgMusicEl && !bgMusicEl.paused) {
          bgMusicEl.pause();
        }
        audio.play().then(() => {
          wrap.classList.add("is-playing");
          activeCardAudio = audio;
          activeCardUI = wrap;
        }).catch(() => {});
      } else {
        audio.pause();
        wrap.classList.remove("is-playing");
        if (activeCardAudio === audio) {
          activeCardAudio = null;
          activeCardUI = null;
        }
        if (bgMusicEl && musicUnlocked && !SoundFX.isMuted() && !adminOpen && bgMusicEl.getAttribute("src")) {
          bgMusicEl.play().catch(() => {});
        }
      }
    };

    wrap.addEventListener("click", togglePlay);

    barEl.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!audio.duration) return;
      const r = barEl.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      audio.currentTime = ratio * audio.duration;
    });

    return wrap;
  }

  function getSpotifyEmbedUrl(raw) {
    if (!raw) return "";
    const str = String(raw).trim();
    const match = str.match(/open\.spotify\.com\/(?:embed\/)?(track|album|playlist|episode)\/([a-zA-Z0-9]+)/i);
    if (!match) return "";
    return `https://open.spotify.com/embed/${match[1].toLowerCase()}/${match[2]}?utm_source=generator&theme=0`;
  }

  function isVideoMedia(m) {
    if (!m || !m.image) return false;
    if (m.mediaType === "video") return true;
    const src = String(m.image).trim().toLowerCase();
    if (src.startsWith("data:video/")) return true;
    const clean = src.split("?")[0].split("#")[0];
    return /\.(mp4|webm|mov|ogg|m4v)$/.test(clean);
  }

  function openLightbox(m) {
    lightboxMedia.innerHTML = "";
    const spotifyUrl = getSpotifyEmbedUrl(m.image);
    if (m.mediaType === "spotify-local" && m.image) {
      stopActiveCardAudio();
      lightboxMedia.appendChild(buildSpotifyLocalPlayer(m));
    } else if (isAudioMedia(m)) {
      stopActiveCardAudio();
      lightboxMedia.appendChild(buildBuiltInAudioPlayer(m));
    } else if (spotifyUrl) {
      const iframe = document.createElement("iframe");
      iframe.src = spotifyUrl;
      iframe.setAttribute("frameborder", "0");
      iframe.setAttribute("allow", "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture");
      iframe.setAttribute("loading", "lazy");
      iframe.setAttribute("title", m.title || "Spotify track");
      iframe.style.width = "100%";
      iframe.style.height = "100%";
      iframe.style.minHeight = "152px";
      iframe.style.borderRadius = "8px";
      lightboxMedia.appendChild(iframe);
    } else if (m.image) {
      if (isVideoMedia(m)) {
        const video = document.createElement("video");
        video.src = m.image;
        video.autoplay = true;
        video.loop = true;
        video.muted = true;
        video.playsInline = true;
        video.controls = true;
        video.setAttribute("playsinline", "");
        video.style.width = "100%";
        video.style.height = "100%";
        video.style.objectFit = "cover";
        video.style.display = "block";
        lightboxMedia.appendChild(video);
        video.play().catch(() => {});
      } else {
        const img = document.createElement("img");
        img.src = m.image;
        img.alt = m.title || "Memory";
        lightboxMedia.appendChild(img);
      }
    } else {
      const [c1, c2] = m.palette || ["#f6c1a8", "#d97b93"];
      const placeholder = document.createElement("div");
      placeholder.className = "polaroid-placeholder";
      placeholder.style.background = `linear-gradient(145deg, ${c1} 0%, ${c2} 100%)`;
      placeholder.innerHTML = ICONS[m.icon] || ICONS.heart;
      lightboxMedia.appendChild(placeholder);
    }
    lightboxDate.textContent = m.date || "";
    lightboxTitle.textContent = m.title || "";
    lightboxCaption.textContent = m.caption || "";
    lightbox.classList.add("is-open");
    lightbox.setAttribute("aria-hidden", "false");
  }

  function closeLightbox() {
    stopActiveCardAudio();
    lightbox.classList.remove("is-open");
    lightbox.setAttribute("aria-hidden", "true");
  }

  // ---------- Progress Dots ----------
  function setDots(step) {
    const order = ["gift", "cake", "memories"];
    const idx = order.indexOf(step);
    progressDots.forEach((dot, i) => {
      dot.classList.toggle("is-active", i === idx);
      dot.classList.toggle("is-done", i < idx);
    });
  }

  function setCandleLight(val) {
    document.documentElement.style.setProperty("--candle-light", Math.max(0, Math.min(1, val)).toFixed(3));
  }

  function flashBloom() {
    lightBloom.classList.add("is-flashing");
    setTimeout(() => lightBloom.classList.remove("is-flashing"), 520);
  }

  // ---------- Canvas Particles ----------
  function resizeCanvas() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initDust() {
    dustMotes = Array.from({ length: 38 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.8 + Math.random() * 2.2,
      vy: -0.1 - Math.random() * 0.25,
      vx: (Math.random() - 0.5) * 0.16,
      alpha: 0.14 + Math.random() * 0.34,
      twinkle: Math.random() * Math.PI * 2,
    }));
  }

  function spawnSpark(x, y, count = 3, boost = 1) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const speed = (1.1 + Math.random() * 2.8) * boost;
      particles.push({
        type: "spark",
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.4,
        life: 0,
        maxLife: 0.38 + Math.random() * 0.4,
        r: 1.4 + Math.random() * 2.4,
        color: Math.random() > 0.35 ? "#ffd37a" : "#ff8d3d",
      });
    }
  }

  function spawnSmoke(x, y, count = 2) {
    for (let i = 0; i < count; i++) {
      particles.push({
        type: "smoke",
        x: x + (Math.random() - 0.5) * 5,
        y,
        vx: (Math.random() - 0.5) * 0.35,
        vy: -0.7 - Math.random() * 0.7,
        life: 0,
        maxLife: 1.1 + Math.random() * 0.85,
        r: 3 + Math.random() * 3.5,
      });
    }
  }

  function spawnConfettiBurst(x, y, count = 68) {
    const colors = ["#f3d49b", "#e892a7", "#fff4dc", "#c9b8f5", "#ff9d5c", "#a8e0d8"];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.5 + Math.random() * 6.8;
      particles.push({
        type: "confetti",
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.6,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.25,
        w: 5 + Math.random() * 6,
        h: 3 + Math.random() * 4,
        life: 0,
        maxLife: 1.6 + Math.random() * 1.4,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  function updateAndDrawFX(dt) {
    ctx.clearRect(0, 0, width, height);

    // Floating warm dust motes
    for (const m of dustMotes) {
      m.y += m.vy * (dt * 60);
      m.x += m.vx * (dt * 60);
      m.twinkle += dt * 1.4;
      if (m.y < -10) {
        m.y = height + 10;
        m.x = Math.random() * width;
      }
      if (m.x < -10) m.x = width + 10;
      if (m.x > width + 10) m.x = -10;
      const a = m.alpha * (0.55 + Math.sin(m.twinkle) * 0.45);
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 224, 168, ${a.toFixed(3)})`;
      ctx.fill();
    }

    // Active particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      const inv = 1 - t;

      if (p.type === "spark") {
        p.vy += 4.2 * dt;
        p.x += p.vx * (dt * 60);
        p.y += p.vy * (dt * 60);
        ctx.globalAlpha = inv;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.4 + inv * 0.6), 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      } else if (p.type === "smoke") {
        p.x += (p.vx + Math.sin(p.life * 4) * 0.25) * (dt * 60);
        p.y += p.vy * (dt * 60);
        p.r += dt * 7;
        ctx.globalAlpha = inv * 0.3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = "#e8d7ce";
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (p.type === "confetti") {
        p.vy += 6.5 * dt;
        p.vx *= 0.99;
        p.x += p.vx * (dt * 60);
        p.y += p.vy * (dt * 60);
        p.rot += p.vrot * (dt * 60);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, inv * 1.4);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
    }
  }

  // ---------- Lighter Positioning ----------
  function setLighterVisible(visible) {
    lighter.visible = visible;
    lighterEl.classList.toggle("is-visible", visible);
    body.classList.toggle("lighter-active", visible && !pointer.isTouch);
  }

  function getFlameTip() {
    // Flame tip sits at top-center above the lighter body
    return {
      x: lighter.x,
      y: lighter.y - 6,
    };
  }

  function updateLighter(dt) {
    if (!lighter.visible) return;
    const locked = phase === "GIFT" && isLighterLocked();
    const targetX = !locked && pointer.hasMoved
      ? pointer.x
      : width * 0.5 + Math.sin(performance.now() * 0.0014) * (locked ? 8 : 28) + 125;
    const targetY = !locked && pointer.hasMoved
      ? pointer.y + (pointer.isTouch ? -48 : 0)
      : height * 0.56 + Math.cos(performance.now() * 0.0018) * 6;

    const ease = 1 - Math.exp(-16 * dt);
    const dx = targetX - lighter.x;
    lighter.vx = dx;
    lighter.x += dx * ease;
    lighter.y += (targetY - lighter.y) * ease;
    lighter.angle = Math.max(-18, Math.min(18, dx * 0.35));

    // Translate so flame anchor aligns right at (lighter.x, lighter.y)
    lighterEl.style.transform = `translate3d(${lighter.x - 30}px, ${lighter.y - 2}px, 0) rotate(${lighter.angle}deg)`;
  }

  // ---------- Cake & Candles Setup ----------
  function setupCake() {
    cakeSlotsEl.innerHTML = "";
    trayCandlesEl.innerHTML = "";
    slots = [];
    candles = [];
    meltElapsed = 0;
    meltingTransitionDone = false;
    meltBarFill.style.width = "0%";
    btnSkipMelt.classList.add("is-hidden");
    cakeTitleEl.textContent = "Place the candles on the cake";
    cakeHintEl.textContent = CFG.cakePlaceHint || "Drag the candles onto the cake";

    const count = Math.max(3, Math.min(7, Number(CFG.candleCount) || 5));
    const startPct = 31;
    const endPct = 69;

    for (let i = 0; i < count; i++) {
      const ratio = count === 1 ? 0.5 : i / (count - 1);
      const xPct = startPct + (endPct - startPct) * ratio;
      // Gentle arc along the curved cake top oval
      const arc = Math.sin(ratio * Math.PI);
      const yPct = 28.5 + arc * 3.1;

      const slotEl = document.createElement("div");
      slotEl.className = "candle-slot";
      slotEl.style.left = `${xPct}%`;
      slotEl.style.top = `${yPct}%`;
      cakeSlotsEl.appendChild(slotEl);
      slots.push({ el: slotEl, xPct, yPct, filled: false, candle: null });

      const [c1, c2] = CANDLE_PALETTES[i % CANDLE_PALETTES.length];
      const candleEl = document.createElement("div");
      candleEl.className = "candle in-tray";
      candleEl.style.setProperty("--c-color-1", c1);
      candleEl.style.setProperty("--c-color-2", c2);
      candleEl.style.setProperty("--candle-h", `${58 + (i % 2) * 8}px`);
      candleEl.innerHTML = `
        <div class="candle-wax-base"></div>
        <div class="candle-body">
          <span class="candle-drip d1"></span>
          <span class="candle-drip d2"></span>
        </div>
        <div class="candle-wick">
          <div class="candle-flame-wrap">
            <div class="c-glow"></div>
            <div class="c-outer"></div>
            <div class="c-core"></div>
          </div>
        </div>
      `;

      const candleObj = {
        id: i,
        el: candleEl,
        placed: false,
        lit: false,
        out: false,
        meltProgress: 0,
        meltSpeed: 0.92 + Math.random() * 0.16,
      };
      candles.push(candleObj);

      candleEl.addEventListener("pointerdown", (e) => onCandlePointerDown(e, candleObj));
      trayCandlesEl.appendChild(candleEl);
    }
  }

  function onCandlePointerDown(e, candleObj) {
    if (phase !== "CAKE_PLACE" || candleObj.placed) return;
    e.preventDefault();
    pointer.isTouch = e.pointerType === "touch";
    dragging = { candle: candleObj, pointerId: e.pointerId };

    candleObj.el.classList.remove("in-tray");
    candleObj.el.classList.add("is-dragging");
    document.body.appendChild(candleObj.el);
    moveDraggedCandle(e.clientX, e.clientY);
  }

  function moveDraggedCandle(x, y) {
    if (!dragging) return;
    dragging.candle.el.style.left = `${x}px`;
    dragging.candle.el.style.top = `${y}px`;

    const nearest = findNearestSlot(x, y, 78);
    slots.forEach((s) => s.el.classList.toggle("is-hover", s === nearest));
  }

  function findNearestSlot(x, y, maxDist = 78) {
    let best = null;
    let bestD = maxDist;
    for (const s of slots) {
      if (s.filled) continue;
      const r = s.el.getBoundingClientRect();
      const sx = r.left + r.width / 2;
      const sy = r.top + r.height * 0.72;
      const d = Math.hypot(x - sx, y - sy);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  function placeCandleInSlot(candleObj, slot) {
    candleObj.placed = true;
    candleObj.el.classList.remove("in-tray", "is-dragging");
    candleObj.el.classList.add("is-placed");
    candleObj.el.style.left = "";
    candleObj.el.style.top = "";
    slot.filled = true;
    slot.candle = candleObj;
    slot.el.classList.remove("is-hover");
    slot.el.classList.add("is-filled");
    slot.el.appendChild(candleObj.el);

    const r = slot.el.getBoundingClientRect();
    spawnSpark(r.left + r.width / 2, r.bottom - 14, 6, 0.7);
    SoundFX.placeCandle();

    checkAllCandlesPlaced();
  }

  function checkAllCandlesPlaced() {
    if (candles.every((c) => c.placed)) {
      phase = "CAKE_LIGHT";
      cakeTitleEl.textContent = "Light up the candles";
      cakeHintEl.textContent = CFG.cakeLightHint || "Now light each candle with the lighter";
      setLighterVisible(true);
    }
  }

  // ---------- Phase Transitions ----------
  function enterCakePhase() {
    phase = "CAKE_PLACE";
    body.className = "state-cake";
    sceneGift.classList.remove("is-active");
    sceneCake.classList.add("is-active");
    setDots("cake");
    setCandleLight(0.08);
    setLighterVisible(false);
    setupCake();
  }

  function enterMeltingPhase() {
    if (phase === "MELTING") return;
    phase = "MELTING";
    body.className = "state-melting";
    setLighterVisible(false);
    meltElapsed = 0;
    btnSkipMelt.classList.remove("is-hidden");
    cakeTitleEl.textContent = "Make a wish…";
  }

  function enterMemoriesPhase() {
    if (phase === "MEMORIES") return;
    phase = "MEMORIES";
    setLighterVisible(false);
    flashBloom();
    SoundFX.memoriesReveal();
    spawnConfettiBurst(width * 0.5, height * 0.36, 90);

    setTimeout(() => {
      body.className = "state-memories";
      sceneCake.classList.remove("is-active");
      sceneMemories.classList.add("is-active");
      setDots("memories");
      setCandleLight(0.38);
      window.scrollTo({ top: 0, behavior: "instant" });

      // Stagger reveal polaroids
      const cards = memoriesGrid.querySelectorAll(".polaroid");
      cards.forEach((card, i) => {
        setTimeout(() => card.classList.add("is-revealed"), 140 + i * 110);
      });
    }, 320);
  }

  function replayAll() {
    closeLightbox();
    phase = "GIFT";
    burnProgress = 0;
    meltElapsed = 0;
    meltingTransitionDone = false;
    burnRingFill.style.strokeDashoffset = RING_CIRCUMFERENCE;
    giftBox.classList.remove("is-burning", "is-open");

    body.className = "state-gift";
    sceneMemories.classList.remove("is-active");
    sceneCake.classList.remove("is-active");
    sceneGift.classList.add("is-active");
    memoriesGrid.querySelectorAll(".polaroid").forEach((c) => c.classList.remove("is-revealed"));
    setDots("gift");
    setCandleLight(0);
    setLighterVisible(true);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // ---------- Main Animation Loop ----------
  function tick(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    updateLighter(dt);

    if (adminOpen) {
      updateAndDrawFX(dt);
      requestAnimationFrame(tick);
      return;
    }

    // Act 1: Burning the gift wax seal
    if (phase === "GIFT") {
      updateCountdownUI();
      if (isLighterLocked()) {
        burnProgress = 0;
        burnRingFill.style.strokeDashoffset = RING_CIRCUMFERENCE.toFixed(2);
        updateAndDrawFX(dt);
        requestAnimationFrame(tick);
        return;
      }
      const tip = getFlameTip();
      const sealRect = burnSeal.getBoundingClientRect();
      const sx = sealRect.left + sealRect.width / 2;
      const sy = sealRect.top + sealRect.height / 2;
      const dist = Math.hypot(tip.x - sx, tip.y - sy);
      const isOverSeal = dist < 74 && (pointer.hasMoved || false);

      if (isOverSeal) {
        burnProgress = Math.min(1, burnProgress + dt * 0.68);
        giftBox.classList.add("is-burning");
        if (Math.random() < 0.72) spawnSpark(sx + (Math.random() - 0.5) * 18, sy, 2, 1.05);
        if (Math.random() < 0.35) spawnSmoke(sx, sy - 8, 1);
        SoundFX.spark();
        setCandleLight(0.18 + burnProgress * 0.38);
      } else {
        burnProgress = Math.max(0, burnProgress - dt * 0.25);
        giftBox.classList.remove("is-burning");
        setCandleLight(burnProgress * 0.28);
      }

      burnRingFill.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - burnProgress)).toFixed(2);

      if (burnProgress >= 1) {
        phase = "OPENING";
        giftBox.classList.remove("is-burning");
        giftBox.classList.add("is-open");
        setLighterVisible(false);
        SoundFX.giftOpen();
        spawnConfettiBurst(sx, sy - 20, 76);
        spawnSpark(sx, sy, 26, 1.8);
        flashBloom();
        setTimeout(enterCakePhase, 1050);
      }
    }

    // Act 2: Lighting candles with the lighter
    if (phase === "CAKE_LIGHT") {
      const tip = getFlameTip();
      let litCount = 0;

      for (const c of candles) {
        if (c.lit) {
          litCount++;
          continue;
        }
        const wickEl = c.el.querySelector(".candle-wick");
        if (!wickEl) continue;
        const r = wickEl.getBoundingClientRect();
        const wx = r.left + r.width / 2;
        const wy = r.top;
        const dist = Math.hypot(tip.x - wx, tip.y - wy);
        if (dist < 42 && pointer.hasMoved) {
          c.lit = true;
          c.el.classList.add("is-lit");
          litCount++;
          spawnSpark(wx, wy, 12, 1.1);
          SoundFX.ignite(c.id);
        }
      }

      const ratio = candles.length ? litCount / candles.length : 0;
      setCandleLight(0.12 + ratio * 0.88);

      if (litCount === candles.length && candles.length > 0) {
        // Moment to admire the fully lit cake before melting starts
        phase = "CAKE_ADMIRE";
        setLighterVisible(false);
        setTimeout(() => {
          if (phase === "CAKE_ADMIRE") enterMeltingPhase();
        }, 900);
      }
    }

    // Act 3: Melting candles
    if (phase === "MELTING") {
      meltElapsed += dt;
      const globalP = Math.min(1, meltElapsed / meltDuration);
      meltBarFill.style.width = `${(globalP * 100).toFixed(1)}%`;

      let activeLit = 0;
      for (const c of candles) {
        c.meltProgress = Math.min(1, globalP * c.meltSpeed);
        c.el.style.setProperty("--melt-p", c.meltProgress.toFixed(3));

        const wickEl = c.el.querySelector(".candle-wick");
        const r = wickEl ? wickEl.getBoundingClientRect() : null;

        if (c.meltProgress < 0.96) {
          activeLit++;
          if (r && Math.random() < 0.08) {
            spawnSpark(r.left + r.width / 2, r.top - 4, 1, 0.45);
          }
          if (r && Math.random() < 0.1) {
            spawnSmoke(r.left + r.width / 2, r.top - 10, 1);
          }
        } else if (!c.out) {
          c.out = true;
          c.el.classList.add("is-out");
          c.el.classList.remove("is-lit");
          if (r) spawnSmoke(r.left + r.width / 2, r.top - 2, 5);
          SoundFX.poof();
        }
      }

      const warmRatio = candles.length ? activeLit / candles.length : 0;
      setCandleLight(0.18 + warmRatio * 0.82);

      if (globalP >= 1 && !meltingTransitionDone) {
        meltingTransitionDone = true;
        setTimeout(enterMemoriesPhase, 900);
      }
    }

    updateAndDrawFX(dt);
    requestAnimationFrame(tick);
  }

  // ---------- Global Events ----------
  window.addEventListener("pointermove", (e) => {
    if (adminOpen) return;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.isTouch = e.pointerType === "touch";
    pointer.hasMoved = true;
    if (dragging && e.pointerId === dragging.pointerId) {
      moveDraggedCandle(e.clientX, e.clientY);
    }
  });

  window.addEventListener("pointerdown", (e) => {
    if (adminOpen) return;
    unlockBackgroundMusic();
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.isTouch = e.pointerType === "touch";
    pointer.hasMoved = true;
  });

  window.addEventListener("pointerup", (e) => {
    if (!dragging || e.pointerId !== dragging.pointerId) return;
    const { candle } = dragging;
    dragging = null;
    const nearest = findNearestSlot(e.clientX, e.clientY, 92);
    slots.forEach((s) => s.el.classList.remove("is-hover"));

    if (nearest) {
      placeCandleInSlot(candle, nearest);
    } else {
      candle.el.classList.remove("is-dragging");
      candle.el.classList.add("in-tray");
      candle.el.style.left = "";
      candle.el.style.top = "";
      trayCandlesEl.appendChild(candle.el);
    }
  });

  // Clicking the locked lighter or gift box before countdown hits 0 spawns floating "Haty Bosa !" right where clicked
  lighterEl.addEventListener("pointerdown", (e) => {
    if (phase === "GIFT" && isLighterLocked() && !adminOpen) {
      e.stopPropagation();
      showLockedToast(e.clientX, e.clientY);
    }
  });

  giftBox.addEventListener("pointerdown", (e) => {
    if (phase === "GIFT" && isLighterLocked() && !adminOpen) {
      showLockedToast(e.clientX, e.clientY);
    }
  });

  // Also allow clicking/tapping the gift seal directly for quick keyboard/accessibility support
  giftBox.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (phase === "GIFT") {
        if (isLighterLocked()) {
          showLockedToast();
          return;
        }
        pointer.hasMoved = true;
        burnProgress = 1;
      }
    }
  });

  btnSkipMelt.addEventListener("click", enterMemoriesPhase);
  btnSound.addEventListener("click", () => SoundFX.toggleMute());
  btnReplay.addEventListener("click", replayAll);
  btnReplayBottom.addEventListener("click", replayAll);

  lightboxClose.addEventListener("click", closeLightbox);
  lightbox.querySelector(".lightbox-backdrop").addEventListener("click", closeLightbox);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeLightbox();
  });

  window.addEventListener("resize", () => {
    resizeCanvas();
  });

  // ---------- Public API for Admin Studio ----------
  function jumpToScene(step) {
    closeLightbox();
    if (step === "gift") {
      replayAll();
    } else if (step === "cake") {
      phase = "CAKE_PLACE";
      body.className = "state-cake";
      sceneGift.classList.remove("is-active");
      sceneMemories.classList.remove("is-active");
      sceneCake.classList.add("is-active");
      setDots("cake");
      setCandleLight(0.08);
      setLighterVisible(false);
      setupCake();
    } else if (step === "memories") {
      phase = "MEMORIES";
      body.className = "state-memories";
      sceneGift.classList.remove("is-active");
      sceneCake.classList.remove("is-active");
      sceneMemories.classList.add("is-active");
      setDots("memories");
      setCandleLight(0.38);
      setLighterVisible(false);
      memoriesGrid.querySelectorAll(".polaroid").forEach((c) => c.classList.add("is-revealed"));
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    if (adminOpen) body.classList.add("admin-open");
  }

  window.BIRTHDAY_APP = {
    STORAGE_KEY,
    getConfig: () => JSON.parse(JSON.stringify(CFG)),
    getDefaultConfig: () => JSON.parse(JSON.stringify(DEFAULT_CFG)),
    applyConfigObject(nextCfg, options = {}) {
      CFG = JSON.parse(JSON.stringify(nextCfg));
      window.BIRTHDAY_CONFIG = CFG;
      applyConfig();
      if (phase === "CAKE_PLACE") {
        setupCake();
      }
      if (options.persist) {
        return idbSaveConfig(CFG).then(() => {
          // Best-effort lightweight mirror for instant sync on reload if small enough
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(CFG));
          } catch {}
        });
      }
      return Promise.resolve();
    },
    async saveConfig(nextCfg) {
      CFG = JSON.parse(JSON.stringify(nextCfg));
      window.BIRTHDAY_CONFIG = CFG;
      applyConfig();
      if (phase === "CAKE_PLACE") {
        setupCake();
      }
      // 1. Save persistently to server so EVERY device sees the update immediately
      try {
        const res = await fetch("/api/nosty/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ config: CFG }),
        });
        if (!res.ok) {
          throw new Error(`Server save failed (${res.status})`);
        }
      } catch (err) {
        console.warn("[Nosty] Server save failed, kept locally:", err);
        throw err;
      }
      // 2. Also mirror locally for instant reload
      await idbSaveConfig(CFG);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(CFG));
      } catch {}
    },
    resetConfig() {
      localStorage.removeItem(STORAGE_KEY);
      idbClearConfig();
      fetch("/api/nosty/config", { method: "DELETE" }).catch(() => {});
      CFG = JSON.parse(JSON.stringify(DEFAULT_CFG));
      window.BIRTHDAY_CONFIG = CFG;
      applyConfig();
      if (phase === "CAKE_PLACE") {
        setupCake();
      }
    },
    jumpTo: jumpToScene,
    spawnBosaPrompt: (x, y, text, onKiss) => showLockedToast(x, y, text, onKiss),
    spawnKissBurst: (x, y, intensity) => spawnKissBurst(x, y, intensity),
    setAdminOpen(isOpen) {
      adminOpen = Boolean(isOpen);
      body.classList.toggle("admin-open", adminOpen);
      if (adminOpen) {
        dragging = null;
        body.classList.remove("lighter-active");
      } else if (phase === "GIFT" || phase === "CAKE_LIGHT") {
        setLighterVisible(true);
      }
      syncBackgroundMusic();
    },
  };

  // ---------- Init ----------
  applyConfig();
  resizeCanvas();
  initDust();
  burnRingFill.style.strokeDasharray = RING_CIRCUMFERENCE;
  burnRingFill.style.strokeDashoffset = RING_CIRCUMFERENCE;
  setDots("gift");
  setLighterVisible(true);
  requestAnimationFrame(tick);

  // Direct preview route: /Nosty/memories opens the Memories act straight away
  const openMemoriesDirect = /\/memories\/?$/i.test(window.location.pathname);
  if (openMemoriesDirect) {
    jumpToScene("memories");
  }

  // Hydrate latest config from server first (shared across ALL devices), fallback to IndexedDB
  (async () => {
    let loaded = null;
    try {
      const res = await fetch(`/api/nosty/config?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (json && json.config && typeof json.config === "object") {
          loaded = json.config;
        }
      }
    } catch {}
    if (!loaded) {
      loaded = await idbGetConfig();
    }
    if (!loaded) return;
    CFG = applyMemory5DefaultMigration(
      Object.assign({}, JSON.parse(JSON.stringify(DEFAULT_CFG)), loaded)
    );
    window.BIRTHDAY_CONFIG = CFG;
    applyConfig();
    if (phase === "CAKE_PLACE") setupCake();
    window.dispatchEvent(new CustomEvent("birthday-config-hydrated"));
  })();
})();
