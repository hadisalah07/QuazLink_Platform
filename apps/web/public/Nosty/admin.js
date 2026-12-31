(() => {
  const api = window.BIRTHDAY_APP;
  if (!api) return;

  // ---------- DOM Elements ----------
  const btnAdmin = document.getElementById("btn-admin");
  const overlay = document.getElementById("admin-overlay");
  const backdrop = document.getElementById("admin-backdrop");
  const btnClose = document.getElementById("admin-close");
  const btnSave = document.getElementById("adm-save");
  const btnExport = document.getElementById("adm-export");
  const btnReset = document.getElementById("adm-reset");
  const btnAddMemory = document.getElementById("adm-add-memory");
  const memoriesListEl = document.getElementById("adm-memories-list");
  const statusEl = document.getElementById("adm-status");

  const tabs = Array.from(document.querySelectorAll(".admin-tab"));
  const panels = Array.from(document.querySelectorAll(".admin-panel"));
  const jumpButtons = Array.from(document.querySelectorAll("[data-jump]"));

  const TEXT_FIELDS = [
    "recipientName",
    "senderName",
    "ageLabel",
    "unlockTime",
    "lockedMessage",
    "giftTitle",
    "giftHint",
    "cakePlaceHint",
    "cakeLightHint",
    "wishTitle",
    "wishSubtitle",
    "memoriesEyebrow",
    "memoriesTitle",
    "memoriesSubtitle",
    "letterHeading",
    "letterClosing",
  ];

  const ICON_OPTIONS = [
    { value: "coffee", label: "Coffee" },
    { value: "sunset", label: "Sunset" },
    { value: "stars", label: "Stars" },
    { value: "camera", label: "Camera" },
    { value: "music", label: "Music" },
    { value: "heart", label: "Heart" },
  ];

  // Crop Modal DOM
  const cropOverlay = document.getElementById("crop-overlay");
  const cropBackdrop = document.getElementById("crop-backdrop");
  const cropFrame = document.getElementById("crop-frame");
  const cropBgBlur = document.getElementById("crop-bg-blur");
  const cropImg = document.getElementById("crop-img");
  const cropZoom = document.getElementById("crop-zoom");
  const cropZoomVal = document.getElementById("crop-zoom-val");
  const cropResetBtn = document.getElementById("crop-reset");
  const cropCancelBtn = document.getElementById("crop-cancel");
  const cropCancelX = document.getElementById("crop-cancel-x");
  const cropApplyBtn = document.getElementById("crop-apply");

  // Music Tab DOM
  const musicUpload = document.getElementById("adm-music-upload");
  const musicSrcInput = document.getElementById("adm-music-src");
  const musicTitleInput = document.getElementById("adm-music-title");
  const musicVolumeInput = document.getElementById("adm-music-volume");
  const musicVolumeVal = document.getElementById("adm-music-volume-val");
  const musicFileInfo = document.getElementById("adm-music-file-info");
  const musicPreviewBtn = document.getElementById("adm-music-preview");
  const musicRemoveBtn = document.getElementById("adm-music-remove");
  const previewAudio = new Audio();
  previewAudio.loop = true;

  const CROP_OUT_W = 800;
  const CROP_OUT_H = 680; // Matches .polaroid-photo aspect-ratio: 4 / 3.4 exactly
  const originalImageCache = new WeakMap(); // memory obj -> original uncropped Data URL for lossless re-cropping

  let cropState = null; // { memory, img, natW, natH, frameW, frameH, baseScale, zoom, panX, panY, dragStart, onDone }

  let draft = api.getConfig();
  let statusTimer = null;

  function setStatus(message, isError = false) {
    statusEl.textContent = message;
    statusEl.classList.toggle("is-error", isError);
    clearTimeout(statusTimer);
    if (message && !isError) {
      statusTimer = setTimeout(() => {
        statusEl.textContent = "";
      }, 4500);
    }
  }

  function escapeAttr(str) {
    return String(str || "").replace(/[&<>"']/g, (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch])
    );
  }

  // ---------- Interactive Polaroid Cropper (4 : 3.4 exact frame) ----------
  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read image file."));
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(file);
    });
  }

  function clampCropPan() {
    if (!cropState) return;
    const scale = cropState.baseScale * cropState.zoom;
    const dispW = cropState.natW * scale;
    const dispH = cropState.natH * scale;
    if (dispW <= cropState.frameW) {
      cropState.panX = (cropState.frameW - dispW) / 2;
    } else {
      cropState.panX = Math.max(cropState.frameW - dispW, Math.min(0, cropState.panX));
    }
    if (dispH <= cropState.frameH) {
      cropState.panY = (cropState.frameH - dispH) / 2;
    } else {
      cropState.panY = Math.max(cropState.frameH - dispH, Math.min(0, cropState.panY));
    }
  }

  function renderCropTransform() {
    if (!cropState) return;
    const scale = cropState.baseScale * cropState.zoom;
    cropImg.style.width = `${cropState.natW}px`;
    cropImg.style.height = `${cropState.natH}px`;
    cropImg.style.transform = `translate3d(${cropState.panX}px, ${cropState.panY}px, 0) scale(${scale})`;
    cropZoom.value = String(cropState.zoom);
    cropZoomVal.textContent = `${cropState.zoom.toFixed(1)}×`;
  }

  function resetCropView() {
    if (!cropState) return;
    const rect = cropFrame.getBoundingClientRect();
    cropState.frameW = rect.width || 360;
    cropState.frameH = rect.height || 306;
    cropState.baseScale = Math.max(
      cropState.frameW / cropState.natW,
      cropState.frameH / cropState.natH
    );
    cropState.zoom = 1;
    const dispW = cropState.natW * cropState.baseScale;
    const dispH = cropState.natH * cropState.baseScale;
    cropState.panX = (cropState.frameW - dispW) / 2;
    cropState.panY = (cropState.frameH - dispH) / 2;
    clampCropPan();
    renderCropTransform();
  }

  function setCropZoom(nextZoom, anchorX, anchorY) {
    if (!cropState) return;
    const clamped = Math.max(0.35, Math.min(3.5, nextZoom));
    const oldScale = cropState.baseScale * cropState.zoom;
    const newScale = cropState.baseScale * clamped;
    const ax = anchorX ?? cropState.frameW / 2;
    const ay = anchorY ?? cropState.frameH / 2;
    const imgX = (ax - cropState.panX) / oldScale;
    const imgY = (ay - cropState.panY) / oldScale;
    cropState.zoom = clamped;
    cropState.panX = ax - imgX * newScale;
    cropState.panY = ay - imgY * newScale;
    clampCropPan();
    renderCropTransform();
  }

  function closeCropper() {
    cropOverlay.classList.remove("is-open");
    cropOverlay.setAttribute("aria-hidden", "true");
    cropFrame.classList.remove("is-dragging");
    cropState = null;
  }

  function openCropper(src, memoryObj) {
    return new Promise((resolve) => {
      const probe = new Image();
      if (!src.startsWith("data:")) probe.crossOrigin = "anonymous";
      probe.onerror = () => {
        setStatus("Could not load image for cropping.", true);
        resolve(null);
      };
      probe.onload = () => {
        cropImg.src = src;
        if (cropBgBlur) cropBgBlur.src = src;
        cropOverlay.classList.add("is-open");
        cropOverlay.setAttribute("aria-hidden", "false");
        cropState = {
          memory: memoryObj,
          img: probe,
          natW: probe.naturalWidth || probe.width,
          natH: probe.naturalHeight || probe.height,
          frameW: 360,
          frameH: 306,
          baseScale: 1,
          zoom: 1,
          panX: 0,
          panY: 0,
          dragStart: null,
          resolve,
        };
        requestAnimationFrame(() => resetCropView());
      };
      probe.src = src;
    });
  }

  function applyCropResult() {
    if (!cropState) return;
    const { img, natW, natH, panX, panY, frameW, frameH, baseScale, zoom, resolve } = cropState;
    const scale = baseScale * zoom;
    const ratioX = CROP_OUT_W / frameW;
    const ratioY = CROP_OUT_H / frameH;
    const dx = panX * ratioX;
    const dy = panY * ratioY;
    const dw = natW * scale * ratioX;
    const dh = natH * scale * ratioY;

    const c = document.createElement("canvas");
    c.width = CROP_OUT_W;
    c.height = CROP_OUT_H;
    const g = c.getContext("2d");
    g.fillStyle = "#e9d9cb";
    g.fillRect(0, 0, CROP_OUT_W, CROP_OUT_H);
    try {
      // Soft blurred cover backdrop when zoomed out so empty edges look natural
      if (dx > 0.5 || dy > 0.5 || dx + dw < CROP_OUT_W - 0.5 || dy + dh < CROP_OUT_H - 0.5) {
        const bgScale = Math.max(CROP_OUT_W / natW, CROP_OUT_H / natH) * 1.15;
        const bw = natW * bgScale;
        const bh = natH * bgScale;
        const bx = (CROP_OUT_W - bw) / 2;
        const by = (CROP_OUT_H - bh) / 2;
        g.save();
        g.filter = "blur(22px) brightness(0.92) saturate(1.05)";
        g.drawImage(img, bx, by, bw, bh);
        g.restore();
      }
      g.drawImage(img, dx, dy, dw, dh);
      const dataUrl = c.toDataURL("image/jpeg", 0.85);
      closeCropper();
      resolve(dataUrl);
    } catch {
      closeCropper();
      setStatus("External image blocks cropping (CORS). Try uploading the file directly.", true);
      resolve(null);
    }
  }

  // Cropper pointer & wheel events
  cropFrame.addEventListener("pointerdown", (e) => {
    if (!cropState) return;
    e.preventDefault();
    cropFrame.setPointerCapture(e.pointerId);
    cropFrame.classList.add("is-dragging");
    cropState.dragStart = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      panX: cropState.panX,
      panY: cropState.panY,
    };
  });

  cropFrame.addEventListener("pointermove", (e) => {
    if (!cropState || !cropState.dragStart || e.pointerId !== cropState.dragStart.pointerId) return;
    cropState.panX = cropState.dragStart.panX + (e.clientX - cropState.dragStart.x);
    cropState.panY = cropState.dragStart.panY + (e.clientY - cropState.dragStart.y);
    clampCropPan();
    renderCropTransform();
  });

  const endCropDrag = (e) => {
    if (!cropState || !cropState.dragStart || e.pointerId !== cropState.dragStart.pointerId) return;
    cropState.dragStart = null;
    cropFrame.classList.remove("is-dragging");
  };
  cropFrame.addEventListener("pointerup", endCropDrag);
  cropFrame.addEventListener("pointercancel", endCropDrag);

  cropFrame.addEventListener(
    "wheel",
    (e) => {
      if (!cropState) return;
      e.preventDefault();
      const rect = cropFrame.getBoundingClientRect();
      const ax = e.clientX - rect.left;
      const ay = e.clientY - rect.top;
      const delta = e.deltaY < 0 ? 0.14 : -0.14;
      setCropZoom(cropState.zoom + delta, ax, ay);
    },
    { passive: false }
  );

  cropZoom.addEventListener("input", () => setCropZoom(Number(cropZoom.value)));
  cropResetBtn.addEventListener("click", resetCropView);
  cropApplyBtn.addEventListener("click", applyCropResult);

  const cancelCrop = () => {
    const fn = cropState && cropState.resolve;
    closeCropper();
    if (fn) fn(null);
  };
  cropCancelBtn.addEventListener("click", cancelCrop);
  cropCancelX.addEventListener("click", cancelCrop);
  cropBackdrop.addEventListener("click", cancelCrop);

  // ---------- Open / Close ----------
  function openAdmin() {
    draft = api.getConfig();
    fillFormFromDraft();
    overlay.classList.add("is-open");
    overlay.setAttribute("aria-hidden", "false");
    btnAdmin.classList.add("is-active");
    api.setAdminOpen(true);
    setStatus("");
  }

  function closeAdmin() {
    previewAudio.pause();
    if (musicPreviewBtn) musicPreviewBtn.textContent = "Play Preview";
    overlay.classList.remove("is-open");
    overlay.setAttribute("aria-hidden", "true");
    btnAdmin.classList.remove("is-active");
    api.setAdminOpen(false);
  }

  function updateMusicUI() {
    const music = draft.music && typeof draft.music === "object" ? draft.music : { src: "", title: "", volume: 0.55 };
    draft.music = music;
    const hasSrc = Boolean(music.src && music.src.trim());
    const isData = Boolean(hasSrc && music.src.startsWith("data:"));
    const vol = Math.max(0, Math.min(1, music.volume === undefined ? 0.55 : Number(music.volume)));

    if (musicSrcInput) {
      musicSrcInput.value = isData ? "" : music.src || "";
      musicSrcInput.placeholder = isData ? "Uploaded song track saved" : "music/song.mp3 or https://...";
    }
    if (musicTitleInput) musicTitleInput.value = music.title || "";
    if (musicVolumeInput) musicVolumeInput.value = String(vol);
    if (musicVolumeVal) musicVolumeVal.textContent = `${Math.round(vol * 100)}%`;
    if (musicFileInfo) {
      musicFileInfo.textContent = hasSrc
        ? `${music.title || (isData ? "Uploaded audio track" : music.src)} — ready to play!`
        : "No song uploaded yet.";
    }
    if (musicPreviewBtn) musicPreviewBtn.style.display = hasSrc ? "inline-flex" : "none";
    if (musicRemoveBtn) musicRemoveBtn.style.display = hasSrc ? "inline-flex" : "none";
    previewAudio.volume = vol;
  }

  // ---------- Populate Form ----------
  function fillFormFromDraft() {
    TEXT_FIELDS.forEach((key) => {
      const el = document.getElementById(`adm-${key}`);
      if (el) el.value = draft[key] ?? "";
    });

    const candleEl = document.getElementById("adm-candleCount");
    const meltEl = document.getElementById("adm-meltDurationSeconds");
    if (candleEl) candleEl.value = draft.candleCount ?? 5;
    if (meltEl) meltEl.value = draft.meltDurationSeconds ?? 8;

    const letterEl = document.getElementById("adm-letterBody");
    if (letterEl) {
      const body = Array.isArray(draft.letterBody)
        ? draft.letterBody.join("\n\n")
        : String(draft.letterBody || "");
      letterEl.value = body;
    }

    renderMemoriesEditor();
    updateMusicUI();
  }

  function collectScalarFields() {
    TEXT_FIELDS.forEach((key) => {
      const el = document.getElementById(`adm-${key}`);
      if (el) draft[key] = el.value;
    });

    const candleEl = document.getElementById("adm-candleCount");
    const meltEl = document.getElementById("adm-meltDurationSeconds");
    draft.candleCount = Math.max(3, Math.min(7, Number(candleEl?.value) || 5));
    draft.meltDurationSeconds = Math.max(4, Math.min(60, Number(meltEl?.value) || 8));

    const letterEl = document.getElementById("adm-letterBody");
    const rawLetter = (letterEl?.value || "").trim();
    draft.letterBody = rawLetter
      ? rawLetter.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
      : [""];
  }

  function applyLivePreview() {
    collectScalarFields();
    api.applyConfigObject(draft, { persist: false });
  }

  // ---------- Memories Editor ----------
  function renderMemoriesEditor() {
    if (!Array.isArray(draft.memories)) draft.memories = [];
    memoriesListEl.innerHTML = "";

    draft.memories.forEach((m, index) => {
      const [c1, c2] = Array.isArray(m.palette) && m.palette.length >= 2 ? m.palette : ["#f6c1a8", "#d97b93"];
      const card = document.createElement("div");
      card.className = "adm-mem-card";

      const isDataUrl = Boolean(m.image && m.image.startsWith("data:"));
      const isVideo = Boolean(
        m.image && (
          m.mediaType === "video" ||
          String(m.image).toLowerCase().startsWith("data:video/") ||
          /\.(mp4|webm|mov|ogg|m4v)(\?|#|$)/i.test(String(m.image))
        )
      );
      const isGif = Boolean(
        m.image && (
          String(m.image).toLowerCase().startsWith("data:image/gif") ||
          /\.gif(\?|#|$)/i.test(String(m.image))
        )
      );

      const isSpotify = Boolean(
        m.image && /open\.spotify\.com\/(?:embed\/)?(track|album|playlist|episode)\//i.test(String(m.image))
      );
      const isAudio = Boolean(
        m.image && (
          m.mediaType === "audio" ||
          String(m.image).toLowerCase().startsWith("data:audio/") ||
          /\.(mp3|m4a|wav|aac|flac|oga|opus)(\?|#|$)/i.test(String(m.image))
        )
      );

      const previewHtml = m.image
        ? isAudio
          ? `<span style="font-weight:600;color:#fff;line-height:1.25;">♪<br/>Audio</span>`
          : isSpotify
            ? `<span style="font-weight:600;color:#1db954;line-height:1.25;">♫<br/>Spotify</span>`
            : isVideo
              ? `<video src="${escapeAttr(m.image)}" autoplay loop muted playsinline></video>`
              : `<img src="${escapeAttr(m.image)}" alt="Preview" />`
        : `<span>No media</span>`;

      const iconOptionsHtml = ICON_OPTIONS.map(
        (opt) => `<option value="${opt.value}" ${m.icon === opt.value ? "selected" : ""}>${opt.label}</option>`
      ).join("");

      card.innerHTML = `
        <div class="adm-mem-head">
          <span class="adm-mem-badge">Memory ${index + 1}</span>
          <div class="adm-mem-actions">
            <button type="button" class="adm-mini-btn" data-act="up" ${index === 0 ? "disabled" : ""} title="Move up">↑</button>
            <button type="button" class="adm-mini-btn" data-act="down" ${index === draft.memories.length - 1 ? "disabled" : ""} title="Move down">↓</button>
            <button type="button" class="adm-mini-btn is-danger" data-act="delete" title="Delete memory">Delete</button>
          </div>
        </div>

        <div class="adm-photo-row">
          <div class="adm-photo-preview" style="background: linear-gradient(145deg, ${escapeAttr(c1)}, ${escapeAttr(c2)});">
            ${previewHtml}
          </div>
          <div class="adm-photo-controls">
            <div class="adm-upload-row">
              <label class="adm-upload-btn">
                <span>Upload Photo / Video / Song</span>
                <input type="file" accept="image/*,video/*,audio/*" data-act="upload" />
              </label>
              ${m.image && !isVideo && !isGif && !isSpotify && !isAudio ? `<button type="button" class="adm-mini-btn" data-act="crop">Crop Frame</button>` : ""}
              ${m.image ? `<button type="button" class="adm-mini-btn is-danger" data-act="remove-photo">Remove</button>` : ""}
            </div>
            <input type="text" data-field="image" dir="ltr" value="${escapeAttr(isDataUrl ? "" : m.image || "")}" placeholder="${isDataUrl ? (isAudio ? "Uploaded song saved (built-in player)" : isVideo ? "Uploaded video saved (loops like GIF)" : isGif ? "Uploaded GIF saved" : "Uploaded image saved") : "Or paste photo/video/mp3 path (e.g. music/song.mp3)"}" />
          </div>
        </div>

        <div class="admin-row-2">
          <label class="admin-field">
            <span>Label / Date</span>
            <input type="text" data-field="date" dir="auto" value="${escapeAttr(m.date)}" />
          </label>
          <label class="admin-field">
            <span>Fallback Icon</span>
            <select data-field="icon">${iconOptionsHtml}</select>
          </label>
        </div>

        <label class="admin-field">
          <span>Title</span>
          <input type="text" data-field="title" dir="auto" value="${escapeAttr(m.title)}" />
        </label>

        <label class="admin-field">
          <span>Caption</span>
          <textarea rows="2" data-field="caption" dir="auto">${escapeAttr(m.caption)}</textarea>
        </label>

        <div class="adm-color-row">
          <span style="font-size:12px;color:var(--cream-muted);">Card colors:</span>
          <input type="color" data-color="0" value="${escapeAttr(c1)}" />
          <input type="color" data-color="1" value="${escapeAttr(c2)}" />
        </div>
      `;

      // Bind text/select inputs
      card.querySelectorAll("[data-field]").forEach((input) => {
        const field = input.dataset.field;
        input.addEventListener("input", () => {
          if (field === "image") {
            const val = input.value.trim();
            if (val || !(m.image && m.image.startsWith("data:"))) {
              m.image = val;
              const urlIsSpotify = /open\.spotify\.com\/(?:embed\/)?(track|album|playlist|episode)\//i.test(val);
              const urlIsAudio = /\.(mp3|m4a|wav|aac|flac|oga|opus)(\?|#|$)/i.test(val);
              const urlIsVideo = /\.(mp4|webm|mov|ogg|m4v)(\?|#|$)/i.test(val);
              m.mediaType = urlIsAudio ? "audio" : urlIsSpotify ? "spotify" : urlIsVideo ? "video" : "image";
              const prev = card.querySelector(".adm-photo-preview");
              prev.innerHTML = val
                ? urlIsAudio
                  ? `<span style="font-weight:600;color:#fff;line-height:1.25;">♪<br/>Audio</span>`
                  : urlIsSpotify
                    ? `<span style="font-weight:600;color:#1db954;line-height:1.25;">♫<br/>Spotify</span>`
                    : urlIsVideo
                      ? `<video src="${escapeAttr(val)}" autoplay loop muted playsinline></video>`
                      : `<img src="${escapeAttr(val)}" alt="Preview" />`
                : `<span>No media</span>`;
            }
          } else {
            m[field] = input.value;
          }
          api.applyConfigObject(draft, { persist: false });
        });
      });

      // Bind color pickers
      card.querySelectorAll("[data-color]").forEach((picker) => {
        const idx = Number(picker.dataset.color);
        picker.addEventListener("input", () => {
          if (!Array.isArray(m.palette)) m.palette = [c1, c2];
          m.palette[idx] = picker.value;
          card.querySelector(".adm-photo-preview").style.background =
            `linear-gradient(145deg, ${m.palette[0]}, ${m.palette[1]})`;
          api.applyConfigObject(draft, { persist: false });
        });
      });

      // Upload photo / GIF / short video
      const uploadInput = card.querySelector('[data-act="upload"]');
      uploadInput.addEventListener("change", async () => {
        const file = uploadInput.files && uploadInput.files[0];
        if (!file) return;
        try {
          if (file.type.startsWith("audio/")) {
            if (file.size > 15 * 1024 * 1024) {
              setStatus("Audio file is over 15 MB. Try a shorter MP3 or put it in a music/ folder.", true);
              return;
            }
            setStatus("Loading audio track...");
            const audioDataUrl = await readFileAsDataUrl(file);
            originalImageCache.delete(m);
            m.image = audioDataUrl;
            m.mediaType = "audio";
            renderMemoriesEditor();
            api.applyConfigObject(draft, { persist: false });
            if (file.size > 3 * 1024 * 1024) {
              setStatus("Audio added! Use Export config.js or music/ folder if Save exceeds browser limit.");
            } else {
              setStatus("Song added (built-in player ready)! Click Save Changes to keep it.");
            }
          } else if (file.type.startsWith("video/")) {
            if (file.size > 15 * 1024 * 1024) {
              setStatus("Video is over 15 MB. Try a shorter clip (~10 sec) or put it in images/ folder.", true);
              return;
            }
            setStatus("Loading video...");
            const videoDataUrl = await readFileAsDataUrl(file);
            originalImageCache.delete(m);
            m.image = videoDataUrl;
            m.mediaType = "video";
            renderMemoriesEditor();
            api.applyConfigObject(draft, { persist: false });
            if (file.size > 3 * 1024 * 1024) {
              setStatus("Video added! Note: large videos may exceed browser Save limit — use Export config.js if Save fails.");
            } else {
              setStatus("Video added (loops like a GIF)! Click Save Changes to keep it.");
            }
          } else if (file.type === "image/gif") {
            const gifDataUrl = await readFileAsDataUrl(file);
            originalImageCache.delete(m);
            m.image = gifDataUrl;
            m.mediaType = "image";
            renderMemoriesEditor();
            api.applyConfigObject(draft, { persist: false });
            setStatus("Animated GIF added! Click Save Changes to keep it.");
          } else {
            const originalDataUrl = await readFileAsDataUrl(file);
            const cropped = await openCropper(originalDataUrl, m);
            if (cropped) {
              originalImageCache.set(m, originalDataUrl);
              m.image = cropped;
              m.mediaType = "image";
              renderMemoriesEditor();
              api.applyConfigObject(draft, { persist: false });
              setStatus("Photo cropped & applied! Click Save Changes to keep it.");
            }
          }
        } catch (err) {
          setStatus(err.message || "Failed to upload media.", true);
        } finally {
          uploadInput.value = "";
        }
      });

      // Re-crop existing photo
      const cropBtn = card.querySelector('[data-act="crop"]');
      if (cropBtn) {
        cropBtn.addEventListener("click", async () => {
          const src = originalImageCache.get(m) || m.image;
          if (!src) return;
          const cropped = await openCropper(src, m);
          if (cropped) {
            m.image = cropped;
            renderMemoriesEditor();
            api.applyConfigObject(draft, { persist: false });
            setStatus("Photo re-cropped! Click Save Changes to keep it.");
          }
        });
      }

      // Remove photo / video
      const removeBtn = card.querySelector('[data-act="remove-photo"]');
      if (removeBtn) {
        removeBtn.addEventListener("click", () => {
          originalImageCache.delete(m);
          m.image = "";
          delete m.mediaType;
          renderMemoriesEditor();
          api.applyConfigObject(draft, { persist: false });
          setStatus("Media removed.");
        });
      }

      // Move / Delete actions
      card.querySelector('[data-act="up"]').addEventListener("click", () => {
        if (index === 0) return;
        [draft.memories[index - 1], draft.memories[index]] = [draft.memories[index], draft.memories[index - 1]];
        renderMemoriesEditor();
        api.applyConfigObject(draft, { persist: false });
      });

      card.querySelector('[data-act="down"]').addEventListener("click", () => {
        if (index >= draft.memories.length - 1) return;
        [draft.memories[index], draft.memories[index + 1]] = [draft.memories[index + 1], draft.memories[index]];
        renderMemoriesEditor();
        api.applyConfigObject(draft, { persist: false });
      });

      card.querySelector('[data-act="delete"]').addEventListener("click", () => {
        draft.memories.splice(index, 1);
        renderMemoriesEditor();
        api.applyConfigObject(draft, { persist: false });
        setStatus("Memory deleted. Click Save Changes to confirm.");
      });

      memoriesListEl.appendChild(card);
    });
  }

  // ---------- Bind Events ----------
  btnAdmin.addEventListener("click", () => {
    if (overlay.classList.contains("is-open")) closeAdmin();
    else openAdmin();
  });
  btnClose.addEventListener("click", closeAdmin);
  backdrop.addEventListener("click", closeAdmin);

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (cropOverlay.classList.contains("is-open")) {
        cancelCrop();
      } else if (overlay.classList.contains("is-open")) {
        closeAdmin();
      }
    }
  });

  // Tabs
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;
      tabs.forEach((t) => t.classList.toggle("is-active", t === tab));
      panels.forEach((p) => p.classList.toggle("is-active", p.dataset.panel === target));
    });
  });

  // Scene preview jump buttons
  jumpButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      applyLivePreview();
      api.jumpTo(btn.dataset.jump);
    });
  });

  // Live preview as admin types scalar fields
  [...TEXT_FIELDS, "candleCount", "meltDurationSeconds", "letterBody"].forEach((key) => {
    const el = document.getElementById(`adm-${key}`);
    if (el) {
      el.addEventListener("input", applyLivePreview);
      el.addEventListener("change", applyLivePreview);
    }
  });

  // Add new memory
  btnAddMemory.addEventListener("click", () => {
    if (!Array.isArray(draft.memories)) draft.memories = [];
    const num = String(draft.memories.length + 1).padStart(2, "0");
    draft.memories.push({
      image: "",
      palette: ["#f6c1a8", "#d97b93"],
      icon: "heart",
      date: `Memory ${num}`,
      title: "New Memory",
      caption: "Write a sweet caption here...",
    });
    renderMemoriesEditor();
    api.applyConfigObject(draft, { persist: false });
    api.jumpTo("memories");
    setStatus("New memory added! Click Save Changes to keep it.");
  });

  // Save to IndexedDB (supports large photos, videos, GIFs & songs without 5MB limit!)
  btnSave.addEventListener("click", async () => {
    collectScalarFields();
    setStatus("Saving...");
    try {
      await api.saveConfig(draft);
      setStatus("Saved! All changes, photos & videos are stored.");
    } catch (err) {
      setStatus("Save failed: " + (err && err.message ? err.message : "try Export config.js"), true);
    }
  });

  // Sync admin form when IndexedDB finishes hydrating on page load
  window.addEventListener("birthday-config-hydrated", () => {
    if (!overlay.classList.contains("is-open")) {
      draft = api.getConfig();
    }
  });

  // Export ready-to-use config.js
  btnExport.addEventListener("click", () => {
    collectScalarFields();
    api.applyConfigObject(draft, { persist: false });
    const content =
      "/**\n" +
      " * Exported from Birthday Gift Admin Studio\n" +
      " * Replace your config.js with this file to publish your changes.\n" +
      " */\n" +
      "window.BIRTHDAY_CONFIG = " +
      JSON.stringify(draft, null, 2) +
      ";\n";
    const blob = new Blob([content], { type: "text/javascript;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "config.js";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatus("Downloaded config.js!");
  });

  // Reset to original config.js
  btnReset.addEventListener("click", () => {
    if (!confirm("Reset all edits and uploaded photos back to the default config.js?")) return;
    previewAudio.pause();
    if (musicPreviewBtn) musicPreviewBtn.textContent = "Play Preview";
    api.resetConfig();
    draft = api.getConfig();
    fillFormFromDraft();
    setStatus("Reset back to default.");
  });

  // ---------- Music Tab Events ----------
  if (musicUpload) {
    musicUpload.addEventListener("change", async () => {
      const file = musicUpload.files && musicUpload.files[0];
      if (!file) return;
      if (file.size > 15 * 1024 * 1024) {
        setStatus("Audio file is over 15 MB. Try a shorter track or put it in a music/ folder.", true);
        musicUpload.value = "";
        return;
      }
      setStatus("Loading audio track...");
      try {
        const audioDataUrl = await readFileAsDataUrl(file);
        if (!draft.music || typeof draft.music !== "object") draft.music = { src: "", title: "", volume: 0.55 };
        draft.music.src = audioDataUrl;
        if (!draft.music.title) {
          draft.music.title = file.name.replace(/\.[^/.]+$/, "");
        }
        updateMusicUI();
        api.applyConfigObject(draft, { persist: false });
        if (file.size > 3 * 1024 * 1024) {
          setStatus("Track loaded! For large MP3s, use Export config.js or music/ folder if Save fails.");
        } else {
          setStatus("Song track added! Click Save Changes to keep it.");
        }
      } catch (err) {
        setStatus(err.message || "Failed to load audio file.", true);
      } finally {
        musicUpload.value = "";
      }
    });
  }

  if (musicSrcInput) {
    musicSrcInput.addEventListener("input", () => {
      if (!draft.music || typeof draft.music !== "object") draft.music = { src: "", title: "", volume: 0.55 };
      const val = musicSrcInput.value.trim();
      if (val || !(draft.music.src && draft.music.src.startsWith("data:"))) {
        draft.music.src = val;
        previewAudio.pause();
        if (musicPreviewBtn) musicPreviewBtn.textContent = "Play Preview";
        updateMusicUI();
        api.applyConfigObject(draft, { persist: false });
      }
    });
  }

  if (musicTitleInput) {
    musicTitleInput.addEventListener("input", () => {
      if (!draft.music || typeof draft.music !== "object") draft.music = { src: "", title: "", volume: 0.55 };
      draft.music.title = musicTitleInput.value;
      if (musicFileInfo && draft.music.src) {
        musicFileInfo.textContent = `${draft.music.title || "Track"} — ready to play!`;
      }
      api.applyConfigObject(draft, { persist: false });
    });
  }

  if (musicVolumeInput) {
    musicVolumeInput.addEventListener("input", () => {
      if (!draft.music || typeof draft.music !== "object") draft.music = { src: "", title: "", volume: 0.55 };
      const vol = Number(musicVolumeInput.value);
      draft.music.volume = vol;
      if (musicVolumeVal) musicVolumeVal.textContent = `${Math.round(vol * 100)}%`;
      previewAudio.volume = vol;
      api.applyConfigObject(draft, { persist: false });
    });
  }

  if (musicPreviewBtn) {
    musicPreviewBtn.addEventListener("click", () => {
      const src = draft.music && draft.music.src;
      if (!src) return;
      if (previewAudio.paused) {
        if (previewAudio.getAttribute("src") !== src) {
          previewAudio.setAttribute("src", src);
          previewAudio.load();
        }
        previewAudio.volume = draft.music.volume === undefined ? 0.55 : Number(draft.music.volume);
        previewAudio.play().then(() => {
          musicPreviewBtn.textContent = "Pause Preview";
        }).catch(() => {
          setStatus("Could not play audio preview. Check file format or URL.", true);
        });
      } else {
        previewAudio.pause();
        musicPreviewBtn.textContent = "Play Preview";
      }
    });
  }

  if (musicRemoveBtn) {
    musicRemoveBtn.addEventListener("click", () => {
      previewAudio.pause();
      previewAudio.removeAttribute("src");
      if (musicPreviewBtn) musicPreviewBtn.textContent = "Play Preview";
      draft.music = { src: "", title: "", volume: draft.music?.volume ?? 0.55 };
      updateMusicUI();
      api.applyConfigObject(draft, { persist: false });
      setStatus("Song track removed.");
    });
  }

  const unlockClearBtn = document.getElementById("adm-unlock-clear");
  if (unlockClearBtn) {
    unlockClearBtn.addEventListener("click", () => {
      const el = document.getElementById("adm-unlockTime");
      if (el) el.value = "";
      draft.unlockTime = "";
      applyLivePreview();
      setStatus("Countdown cleared — lighter unlocked! Click Save Changes to keep it.");
    });
  }

  // Auto-open if URL has ?admin=1
  if (new URLSearchParams(window.location.search).get("admin") === "1") {
    openAdmin();
  }
})();
