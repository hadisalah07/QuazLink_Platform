(() => {
  const card = document.getElementById("letter-card");
  const cover = document.getElementById("parchment-cover");
  const canvas = document.getElementById("letter-burn-canvas");
  const statusEl = document.getElementById("match-status");
  const striker = document.getElementById("match-striker");
  const matchHome = document.getElementById("match-home");
  const matchstick = document.getElementById("matchstick");
  const matchDock = document.getElementById("match-dock");
  const parchmentSub = document.getElementById("parchment-sub");
  const memoriesFooter = document.querySelector(".memories-footer");

  // Cute "Haty bosa el awl !" Popup
  const kissOverlay = document.getElementById("kiss-popup-overlay");
  const kissBackdrop = document.getElementById("kiss-popup-backdrop");
  const kissCard = kissOverlay ? kissOverlay.querySelector(".kiss-popup-card") : null;
  const kissCloseBtn = document.getElementById("kiss-popup-close");
  const kissInput = document.getElementById("kiss-popup-input");
  const kissSubmitBtn = document.getElementById("kiss-popup-submit");
  const kissChips = Array.from(document.querySelectorAll(".kiss-chip"));

  if (!card || !cover || !canvas || !matchstick || !striker) return;

  const ctx = canvas.getContext("2d");

  let w = 0;
  let h = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  // State
  let matchUnlockedByKiss = false;
  let isLit = false;
  let isBurning = false;
  let isRevealed = false;
  let strikeDistance = 0;
  let lastStrikePos = null;
  let dragPointerId = null;
  let lastPointer = { x: 0, y: 0 };

  // Burn animation state
  let burnOrigin = { x: 0, y: 0 };
  let burnRadius = 0;
  let maxBurnRadius = 0;
  let burnSeeds = [];
  let embers = [];
  let animRaf = null;
  let lastFrame = 0;

  // Offscreen clean parchment texture
  const parchmentBuffer = document.createElement("canvas");
  const pbCtx = parchmentBuffer.getContext("2d");

  // ---------- Subtle Synthesized Sound Effects ----------
  let sfxCtx = null;
  function getAudioCtx() {
    const btnSound = document.getElementById("btn-sound");
    if (btnSound && btnSound.classList.contains("is-muted")) return null;
    if (!sfxCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      sfxCtx = new AC();
    }
    if (sfxCtx.state === "suspended") sfxCtx.resume().catch(() => {});
    return sfxCtx;
  }

  function playNoiseBurst(duration, gainPeak, highpass = 1200) {
    const ac = getAudioCtx();
    if (!ac) return;
    const len = Math.floor(ac.sampleRate * duration);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = highpass;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(gainPeak, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start();
  }

  let lastScratchTime = 0;
  function playStrikeScratch() {
    const now = performance.now();
    if (now - lastScratchTime < 75) return;
    lastScratchTime = now;
    playNoiseBurst(0.07, 0.055, 2200);
  }

  function playIgniteWhoosh() {
    playNoiseBurst(0.32, 0.14, 650);
    const ac = getAudioCtx();
    if (!ac) return;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(220, ac.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ac.currentTime + 0.18);
    g.gain.setValueAtTime(0.04, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.25);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + 0.27);
  }

  function playRevealChime() {
    const ac = getAudioCtx();
    if (!ac) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const t = ac.currentTime + i * 0.08;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.04, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.95);
    });
  }

  // ---------- Generate Aged Parchment / Papyrus Texture ----------
  function buildParchmentTexture() {
    const rect = cover.getBoundingClientRect();
    w = Math.max(200, Math.round(rect.width));
    h = Math.max(200, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    parchmentBuffer.width = Math.round(w * dpr);
    parchmentBuffer.height = Math.round(h * dpr);
    pbCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Base warm papyrus gradient
    const bg = pbCtx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#ebd9b6");
    bg.addColorStop(0.5, "#dfc494");
    bg.addColorStop(1, "#cfa972");
    pbCtx.fillStyle = bg;
    pbCtx.fillRect(0, 0, w, h);

    // Soft aged edge vignette
    const vig = pbCtx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, "rgba(255, 248, 228, 0.22)");
    vig.addColorStop(0.65, "rgba(170, 120, 62, 0.08)");
    vig.addColorStop(1, "rgba(104, 62, 24, 0.55)");
    pbCtx.fillStyle = vig;
    pbCtx.fillRect(0, 0, w, h);

    // Subtle woven papyrus fibers
    pbCtx.lineWidth = 1;
    for (let y = 0; y < h; y += 6) {
      pbCtx.strokeStyle = `rgba(120, 78, 34, ${(0.03 + Math.random() * 0.05).toFixed(3)})`;
      pbCtx.beginPath();
      pbCtx.moveTo(0, y + (Math.random() - 0.5) * 1.5);
      pbCtx.lineTo(w, y + (Math.random() - 0.5) * 1.5);
      pbCtx.stroke();
    }
    for (let x = 0; x < w; x += 10) {
      pbCtx.strokeStyle = `rgba(130, 86, 38, ${(0.02 + Math.random() * 0.04).toFixed(3)})`;
      pbCtx.beginPath();
      pbCtx.moveTo(x + (Math.random() - 0.5) * 1.5, 0);
      pbCtx.lineTo(x + (Math.random() - 0.5) * 1.5, h);
      pbCtx.stroke();
    }

    // Fine organic age speckles
    for (let i = 0; i < 240; i++) {
      const sx = Math.random() * w;
      const sy = Math.random() * h;
      const r = 0.6 + Math.random() * 2.2;
      pbCtx.fillStyle = `rgba(110, 68, 28, ${(0.04 + Math.random() * 0.08).toFixed(3)})`;
      pbCtx.beginPath();
      pbCtx.arc(sx, sy, r, 0, Math.PI * 2);
      pbCtx.fill();
    }

    // Delicate inner border
    pbCtx.strokeStyle = "rgba(105, 62, 26, 0.34)";
    pbCtx.lineWidth = 1.5;
    pbCtx.strokeRect(14, 14, w - 28, h - 28);

    // Draw onto main canvas if not yet revealed
    if (!isRevealed) {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(parchmentBuffer, 0, 0, w, h);
    }
  }

  // ---------- Organic Jagged Burn Hole Path ----------
  function initBurnSeeds() {
    const count = 48;
    burnSeeds = Array.from({ length: count }, (_, i) => ({
      angle: (i / count) * Math.PI * 2,
      wobble: 0.88 + Math.random() * 0.24,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  function traceBurnHole(targetCtx, cx, cy, r, t) {
    targetCtx.beginPath();
    burnSeeds.forEach((s, i) => {
      const jitter = s.wobble + Math.sin(t * 6 + s.phase) * 0.04;
      const rr = Math.max(0, r * jitter);
      const px = cx + Math.cos(s.angle) * rr;
      const py = cy + Math.sin(s.angle) * rr;
      if (i === 0) targetCtx.moveTo(px, py);
      else targetCtx.lineTo(px, py);
    });
    targetCtx.closePath();
  }

  function spawnRimEmbers(cx, cy, r, count = 4) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = burnSeeds[Math.floor(Math.random() * burnSeeds.length)];
      const rr = r * (s ? s.wobble : 1);
      embers.push({
        x: cx + Math.cos(a) * rr,
        y: cy + Math.sin(a) * rr,
        vx: (Math.random() - 0.5) * 32,
        vy: -24 - Math.random() * 58,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.55,
        r: 1.6 + Math.random() * 2.8,
        smoke: Math.random() < 0.28,
      });
    }
  }

  function renderBurnFrame(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    const t = now * 0.001;

    if (isBurning && !isRevealed) {
      const speed = Math.max(105, maxBurnRadius / 3.8);
      burnRadius += speed * dt;
      if (burnRadius < maxBurnRadius * 0.96) {
        spawnRimEmbers(burnOrigin.x, burnOrigin.y, burnRadius, 5);
      }
    }

    // Draw clean parchment first
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(parchmentBuffer, 0, 0, w, h);

    if (burnRadius > 0) {
      // Charred dark rim outside the burn hole
      ctx.save();
      traceBurnHole(ctx, burnOrigin.x, burnOrigin.y, burnRadius + 16, t);
      ctx.fillStyle = "rgba(42, 18, 8, 0.88)";
      ctx.fill();

      // Glowing orange ember ring
      traceBurnHole(ctx, burnOrigin.x, burnOrigin.y, burnRadius + 7, t);
      ctx.fillStyle = "#ff6a00";
      ctx.shadowColor = "#ff9d2e";
      ctx.shadowBlur = 18;
      ctx.fill();
      ctx.shadowBlur = 0;

      // Bright yellow hot edge
      traceBurnHole(ctx, burnOrigin.x, burnOrigin.y, burnRadius + 2.5, t);
      ctx.fillStyle = "#ffd97d";
      ctx.fill();
      ctx.restore();

      // Punch transparent hole revealing the letter underneath!
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      traceBurnHole(ctx, burnOrigin.x, burnOrigin.y, burnRadius, t);
      ctx.fillStyle = "#000";
      ctx.fill();
      ctx.restore();
    }

    // Update & draw sparks/smoke along the burning edge
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i];
      e.life += dt;
      if (e.life >= e.maxLife) {
        embers.splice(i, 1);
        continue;
      }
      const inv = 1 - e.life / e.maxLife;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.smoke) {
        e.r += dt * 10;
        ctx.fillStyle = `rgba(232, 214, 198, ${(inv * 0.28).toFixed(3)})`;
      } else {
        ctx.fillStyle = inv > 0.5 ? `rgba(255, 224, 128, ${inv.toFixed(3)})` : `rgba(255, 110, 32, ${inv.toFixed(3)})`;
      }
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isBurning && burnRadius >= maxBurnRadius * 1.08 && !isRevealed) {
      isRevealed = true;
      isBurning = false;
      cover.classList.remove("is-burning", "is-awaiting-flame");
      cover.classList.add("is-revealed");
      matchDock.classList.add("is-done");
      if (memoriesFooter) memoriesFooter.classList.add("is-visible");
      playRevealChime();
    }

    if (isBurning || embers.length > 0) {
      animRaf = requestAnimationFrame(renderBurnFrame);
    } else {
      animRaf = null;
    }
  }

  function startBurnAt(clientX, clientY) {
    if (isBurning || isRevealed) return;
    const rect = cover.getBoundingClientRect();
    burnOrigin = {
      x: Math.max(20, Math.min(rect.width - 20, clientX - rect.left)),
      y: Math.max(20, Math.min(rect.height - 20, clientY - rect.top)),
    };
    const dx = Math.max(burnOrigin.x, rect.width - burnOrigin.x);
    const dy = Math.max(burnOrigin.y, rect.height - burnOrigin.y);
    maxBurnRadius = Math.hypot(dx, dy) + 32;
    burnRadius = 8;
    initBurnSeeds();

    isBurning = true;
    cover.classList.remove("is-awaiting-flame");
    cover.classList.add("is-burning");
    statusEl.textContent = "Watching the parchment burn away…";
    returnMatchHome();
    playIgniteWhoosh();

    lastFrame = performance.now();
    if (!animRaf) animRaf = requestAnimationFrame(renderBurnFrame);
  }

  // ---------- Draggable Matchstick Logic ----------
  function igniteMatch() {
    if (isLit) return;
    isLit = true;
    matchstick.classList.add("is-lit");
    striker.classList.remove("is-active");
    cover.classList.add("is-awaiting-flame");
    statusEl.textContent = 'It’s lit! Bring the flame to "Fire Here" 🔥';
    if (parchmentSub) parchmentSub.textContent = "Touch the flame right here to reveal your note";
    playIgniteWhoosh();
  }

  function returnMatchHome() {
    dragPointerId = null;
    lastStrikePos = null;
    matchstick.classList.remove("is-dragging");
    matchstick.style.left = "";
    matchstick.style.top = "";
    striker.classList.remove("is-active");
    if (matchstick.parentElement !== matchHome) {
      matchHome.appendChild(matchstick);
    }
  }

  function positionMatchAt(x, y) {
    // Keep the match head right under the pointer
    matchstick.style.left = `${x - 12}px`;
    matchstick.style.top = `${y - 16}px`;
  }

  function pointInRect(x, y, rect, pad = 10) {
    return (
      x >= rect.left - pad &&
      x <= rect.right + pad &&
      y >= rect.top - pad &&
      y <= rect.bottom + pad
    );
  }

  function openKissPopup() {
    if (!kissOverlay) return;
    kissOverlay.classList.add("is-open");
    kissOverlay.setAttribute("aria-hidden", "false");
    if (kissInput) {
      kissInput.value = "";
      kissInput.placeholder = "Ekteby bosa hena... 💋😘";
      setTimeout(() => kissInput.focus(), 80);
    }
  }

  function closeKissPopup() {
    if (!kissOverlay) return;
    kissOverlay.classList.remove("is-open");
    kissOverlay.setAttribute("aria-hidden", "true");
  }

  function submitKissPopup() {
    const val = (kissInput ? kissInput.value : "").trim();
    if (!val) {
      if (kissCard) {
        kissCard.classList.remove("is-shake");
        void kissCard.offsetWidth;
        kissCard.classList.add("is-shake");
      }
      if (kissInput) {
        kissInput.placeholder = "Ekteby bosa el awl 😜💋";
        kissInput.focus();
      }
      return;
    }

    matchUnlockedByKiss = true;
    const rect = kissSubmitBtn ? kissSubmitBtn.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    closeKissPopup();
    statusEl.textContent = "Yay! Now grab the matchstick & rub it across the strip 🔥";

    if (window.BIRTHDAY_APP && typeof window.BIRTHDAY_APP.spawnKissBurst === "function") {
      window.BIRTHDAY_APP.spawnKissBurst(cx, cy, 4);
      setTimeout(() => window.BIRTHDAY_APP.spawnKissBurst(window.innerWidth / 2, window.innerHeight * 0.45, 5), 220);
    }
  }

  if (kissSubmitBtn) kissSubmitBtn.addEventListener("click", submitKissPopup);
  if (kissCloseBtn) kissCloseBtn.addEventListener("click", closeKissPopup);
  if (kissBackdrop) kissBackdrop.addEventListener("click", closeKissPopup);
  if (kissInput) {
    kissInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitKissPopup();
      }
    });
  }
  kissChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      if (!kissInput) return;
      kissInput.value = `${kissInput.value}${kissInput.value ? " " : ""}${chip.dataset.kiss || ""}`;
      kissInput.focus();
    });
  });

  matchstick.addEventListener("pointerdown", (e) => {
    if (isRevealed || isBurning) return;
    e.preventDefault();
    e.stopPropagation();

    // First gate: open cute popup asking for a kiss before unlocking the matchstick!
    if (!matchUnlockedByKiss) {
      openKissPopup();
      return;
    }

    dragPointerId = e.pointerId;
    lastPointer = { x: e.clientX, y: e.clientY };
    lastStrikePos = null;

    document.body.appendChild(matchstick);
    matchstick.classList.add("is-dragging");
    positionMatchAt(e.clientX, e.clientY);
  });

  window.addEventListener("pointermove", (e) => {
    if (dragPointerId === null || e.pointerId !== dragPointerId) return;
    positionMatchAt(e.clientX, e.clientY);

    const dist = Math.hypot(e.clientX - lastPointer.x, e.clientY - lastPointer.y);
    lastPointer = { x: e.clientX, y: e.clientY };

    // Step 1: Rub across striker strip to ignite
    if (!isLit) {
      const sRect = striker.getBoundingClientRect();
      if (pointInRect(e.clientX, e.clientY, sRect, 14)) {
        striker.classList.add("is-active");
        if (lastStrikePos) {
          strikeDistance += dist;
          if (dist > 2) playStrikeScratch();
        }
        lastStrikePos = { x: e.clientX, y: e.clientY };
        if (strikeDistance >= 75) {
          igniteMatch();
        }
      } else {
        striker.classList.remove("is-active");
        lastStrikePos = null;
      }
    } else {
      // Step 2: Touch lit match flame to the parchment cover
      const cRect = cover.getBoundingClientRect();
      if (pointInRect(e.clientX, e.clientY, cRect, 4)) {
        startBurnAt(e.clientX, e.clientY);
      }
    }
  });

  const onMatchUp = (e) => {
    if (dragPointerId === null || e.pointerId !== dragPointerId) return;
    if (isLit && !isBurning && !isRevealed) {
      const cRect = cover.getBoundingClientRect();
      if (pointInRect(e.clientX, e.clientY, cRect, 12)) {
        startBurnAt(e.clientX, e.clientY);
        return;
      }
    }
    returnMatchHome();
  };
  window.addEventListener("pointerup", onMatchUp);
  window.addEventListener("pointercancel", onMatchUp);

  // Accessibility: tap/click parchment directly once lit, or press Enter on matchstick
  cover.addEventListener("click", (e) => {
    if (isLit && !isBurning && !isRevealed) {
      startBurnAt(e.clientX, e.clientY);
    }
  });

  matchstick.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!isLit) igniteMatch();
      else if (!isBurning && !isRevealed) {
        const r = cover.getBoundingClientRect();
        startBurnAt(r.left + r.width / 2, r.top + r.height / 2);
      }
    }
  });

  // Reset when replaying experience
  function resetParchment() {
    if (animRaf) {
      cancelAnimationFrame(animRaf);
      animRaf = null;
    }
    matchUnlockedByKiss = false;
    isLit = false;
    isBurning = false;
    isRevealed = false;
    strikeDistance = 0;
    burnRadius = 0;
    embers = [];
    matchstick.classList.remove("is-lit");
    returnMatchHome();
    cover.classList.remove("is-burning", "is-revealed", "is-awaiting-flame");
    matchDock.classList.remove("is-done");
    if (memoriesFooter) memoriesFooter.classList.remove("is-visible");
    statusEl.textContent = "Grab the matchstick & rub it across the strip to light it";
    if (parchmentSub) parchmentSub.textContent = "Strike the match below, then touch the paper";
    requestAnimationFrame(buildParchmentTexture);
  }

  document.getElementById("btn-replay")?.addEventListener("click", resetParchment);
  document.getElementById("btn-replay-bottom")?.addEventListener("click", resetParchment);

  // Build texture once Memories scene becomes visible & on resize
  const obs = new MutationObserver(() => {
    if (document.body.classList.contains("state-memories") && !isRevealed && !isBurning) {
      requestAnimationFrame(buildParchmentTexture);
    }
  });
  obs.observe(document.body, { attributes: true, attributeFilter: ["class"] });

  window.addEventListener("resize", () => {
    if (!isRevealed && !isBurning && document.body.classList.contains("state-memories")) {
      buildParchmentTexture();
    }
  });

  // Initial draw
  requestAnimationFrame(buildParchmentTexture);
})();
