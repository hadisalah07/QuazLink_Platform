/**
 * QuazLink Retail POS & ERP - Client Engine
 * Keyboard-First, Barcode HID Listener, Serial Prompt Guard & Real-Time Checkout
 */

// Global Caches & Autocomplete State
let cachedProducts = [];
let currentSuggestions = [];
let activeSuggestionIndex = 0;
let searchDebounceTimer = null;

// Application State
const state = {
  cart: [], // { product, quantity, unitPrice, serialNumber }
  invoiceType: 'sale', // 'sale' | 'purchase'
  priceType: 'retail', // 'retail' | 'wholesale'
  discountAmount: 0,
  applyVat14: false,
  paymentMethod: 'cash',
  paidAmount: 0,
  customer: null, // { id, name, phone } for sale
  supplier: null, // { id, name, phone } for purchase
  pendingSerialProduct: null, // Product awaiting serial prompt confirmation
};

let lastCompletedInvoiceId = null;
let lastCustomerPhone = '';
let appSettingsCache = {
  enable_shifts: 'false',
  enable_serials: 'true',
  enable_ai_ad: 'false',
  enable_whatsapp: 'true',
  enable_credit_ledgers: 'true',
  theme: 'dark',
  store_name: 'كويزلينك ستور للإلكترونيات والكمبيوتر',
  store_phone: '01000000000',
  store_address: 'القاهرة، مصر',
  receipt_footer: 'البضاعة المباعة ترد وتستبدل خلال 14 يوماً وفقاً لقانون حماية المستهلك',
  printer_width: '80mm',
  print_format_thermal: 'true',
  print_format_a4: 'true',
  print_format_a5: 'true',
  default_print_format: 'thermal',
};

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initClock();
  initZoomControls();
  initFullscreenControls();
  initGlobalBarcodeListener();
  initKeyboardShortcuts();
  initSearchAutocomplete();
  loadPosProductsCache();
  loadQuickProducts();
  refreshLowStockCount();
  initAppSettings();
  updateCashierPrintFormatUI();
  updateInvoiceModeUI();
  renderInvoiceMetaHeader();
  focusSearch();
  setTimeout(autoCheckForUpdatesOnStartup, 1500);
  // Also refresh connected QuazLink account email in Smart Sidebar header on startup
  setTimeout(() => {
    if (typeof loadAutomationRunnerStatus === 'function') loadAutomationRunnerStatus();
  }, 1800);
  // Render customizable Floating Glass Icon Dock from localStorage
  if (typeof renderIconDock === 'function') renderIconDock();
  // Periodic background check every 15 minutes for live update notifications
  setInterval(autoCheckForUpdatesOnStartup, 15 * 60 * 1000);
});


// Floating Modern Toast Notification Engine (Single Overwrite Mode)
let activeToastTimeout = null;
let activeToastRemoveTimeout = null;

function showToast(message, type = 'info', duration = 3000) {
  const container = document.getElementById('toastContainer');
  if (!container) {
    console.log(`[${type}] ${message}`);
    return;
  }

  // Clear existing dismiss timers immediately
  if (activeToastTimeout) {
    clearTimeout(activeToastTimeout);
    activeToastTimeout = null;
  }
  if (activeToastRemoveTimeout) {
    clearTimeout(activeToastRemoveTimeout);
    activeToastRemoveTimeout = null;
  }

  const icons = {
    success: '✅',
    error: '❌',
    warning: '⚠️',
    info: 'ℹ️',
  };
  const iconStr = icons[type] || 'ℹ️';

  // Strip duplicate leading emoji if present in message text
  let cleanMsg = String(message || '').trim();
  if (cleanMsg.startsWith('✅') || cleanMsg.startsWith('❌') || cleanMsg.startsWith('⚠️') || cleanMsg.startsWith('ℹ️')) {
    cleanMsg = cleanMsg.substring(2).trim();
  }

  // Check if a toast already exists in the container (Single Overwrite Mode)
  let toast = container.querySelector('.toast');

  if (toast) {
    // 1) Overwrite existing toast in-place
    toast.className = `toast toast-${type} toast-pop`;
    toast.innerHTML = `<span style="font-size:1rem; flex-shrink: 0;">${iconStr}</span><span>${cleanMsg}</span>`;
    toast.classList.remove('toast-out');

    // Force DOM reflow to re-trigger pop animation smoothly
    toast.style.animation = 'none';
    void toast.offsetHeight;
    toast.style.animation = '';

    // Remove any extra orphan toasts to guarantee strictly ONE visible toast
    const allToasts = container.querySelectorAll('.toast');
    for (let i = 1; i < allToasts.length; i++) {
      allToasts[i].remove();
    }
  } else {
    // 2) Create new toast element if none exists
    container.innerHTML = '';
    toast = document.createElement('div');
    toast.className = `toast toast-${type} toast-pop`;
    toast.innerHTML = `<span style="font-size:1rem; flex-shrink: 0;">${iconStr}</span><span>${cleanMsg}</span>`;
    container.appendChild(toast);
  }

  // Allow clicking on toast to dismiss immediately
  toast.style.cursor = 'pointer';
  toast.title = 'انقر للإغلاق الفوري';
  toast.onclick = () => {
    if (activeToastTimeout) {
      clearTimeout(activeToastTimeout);
      activeToastTimeout = null;
    }
    if (activeToastRemoveTimeout) {
      clearTimeout(activeToastRemoveTimeout);
      activeToastRemoveTimeout = null;
    }
    toast.classList.add('toast-out');
    activeToastRemoveTimeout = setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
      activeToastRemoveTimeout = null;
    }, 200);
  };

  // Schedule auto-dismiss with a fresh timer
  activeToastTimeout = setTimeout(() => {
    toast.classList.add('toast-out');
    activeToastRemoveTimeout = setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
      activeToastTimeout = null;
      activeToastRemoveTimeout = null;
    }, 250);
  }, duration);
}

// -------------------------------------------------------------
// Theme Management Engine (High Contrast Light Mode & Sleek Dark Mode)
// -------------------------------------------------------------
function initTheme() {
  const savedTheme = localStorage.getItem('quazlink_pos_theme') || 'dark';
  applyTheme(savedTheme, false);
  initCustomBackgroundAndGlass();
}

function applyTheme(theme, notify = true) {
  const isLight = theme === 'light';
  if (isLight) {
    document.documentElement.setAttribute('data-theme', 'light');
    document.body.classList.add('theme-light');
  } else {
    document.documentElement.setAttribute('data-theme', 'dark');
    document.body.classList.remove('theme-light');
  }

  localStorage.setItem('quazlink_pos_theme', theme);

  // Sync Header Button Icon & Label
  const btnHeader = document.getElementById('btnHeaderThemeToggle');
  if (btnHeader) {
    btnHeader.textContent = isLight ? '☀️' : '🌙';
    btnHeader.title = isLight ? 'الوضع النهاري الفاتح (انقر للتبديل إلى الليلي)' : 'الوضع الليلي (انقر للتبديل إلى النهاري)';
  }

  // Sync Settings Switch Checkbox
  const settingCheck = document.getElementById('setting_theme_light');
  if (settingCheck) {
    settingCheck.checked = isLight;
  }

  if (notify) {
    showToast(isLight ? 'تم تفعيل الوضع النهاري الفاتح ☀️' : 'تم تفعيل الوضع الليلي 🌙', 'info');
  }
}

function toggleTheme() {
  const current = localStorage.getItem('quazlink_pos_theme') || 'dark';
  const newTheme = current === 'light' ? 'dark' : 'light';
  applyTheme(newTheme, true);
  saveThemeSetting(newTheme);
}

function onThemeToggleChanged() {
  const isLight = document.getElementById('setting_theme_light')?.checked;
  const newTheme = isLight ? 'light' : 'dark';
  applyTheme(newTheme, true);
  saveThemeSetting(newTheme);
}

async function saveThemeSetting(theme) {
  try {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme }),
    });
  } catch (e) {}
}

// -------------------------------------------------------------
// Custom Background & Glass Prism Engine
// -------------------------------------------------------------

const THEME_PRESETS = {
  'golden-hyalos': {
    name: 'جولدن هيالوس (Golden Hyalos) 👑',
    style: 'radial-gradient(ellipse at 25% 20%, rgba(212, 175, 55, 0.45) 0%, transparent 50%), radial-gradient(ellipse at 80% 80%, rgba(245, 158, 11, 0.35) 0%, transparent 50%), radial-gradient(circle at 50% 50%, rgba(184, 134, 11, 0.22) 0%, transparent 60%), radial-gradient(ellipse at 50% 0%, rgba(255, 224, 130, 0.25) 0%, transparent 45%), linear-gradient(145deg, #070709 0%, #121217 40%, #1a1712 70%, #050507 100%)'
  },
  'cosmic-aurora': {
    name: 'سديم الشفق الأرجواني',
    style: 'radial-gradient(ellipse at 20% 20%, rgba(99, 102, 241, 0.5) 0%, transparent 50%), radial-gradient(ellipse at 80% 80%, rgba(6, 182, 212, 0.45) 0%, transparent 50%), radial-gradient(ellipse at 50% 50%, rgba(168, 85, 247, 0.35) 0%, transparent 60%), linear-gradient(135deg, #050711 0%, #0d1224 50%, #080c18 100%)'
  },
  'cyber-emerald': {
    name: 'الزمرد السيبراني',
    style: 'radial-gradient(circle at 15% 15%, rgba(16, 185, 129, 0.45) 0%, transparent 45%), radial-gradient(circle at 85% 85%, rgba(5, 150, 105, 0.4) 0%, transparent 50%), radial-gradient(circle at 50% 20%, rgba(6, 182, 212, 0.3) 0%, transparent 50%), linear-gradient(135deg, #021a14 0%, #061f18 40%, #030f0c 100%)'
  },
  'midnight-neon': {
    name: 'الشفق النيوني الليلي',
    style: 'radial-gradient(circle at 75% 25%, rgba(236, 72, 153, 0.4) 0%, transparent 50%), radial-gradient(circle at 20% 75%, rgba(59, 130, 246, 0.5) 0%, transparent 55%), radial-gradient(circle at 50% 50%, rgba(139, 92, 246, 0.35) 0%, transparent 60%), linear-gradient(160deg, #090a1a 0%, #10122e 60%, #070814 100%)'
  },
  'obsidian-prism': {
    name: 'حجر السج الماسي',
    style: 'radial-gradient(ellipse at 50% 0%, rgba(255, 255, 255, 0.15) 0%, transparent 50%), radial-gradient(circle at 0% 100%, rgba(30, 41, 59, 0.7) 0%, transparent 50%), radial-gradient(circle at 100% 0%, rgba(51, 65, 85, 0.5) 0%, transparent 50%), linear-gradient(135deg, #07090e 0%, #0e121a 50%, #05060a 100%)'
  },
  'deep-ocean': {
    name: 'أشعة المحيط العميقة',
    style: 'radial-gradient(circle at 30% 20%, rgba(20, 184, 166, 0.5) 0%, transparent 50%), radial-gradient(circle at 80% 70%, rgba(14, 116, 144, 0.45) 0%, transparent 50%), radial-gradient(circle at 50% 90%, rgba(3, 105, 161, 0.4) 0%, transparent 55%), linear-gradient(145deg, #02131d 0%, #052332 50%, #010c14 100%)'
  }
};

function getThemeConfig() {
  return {
    bgEnabled: localStorage.getItem('quazlink_custom_bg_enabled') === 'true',
    glassPrism: localStorage.getItem('quazlink_glass_prism_enabled') !== 'false',
    preset: localStorage.getItem('quazlink_custom_bg_preset') || 'golden-hyalos',
    customDataUrl: localStorage.getItem('quazlink_custom_bg_data') || '',
    customFileName: localStorage.getItem('quazlink_custom_bg_filename') || '',
    blur: parseInt(localStorage.getItem('quazlink_custom_bg_blur') || '10', 10),
    dim: parseInt(localStorage.getItem('quazlink_custom_bg_dim') || '65', 10),
    glassOpacity: parseInt(localStorage.getItem('quazlink_glass_opacity') || '60', 10),
    glassBlur: parseInt(localStorage.getItem('quazlink_glass_blur') || '16', 10)
  };
}

function initCustomBackgroundAndGlass() {
  const cfg = getThemeConfig();
  applyCustomBackgroundStyles(cfg);
}

function applyCustomBackgroundStyles(cfg) {
  const root = document.documentElement;
  const bgContainer = document.getElementById('customBgContainer');
  const bgLayer = document.getElementById('customBgLayer');

  root.style.setProperty('--custom-bg-blur', `${cfg.blur}px`);
  root.style.setProperty('--custom-bg-dim', (cfg.dim / 100).toFixed(2));
  root.style.setProperty('--glass-blur', `${cfg.glassBlur}px`);

  if (cfg.bgEnabled) {
    document.body.classList.add('has-custom-bg');
    if (bgContainer) bgContainer.style.display = 'block';

    if (bgLayer) {
      if (cfg.customDataUrl) {
        bgLayer.style.background = '';
        bgLayer.style.backgroundImage = `url("${cfg.customDataUrl}")`;
      } else if (THEME_PRESETS[cfg.preset]) {
        bgLayer.style.backgroundImage = '';
        bgLayer.style.background = THEME_PRESETS[cfg.preset].style;
      } else {
        bgLayer.style.backgroundImage = '';
        bgLayer.style.background = THEME_PRESETS['golden-hyalos'] ? THEME_PRESETS['golden-hyalos'].style : THEME_PRESETS['cosmic-aurora'].style;
      }
    }
  } else {
    document.body.classList.remove('has-custom-bg');
    if (bgContainer) bgContainer.style.display = 'none';
  }

  if (cfg.glassPrism && cfg.bgEnabled) {
    document.body.classList.add('theme-glass-prism');
  } else {
    document.body.classList.remove('theme-glass-prism');
  }

  // Golden Hyalos Luxury Glass & Gold Accents
  if (cfg.bgEnabled && !cfg.customDataUrl && cfg.preset === 'golden-hyalos') {
    document.body.classList.add('theme-preset-golden-hyalos');
    root.style.setProperty('--glass-surface', `rgba(18, 16, 12, ${(cfg.glassOpacity / 100).toFixed(2)})`);
    root.style.setProperty('--glass-surface-hover', `rgba(28, 25, 19, ${Math.min(0.95, (cfg.glassOpacity / 100) + 0.12).toFixed(2)})`);
    root.style.setProperty('--glass-border', 'rgba(212, 175, 55, 0.38)');
    root.style.setProperty('--glass-border-specular', 'rgba(255, 224, 130, 0.7)');
    root.style.setProperty('--glass-prism-shadow', '0 12px 36px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 224, 130, 0.2)');
    root.style.setProperty('--glass-prism-glow', '0 0 24px rgba(212, 175, 55, 0.25)');
  } else {
    document.body.classList.remove('theme-preset-golden-hyalos');
    root.style.setProperty('--glass-surface', `rgba(15, 23, 42, ${(cfg.glassOpacity / 100).toFixed(2)})`);
    root.style.setProperty('--glass-surface-hover', `rgba(22, 33, 56, ${Math.min(0.95, (cfg.glassOpacity / 100) + 0.12).toFixed(2)})`);
    root.style.setProperty('--glass-border', 'rgba(255, 255, 255, 0.12)');
    root.style.setProperty('--glass-border-specular', 'rgba(255, 255, 255, 0.3)');
    root.style.setProperty('--glass-prism-shadow', '0 8px 32px rgba(0, 0, 0, 0.37)');
    root.style.setProperty('--glass-prism-glow', '0 0 20px rgba(6, 182, 212, 0.25)');
  }

  updateLivePreviewShim(cfg);
}

function initThemeSettingsTab() {
  const cfg = getThemeConfig();

  // Render presets
  const grid = document.getElementById('themePresetsGrid');
  if (grid) {
    grid.innerHTML = '';
    Object.keys(THEME_PRESETS).forEach((k) => {
      const p = THEME_PRESETS[k];
      const isSelected = !cfg.customDataUrl && cfg.preset === k;
      const card = document.createElement('div');
      card.className = `preset-card ${k === 'golden-hyalos' ? 'preset-golden-hyalos' : ''} ${isSelected ? 'active' : ''}`;
      card.style.background = p.style;
      card.onclick = () => selectThemePreset(k);
      card.innerHTML = `
        <span class="preset-card-check">✓</span>
        <span class="preset-card-title">${p.name}</span>
      `;
      grid.appendChild(card);
    });
  }

  // Toggles
  const toggleGlass = document.getElementById('toggleGlassPrism');
  if (toggleGlass) toggleGlass.checked = cfg.glassPrism;

  const toggleBg = document.getElementById('toggleCustomBg');
  if (toggleBg) toggleBg.checked = cfg.bgEnabled;

  // Sliders
  const rBlur = document.getElementById('rangeBgBlur');
  if (rBlur) rBlur.value = cfg.blur;
  const lBlur = document.getElementById('labelBgBlurVal');
  if (lBlur) lBlur.textContent = `${cfg.blur}px`;

  const rDim = document.getElementById('rangeBgDim');
  if (rDim) rDim.value = cfg.dim;
  const lDim = document.getElementById('labelBgDimVal');
  if (lDim) lDim.textContent = `${cfg.dim}%`;

  const rGlassOp = document.getElementById('rangeGlassOpacity');
  if (rGlassOp) rGlassOp.value = cfg.glassOpacity;
  const lGlassOp = document.getElementById('labelGlassOpacityVal');
  if (lGlassOp) lGlassOp.textContent = `${cfg.glassOpacity}%`;

  const rGlassBlur = document.getElementById('rangeGlassBlur');
  if (rGlassBlur) rGlassBlur.value = cfg.glassBlur;
  const lGlassBlur = document.getElementById('labelGlassBlurVal');
  if (lGlassBlur) lGlassBlur.textContent = `${cfg.glassBlur}px`;

  // Badges & upload status
  const badge = document.getElementById('currentWallpaperBadge');
  const btnRemove = document.getElementById('btnRemoveCustomBg');
  const fileDisplay = document.getElementById('customBgFileNameDisplay');

  if (cfg.customDataUrl) {
    if (badge) {
      badge.textContent = 'صورة مخصصة مرفوعة';
      badge.style.color = '#34d399';
      badge.style.background = 'rgba(16,185,129,0.15)';
      badge.style.borderColor = 'rgba(16,185,129,0.4)';
    }
    if (btnRemove) btnRemove.style.display = 'inline-block';
    if (fileDisplay) fileDisplay.textContent = `📁 ${cfg.customFileName || 'صورة مخصصة'}`;
  } else {
    if (badge) {
      const presetName = THEME_PRESETS[cfg.preset]?.name || 'الافتراضي';
      badge.textContent = `جاهز: ${presetName}`;
      badge.style.color = '#06b6d4';
      badge.style.background = 'rgba(6,182,212,0.15)';
      badge.style.borderColor = 'rgba(6,182,212,0.4)';
    }
    if (btnRemove) btnRemove.style.display = 'none';
    if (fileDisplay) fileDisplay.textContent = '';
  }

  updateLivePreviewShim(cfg);
}

function onGlassPrismToggled() {
  const isChecked = document.getElementById('toggleGlassPrism')?.checked;
  localStorage.setItem('quazlink_glass_prism_enabled', isChecked ? 'true' : 'false');
  const cfg = getThemeConfig();
  cfg.glassPrism = isChecked;
  applyCustomBackgroundStyles(cfg);
  showToast(isChecked ? 'تم تفعيل محرك الزجاج المنشوري 💎' : 'تم تعطيل تأثير الزجاج', 'info');
}

function onCustomBgToggled() {
  const isChecked = document.getElementById('toggleCustomBg')?.checked;
  localStorage.setItem('quazlink_custom_bg_enabled', isChecked ? 'true' : 'false');
  if (isChecked) {
    localStorage.setItem('quazlink_glass_prism_enabled', 'true');
    const toggleGlass = document.getElementById('toggleGlassPrism');
    if (toggleGlass) toggleGlass.checked = true;
  }
  const cfg = getThemeConfig();
  cfg.bgEnabled = isChecked;
  cfg.glassPrism = true;
  applyCustomBackgroundStyles(cfg);
  showToast(isChecked ? 'تم تفعيل الخلفية المخصصة بنجاح 🖼️' : 'تم العودة للخلفية الافتراضية', 'info');
}

function selectThemePreset(presetKey) {
  if (!THEME_PRESETS[presetKey]) return;
  localStorage.setItem('quazlink_custom_bg_preset', presetKey);
  localStorage.removeItem('quazlink_custom_bg_data');
  localStorage.removeItem('quazlink_custom_bg_filename');
  localStorage.setItem('quazlink_custom_bg_enabled', 'true');
  localStorage.setItem('quazlink_glass_prism_enabled', 'true');

  const cfg = getThemeConfig();
  applyCustomBackgroundStyles(cfg);
  initThemeSettingsTab();
  showToast(`تم تفعيل تصميم "${THEME_PRESETS[presetKey].name}" ✨`, 'success');
}

function handleCustomBgUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    const rawDataUrl = e.target.result;
    const img = new Image();
    img.onload = function() {
      const maxWidth = 1920;
      const maxHeight = 1080;
      let width = img.width;
      let height = img.height;

      if (width > maxWidth || height > maxHeight) {
        if (width / height > maxWidth / maxHeight) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        } else {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      const optimizedDataUrl = canvas.toDataURL('image/jpeg', 0.85);

      try {
        localStorage.setItem('quazlink_custom_bg_data', optimizedDataUrl);
        localStorage.setItem('quazlink_custom_bg_filename', file.name);
        localStorage.setItem('quazlink_custom_bg_enabled', 'true');
        localStorage.setItem('quazlink_glass_prism_enabled', 'true');

        const cfg = getThemeConfig();
        applyCustomBackgroundStyles(cfg);
        initThemeSettingsTab();
        showToast('تم رفع وتطبيق الخلفية المخصصة بنجاح! 🖼️✨', 'success');
      } catch (err) {
        showToast('حجم الصورة كبير جداً على الذاكرة المحلية، يرجى اختيار صورة أصغر', 'error');
      }
    };
    img.src = rawDataUrl;
  };
  reader.readAsDataURL(file);
}

function removeUploadedWallpaper() {
  localStorage.removeItem('quazlink_custom_bg_data');
  localStorage.removeItem('quazlink_custom_bg_filename');
  const cfg = getThemeConfig();
  applyCustomBackgroundStyles(cfg);
  initThemeSettingsTab();
  showToast('تمت إزالة الصورة المرفوعة والعودة للتصميم المدمج 🔄', 'info');
}

function updateBgBlurLive(val) {
  const num = parseInt(val, 10);
  document.documentElement.style.setProperty('--custom-bg-blur', `${num}px`);
  const lbl = document.getElementById('labelBgBlurVal');
  if (lbl) lbl.textContent = `${num}px`;
  localStorage.setItem('quazlink_custom_bg_blur', num.toString());
  updateLivePreviewShim(getThemeConfig());
}

function updateBgDimLive(val) {
  const num = parseInt(val, 10);
  document.documentElement.style.setProperty('--custom-bg-dim', (num / 100).toFixed(2));
  const lbl = document.getElementById('labelBgDimVal');
  if (lbl) lbl.textContent = `${num}%`;
  localStorage.setItem('quazlink_custom_bg_dim', num.toString());
  updateLivePreviewShim(getThemeConfig());
}

function updateGlassOpacityLive(val) {
  const num = parseInt(val, 10);
  document.documentElement.style.setProperty('--glass-surface', `rgba(15, 23, 42, ${(num / 100).toFixed(2)})`);
  document.documentElement.style.setProperty('--glass-surface-hover', `rgba(22, 33, 56, ${Math.min(0.95, (num / 100) + 0.12).toFixed(2)})`);
  const lbl = document.getElementById('labelGlassOpacityVal');
  if (lbl) lbl.textContent = `${num}%`;
  localStorage.setItem('quazlink_glass_opacity', num.toString());
}

function updateGlassBlurLive(val) {
  const num = parseInt(val, 10);
  document.documentElement.style.setProperty('--glass-blur', `${num}px`);
  const lbl = document.getElementById('labelGlassBlurVal');
  if (lbl) lbl.textContent = `${num}px`;
  localStorage.setItem('quazlink_glass_blur', num.toString());
}

function resetToDefaultTheme() {
  localStorage.removeItem('quazlink_custom_bg_enabled');
  localStorage.removeItem('quazlink_glass_prism_enabled');
  localStorage.removeItem('quazlink_custom_bg_data');
  localStorage.removeItem('quazlink_custom_bg_filename');
  localStorage.removeItem('quazlink_custom_bg_preset');
  localStorage.removeItem('quazlink_custom_bg_blur');
  localStorage.removeItem('quazlink_custom_bg_dim');
  localStorage.removeItem('quazlink_glass_opacity');
  localStorage.removeItem('quazlink_glass_blur');

  const cfg = getThemeConfig();
  applyCustomBackgroundStyles(cfg);
  initThemeSettingsTab();
  showToast('تمت استعادة المظهر الافتراضي للنظام 🔄', 'success');
}

function updateLivePreviewShim(cfg) {
  const previewBox = document.getElementById('themeLivePreviewArea');
  if (!previewBox) return;

  let bgShim = previewBox.querySelector('.preview-bg-shim');
  if (!bgShim) {
    bgShim = document.createElement('div');
    bgShim.className = 'preview-bg-shim';
    previewBox.prepend(bgShim);
  }

  let overlayShim = previewBox.querySelector('.preview-overlay-shim');
  if (!overlayShim) {
    overlayShim = document.createElement('div');
    overlayShim.className = 'preview-overlay-shim';
    previewBox.insertBefore(overlayShim, previewBox.querySelector('.preview-mini-card'));
  }

  bgShim.style.filter = `blur(${cfg.blur}px)`;
  overlayShim.style.background = cfg.preset === 'golden-hyalos' 
    ? `rgba(8, 7, 6, ${(cfg.dim / 100).toFixed(2)})` 
    : `rgba(10, 14, 23, ${(cfg.dim / 100).toFixed(2)})`;

  if (cfg.customDataUrl) {
    bgShim.style.background = '';
    bgShim.style.backgroundImage = `url("${cfg.customDataUrl}")`;
  } else if (THEME_PRESETS[cfg.preset]) {
    bgShim.style.backgroundImage = '';
    bgShim.style.background = THEME_PRESETS[cfg.preset].style;
  } else {
    bgShim.style.backgroundImage = '';
    bgShim.style.background = THEME_PRESETS['golden-hyalos'] ? THEME_PRESETS['golden-hyalos'].style : THEME_PRESETS['cosmic-aurora'].style;
  }

  // Update mini preview card borders dynamically
  const miniCard = previewBox.querySelector('.preview-mini-card');
  if (miniCard) {
    if (cfg.preset === 'golden-hyalos' && !cfg.customDataUrl) {
      miniCard.style.borderColor = 'rgba(212, 175, 55, 0.45)';
      miniCard.style.boxShadow = '0 12px 36px rgba(0, 0, 0, 0.65), 0 0 20px rgba(212, 175, 55, 0.2)';
    } else {
      miniCard.style.borderColor = '';
      miniCard.style.boxShadow = '';
    }
  }
}

// Live Clock Ticker
function initClock() {
  const clockEl = document.getElementById('liveClock');
  const update = () => {
    const now = new Date();
    clockEl.textContent = now.toLocaleTimeString('en-US', { hour12: false });
  };
  update();
  setInterval(update, 1000);
}

// -------------------------------------------------------------
// 1. Global Barcode HID Listener with Focus Loss Protection
// -------------------------------------------------------------
let barcodeBuffer = '';
let lastKeyTime = 0;

function initGlobalBarcodeListener() {
  window.addEventListener('keydown', (e) => {
    const currentTime = performance.now();
    const timeDiff = currentTime - lastKeyTime;
    lastKeyTime = currentTime;

    // Barcode scanner sends bursts with very small interval (< 35ms)
    const isRapid = timeDiff < 40;

    // Check if Enter pressed
    if (e.key === 'Enter') {
      if (barcodeBuffer.length >= 3 && (isRapid || document.activeElement.id === 'barcodeInput')) {
        e.preventDefault();
        const scannedCode = barcodeBuffer.trim();
        barcodeBuffer = '';
        closeSearchSuggestions();
        handleBarcodeScanned(scannedCode);
        return;
      }
      barcodeBuffer = '';
    } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (isRapid || barcodeBuffer.length === 0) {
        barcodeBuffer += e.key;
      } else {
        // Human typing slowly outside scanner input
        barcodeBuffer = e.key;
      }
    }
  });

  // Note: Input enter, typing, and arrow navigation are handled in initSearchAutocomplete()
}

// -------------------------------------------------------------
// 2. Keyboard-First Shortcuts (F1 - F12)
// -------------------------------------------------------------
function initKeyboardShortcuts() {
  window.addEventListener('keydown', (e) => {
    // F1: Focus Search
    if (e.key === 'F1') {
      e.preventDefault();
      focusSearch();
    }
    // F2: Toggle Invoice Type (Sale <-> Purchase)
    else if (e.key === 'F2') {
      e.preventDefault();
      toggleInvoiceType();
    }
    // F3: Customer / Supplier Search
    else if (e.key === 'F3') {
      e.preventDefault();
      openCustomerModal();
    }
    // F4: Toggle Retail / Wholesale
    else if (e.key === 'F4') {
      e.preventDefault();
      togglePriceType();
    }
    // F8: Shift & Cash Drawer Control
    else if (e.key === 'F8') {
      e.preventDefault();
      if (appSettingsCache.enable_shifts === 'true') {
        openShiftControlModal();
      }
    }
    // F9: Quick Discount
    else if (e.key === 'F9') {
      e.preventDefault();
      openDiscountModal();
    }

    // F12: Instant Checkout & Print
    else if (e.key === 'F12') {
      e.preventDefault();
      handleCheckout(true);
    }
    // Escape: Exit Fullscreen first if active, otherwise close modals
    else if (e.key === 'Escape') {
      e.preventDefault();
      const openModal = document.querySelector('.modal[style*="display: flex"], .modal[style*="display: block"]');
      if (openModal) {
        closeAllModals();
      } else if (isZoomControlsOpen()) {
        closeZoomControls();
      } else if (isAppFullscreen()) {
        exitAppFullscreen();
      } else {
        closeAllModals();
      }
    }
    // Ctrl + Q: Exit Fullscreen (or toggle)
    else if (e.ctrlKey && (e.key === 'q' || e.key === 'Q' || e.code === 'KeyQ')) {
      e.preventDefault();
      if (isAppFullscreen()) {
        exitAppFullscreen();
      } else {
        toggleAppFullscreen();
      }
    }
    // Zoom In: Ctrl + = or Ctrl + + or NumpadAdd (Windows 7 / Arabic Keyboards supported)
    else if (
      e.ctrlKey &&
      (e.key === '=' ||
        e.key === '+' ||
        e.code === 'Equal' ||
        e.code === 'NumpadAdd' ||
        e.keyCode === 187 ||
        e.keyCode === 107 ||
        e.keyCode === 61)
    ) {
      e.preventDefault();
      adjustZoom(0.1);
    }
    // Zoom Out: Ctrl + - or Ctrl + _ or NumpadSubtract (Windows 7 / Arabic Keyboards supported)
    else if (
      e.ctrlKey &&
      (e.key === '-' ||
        e.key === '_' ||
        e.code === 'Minus' ||
        e.code === 'NumpadSubtract' ||
        e.keyCode === 189 ||
        e.keyCode === 109 ||
        e.keyCode === 173)
    ) {
      e.preventDefault();
      adjustZoom(-0.1);
    }
    // Zoom Reset: Ctrl + 0 or Numpad0 or Digit0
    else if (
      e.ctrlKey &&
      (e.key === '0' ||
        e.code === 'Digit0' ||
        e.code === 'Numpad0' ||
        e.keyCode === 48 ||
        e.keyCode === 96)
    ) {
      e.preventDefault();
      resetZoom();
    }
  });

  // Ctrl + Mouse Wheel Zoom (Fast Zoom In / Zoom Out for Cashiers)
  window.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey) {
        e.preventDefault();
        if (e.deltaY < 0) {
          adjustZoom(0.1);
        } else {
          adjustZoom(-0.1);
        }
      }
    },
    { passive: false }
  );
}

// -------------------------------------------------------------
// Zoom Management Engine (Viewport & Scale Factor)
// -------------------------------------------------------------
let currentAppZoom = 1.0;

function toggleZoomControls(event) {
  if (event && typeof event.stopPropagation === 'function') {
    event.stopPropagation();
  }
  const container = document.getElementById('zoomControlsHeader');
  if (!container) return;
  const isOpen = container.classList.toggle('is-open');
  const toggleBtn = document.getElementById('btnZoomToggle');
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }
}

function closeZoomControls() {
  const container = document.getElementById('zoomControlsHeader');
  if (container && container.classList.contains('is-open')) {
    container.classList.remove('is-open');
    const toggleBtn = document.getElementById('btnZoomToggle');
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-expanded', 'false');
    }
  }
}

function isZoomControlsOpen() {
  const container = document.getElementById('zoomControlsHeader');
  return !!(container && container.classList.contains('is-open'));
}

function initZoomControls() {
  // Always clear any legacy inline zoom
  document.body.style.zoom = '';
  document.documentElement.style.zoom = '';

  const savedZoom = parseFloat(localStorage.getItem('quazlink_pos_zoom') || '1.0');
  if (savedZoom && !isNaN(savedZoom)) {
    applyZoom(savedZoom, false);
  }

  // Auto-close zoom controls when clicking anywhere outside
  document.addEventListener('click', (e) => {
    const container = document.getElementById('zoomControlsHeader');
    if (container && container.classList.contains('is-open')) {
      if (!container.contains(e.target)) {
        closeZoomControls();
      }
    }
  });

  // Sync zoom events from Electron Native accelerators
  if (window.electronAPI && typeof window.electronAPI.onZoomChanged === 'function') {
    window.electronAPI.onZoomChanged((factor) => {
      applyZoom(factor, true);
    });
  }
}

function adjustZoom(delta) {
  currentAppZoom = Math.min(2.5, Math.max(0.5, Math.round((currentAppZoom + delta) * 10) / 10));
  applyZoom(currentAppZoom, true);
}

function resetZoom() {
  currentAppZoom = 1.0;
  applyZoom(1.0, true);
}

function applyZoom(factor, notify = true) {
  currentAppZoom = Math.min(2.5, Math.max(0.5, Math.round(factor * 10) / 10));

  if (window.electronAPI && typeof window.electronAPI.setZoomFactor === 'function') {
    window.electronAPI.setZoomFactor(currentAppZoom);
    // In Electron, native setZoomFactor scales the webContents flawlessly.
    // Ensure CSS zoom is completely removed to prevent double-scaling and dead margins.
    document.body.style.zoom = '';
    document.documentElement.style.zoom = '';
  } else {
    // Pure web browser environment fallback: apply zoom to root html
    document.documentElement.style.zoom = String(currentAppZoom);
    document.body.style.zoom = '';
  }

  localStorage.setItem('quazlink_pos_zoom', String(currentAppZoom));

  const zoomBadge = document.getElementById('headerZoomLevel');
  if (zoomBadge) zoomBadge.textContent = `${Math.round(currentAppZoom * 100)}%`;

  const toggleBtn = document.getElementById('btnZoomToggle');
  if (toggleBtn) {
    const pct = Math.round(currentAppZoom * 100);
    toggleBtn.title = `حجم الشاشة (${pct}%) - اضغط للضبط`;
  }

  if (notify) {
    const pct = Math.round(currentAppZoom * 100);
    showToast(`🔍 مستوى التكبير: ${pct}%${pct === 100 ? ' (الافتراضي)' : ''}`, pct === 100 ? 'info' : 'success');
  }

  if (typeof updatePreviewSheetIfActive === 'function') {
    updatePreviewSheetIfActive();
  }
}

// -------------------------------------------------------------
// 2b. Fullscreen Management Engine (Window / Browser / Electron)
// -------------------------------------------------------------
let isAppFullscreenActive = false;

function initFullscreenControls() {
  if (window.electronAPI && typeof window.electronAPI.onFullscreenChanged === 'function') {
    window.electronAPI.onFullscreenChanged((isFull) => {
      isAppFullscreenActive = isFull;
      updateFullscreenUI(isFull);
    });
  }

  document.addEventListener('fullscreenchange', () => {
    isAppFullscreenActive = !!document.fullscreenElement;
    updateFullscreenUI(isAppFullscreenActive);
  });
  document.addEventListener('webkitfullscreenchange', () => {
    isAppFullscreenActive = !!document.webkitFullscreenElement;
    updateFullscreenUI(isAppFullscreenActive);
  });
}

function isAppFullscreen() {
  if (window.electronAPI && typeof window.electronAPI.isFullscreen === 'function') {
    return isAppFullscreenActive;
  }
  return !!(document.fullscreenElement || document.webkitFullscreenElement);
}

function toggleAppFullscreen() {
  if (window.electronAPI && typeof window.electronAPI.toggleFullscreen === 'function') {
    window.electronAPI.toggleFullscreen();
    return;
  }
  if (!document.fullscreenElement && !document.webkitFullscreenElement) {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    }
  } else {
    if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    } else if (document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    }
  }
}

function exitAppFullscreen() {
  if (window.electronAPI && typeof window.electronAPI.exitFullscreen === 'function') {
    window.electronAPI.exitFullscreen();
    return;
  }
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  } else if (document.webkitFullscreenElement) {
    document.webkitExitFullscreen();
  }
}

function updateFullscreenUI(isFull) {
  isAppFullscreenActive = !!isFull;
  const btn = document.getElementById('btnHeaderFullscreenToggle');
  const iconExpand = document.getElementById('fullscreenIconExpand');
  const iconCompress = document.getElementById('fullscreenIconCompress');

  if (iconExpand && iconCompress) {
    if (isFull) {
      iconExpand.style.display = 'none';
      iconCompress.style.display = 'inline-block';
      if (btn) {
        btn.classList.add('is-fullscreen');
        btn.title = 'الخروج من ملء الشاشة (اضغط ESC أو Ctrl+Q)';
      }
      showToast('🖥️ تم تفعيل وضع ملء الشاشة (اضغط ESC أو Ctrl+Q للخروج)', 'info');
    } else {
      iconExpand.style.display = 'inline-block';
      iconCompress.style.display = 'none';
      if (btn) {
        btn.classList.remove('is-fullscreen');
        btn.title = 'ملء الشاشة Fullscreen (اضغط ESC أو Ctrl+Q للخروج)';
      }
    }
  }
}


// -------------------------------------------------------------
// 3. Audio Scanner Feedback (Web Audio API)
// -------------------------------------------------------------
function playBeep(freq = 1200, duration = 0.08) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch (err) {}
}

// -------------------------------------------------------------
// 4. Smart Arabic Normalization & Autocomplete Search Engine
// -------------------------------------------------------------

function normalizeSearchText(str) {
  if (!str) return '';
  return str
    .toString()
    .toLowerCase()
    .trim()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '') // remove Arabic diacritics / tashkeel
    .replace(/[أإآٱ]/g, 'ا') // unifies alef
    .replace(/ة/g, 'ه') // teh marbuta to heh
    .replace(/ى/g, 'ي') // alef maksura to yeh
    .replace(/ؤ/g, 'و') // waw with hamza
    .replace(/ئ/g, 'ي') // yeh with hamza
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)) // arabic numerals
    .replace(/\s+/g, ' ');
}

async function loadPosProductsCache() {
  try {
    const res = await fetch('/api/products');
    const data = await res.json();
    if (data.success && data.products) {
      cachedProducts = data.products;
    }
  } catch (err) {
    console.error('Failed to load products cache:', err);
  }
}

function initSearchAutocomplete() {
  const inputEl = document.getElementById('barcodeInput');
  const suggestionsList = document.getElementById('suggestionsList');
  if (!inputEl) return;

  // Real-time typing autocomplete listener
  inputEl.addEventListener('input', () => {
    const query = inputEl.value.trim();
    if (!query) {
      closeSearchSuggestions();
      return;
    }
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      performLiveSearch(query);
    }, 60);
  });

  // Direct click / mousedown delegation on list (fires BEFORE input blur)
  if (suggestionsList) {
    suggestionsList.addEventListener('mousedown', (e) => {
      const itemEl = e.target.closest('.suggestion-item');
      if (itemEl && itemEl.dataset.index !== undefined) {
        e.preventDefault();
        e.stopPropagation();
        selectSuggestionByIndex(itemEl.dataset.index);
      }
    });

    suggestionsList.addEventListener('click', (e) => {
      const itemEl = e.target.closest('.suggestion-item');
      if (itemEl && itemEl.dataset.index !== undefined) {
        e.preventDefault();
        e.stopPropagation();
        selectSuggestionByIndex(itemEl.dataset.index);
      }
    });
  }

  // Arrow navigation & Enter key selection
  inputEl.addEventListener('keydown', (e) => {
    const isOpen = isSearchSuggestionsOpen();

    if (e.key === 'ArrowDown') {
      if (isOpen && currentSuggestions.length > 0) {
        e.preventDefault();
        activeSuggestionIndex = (activeSuggestionIndex + 1) % currentSuggestions.length;
        updateSuggestionsHighlight();
      }
    } else if (e.key === 'ArrowUp') {
      if (isOpen && currentSuggestions.length > 0) {
        e.preventDefault();
        activeSuggestionIndex = (activeSuggestionIndex - 1 + currentSuggestions.length) % currentSuggestions.length;
        updateSuggestionsHighlight();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isOpen && currentSuggestions.length > 0) {
        selectSuggestionByIndex(activeSuggestionIndex);
        return;
      }

      // If dropdown is closed or empty, trigger full barcode / code scan
      const q = inputEl.value.trim();
      if (q) {
        closeSearchSuggestions();
        handleBarcodeScanned(q);
        inputEl.value = '';
      }
    } else if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        closeSearchSuggestions();
      }
    }
  });

  // Global click-away to dismiss suggestions
  document.addEventListener('click', (e) => {
    const container = document.getElementById('scannerBarContainer');
    if (container && !container.contains(e.target)) {
      closeSearchSuggestions();
    }
  });
}

function performLiveSearch(rawQuery) {
  if (!rawQuery) {
    closeSearchSuggestions();
    return;
  }

  const normQuery = normalizeSearchText(rawQuery);
  const tokens = normQuery.split(' ').filter((t) => t.length > 0);

  if (tokens.length === 0) {
    closeSearchSuggestions();
    return;
  }

  const matches = [];

  for (const p of cachedProducts) {
    const normName = normalizeSearchText(p.name);
    const normBarcode = normalizeSearchText(p.barcode || '');
    const normSku = normalizeSearchText(p.sku || '');
    const normCat = normalizeSearchText(p.category || '');
    const normDesc = normalizeSearchText(p.description || '');

    // 1. Exact match on barcode or SKU gets highest priority
    if (normBarcode === normQuery || normSku === normQuery) {
      matches.unshift({ product: p, score: 2000 });
      continue;
    }

    // 2. Barcode starts with query
    if (normBarcode && normBarcode.startsWith(normQuery)) {
      matches.unshift({ product: p, score: 1500 });
      continue;
    }

    // 3. Multi-token match across all fields
    const allTokensMatch = tokens.every(
      (token) =>
        normName.includes(token) ||
        normBarcode.includes(token) ||
        normSku.includes(token) ||
        normCat.includes(token) ||
        normDesc.includes(token)
    );

    if (allTokensMatch) {
      let score = 100;
      if (normName.startsWith(tokens[0])) score += 60;
      if (normName.includes(normQuery)) score += 40;
      if (p.isService || p.stockQuantity > 0) score += 20;
      matches.push({ product: p, score });
    }
  }

  matches.sort((a, b) => b.score - a.score);
  currentSuggestions = matches.slice(0, 8).map((m) => m.product);
  renderSearchSuggestions(currentSuggestions, rawQuery);
}

function renderSearchSuggestions(products, rawQuery) {
  const dropdown = document.getElementById('searchSuggestionsDropdown');
  const list = document.getElementById('suggestionsList');
  const countEl = document.getElementById('suggestionsCount');
  if (!dropdown || !list) return;

  if (products.length === 0) {
    if (countEl) countEl.textContent = 'نتائج البحث (0)';
    list.innerHTML = `
      <div class="suggestion-empty">
        <span class="suggestion-empty-icon">🔎</span>
        <span>لم يتم العثور على أي صنف يطابق "<b>${escapeHtml(rawQuery)}</b>"</span>
        <span style="font-size:0.75rem; color:#64748b;">تأكد من كتابة الاسم أو الكود أو الباركود بشكل صحيح</span>
      </div>
    `;
    dropdown.style.zIndex = '99999';
    dropdown.style.display = 'flex';
    return;
  }

  if (countEl) countEl.textContent = `نتائج البحث (${products.length})`;
  activeSuggestionIndex = 0;

  let html = '';
  products.forEach((p, index) => {
    const isWholesale = state.priceType === 'wholesale';
    const price = isWholesale && p.sellPriceWholesale ? p.sellPriceWholesale : p.sellPriceRetail;

    let stockBadge = '';
    if (p.isService) {
      stockBadge = '<span class="suggestion-stock service-badge">🛠️ خدمة (∞)</span>';
    } else if (p.stockQuantity <= 0) {
      stockBadge = '<span class="suggestion-stock out-of-stock">نفد المخزون (0)</span>';
    } else if (p.stockQuantity <= 5) {
      stockBadge = `<span class="suggestion-stock low-stock">منخفض (${p.stockQuantity})</span>`;
    } else {
      stockBadge = `<span class="suggestion-stock in-stock">متوفر (${p.stockQuantity})</span>`;
    }

    const serialBadge = p.hasSerial ? '<span class="badge-serial">سيريال / IMEI</span>' : '';
    const catBadge = p.category ? `<span class="suggestion-cat">📂 ${escapeHtml(p.category)}</span>` : '';
    const codeBadge = `<span class="suggestion-code">🏷️ ${escapeHtml(p.barcode || p.sku || 'بدون كود')}</span>`;

    html += `
      <div class="suggestion-item ${index === 0 ? 'active' : ''}" data-index="${index}" onclick="selectSuggestionByIndex(${index})" onmouseenter="setActiveSuggestionIndex(${index})" role="button" tabindex="0">
        <div class="suggestion-col-main">
          <div class="suggestion-name-row">
            <span class="suggestion-name">${escapeHtml(p.name)}</span>
            ${serialBadge}
          </div>
          <div class="suggestion-sub-info">
            ${codeBadge}
            ${catBadge}
          </div>
        </div>
        <div class="suggestion-col-meta">
          <div class="suggestion-price">${Number(price).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span class="currency">EGP</span></div>
          ${stockBadge}
        </div>
      </div>
    `;
  });

  list.innerHTML = html;
  dropdown.style.zIndex = '99999';
  dropdown.style.display = 'flex';
}

function setActiveSuggestionIndex(index) {
  activeSuggestionIndex = Number(index);
  updateSuggestionsHighlight();
}

function selectSuggestionByIndex(index) {
  const idx = typeof index === 'number' ? index : parseInt(index, 10);
  const p = currentSuggestions[idx] || (cachedProducts && cachedProducts[idx]);
  if (!p) {
    console.warn('Suggestion index out of bounds:', index);
    return;
  }

  addProductToCartOrPromptSerial(p);
  playBeep(1400);

  closeSearchSuggestions();
  const inputEl = document.getElementById('barcodeInput');
  if (inputEl) {
    inputEl.value = '';
    focusSearch();
  }
}

function selectSuggestionProduct(productId) {
  const targetId = String(productId);
  const p = cachedProducts.find((item) => String(item.id) === targetId || String(item.barcode) === targetId || String(item.sku) === targetId);
  if (p) {
    addProductToCartOrPromptSerial(p);
    playBeep(1400);
  }
  closeSearchSuggestions();
  const inputEl = document.getElementById('barcodeInput');
  if (inputEl) {
    inputEl.value = '';
    focusSearch();
  }
}

function updateSuggestionsHighlight() {
  const items = document.querySelectorAll('.suggestion-item');
  items.forEach((item, idx) => {
    if (idx === activeSuggestionIndex) {
      item.classList.add('active');
      item.scrollIntoView({ block: 'nearest' });
    } else {
      item.classList.remove('active');
    }
  });
}

function closeSearchSuggestions() {
  const dropdown = document.getElementById('searchSuggestionsDropdown');
  if (dropdown) dropdown.style.display = 'none';
  currentSuggestions = [];
  activeSuggestionIndex = 0;
}

function isSearchSuggestionsOpen() {
  const dropdown = document.getElementById('searchSuggestionsDropdown');
  return dropdown && dropdown.style.display !== 'none';
}

async function handleBarcodeScanned(query) {
  closeSearchSuggestions();
  const inputEl = document.getElementById('barcodeInput');
  if (inputEl) inputEl.value = '';

  try {
    // Instant in-memory cache lookup for 0ms response
    const normQ = normalizeSearchText(query);
    const cachedItem = cachedProducts.find(
      (p) => normalizeSearchText(p.barcode) === normQ || normalizeSearchText(p.sku) === normQ
    );
    if (cachedItem) {
      addProductToCartOrPromptSerial(cachedItem);
      playBeep(1400);
      return;
    }

    // 1. Try fetching by exact barcode from API
    let res = await fetch(`/api/products/barcode/${encodeURIComponent(query)}`);
    let data = await res.json();

    if (data.success && data.product) {
      addProductToCartOrPromptSerial(data.product);
      playBeep(1400);
      return;
    }

    // 2. Try general search
    res = await fetch(`/api/products?q=${encodeURIComponent(query)}`);
    data = await res.json();

    if (data.success && data.products && data.products.length > 0) {
      addProductToCartOrPromptSerial(data.products[0]);
      playBeep(1400);
    } else {
      playBeep(400, 0.2); // Error low pitch
      showToast(`لم يتم العثور على أي منتج يطابق: "${query}"`, 'warning');
    }
  } catch (err) {
    console.error('Scan error:', err);
  }
}

// -------------------------------------------------------------
// Cashier Print Format Synchronizer & Quick Switcher
// -------------------------------------------------------------
function updateCashierPrintFormatUI(format = null) {
  const targetFormat = format || appSettingsCache.default_print_format || 'thermal';
  appSettingsCache.default_print_format = targetFormat;

  const formatMeta = {
    thermal: {
      label: 'دفع وطباعة حرارية',
      btnLabel: 'دفع وطباعة حرارية (F12)',
      icon: '🧾',
    },
    a4: {
      label: 'دفع وطباعة A4 رسمية',
      btnLabel: 'دفع وطباعة A4 رسمية (F12)',
      icon: '📄',
    },
    a5: {
      label: 'دفع وطباعة A5 مدمجة',
      btnLabel: 'دفع وطباعة A5 مدمجة (F12)',
      icon: '📑',
    },
  };

  const meta = formatMeta[targetFormat] || formatMeta.thermal;

  const shortcutLabel = document.getElementById('posPrintShortcutLabel');
  if (shortcutLabel) shortcutLabel.textContent = meta.label;

  const btnCheckoutLabel = document.getElementById('btnCheckoutLabel');
  if (btnCheckoutLabel) btnCheckoutLabel.textContent = meta.btnLabel;

  const pillIcon = document.getElementById('posActivePrintIcon');
  if (pillIcon) pillIcon.textContent = meta.icon;

  const cashierSelect = document.getElementById('posActivePrintFormatSelect');
  if (cashierSelect) cashierSelect.value = targetFormat;

  const settingsSelect = document.getElementById('setting_default_print_format');
  if (settingsSelect) settingsSelect.value = targetFormat;
}

async function onCashierPrintFormatChange(newFormat) {
  if (!newFormat) return;
  appSettingsCache.default_print_format = newFormat;
  updateCashierPrintFormatUI(newFormat);

  // Persist default format to backend settings in background
  try {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: 'default_print_format', value: newFormat }),
    });
    showToast(`تم تغيير نموذج الطباعة السريعة إلى (${newFormat.toUpperCase()}) بنجاح`, 'info');
  } catch (err) {
    console.error('Failed to persist default print format:', err);
  }
}

// -------------------------------------------------------------
// Invoice Mode Switcher (Sale <-> Purchase / Receiving)
// -------------------------------------------------------------
// Allow PC mouse wheel to scroll the top shortcuts ribbon horizontally
document.addEventListener('DOMContentLoaded', () => {
  const shortcutsRibbon = document.getElementById('posShortcutsBar');
  if (shortcutsRibbon) {
    shortcutsRibbon.addEventListener('wheel', (ev) => {
      if (Math.abs(ev.deltaY) > Math.abs(ev.deltaX) && shortcutsRibbon.scrollWidth > shortcutsRibbon.clientWidth) {
        ev.preventDefault();
        shortcutsRibbon.scrollLeft += ev.deltaY;
      }
    }, { passive: false });
  }
});

function toggleInvoiceType() {
  const targetMode = state.invoiceType === 'sale' ? 'purchase' : 'sale';
  setInvoiceMode(targetMode);
}

function setInvoiceMode(mode) {
  if (state.invoiceType === mode) return;

  if (state.cart.length > 0) {
    const isSaleToPurchase = mode === 'purchase';
    const confirmMsg = isSaleToPurchase
      ? 'أنت على وشك التبديل إلى (فاتورة شراء وتوريد للمخزن). سيتم تفريغ السلة الحالية لأن أسعار الشراء تختلف عن أسعار البيع. هل تود المتابعة؟'
      : 'أنت على وشك التبديل إلى (فاتورة بيع). سيتم تفريغ السلة الحالية. هل تود المتابعة؟';
    if (!confirm(confirmMsg)) {
      return;
    }
    state.cart = [];
    state.discountAmount = 0;
  }

  state.invoiceType = mode;
  updateInvoiceModeUI();
  renderCart();
  renderInvoiceMetaHeader();
  focusSearch();

  if (mode === 'purchase') {
    showToast('🚚 تم التبديل إلى نمط (فاتورة شراء وتوريد للمخزن). الأصناف المضافة ستزيد رصيد المخزن بسعر التكلفة.', 'info');
  } else {
    showToast('🛒 تم التبديل إلى نمط (فاتورة بيع). الأصناف المضافة ستخصم من رصيد المخزن بسعر البيع.', 'info');
  }
}

function updateInvoiceModeUI() {
  const isPurchase = state.invoiceType === 'purchase';

  // Segmented switcher ribbon buttons
  const btnSale = document.getElementById('modeBtnSale');
  const btnPurchase = document.getElementById('modeBtnPurchase');
  if (btnSale && btnPurchase) {
    btnSale.classList.toggle('active', !isPurchase);
    btnPurchase.classList.toggle('active', isPurchase);
  }

  // Right sidebar merged segmented toggle (بيع | شراء)
  const metaSegSale = document.getElementById('metaSegSale');
  const metaSegPurchase = document.getElementById('metaSegPurchase');
  if (metaSegSale && metaSegPurchase) {
    metaSegSale.classList.toggle('active', !isPurchase);
    metaSegPurchase.classList.toggle('active', isPurchase);
  }

  updatePriceModeUI();

  // F2 Shortcut Pill
  const f2Label = document.getElementById('posInvoiceTypeShortcutLabel');
  const f2Btn = document.getElementById('posInvoiceTypeShortcutBtn');
  if (f2Label) {
    f2Label.textContent = isPurchase ? '🚚 فاتورة شراء' : '🛒 فاتورة بيع';
  }
  if (f2Btn) {
    if (isPurchase) {
      f2Btn.style.background = 'rgba(245, 158, 11, 0.2)';
      f2Btn.style.borderColor = 'rgba(245, 158, 11, 0.45)';
      f2Btn.style.color = '#fbbf24';
      f2Btn.title = 'نمط الفاتورة: شراء وتوريد - اضغط للتبديل إلى بيع (F2)';
    } else {
      f2Btn.style.background = '';
      f2Btn.style.borderColor = '';
      f2Btn.style.color = '';
      f2Btn.title = 'نمط الفاتورة: بيع - اضغط للتبديل إلى شراء (F2)';
    }
  }

  // Legacy F4 pill support (if present in DOM)
  const priceTypeBadge = document.getElementById('priceTypeBadge');
  const priceTypeBtn = document.getElementById('posPriceTypeShortcutBtn');
  if (priceTypeBtn && priceTypeBadge) {
    priceTypeBadge.textContent = isPurchase ? 'فاتورة شراء' : 'فاتورة بيع';
    priceTypeBadge.style.color = isPurchase ? '#fbbf24' : 'var(--accent-emerald)';
    priceTypeBtn.title = 'تبديل نمط الفاتورة بين بيع وشراء (F4 / F2)';
  }

  // Checkout button (#btnCheckout)
  const btnCheckout = document.getElementById('btnCheckout');
  const btnCheckoutIcon = document.getElementById('btnCheckoutIcon');
  const btnCheckoutLabel = document.getElementById('btnCheckoutLabel');
  const posPrintShortcutLabel = document.getElementById('posPrintShortcutLabel');
  if (btnCheckout) {
    if (isPurchase) {
      btnCheckout.classList.add('purchase-mode');
      if (btnCheckoutIcon) btnCheckoutIcon.textContent = '📥';
      if (btnCheckoutLabel) btnCheckoutLabel.textContent = 'حفظ وتوريد للمخزن (F12)';
      if (posPrintShortcutLabel) posPrintShortcutLabel.textContent = 'حفظ وتوريد (F12)';
    } else {
      btnCheckout.classList.remove('purchase-mode');
      if (btnCheckoutIcon) btnCheckoutIcon.textContent = '🖨️';
      if (btnCheckoutLabel) btnCheckoutLabel.textContent = 'دفع وطباعة حرارية (F12)';
      if (posPrintShortcutLabel) posPrintShortcutLabel.textContent = 'دفع وطباعة حرارية';
    }
  }

  // Contact name badge in shortcuts ribbon (#customerNameBadge)
  const contactBadge = document.getElementById('customerNameBadge');
  if (contactBadge) {
    if (isPurchase) {
      contactBadge.textContent = state.supplier ? state.supplier.name : 'مورد عام / نقدي';
    } else {
      contactBadge.textContent = state.customer ? state.customer.name : 'عميل نقدي';
    }
  }
}

function setPriceMode(mode) {
  const normalized = mode === 'wholesale' ? 'wholesale' : 'retail';
  if (state.priceType === normalized) return;
  state.priceType = normalized;
  updatePriceModeUI();
  renderInvoiceMetaHeader();
  if (normalized === 'wholesale') {
    showToast('📦 تم التحويل إلى نظام (جملة) — الأصناف الجديدة ستُضاف بالكرتونة / سعر الجملة.', 'info');
  } else {
    showToast('🛍️ تم التحويل إلى نظام (فرط) — الأصناف الجديدة ستُضاف بالعلبة / الكارت / الشيالة.', 'info');
  }
}

function updatePriceModeUI() {
  const isWholesale = state.priceType === 'wholesale';
  const metaSegWholesale = document.getElementById('metaSegWholesale');
  const metaSegRetail = document.getElementById('metaSegRetail');
  if (metaSegWholesale && metaSegRetail) {
    metaSegWholesale.classList.toggle('active', isWholesale);
    metaSegRetail.classList.toggle('active', !isWholesale);
  }
}

// -------------------------------------------------------------
// Invoice Quick Meta Header (Type, Contact Name, Phone)
// -------------------------------------------------------------
function renderInvoiceMetaHeader() {
  const typeBadge = document.getElementById('invoiceMetaTypeBadge');
  const customerNameEl = document.getElementById('invoiceMetaCustomerName');
  const customerPhoneEl = document.getElementById('invoiceMetaCustomerPhone');
  const contactIcon = document.getElementById('invoiceMetaContactIcon');
  const contactLabel = document.getElementById('invoiceMetaContactLabel');

  const isPurchase = state.invoiceType === 'purchase';

  const metaSegSale = document.getElementById('metaSegSale');
  const metaSegPurchase = document.getElementById('metaSegPurchase');
  if (metaSegSale && metaSegPurchase) {
    metaSegSale.classList.toggle('active', !isPurchase);
    metaSegPurchase.classList.toggle('active', isPurchase);
  }
  updatePriceModeUI();

  if (typeBadge) {
    if (isPurchase) {
      typeBadge.textContent = '🚚 فاتورة شراء';
      typeBadge.className = 'meta-badge-type purchase';
      typeBadge.title = 'نمط فاتورة شراء وتوريد - اضغط للتبديل إلى فاتورة بيع (F2)';
    } else {
      typeBadge.textContent = '🛒 فاتورة بيع';
      typeBadge.className = 'meta-badge-type retail';
      typeBadge.title = 'نمط فاتورة بيع - اضغط للتبديل إلى فاتورة شراء (F2)';
    }
  }

  if (contactIcon) {
    contactIcon.textContent = isPurchase ? '🏢' : '👤';
  }

  if (contactLabel) {
    contactLabel.textContent = isPurchase ? 'المورد:' : 'العميل:';
  }

  if (customerNameEl) {
    if (isPurchase) {
      customerNameEl.textContent = state.supplier ? state.supplier.name : 'مورد عام / نقدي';
    } else {
      customerNameEl.textContent = state.customer ? state.customer.name : 'عميل نقدي';
    }
  }

  if (customerPhoneEl) {
    if (isPurchase) {
      customerPhoneEl.textContent = state.supplier && state.supplier.phone ? state.supplier.phone : '—';
    } else {
      customerPhoneEl.textContent = state.customer && state.customer.phone ? state.customer.phone : '—';
    }
  }

  const ribbonBadge = document.getElementById('customerNameBadge');
  if (ribbonBadge) {
    if (isPurchase) {
      ribbonBadge.textContent = state.supplier ? state.supplier.name : 'مورد عام / نقدي';
    } else {
      ribbonBadge.textContent = state.customer ? state.customer.name : 'عميل نقدي';
    }
  }
}

function resetToCashCustomer() {
  const isPurchase = state.invoiceType === 'purchase';
  if (isPurchase) {
    state.supplier = null;
    showToast('تم تعيين المورد كـ "مورد عام / نقدي"', 'info');
  } else {
    state.customer = null;
    showToast('تم تعيين العميل كـ "عميل نقدي"', 'info');
  }
  const badge = document.getElementById('customerNameBadge');
  if (badge) badge.textContent = isPurchase ? 'مورد عام / نقدي' : 'عميل نقدي';
  const pInput = document.getElementById('customerPhoneInput');
  const nInput = document.getElementById('customerNameInput');
  if (pInput) pInput.value = '';
  if (nInput) nInput.value = '';
  renderInvoiceMetaHeader();
  closeCustomerModal();
}

// Check if product requires serial or can be added directly
function addProductToCartOrPromptSerial(product) {
  if (product.hasSerial) {
    promptSerialGuard(product);
  } else {
    addItemToCart(product);
  }
}

function getMultiUnitLabels(product) {
  const totalPcs = Number(product.cartonTotalPieces || 12);
  const packPcs = Number(product.packPieces || 1);
  const pName = (product.packName || product.unit || 'عبوة').trim() || 'عبوة';
  const packsPerCarton = Math.max(0.01, Number(product.packsPerCarton || (totalPcs / packPcs)) || 1);
  return {
    cartonLabel: `كرتونة (${totalPcs}ق)`,
    packLabel: packPcs > 1 ? `${pName} (${packPcs}ق)` : pName,
    pName,
    totalPcs,
    packPcs,
    packsPerCarton,
  };
}

function getServiceDiscountPerUnit(product) {
  if (!product || !product.isService) return 0;
  const official = Math.max(0, Number(product.sellPriceRetail || 0));
  const val = Math.max(0, Number(product.serviceDiscountValue || 0));
  if (val <= 0 || official <= 0) return 0;
  if (product.serviceDiscountType === 'percent') {
    return Number(Math.min(official, official * (val / 100)).toFixed(2));
  }
  return Number(Math.min(official, val).toFixed(2));
}

function addItemToCart(product, serialNumber = null) {
  const isPur = state.invoiceType === 'purchase';
  const isMu = Boolean(product.enableMultiUnit && !product.isService);
  let unitMode = 'single';
  let unitLabel = null;
  let stockFactor = 1;
  let price = 0;
  const serviceDiscountPerUnit = isPur ? 0 : getServiceDiscountPerUnit(product);

  if (isMu) {
    const mu = getMultiUnitLabels(product);
    // In Purchase mode default to Carton; in Sale mode follow wholesale/retail (default pack)
    unitMode = isPur || state.priceType === 'wholesale' ? 'carton' : 'pack';
    if (unitMode === 'carton') {
      unitLabel = mu.cartonLabel;
      stockFactor = mu.packsPerCarton;
      price = isPur
        ? Number(product.cartonBuyPrice || (product.buyPrice * mu.packsPerCarton) || 0)
        : Number(product.cartonSellPrice || product.sellPriceWholesale || (product.sellPriceRetail * mu.packsPerCarton) || 0);
    } else {
      unitLabel = mu.packLabel;
      stockFactor = 1;
      price = isPur
        ? Number(product.buyPrice || 0)
        : Number(product.sellPriceRetail || 0);
    }
  } else {
    if (isPur) {
      price = (product.buyPrice !== undefined && product.buyPrice !== null) ? Number(product.buyPrice) : 0;
    } else {
      price = state.priceType === 'wholesale' && product.sellPriceWholesale && !product.isService
        ? product.sellPriceWholesale
        : product.sellPriceRetail;
    }
  }

  // If item doesn't have serial, increment qty if same product + same unitMode already in cart
  if (!product.hasSerial) {
    const existing = state.cart.find((i) => i.product.id === product.id && !i.serialNumber && (i.unitMode || 'single') === unitMode);
    if (existing) {
      existing.quantity += 1;
      renderCart();
      return;
    }
  }

  // Serialized items are added individually per serial
  state.cart.push({
    product,
    quantity: 1,
    unitPrice: Number(price.toFixed(2)),
    serialNumber: serialNumber || null,
    unitMode,
    unitLabel,
    stockFactor,
    serviceDiscountPerUnit,
  });

  renderCart();
}

function switchCartItemUnit(index, targetMode) {
  const item = state.cart[index];
  if (!item || !item.product || !item.product.enableMultiUnit) return;
  const isPur = state.invoiceType === 'purchase';
  const mu = getMultiUnitLabels(item.product);
  item.unitMode = targetMode;

  if (targetMode === 'carton') {
    item.unitLabel = mu.cartonLabel;
    item.stockFactor = mu.packsPerCarton;
    item.unitPrice = Number(
      (isPur
        ? (item.product.cartonBuyPrice || item.product.buyPrice * mu.packsPerCarton || 0)
        : (item.product.cartonSellPrice || item.product.sellPriceWholesale || item.product.sellPriceRetail * mu.packsPerCarton || 0)
      ).toFixed(2)
    );
  } else {
    item.unitLabel = mu.packLabel;
    item.stockFactor = 1;
    item.unitPrice = Number(
      (isPur ? (item.product.buyPrice || 0) : (item.product.sellPriceRetail || 0)).toFixed(2)
    );
  }

  renderCart();
}

// -------------------------------------------------------------
// 5. Serial Prompt Guard Modal
// -------------------------------------------------------------
// -------------------------------------------------------------
// 5. Serial Prompt Guard Modal
// -------------------------------------------------------------
async function promptSerialGuard(product) {
  state.pendingSerialProduct = product;
  document.getElementById('modalProductName').textContent = product.name;
  const input = document.getElementById('serialInputField');
  input.value = '';

  const listContainer = document.getElementById('availableSerialsList');

  document.getElementById('serialModal').classList.add('active');
  input.focus();

  if (state.invoiceType === 'purchase') {
    listContainer.innerHTML = '<div style="background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.3); border-radius:8px; padding:10px; color:#fbbf24; font-size:0.85rem; line-height:1.6;">📦 <b>توريد صنف جديد بسيريال:</b><br>امسح باركود السيريال الجديد بمسدس الباركود أو اكتبه يدوياً ثم اضغط <b>Enter</b> لإضافته للمخزن.</div>';
    return;
  }

  listContainer.innerHTML = '<span class="text-dim">جاري جلب السيريالات المتاحة...</span>';

  try {
    const res = await fetch(`/api/products/${product.id}/serials`);
    const data = await res.json();

    if (data.success && data.serials && data.serials.length > 0) {
      listContainer.innerHTML = '';
      data.serials.forEach((s) => {
        const chip = document.createElement('div');
        chip.className = 'serial-chip';
        chip.textContent = s.serialNumber;
        chip.onclick = () => {
          input.value = s.serialNumber;
          document.querySelectorAll('.serial-chip').forEach((c) => c.classList.remove('selected'));
          chip.classList.add('selected');
        };
        listContainer.appendChild(chip);
      });
    } else {
      listContainer.innerHTML = '<span class="text-dim" style="color:var(--accent-red)">⚠️ لا توجد سيريالات متاحة في المخزن حالياً لهذا الصنف!</span>';
    }
  } catch (err) {
    listContainer.innerHTML = '<span class="text-dim">تعذر جلب السيريالات</span>';
  }
}

function confirmSerialSelection() {
  const serial = document.getElementById('serialInputField').value.trim();
  if (!serial) {
    showToast('برجاء مسح أو كتابة رقم السيريال أولاً', 'warning');
    return;
  }

  // Check if already in current cart
  const duplicate = state.cart.find((i) => i.serialNumber === serial);
  if (duplicate) {
    showToast(`السيريال [${serial}] مضاف بالفعل في نفس الفاتورة!`, 'warning');
    return;
  }

  if (state.pendingSerialProduct) {
    addItemToCart(state.pendingSerialProduct, serial);
    playBeep(1600);
    closeSerialModal();
  }
}

function closeSerialModal() {
  document.getElementById('serialModal').classList.remove('active');
  state.pendingSerialProduct = null;
  focusSearch();
}

// -------------------------------------------------------------
// 6. Cart Rendering & Calculations
// -------------------------------------------------------------
function promptChangeItemPrice(index) {
  const item = state.cart[index];
  if (!item) return;
  const isPur = state.invoiceType === 'purchase';
  const currentNet = Math.max(0, Number(item.unitPrice) - Number(item.serviceDiscountPerUnit || 0));
  const promptTitle = isPur
    ? `تعديل سعر تكلفة الشراء والتوريد للصنف:\n${item.product.name}`
    : `تعديل سعر البيع / تطبيق سعر خاص للصنف:\n${item.product.name}`;
  const newPriceStr = prompt(promptTitle, currentNet);
  if (newPriceStr !== null) {
    const val = parseFloat(newPriceStr.trim());
    if (!isNaN(val) && val >= 0) {
      item.unitPrice = Number(val.toFixed(2));
      item.serviceDiscountPerUnit = 0; // Custom price overrides built-in service discount cleanly
      renderCart();
      showToast(
        isPur
          ? `تم تحديث سعر الشراء للصنف إلى: ${val.toFixed(2)} EGP`
          : `تم تحديث سعر البيع للصنف إلى: ${val.toFixed(2)} EGP`,
        'info'
      );
    }
  }
}

function renderCart() {
  const tbody = document.getElementById('cartTableBody');
  tbody.innerHTML = '';
  const isPur = state.invoiceType === 'purchase';

  if (state.cart.length === 0) {
    tbody.innerHTML = `
      <tr id="emptyCartRow">
        <td colspan="7" class="empty-state">
          <div class="empty-box">
            <span class="empty-icon">${isPur ? '🚚' : '🛒'}</span>
            <h3>${isPur ? 'فاتورة شراء / توريد للمخزن فارغة' : 'السلة فارغة حالياً'}</h3>
            <p>${isPur ? 'ابدأ بمسح باركود الأصناف الموردة أو اضغط <b>F1</b> لإضافتها للمخزن وتحديث الأرصدة' : 'ابدأ بمسح باركود المنتج بمسدس الباركود أو اضغط <b>F1</b> للبحث بالاسم والكود'}</p>
          </div>
        </td>
      </tr>`;
    recalculateTotals();
    return;
  }

  state.cart.forEach((item, index) => {
    const tr = document.createElement('tr');
    const total = item.quantity * item.unitPrice;
    const isMu = Boolean(item.product && item.product.enableMultiUnit && !item.product.isService);
    let unitToggleHtml = '';
    if (isMu) {
      const mu = getMultiUnitLabels(item.product);
      const isCarton = item.unitMode === 'carton';
      unitToggleHtml = `
        <div class="cart-unit-switcher">
          <button type="button" class="cart-unit-btn carton ${isCarton ? 'active' : ''}" onclick="switchCartItemUnit(${index}, 'carton')" title="بيع/توريد بالكرتونة المقفولة">📦 ${mu.cartonLabel}</button>
          <button type="button" class="cart-unit-btn pack ${!isCarton ? 'active' : ''}" onclick="switchCartItemUnit(${index}, 'pack')" title="بيع/توريد بالفرط">🛍️ ${mu.packLabel}</button>
        </div>`;
    }

    let svcDiscountBadgeHtml = '';
    if (!isPur && item.serviceDiscountPerUnit > 0) {
      const lineDisc = Number((item.serviceDiscountPerUnit * item.quantity).toFixed(2));
      const netUnit = Number((item.unitPrice - item.serviceDiscountPerUnit).toFixed(2));
      svcDiscountBadgeHtml = `<div style="font-size:0.71rem; color:#34d399; font-weight:700; margin-top:3px;">🏷️ خصم الخدمة: -${lineDisc.toFixed(2).replace(/\.00$/, '')} EGP (الصافي: ${netUnit.toFixed(2).replace(/\.00$/, '')})</div>`;
    }

    tr.innerHTML = `
      <td>${index + 1}</td>
      <td class="item-name-cell">
        <div>${item.product.name}</div>
        ${unitToggleHtml}
        ${svcDiscountBadgeHtml}
      </td>
      <td>${item.serialNumber ? `<span class="serial-badge">S/N: ${item.serialNumber}</span>` : '<span class="text-dim">—</span>'}</td>
      <td>
        <div class="qty-control">
          ${!item.serialNumber ? `<button class="btn-qty" onclick="changeQty(${index}, -1)">-</button>` : ''}
          <span class="qty-number">${item.quantity}</span>
          ${!item.serialNumber ? `<button class="btn-qty" onclick="changeQty(${index}, 1)">+</button>` : ''}
        </div>
      </td>
      <td class="price-text" style="cursor:pointer; ${isPur ? 'color:#fbbf24; text-decoration: underline dotted #fbbf24;' : 'text-decoration: underline dotted rgba(56,189,248,0.6);'}" title="${isPur ? 'اضغط لتعديل سعر تكلفة الشراء' : 'اضغط لتعديل سعر البيع أو عمل سعر خاص'}" onclick="promptChangeItemPrice(${index})">
        ${Number(item.unitPrice).toFixed(2).replace(/\.00$/, '')} <span style="font-size:10px; opacity:0.75;">✏️</span>
      </td>
      <td class="total-text">${total.toFixed(2).replace(/\.00$/, '')}</td>
      <td>
        <button class="btn-delete" onclick="removeItem(${index})">✕</button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  recalculateTotals();

  if (state.cart.length === 0 && typeof checkPendingAutoUpdateRestart === 'function') {
    checkPendingAutoUpdateRestart();
  }
}

function changeQty(index, delta) {
  if (state.cart[index]) {
    state.cart[index].quantity += delta;
    if (state.cart[index].quantity <= 0) {
      state.cart.splice(index, 1);
    }
    renderCart();
  }
}

function removeItem(index) {
  state.cart.splice(index, 1);
  renderCart();
}

function clearCart() {
  if (state.cart.length === 0) return;
  if (confirm('هل أنت متأكد من تفريغ وإلغاء السلة الحالية؟')) {
    state.cart = [];
    state.discountAmount = 0;
    renderCart();
    focusSearch();
  }
}

function getTotalCartDiscount() {
  const isPur = state.invoiceType === 'purchase';
  const autoServiceDisc = isPur
    ? 0
    : state.cart.reduce((sum, item) => sum + Number(item.serviceDiscountPerUnit || 0) * item.quantity, 0);
  return Number(((state.discountAmount || 0) + autoServiceDisc).toFixed(2));
}

function recalculateTotals() {
  const subtotal = state.cart.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  document.getElementById('subtotalVal').textContent = `${subtotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EGP`;

  const discount = Math.min(subtotal, getTotalCartDiscount());
  const discountRow = document.querySelector('.summary-row.discount');
  const discountEl = document.getElementById('discountVal');
  if (discount > 0) {
    discountEl.textContent = `-${discount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EGP`;
    if (discountRow) discountRow.classList.add('has-discount');
  } else {
    discountEl.textContent = `0.00 EGP`;
    if (discountRow) discountRow.classList.remove('has-discount');
  }

  const taxable = Math.max(0, subtotal - discount);
  const vatCheckbox = document.getElementById('vat14Checkbox');
  const vat14 = vatCheckbox && vatCheckbox.checked ? Number((taxable * 0.14).toFixed(2)) : 0;
  document.getElementById('vat14Val').textContent = `${vat14 > 0 ? '+' : ''}${vat14.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EGP`;

  const finalAmount = Number((taxable + vat14).toFixed(2));
  document.getElementById('finalAmountVal').innerHTML = `${finalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span class="currency">EGP</span>`;

  // Paid & Change
  const paidInput = document.getElementById('paidAmountInput');
  const paid = parseFloat(paidInput.value) || 0;
  const change = paid - finalAmount;

  const changeLabel = document.getElementById('changeLabel');
  const changeVal = document.getElementById('changeVal');

  const isPur = state.invoiceType === 'purchase';
  if (change >= 0) {
    changeLabel.textContent = isPur ? 'المدفوع بالكامل للمورد:' : 'الباقي للزبون:';
    changeVal.textContent = `${change.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EGP`;
    changeVal.style.color = '';
    changeVal.classList.remove('debt');
    changeVal.classList.add('positive');
  } else {
    changeLabel.textContent = isPur ? 'المتبقي للمورد (آجل/دين):' : 'المتبقي (آجل/دين):';
    changeVal.textContent = `${Math.abs(change).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EGP`;
    changeVal.style.color = '';
    changeVal.classList.remove('positive');
    changeVal.classList.add('debt');
  }
}

// Tender Quick Buttons
function addCash(amount) {
  const paidInput = document.getElementById('paidAmountInput');
  const current = parseFloat(paidInput.value) || 0;
  paidInput.value = (current + amount).toFixed(0);
  recalculateTotals();
}

function setExactCash() {
  const subtotal = state.cart.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const discount = Math.min(subtotal, getTotalCartDiscount());
  const taxable = Math.max(0, subtotal - discount);
  const vatCheckbox = document.getElementById('vat14Checkbox');
  const vat14 = vatCheckbox.checked ? Number((taxable * 0.14).toFixed(2)) : 0;
  const finalAmount = Number((taxable + vat14).toFixed(2));

  document.getElementById('paidAmountInput').value = finalAmount.toFixed(0);
  recalculateTotals();
}

function setPaymentMethod(method) {
  state.paymentMethod = method;
  document.querySelectorAll('.pay-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.method === method);
  });
}

function togglePriceType() {
  // Directly toggle POS invoice mode (Sale <-> Purchase)
  toggleInvoiceType();
}

// -------------------------------------------------------------
// 7. Checkout & Print Trigger (Sale & Purchase Invoices)
// -------------------------------------------------------------
async function handleCheckout(printThermal = true) {
  if (state.cart.length === 0) {
    showToast('السلة فارغة! برجاء مسح صنف واحد على الأقل قبل المتابعة.', 'warning');
    focusSearch();
    return;
  }

  const subtotal = state.cart.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const discount = Math.min(subtotal, getTotalCartDiscount());
  const taxable = Math.max(0, subtotal - discount);
  const vatCheckbox = document.getElementById('vat14Checkbox');
  const vat14 = vatCheckbox && vatCheckbox.checked ? Number((taxable * 0.14).toFixed(2)) : 0;
  const finalAmount = Number((taxable + vat14).toFixed(2));

  const paidInput = document.getElementById('paidAmountInput');
  const paid = parseFloat(paidInput.value) || finalAmount;

  // BRANCH 1: Purchase / Receiving Invoice (فاتورة شراء وتوريد للمخزن)
  if (state.invoiceType === 'purchase') {
    const payload = {
      supplierId: state.supplier ? state.supplier.id : undefined,
      paymentMethod: state.paymentMethod,
      paidAmount: paid,
      notes: 'توريد سريع من كاشير POS',
      items: state.cart.map((i) => ({
        productId: i.product.id,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        serialNumbers: i.serialNumber ? [i.serialNumber] : undefined,
        unitLabel: i.unitLabel || undefined,
        stockFactor: i.stockFactor || 1,
      })),
    };

    try {
      const res = await fetch('/api/purchases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!data.success) {
        showToast(`خطأ أثناء حفظ فاتورة التوريد والشراء: ${data.error}`, 'error');
        return;
      }

      playBeep(2000, 0.15); // Success high pitch chime
      showToast(`✅ تم حفظ فاتورة التوريد #${data.purchase.invoiceNumber} وتحديث أرصدة المخزن بنجاح!`, 'success');

      if (printThermal) {
        displayReceiptPreview(data.purchase, state.cart, paid, finalAmount, true);
      }

      // Reset Cart & Supplier
      state.cart = [];
      state.discountAmount = 0;
      state.supplier = null;
      if (paidInput) paidInput.value = '';
      renderInvoiceMetaHeader();
      renderCart();

      // Refresh product caches so increased stock is instantly available
      loadPosProductsCache();
      refreshLowStockCount();
    } catch (err) {
      console.error('Purchase checkout error:', err);
      showToast('تعذر الاتصال بسيرفر الكاشير لحفظ التوريد.', 'error');
    }
    return;
  }

  // BRANCH 2: Sale Invoice (فاتورة بيع)
  const payload = {
    contactId: state.customer ? state.customer.id : null,
    paymentMethod: state.paymentMethod,
    discountAmount: discount,
    paidAmount: paid,
    applyVat14: vatCheckbox && vatCheckbox.checked,
    printReceipt: printThermal,
    items: state.cart.map((i) => ({
      productId: i.product.id,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      serialNumber: i.serialNumber || undefined,
      unitLabel: i.unitLabel || undefined,
      stockFactor: i.stockFactor || 1,
    })),
  };

  try {
    const res = await fetch('/api/invoices/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!data.success) {
      if (data.isPaywallLocked) {
        showPaywallModal(data.error);
        return;
      }
      showToast(`خطأ أثناء إتمام الفاتورة: ${data.error}`, 'error');
      return;
    }

    playBeep(2000, 0.15); // Success high pitch chime

    lastCompletedInvoiceId = data.invoice.id;
    lastCustomerPhone = state.customer ? state.customer.phone : '';

    // Print / Preview based on default format
    const activeFormat = appSettingsCache.default_print_format || 'thermal';
    if (printThermal) {
      if (activeFormat === 'a4' || activeFormat === 'a5') {
        openInvoicePreviewModal(data.invoice.id, activeFormat);
        printInvoiceDocument(data.invoice.id, activeFormat);
      } else {
        displayReceiptPreview(data.invoice, state.cart, paid, finalAmount, false);
        printInvoiceDocument(data.invoice.id, 'thermal');
      }
    } else {
      showToast(`تم إتمام الفاتورة #${data.invoice.invoiceNumber} بنجاح بدون طباعة!`, 'success');
    }

    // Reset Cart & Customer
    state.cart = [];
    state.discountAmount = 0;
    state.customer = null;
    const custBadge = document.getElementById('customerNameBadge');
    if (custBadge) custBadge.textContent = 'عميل نقدي';
    renderInvoiceMetaHeader();
    paidInput.value = '';
    renderCart();
  } catch (err) {
    console.error('Checkout error:', err);
    showToast('تعذر الاتصال بسيرفر الكاشير المحلي.', 'error');
  }
}

function displayReceiptPreview(invoice, items, paid, finalAmount, isPurchase = false) {
  const paper = document.getElementById('receiptPaper');
  const storeName = appSettingsCache.store_name || 'AL-ASHOR COMPUTER & ELECTRONICS';
  const storePhone = appSettingsCache.store_phone || '01009876543';
  const receiptFooter = isPurchase ? 'إيصال استلام وتوريد بضاعة للمخزن' : (appSettingsCache.receipt_footer || 'البضاعة المباعة ترد وتستبدل خلال 14 يوماً');

  let itemsTxt = '';
  items.forEach((item) => {
    const baseName = item.product?.name || item.productName || 'صنف';
    const pName = item.unitLabel ? `${baseName} [${item.unitLabel}]` : baseName;
    itemsTxt += `${pName.padEnd(20)} x${item.quantity}   ${(item.quantity * item.unitPrice).toFixed(2).replace(/\.00$/, '')} EGP\n`;
    if (item.serialNumber) {
      itemsTxt += `  [S/N: ${item.serialNumber}]\n`;
    }
  });

  paper.textContent = `
========================================
    ${storeName.toUpperCase()}
          Tel: ${storePhone}
========================================
${isPurchase ? 'PURCHASE / SUPPLY INVOICE' : 'SALE INVOICE'}
Invoice: ${invoice.invoiceNumber}
Date:    ${new Date(invoice.createdAt || Date.now()).toLocaleString('ar-EG')}
Cashier: POS01
${isPurchase ? `Supplier: ${invoice.supplierName || (state.supplier ? state.supplier.name : 'مورد عام / نقدي')}` : `Customer: ${state.customer ? state.customer.name : 'عميل نقدي'}`}
----------------------------------------
Item                     Qty     Total
----------------------------------------
${itemsTxt}----------------------------------------
Subtotal:                ${Number(invoice.subtotal || invoice.totalAmount || 0).toFixed(2)} EGP
Discount:               -${Number(invoice.discountAmount || 0).toFixed(2)} EGP
VAT (14%):              +${Number(invoice.taxVat14 || 0).toFixed(2)} EGP
========================================
NET TOTAL:               ${Number(invoice.finalAmount || invoice.totalAmount || finalAmount || 0).toFixed(2)} EGP
========================================
Paid:                    ${paid.toFixed(2)} EGP
${isPurchase ? 'Remaining:' : 'Change:'}                  ${Math.abs(paid - Number(invoice.finalAmount || invoice.totalAmount || finalAmount || 0)).toFixed(2)} EGP
----------------------------------------
${receiptFooter}
Powered by QuazLink Retail OS
========================================
`;

  const titleEl = document.getElementById('receiptModalTitle');
  if (titleEl) {
    titleEl.textContent = isPurchase ? '✅ تم حفظ وتوريد بضاعة المخزن بنجاح' : '✅ تمت عملية البيع بنجاح';
  }

  const phoneInput = document.getElementById('receiptPhoneInput');
  if (phoneInput) {
    phoneInput.value = isPurchase ? (state.supplier?.phone || '') : (lastCustomerPhone || '');
  }

  applyPrintFormatVisibility();
  document.getElementById('receiptModal').classList.add('active');
}

function closeReceiptModal() {
  document.getElementById('receiptModal').classList.remove('active');
  focusSearch();
}

async function sendReceiptWhatsapp() {
  if (!lastCompletedInvoiceId) {
    showToast('لا توجد فاتورة مكتملة للإرسال', 'warning');
    return;
  }

  const phoneInput = document.getElementById('receiptPhoneInput');
  let phone = (phoneInput ? phoneInput.value.trim() : '') || lastCustomerPhone;

  if (!phone) {
    showToast('برجاء كتابة رقم هاتف العميل (واتساب)', 'warning');
    if (phoneInput) phoneInput.focus();
    return;
  }

  try {
    const res = await fetch(`/api/invoices/${lastCompletedInvoiceId}/whatsapp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
    });
    const data = await res.json();
    if (data.success && data.whatsappUrl) {
      window.open(data.whatsappUrl, '_blank');
      showToast('تم فتح محادثة الواتساب بنجاح', 'success');
    } else {
      showToast('خطأ أثناء تجهيز رسالة الواتساب: ' + (data.error || ''), 'error');
    }
  } catch (err) {
    showToast('فشل الاتصال بالسيرفر', 'error');
  }
}

// -------------------------------------------------------------
// 8. Customer & Supplier Contact Modals (F3 in POS)
// -------------------------------------------------------------
async function openCustomerModal() {
  const isPurchase = state.invoiceType === 'purchase';
  const modal = document.getElementById('customerModal');
  const title = document.getElementById('contactModalTitle');
  const selectLabel = document.getElementById('contactSelectLabel');
  const phoneLabel = document.getElementById('contactPhoneLabel');
  const nameLabel = document.getElementById('contactNameLabel');
  const resetBtn = document.getElementById('btnResetContact');
  const select = document.getElementById('contactExistingSelect');
  const phoneInput = document.getElementById('customerPhoneInput');
  const nameInput = document.getElementById('customerNameInput');

  if (title) title.textContent = isPurchase ? '🏢 تحديد المورد (F3)' : '👤 تحديد العميل (F3)';
  if (selectLabel) selectLabel.textContent = isPurchase ? 'اختر المورد من المسجلين مسبقاً:' : 'اختر العميل من المسجلين مسبقاً:';
  if (phoneLabel) phoneLabel.textContent = isPurchase ? 'رقم هاتف المورد:' : 'رقم هاتف العميل:';
  if (nameLabel) nameLabel.textContent = isPurchase ? 'اسم المورد / الشركة:' : 'اسم العميل / الشركة:';
  if (resetBtn) resetBtn.textContent = isPurchase ? 'إلغاء (مورد عام / نقدي)' : 'إلغاء (عميل نقدي)';

  const currentContact = isPurchase ? state.supplier : state.customer;
  if (phoneInput) phoneInput.value = currentContact ? (currentContact.phone || '') : '';
  if (nameInput) nameInput.value = currentContact ? (currentContact.name || '') : '';

  if (select) {
    select.innerHTML = `<option value="">-- أو اختر ${isPurchase ? 'مورداً مسجلاً' : 'عميلاً مسجلاً'} مسبقاً --</option>`;
    try {
      const type = isPurchase ? 'supplier' : 'customer';
      const res = await fetch(`/api/contacts?type=${type}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.contacts)) {
        data.contacts.forEach((c) => {
          const opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = `${c.name} (${c.phone || 'بدون هاتف'})${c.balance ? ` - رصيد: ${c.balance}` : ''}`;
          if (currentContact && currentContact.id === c.id) opt.selected = true;
          select.appendChild(opt);
        });
      }
    } catch (err) {
      console.warn('Failed to load contacts for modal:', err);
    }
  }

  modal.classList.add('active');
  if (phoneInput) phoneInput.focus();
}

function closeCustomerModal() {
  document.getElementById('customerModal').classList.remove('active');
  focusSearch();
}

function onExistingContactPicked(contactId) {
  if (!contactId) return;
  const isPurchase = state.invoiceType === 'purchase';
  fetch(`/api/contacts`)
    .then((r) => r.json())
    .then((data) => {
      if (data.success && Array.isArray(data.contacts)) {
        const found = data.contacts.find((c) => c.id === contactId);
        if (found) {
          if (isPurchase) {
            state.supplier = found;
          } else {
            state.customer = found;
          }
          const pInput = document.getElementById('customerPhoneInput');
          const nInput = document.getElementById('customerNameInput');
          if (pInput) pInput.value = found.phone || '';
          if (nInput) nInput.value = found.name || '';
          renderInvoiceMetaHeader();
          closeCustomerModal();
          showToast(`تم تحديد ${isPurchase ? 'المورد' : 'العميل'}: ${found.name}`, 'success');
        }
      }
    })
    .catch((e) => console.error(e));
}

async function searchCustomer() {
  const phone = document.getElementById('customerPhoneInput').value.trim();
  if (!phone) return;

  try {
    const res = await fetch(`/api/contacts?phone=${encodeURIComponent(phone)}`);
    const data = await res.json();
    if (data.success && data.contact) {
      document.getElementById('customerNameInput').value = data.contact.name;
    }
  } catch (err) {}
}

async function saveCustomer() {
  const phone = document.getElementById('customerPhoneInput').value.trim();
  const name = document.getElementById('customerNameInput').value.trim();
  const isPurchase = state.invoiceType === 'purchase';

  if (!phone || !name) {
    showToast('برجاء إدخال الاسم ورقم الهاتف', 'warning');
    return;
  }

  try {
    const res = await fetch('/api/contacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: isPurchase ? 'supplier' : 'customer', name, phone }),
    });
    const data = await res.json();
    if (data.success) {
      if (isPurchase) {
        state.supplier = data.contact;
      } else {
        state.customer = data.contact;
      }
      renderInvoiceMetaHeader();
      closeCustomerModal();
      showToast(`تم حفظ وتحديد ${isPurchase ? 'المورد' : 'العميل'}: ${name}`, 'success');
    }
  } catch (err) {
    showToast('تعذر حفظ بيانات جهة الاتصال', 'error');
  }
}

// -------------------------------------------------------------
// Quick Discount & Quantity Modals (No native browser prompts)
// -------------------------------------------------------------
let discountMode = 'amount'; // 'amount' | 'percent'
let pendingQuantityItem = null;

function calculateCartSubtotal() {
  return state.cart.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
}

function openDiscountModal() {
  const subtotal = calculateCartSubtotal();
  if (subtotal === 0 && state.cart.length === 0) {
    showToast('السلة فارغة حالياً! أضف أصنافاً أولاً لتطبيق الخصم.', 'warning');
    return;
  }

  const modal = document.getElementById('discountModal');
  const input = document.getElementById('discountValueInput');
  const preview = document.getElementById('discountSubtotalPreview');

  if (preview) preview.textContent = `${subtotal.toFixed(2)} EGP`;
  discountMode = 'amount';
  updateDiscountModeUI();

  if (input) {
    input.value = state.discountAmount > 0 ? state.discountAmount : '';
  }
  previewDiscountCalculation();
  modal.classList.add('active');
  setTimeout(() => {
    if (input) {
      input.focus();
      input.select();
    }
  }, 60);
}

function closeDiscountModal() {
  const modal = document.getElementById('discountModal');
  if (modal) modal.classList.remove('active');
  focusSearch();
}

function setDiscountMode(mode) {
  discountMode = mode;
  updateDiscountModeUI();
  previewDiscountCalculation();
  const input = document.getElementById('discountValueInput');
  if (input) input.focus();
}

function updateDiscountModeUI() {
  const btnAmount = document.getElementById('btnDiscountModeAmount');
  const btnPercent = document.getElementById('btnDiscountModePercent');
  const label = document.getElementById('discountInputLabel');
  const unitBadge = document.getElementById('discountUnitBadge');

  if (btnAmount) btnAmount.classList.toggle('active', discountMode === 'amount');
  if (btnPercent) btnPercent.classList.toggle('active', discountMode === 'percent');

  if (discountMode === 'amount') {
    if (label) label.textContent = 'أدخل قيمة الخصم بالجنيه:';
    if (unitBadge) unitBadge.textContent = 'EGP';
  } else {
    if (label) label.textContent = 'أدخل نسبة الخصم المئوية (%):';
    if (unitBadge) unitBadge.textContent = '%';
  }
}

function setQuickDiscount(val, mode) {
  setDiscountMode(mode);
  const input = document.getElementById('discountValueInput');
  if (input) input.value = val;
  previewDiscountCalculation();
}

function previewDiscountCalculation() {
  const subtotal = calculateCartSubtotal();
  const input = document.getElementById('discountValueInput');
  const rawVal = parseFloat(input ? input.value : 0) || 0;

  let calculatedDiscount = 0;
  if (discountMode === 'amount') {
    calculatedDiscount = Math.min(subtotal, Math.max(0, rawVal));
  } else {
    const percent = Math.min(100, Math.max(0, rawVal));
    calculatedDiscount = (subtotal * percent) / 100;
  }

  const netAfterDiscount = Math.max(0, subtotal - calculatedDiscount);

  const calcEl = document.getElementById('discountCalculatedVal');
  const netEl = document.getElementById('discountNetPreviewVal');
  if (calcEl) calcEl.textContent = `${calculatedDiscount.toFixed(2)} EGP`;
  if (netEl) netEl.textContent = `${netAfterDiscount.toFixed(2)} EGP`;
}

function applyDiscountConfirm() {
  const subtotal = calculateCartSubtotal();
  const input = document.getElementById('discountValueInput');
  const rawVal = parseFloat(input ? input.value : 0) || 0;

  let calculatedDiscount = 0;
  if (discountMode === 'amount') {
    calculatedDiscount = Math.min(subtotal, Math.max(0, rawVal));
  } else {
    const percent = Math.min(100, Math.max(0, rawVal));
    calculatedDiscount = (subtotal * percent) / 100;
  }

  state.discountAmount = Math.round(calculatedDiscount * 100) / 100;
  renderCart();
  closeDiscountModal();
  if (state.discountAmount > 0) {
    showToast(`تم تطبيق خصم بقيمة ${state.discountAmount.toFixed(2)} EGP بنجاح`, 'success');
  } else {
    showToast('تم إلغاء الخصم من الفاتورة', 'info');
  }
}

function handleDiscountInputKeydown(e) {
  if (e.key === 'Enter') {
    e.preventDefault();
    applyDiscountConfirm();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    closeDiscountModal();
  }
}

// Quantity Modal Logic
function editLastItemQuantity() {
  if (state.cart.length === 0) {
    showToast('السلة فارغة حالياً!', 'warning');
    return;
  }
  const lastIndex = state.cart.length - 1;
  const item = state.cart[lastIndex];
  if (item.serialNumber) {
    showToast('الأجهزة ذات السيريال تباع كقطعة واحدة لكل سيريال.', 'warning');
    return;
  }
  openQuantityModal(item);
}

function openQuantityModal(item) {
  pendingQuantityItem = item;
  const modal = document.getElementById('quantityModal');
  const title = document.getElementById('quantityModalTitle');
  const desc = document.getElementById('quantityModalDesc');
  const input = document.getElementById('quantityModalInput');

  if (title) title.textContent = `تعديل كمية: ${item.product.name}`;
  if (desc) desc.textContent = `الكمية الحالية: ${item.quantity} (السعر للقطعة: ${item.unitPrice} EGP)`;
  if (input) input.value = item.quantity;

  modal.classList.add('active');
  setTimeout(() => {
    if (input) {
      input.focus();
      input.select();
    }
  }, 60);
}

function closeQuantityModal() {
  const modal = document.getElementById('quantityModal');
  if (modal) modal.classList.remove('active');
  pendingQuantityItem = null;
  focusSearch();
}

function confirmQuantityModal() {
  if (!pendingQuantityItem) return;
  const input = document.getElementById('quantityModalInput');
  const val = parseInt(input ? input.value : 0, 10);
  if (isNaN(val) || val <= 0) {
    showToast('برجاء إدخال كمية صحيحة أكبر من صفر', 'warning');
    return;
  }
  pendingQuantityItem.quantity = val;
  renderCart();
  closeQuantityModal();
  showToast(`تم تعديل الكمية إلى ${val}`, 'success');
}

function handleQuantityInputKeydown(e) {
  if (e.key === 'Enter') {
    e.preventDefault();
    confirmQuantityModal();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    closeQuantityModal();
  }
}

function closeAllModals() {
  document.querySelectorAll('.pos-modal-backdrop').forEach((m) => m.classList.remove('active'));
  focusSearch();
}

function focusSearch() {
  const el = document.getElementById('barcodeInput');
  if (el) el.focus();
}

function clearSearch() {
  const el = document.getElementById('barcodeInput');
  if (el) {
    el.value = '';
    closeSearchSuggestions();
    el.focus();
  }
}

// -------------------------------------------------------------
// 9. Quick Products Loader
// -------------------------------------------------------------
async function loadQuickProducts() {
  try {
    const res = await fetch('/api/products');
    const data = await res.json();
    if (data.success && data.products) {
      const container = document.getElementById('quickChipsContainer');
      container.innerHTML = '';
      data.products.slice(0, 8).forEach((p) => {
        const chip = document.createElement('div');
        chip.className = p.isService ? 'product-chip service-chip' : 'product-chip';
        chip.textContent = p.isService
          ? `🛠️ ${p.name} (${p.sellPriceRetail}ج)`
          : `${p.name} (${p.sellPriceRetail}ج)`;
        chip.onclick = () => addProductToCartOrPromptSerial(p);
        container.appendChild(chip);
      });
    }
  } catch (err) {}
}

// =============================================================
// PHASE 3: View Switcher, Inventory Hub, Purchases & CRM/Ledger
// =============================================================

let currentView = 'posView';
let currentCrmTab = 'customer';

function switchView(viewId) {
  currentView = viewId;

  // Update nav tabs
  document.querySelectorAll('.nav-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.view === viewId);
  });

  // Update views
  document.querySelectorAll('.app-view').forEach((view) => {
    view.classList.toggle('active', view.id === viewId);
  });

  // Toggle shortcuts bar
  const shortcutsBar = document.getElementById('posShortcutsBar');
  if (shortcutsBar) {
    shortcutsBar.style.display = viewId === 'posView' ? 'flex' : 'none';
  }

  // Load view data
  if (viewId === 'posView') {
    loadQuickProducts();
    focusSearch();
  } else if (viewId === 'salesInvoicesView') {
    loadSalesInvoices();
  } else if (viewId === 'inventoryView') {
    loadInventory();
  } else if (viewId === 'purchasesView') {
    loadPurchases();
  } else if (viewId === 'crmView') {
    switchCrmTab(currentCrmTab);
  } else if (viewId === 'lowStockView') {
    loadLowStock();
  } else if (viewId === 'treasuryView') {
    loadTreasury();
  } else if (viewId === 'settingsView') {
    loadSettingsAndLicense();
  }

  refreshLowStockCount();

}

async function refreshLowStockCount() {
  try {
    const res = await fetch('/api/inventory/low-stock');
    const data = await res.json();
    if (data.success && data.lowStock) {
      const badge = document.getElementById('lowStockCountBadge');
      if (badge) {
        const cnt = Number(data.lowStock.length || 0);
        badge.textContent = String(cnt);
        badge.style.display = cnt > 0 ? 'inline-flex' : 'none';
      }
    }
  } catch (e) {}
}

// -------------------------------------------------------------
// Inventory & Products Hub
// -------------------------------------------------------------
async function loadInventory() {
  try {
    const res = await fetch('/api/products');
    const data = await res.json();
    if (data.success) {
      cachedProducts = data.products || [];
      renderInventoryTable(cachedProducts);
    }
  } catch (err) {
    console.error('Error loading inventory:', err);
  }
}

function formatMultiUnitStockDisplay(p) {
  if (!p.enableMultiUnit) return String(p.stockQuantity);
  const ppc = Math.max(0.01, Number(p.packsPerCarton || 1));
  const pName = p.packName || p.unit || 'عبوة';
  const qty = Number(p.stockQuantity || 0);
  if (qty <= 0) return `0 ${pName}`;
  const cartons = Math.floor(qty / ppc);
  const rem = Number((qty - cartons * ppc).toFixed(2));
  if (cartons > 0 && rem > 0) {
    return `${cartons} كرتونة + ${rem} ${pName}`;
  }
  if (cartons > 0) {
    return `${cartons} كرتونة (${qty} ${pName})`;
  }
  return `${qty} ${pName}`;
}

function renderInventoryTable(products) {
  const tbody = document.getElementById('inventoryTableBody');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (products.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:30px; color:var(--text-dim)">لا توجد أصناف في المخزن حالياً</td></tr>';
    return;
  }

  products.forEach((p) => {
    const isSvc = Boolean(p.isService);
    const isMu = Boolean(p.enableMultiUnit && !isSvc);
    const stockClass = isSvc ? 'service' : (p.stockQuantity <= 0 ? 'zero' : (p.stockQuantity <= p.minStockAlert ? 'low' : 'ok'));
    const stockDisplay = isSvc ? '∞ خدمة' : formatMultiUnitStockDisplay(p);
    const minAlertDisplay = isSvc ? '—' : p.minStockAlert;
    const typeDisplay = isSvc
      ? '<span class="service-type-badge">🛠️ خدمة / رقمي</span>'
      : isMu
        ? `<span class="multi-unit-inv-badge">📦 جملة + فرط (${p.packsPerCarton} ${p.packName || 'عبوة'}/ك)</span>`
        : p.hasSerial
          ? '<span class="serial-badge">سيريال / IMEI</span>'
          : '<span style="color:var(--text-dim)">منتج عادي</span>';
    const svcDisc = isSvc ? getServiceDiscountPerUnit(p) : 0;
    const svcNet = isSvc ? Number((p.sellPriceRetail - svcDisc).toFixed(2)) : p.sellPriceRetail;
    const wholesaleVal = isMu ? (p.cartonSellPrice || p.sellPriceWholesale || p.sellPriceRetail) : (p.sellPriceWholesale || p.sellPriceRetail);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><code>${p.barcode || p.sku}</code></td>
      <td class="item-name-cell">${p.name}</td>
      <td class="price-text">${p.buyPrice.toFixed(2)} EGP${isMu ? `<div style="font-size:0.7rem; color:var(--text-dim);">كرتونة: ${Number(p.cartonBuyPrice || 0).toFixed(2)}</div>` : ''}</td>
      <td class="price-text" style="color:var(--accent-cyan)">${p.sellPriceRetail.toFixed(2)} EGP${isMu ? `<div style="font-size:0.7rem; color:#6ee7b7;">${p.packName || 'عبوة'} (${p.packPieces || 1}ق)</div>` : (isSvc && svcDisc > 0 ? `<div style="font-size:0.7rem; color:#34d399;">بعد الخصم: ${svcNet.toFixed(2)} (-${svcDisc.toFixed(0)})</div>` : '')}</td>
      <td class="price-text" style="color:var(--accent-indigo)">${isSvc ? (svcDisc > 0 ? `<span style="color:#34d399; font-weight:700;">خصم ${p.serviceDiscountType === 'percent' ? p.serviceDiscountValue + '%' : svcDisc.toFixed(0) + ' ج.م'}</span>` : '<span style="color:var(--text-dim);">—</span>') : `${Number(wholesaleVal).toFixed(2)} EGP${isMu ? `<div style="font-size:0.7rem; color:#a5b4fc;">كرتونة (${p.cartonTotalPieces || 12}ق)</div>` : ''}`}</td>
      <td><span class="badge-stock ${stockClass}">${stockDisplay}</span></td>
      <td><span style="color:var(--text-dim)">${minAlertDisplay}</span></td>
      <td>${typeDisplay}</td>
      <td>
        <div class="table-actions-group">
          <button class="btn-action btn-action-blue" onclick="openEditProductModal('${p.id}')">✏️ تعديل</button>
          ${!isSvc ? `<button class="btn-action btn-action-cyan" onclick="openMovementsModal('${p.id}', '${escapeQuotes(p.name)}')">📜 الحركة</button>` : ''}
          ${appSettingsCache.enable_ai_ad === 'true' ? `<button class="btn-action btn-action-amber" onclick="openAiAdModal('${p.id}', '${escapeQuotes(p.name)}')">✨ إعلان AI</button>` : ''}
          ${!isSvc && p.hasSerial ? `<button class="btn-action btn-action-emerald" onclick="openBulkSerialModal('${p.id}', '${escapeQuotes(p.name)}')">+ سيريالات</button>` : ''}
          <button class="btn-action btn-action-red" onclick="promptDeleteProduct('${p.id}', '${escapeQuotes(p.name)}', '${escapeQuotes(p.barcode || p.sku || '')}')" title="حذف الصنف">🗑️ حذف</button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function filterInventoryTable() {
  const q = (document.getElementById('invSearchInput')?.value || '').toLowerCase().trim();
  if (!q) {
    renderInventoryTable(cachedProducts);
    return;
  }
  const filtered = cachedProducts.filter((p) =>
    p.name.toLowerCase().includes(q) ||
    (p.barcode && p.barcode.toLowerCase().includes(q)) ||
    (p.sku && p.sku.toLowerCase().includes(q))
  );
  renderInventoryTable(filtered);
}

// -------------------------------------------------------------
// Multi-Unit Wholesale (Carton) + Retail (Pack) Calculator Engine
// -------------------------------------------------------------
const muManualEditFlags = { np: false, ep: false };

function computeMultiUnitMetrics(prefix) {
  const count = Math.max(0.01, parseFloat(document.getElementById(`${prefix}CartonCount`)?.value) || 1);
  const mode = document.getElementById(`${prefix}CartonMode`)?.value === 'piece' ? 'piece' : 'dozen';
  const cartonTotalPieces = Number((mode === 'dozen' ? count * 12 : count).toFixed(2));
  const cartonBuy = Math.max(0, parseFloat(document.getElementById(`${prefix}CartonBuy`)?.value) || 0);
  const cartonSell = Math.max(0, parseFloat(document.getElementById(`${prefix}CartonSell`)?.value) || 0);
  const packName = (document.getElementById(`${prefix}PackName`)?.value || '').trim() || 'عبوة';
  const packPieces = Math.max(0.01, parseFloat(document.getElementById(`${prefix}PackPieces`)?.value) || 1);
  const packsPerCarton = Number((cartonTotalPieces / packPieces).toFixed(4));
  const markupPct = Math.max(0, parseFloat(document.getElementById(`${prefix}MarkupPct`)?.value) || 0);

  const suggestedPackBuy = packsPerCarton > 0 ? Number((cartonBuy / packsPerCarton).toFixed(2)) : 0;
  const packFromWholesale = packsPerCarton > 0 ? Number((cartonSell / packsPerCarton).toFixed(2)) : 0;
  // Suggest retail price = (+markupPct%) over wholesale-per-pack if cartonSell > 0, else over suggestedPackBuy
  const baseForRetail = packFromWholesale > 0 ? packFromWholesale : suggestedPackBuy;
  const suggestedPackSell = Number((baseForRetail * (1 + markupPct / 100)).toFixed(2));

  return {
    count,
    mode,
    cartonTotalPieces,
    cartonBuy,
    cartonSell,
    packName,
    packPieces,
    packsPerCarton,
    markupPct,
    suggestedPackBuy,
    packFromWholesale,
    suggestedPackSell,
  };
}

function recalcServicePricing(prefix) {
  const price = Math.max(0, parseFloat(document.getElementById(`${prefix}SvcPrice`)?.value) || 0);
  const discVal = Math.max(0, parseFloat(document.getElementById(`${prefix}SvcDiscVal`)?.value) || 0);
  const discType = document.getElementById(`${prefix}SvcDiscType`)?.value === 'percent' ? 'percent' : 'amount';
  const cost = Math.max(0, parseFloat(document.getElementById(`${prefix}SvcCost`)?.value) || 0);

  const discAmount = discType === 'percent'
    ? Number(Math.min(price, price * (discVal / 100)).toFixed(2))
    : Number(Math.min(price, discVal).toFixed(2));
  const netPrice = Number(Math.max(0, price - discAmount).toFixed(2));
  const pctDisplay = price > 0 && discAmount > 0 ? Number(((discAmount / price) * 100).toFixed(1)) : 0;
  const netProfit = Number((netPrice - cost).toFixed(2));

  const badge = document.getElementById(`${prefix}SvcNetBadge`);
  if (badge) badge.textContent = `الصافي للعميل: ${netPrice.toFixed(2)} ج.م`;

  const sumEl = document.getElementById(`${prefix}SvcSummary`);
  if (sumEl) {
    if (price <= 0) {
      sumEl.innerHTML = '💡 أدخل <b>سعر الخدمة الرسمي</b>، ويمكنك إضافة خصم ثابت (بالجنيه) أو نسبة مئوية (%) ليُطبَّق تلقائياً في الفاتورة.';
    } else if (discAmount > 0) {
      sumEl.innerHTML =
        `🏷️ <b>السعر الرسمي:</b> ${price.toFixed(2)} ج.م • <b>الخصم:</b> -${discAmount.toFixed(2)} ج.م (${pctDisplay}%) • ` +
        `<b style="color:#34d399;">الصافي للعميل: ${netPrice.toFixed(2)} ج.م</b>` +
        (cost > 0 ? ` • صافي الربح: <b>${netProfit.toFixed(2)} ج.م</b>` : '');
    } else {
      sumEl.innerHTML =
        `✅ <b>سعر البيع النهائي للخدمة:</b> <b style="color:#34d399;">${price.toFixed(2)} ج.م</b> (بدون خصم — ويمكنك عمل خصم فوري من السلة وقت البيع).`;
    }
  }
  return { price, discVal, discType, discAmount, netPrice, cost };
}

function toggleMultiUnitSection(prefix) {
  const isService = document.getElementById(`${prefix}IsService`)?.value === '1';
  const chk = document.getElementById(`${prefix}EnableMultiUnit`);
  const enabled = !isService && Boolean(chk?.checked);
  const card = document.getElementById(`${prefix}MultiUnitCard`);
  const panel = document.getElementById(`${prefix}MultiUnitPanel`);
  const stdPrices = document.getElementById(`${prefix}StandardPriceRow`);
  const svcPanel = document.getElementById(`${prefix}ServicePricingPanel`);

  if (card) {
    card.style.display = isService ? 'none' : 'flex';
    card.classList.toggle('active', enabled);
  }
  if (panel) panel.style.display = enabled ? 'block' : 'none';
  if (svcPanel) svcPanel.style.display = isService ? 'block' : 'none';
  if (stdPrices) stdPrices.style.display = (isService || enabled) ? 'none' : 'grid';

  if (prefix === 'np') {
    const stdStock = document.getElementById('npStandardStockRow');
    if (stdStock) stdStock.style.display = (isService || enabled) ? 'none' : 'grid';
  } else {
    const epStockRow = document.getElementById('epStockRow');
    if (epStockRow) epStockRow.style.display = enabled ? 'none' : 'grid';
  }

  if (isService) {
    recalcServicePricing(prefix);
  } else if (enabled) {
    recalcMultiUnit(prefix, !muManualEditFlags[prefix]);
    updateMultiUnitStockSummary(prefix);
  }
}

function setMarkupPct(prefix, pct) {
  const inp = document.getElementById(`${prefix}MarkupPct`);
  if (inp) inp.value = String(pct);
  const panel = document.getElementById(`${prefix}MultiUnitPanel`);
  if (panel) {
    panel.querySelectorAll('.mu-chip-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.textContent.trim() === `+${pct}%`);
    });
  }
  muManualEditFlags[prefix] = false;
  recalcMultiUnit(prefix, true);
}

function onManualPackPriceEdit(prefix) {
  muManualEditFlags[prefix] = true;
  recalcMultiUnit(prefix, false);
}

function applySuggestedPackPrices(prefix) {
  muManualEditFlags[prefix] = false;
  recalcMultiUnit(prefix, true);
  showToast('✨ تم تطبيق أسعار الشراء والبيع المقترحة للفرط', 'success');
}

function recalcMultiUnit(prefix, autoFillInputs = false) {
  const m = computeMultiUnitMetrics(prefix);

  const totalBadge = document.getElementById(`${prefix}CartonTotalBadge`);
  if (totalBadge) {
    totalBadge.textContent = m.mode === 'dozen'
      ? `الكرتونة = ${m.count} دستة (${m.cartonTotalPieces} قطعة)`
      : `الكرتونة = ${m.cartonTotalPieces} قطعة`;
  }

  const ppcBadge = document.getElementById(`${prefix}PacksPerCartonBadge`);
  const ppcDisplay = Number.isInteger(m.packsPerCarton) ? m.packsPerCarton : Number(m.packsPerCarton.toFixed(2));
  if (ppcBadge) {
    ppcBadge.textContent = `الكرتونة = ${ppcDisplay} ${m.packName} × ${m.packPieces} قطعة`;
  }

  const extraLbl = document.getElementById(`${prefix}ExtraPacksLabel`);
  if (extraLbl) extraLbl.textContent = `${m.packName} فرط إضافية:`;

  // Sync active markup chip highlight
  const panel = document.getElementById(`${prefix}MultiUnitPanel`);
  if (panel) {
    panel.querySelectorAll('.mu-chip-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.textContent.trim() === `+${m.markupPct}%`);
    });
  }

  const packBuyEl = document.getElementById(`${prefix}PackBuy`);
  const packSellEl = document.getElementById(`${prefix}PackSell`);

  if (autoFillInputs && !muManualEditFlags[prefix]) {
    if (packBuyEl) packBuyEl.value = m.suggestedPackBuy > 0 ? m.suggestedPackBuy.toFixed(2) : '';
    if (packSellEl) packSellEl.value = m.suggestedPackSell > 0 ? m.suggestedPackSell.toFixed(2) : '';
  }

  const actualPackBuy = parseFloat(packBuyEl?.value) || 0;
  const actualPackSell = parseFloat(packSellEl?.value) || 0;
  const packProfit = Number((actualPackSell - actualPackBuy).toFixed(2));
  const cartonProfit = Number((m.cartonSell - m.cartonBuy).toFixed(2));

  const summaryEl = document.getElementById(`${prefix}MultiUnitSummary`);
  if (summaryEl) {
    if (m.cartonBuy <= 0 && m.cartonSell <= 0) {
      summaryEl.innerHTML = `💡 أدخل <b>سعر شراء/بيع الكرتونة</b> وسعة الـ <b>${m.packName}</b> ليقترح النظام سعر الفرط تلقائياً (+${m.markupPct}%).`;
    } else {
      const warnNonInt = !Number.isInteger(m.packsPerCarton)
        ? `<div style="color:#fbbf24; margin-top:2px;">⚠️ ملاحظة: ${m.cartonTotalPieces} قطعة ÷ ${m.packPieces} قطعة = ${ppcDisplay} ${m.packName} (عدد كسري).</div>`
        : '';
      summaryEl.innerHTML =
        `💡 <b>المقترح للـ ${m.packName} (${m.packPieces} قطعة):</b> شراء <b>${m.suggestedPackBuy.toFixed(2)}</b> ج.م` +
        (m.packFromWholesale > 0 ? ` • نصيبها من الجملة <b>${m.packFromWholesale.toFixed(2)}</b> ج.م` : '') +
        ` • بيع فرط (+${m.markupPct}%) = <b style="color:#34d399;">${m.suggestedPackSell.toFixed(2)} ج.م</b>` +
        `<br>📈 ربح الكرتونة جملة: <b>${cartonProfit >= 0 ? '+' : ''}${cartonProfit.toFixed(2)} ج.م</b> • ربح الـ ${m.packName} فرط: <b style="color:${packProfit >= 0 ? '#6ee7b7' : '#f87171'};">${packProfit >= 0 ? '+' : ''}${packProfit.toFixed(2)} ج.م</b>` +
        warnNonInt;
    }
  }

  updateMultiUnitStockSummary(prefix);
}

function updateMultiUnitStockSummary(prefix) {
  const m = computeMultiUnitMetrics(prefix);
  const cartons = parseFloat(document.getElementById(`${prefix}StockCartons`)?.value) || 0;
  const extraPacks = parseFloat(document.getElementById(`${prefix}StockExtraPacks`)?.value) || 0;
  const totalPacks = Number((cartons * m.packsPerCarton + extraPacks).toFixed(2));
  const totalPcs = Number((totalPacks * m.packPieces).toFixed(2));
  const badge = document.getElementById(`${prefix}StockSummaryBadge`);
  if (badge) {
    badge.textContent = `الإجمالي: ${totalPacks} ${m.packName} (${totalPcs} قطعة)`;
  }
  return totalPacks;
}

function setNewProductType(isService) {
  const hidden = document.getElementById('npIsService');
  if (hidden) hidden.value = isService ? '1' : '0';

  const btnProd = document.getElementById('npTypeProductBtn');
  const btnSvc = document.getElementById('npTypeServiceBtn');
  if (btnProd) btnProd.classList.toggle('active', !isService);
  if (btnSvc) btnSvc.classList.toggle('active', isService);

  const banner = document.getElementById('npServiceInfoBanner');
  if (banner) banner.style.display = isService ? 'flex' : 'none';

  const stockGroup = document.getElementById('npStockFieldsGroup');
  if (stockGroup) stockGroup.style.display = isService ? 'none' : 'block';

  const titleEl = document.getElementById('npModalTitle');
  if (titleEl) titleEl.textContent = isService ? '+ إضافة خدمة / منتج رقمي جديد' : '+ إضافة منتج جديد للمخزن';

  const nameLbl = document.getElementById('npNameLabel');
  if (nameLbl) nameLbl.textContent = isService ? 'اسم الخدمة / الباقة:*' : 'اسم المنتج:*';

  const nameInp = document.getElementById('npName');
  if (nameInp) {
    nameInp.placeholder = isService
      ? 'مثال: اشتراك برنامج كاشير / تصميم تطبيق / صيانة جهاز'
      : 'مثال: طقم كاسات تركي / لابتوب Dell G15';
  }

  const codeLbl = document.getElementById('npBarcodeLabel');
  if (codeLbl) codeLbl.textContent = isService ? 'كود الخدمة:*' : 'الباركود:*';

  const codeInp = document.getElementById('npBarcode');
  if (codeInp) {
    if (isService && codeInp.value.startsWith('PROD-')) {
      codeInp.value = codeInp.value.replace(/^PROD-/, 'SRV-');
    } else if (!isService && codeInp.value.startsWith('SRV-')) {
      codeInp.value = codeInp.value.replace(/^SRV-/, 'PROD-');
    }
  }

  const buyLbl = document.getElementById('npBuyPriceLabel');
  if (buyLbl) buyLbl.textContent = isService ? 'التكلفة (اختياري):' : 'سعر الشراء:*';

  const retailLbl = document.getElementById('npSellRetailLabel');
  if (retailLbl) retailLbl.textContent = isService ? 'سعر الخدمة:*' : 'سعر القطاعي:*';

  const submitBtn = document.getElementById('npSubmitBtn');
  if (submitBtn) submitBtn.textContent = isService ? 'حفظ الخدمة' : 'حفظ المنتج';

  if (isService) {
    const hs = document.getElementById('npHasSerial');
    if (hs) hs.checked = false;
    const st = document.getElementById('npSerialTextareaGroup');
    if (st) st.style.display = 'none';
    const muChk = document.getElementById('npEnableMultiUnit');
    if (muChk) muChk.checked = false;
  }
  toggleMultiUnitSection('np');
}

function setEditProductType(isService) {
  const hidden = document.getElementById('epIsService');
  if (hidden) hidden.value = isService ? '1' : '0';

  const btnProd = document.getElementById('epTypeProductBtn');
  const btnSvc = document.getElementById('epTypeServiceBtn');
  if (btnProd) btnProd.classList.toggle('active', !isService);
  if (btnSvc) btnSvc.classList.toggle('active', isService);

  const banner = document.getElementById('epServiceInfoBanner');
  if (banner) banner.style.display = isService ? 'flex' : 'none';

  const stockCol = document.getElementById('epStockCol');
  const minAlertCol = document.getElementById('epMinAlertCol');
  const serialRow = document.getElementById('epSerialRow');
  if (stockCol) stockCol.style.display = isService ? 'none' : 'block';
  if (minAlertCol) minAlertCol.style.display = isService ? 'none' : 'block';
  if (serialRow) serialRow.style.display = isService ? 'none' : 'flex';

  const nameLbl = document.getElementById('epNameLabel');
  if (nameLbl) nameLbl.textContent = isService ? 'اسم الخدمة / الباقة:*' : 'اسم المنتج:*';

  const buyLbl = document.getElementById('epBuyPriceLabel');
  if (buyLbl) buyLbl.textContent = isService ? 'التكلفة المباشرة (EGP):' : 'سعر الشراء (EGP):*';

  const unitInp = document.getElementById('epUnit');
  if (unitInp) {
    if (isService && (!unitInp.value.trim() || unitInp.value.trim() === 'قطعة')) {
      unitInp.value = 'خدمة';
    } else if (!isService && unitInp.value.trim() === 'خدمة') {
      unitInp.value = 'قطعة';
    }
  }
  if (isService) {
    const hs = document.getElementById('epHasSerial');
    if (hs) hs.checked = false;
    const muChk = document.getElementById('epEnableMultiUnit');
    if (muChk) muChk.checked = false;
  }
  toggleMultiUnitSection('ep');
}

function openNewProductModal() {
  document.getElementById('npName').value = '';
  document.getElementById('npBarcode').value = 'PROD-' + Math.floor(100000 + Math.random() * 900000);
  document.getElementById('npBuyPrice').value = '';
  document.getElementById('npSellRetail').value = '';
  document.getElementById('npSellWholesale').value = '';
  document.getElementById('npInitialStock').value = '0';
  document.getElementById('npMinAlert').value = '3';
  document.getElementById('npHasSerial').checked = false;
  document.getElementById('npSerialsText').value = '';
  document.getElementById('npSerialTextareaGroup').style.display = 'none';

  // Reset Multi-Unit defaults
  muManualEditFlags.np = false;
  document.getElementById('npEnableMultiUnit').checked = false;
  document.getElementById('npCartonCount').value = '1';
  document.getElementById('npCartonMode').value = 'dozen';
  document.getElementById('npCartonBuy').value = '';
  document.getElementById('npCartonSell').value = '';
  document.getElementById('npPackName').value = 'عبوة';
  document.getElementById('npPackPieces').value = '3';
  document.getElementById('npMarkupPct').value = '10';
  document.getElementById('npPackBuy').value = '';
  document.getElementById('npPackSell').value = '';
  document.getElementById('npStockCartons').value = '0';
  document.getElementById('npStockExtraPacks').value = '0';
  document.getElementById('npMuMinAlert').value = '4';

  // Reset Service pricing fields
  const npSvcP = document.getElementById('npSvcPrice');
  if (npSvcP) npSvcP.value = '';
  const npSvcD = document.getElementById('npSvcDiscVal');
  if (npSvcD) npSvcD.value = '0';
  const npSvcDT = document.getElementById('npSvcDiscType');
  if (npSvcDT) npSvcDT.value = 'amount';
  const npSvcC = document.getElementById('npSvcCost');
  if (npSvcC) npSvcC.value = '0';

  setNewProductType(false);
  document.getElementById('newProductModal').classList.add('active');
}

function closeNewProductModal() {
  document.getElementById('newProductModal').classList.remove('active');
}

// -------------------------------------------------------------
// Edit Product Modal Engine (تعديل كارت الصنف)
// -------------------------------------------------------------
function openEditProductModal(productId) {
  const p = cachedProducts.find((item) => String(item.id) === String(productId));
  if (!p) {
    showToast('تعذر العثور على بيانات الصنف المحدد', 'error');
    return;
  }

  document.getElementById('epId').value = p.id;
  document.getElementById('epName').value = p.name || '';
  document.getElementById('epBarcode').value = p.barcode || p.sku || '';
  document.getElementById('epBuyPrice').value = p.buyPrice ?? 0;
  document.getElementById('epSellRetail').value = p.sellPriceRetail ?? 0;
  document.getElementById('epSellWholesale').value = p.sellPriceWholesale ?? p.sellPriceRetail ?? 0;
  document.getElementById('epStock').value = p.stockQuantity ?? 0;
  document.getElementById('epMinAlert').value = p.minStockAlert ?? 3;
  document.getElementById('epUnit').value = p.unit || (p.isService ? 'خدمة' : 'قطعة');
  document.getElementById('epHasSerial').checked = Boolean(p.hasSerial);

  // Populate Service pricing & discount fields
  const epSvcP = document.getElementById('epSvcPrice');
  if (epSvcP) epSvcP.value = p.sellPriceRetail ?? 0;
  const epSvcD = document.getElementById('epSvcDiscVal');
  if (epSvcD) epSvcD.value = p.serviceDiscountValue ?? 0;
  const epSvcDT = document.getElementById('epSvcDiscType');
  if (epSvcDT) epSvcDT.value = p.serviceDiscountType === 'percent' ? 'percent' : 'amount';
  const epSvcC = document.getElementById('epSvcCost');
  if (epSvcC) epSvcC.value = p.buyPrice ?? 0;

  // Populate Multi-Unit fields
  const isMu = Boolean(p.enableMultiUnit && !p.isService);
  muManualEditFlags.ep = isMu; // Preserve existing saved pack prices until user changes carton/markup or clicks suggest
  document.getElementById('epEnableMultiUnit').checked = isMu;
  document.getElementById('epCartonCount').value = p.cartonUnitCount ?? 1;
  document.getElementById('epCartonMode').value = p.cartonUnitMode === 'piece' ? 'piece' : 'dozen';
  document.getElementById('epCartonBuy').value = p.cartonBuyPrice ?? 0;
  document.getElementById('epCartonSell').value = p.cartonSellPrice ?? p.sellPriceWholesale ?? 0;
  document.getElementById('epPackName').value = p.packName || p.unit || 'عبوة';
  document.getElementById('epPackPieces').value = p.packPieces ?? 3;
  document.getElementById('epMarkupPct').value = p.retailMarkupPct ?? 10;
  document.getElementById('epPackBuy').value = p.buyPrice ?? 0;
  document.getElementById('epPackSell').value = p.sellPriceRetail ?? 0;

  const ppc = Math.max(0.01, Number(p.packsPerCarton || 4));
  const curStock = Number(p.stockQuantity || 0);
  const fullCartons = curStock >= 0 ? Math.floor(curStock / ppc) : 0;
  const remPacks = curStock >= 0 ? Number((curStock - fullCartons * ppc).toFixed(2)) : curStock;
  document.getElementById('epStockCartons').value = fullCartons;
  document.getElementById('epStockExtraPacks').value = remPacks;
  document.getElementById('epMuMinAlert').value = p.minStockAlert ?? 4;

  setEditProductType(Boolean(p.isService));
  if (isMu) {
    recalcMultiUnit('ep', false);
  }

  const modal = document.getElementById('editProductModal');
  if (modal) modal.classList.add('active');
}

function closeEditProductModal() {
  const modal = document.getElementById('editProductModal');
  if (modal) modal.classList.remove('active');
}

async function submitEditProduct() {
  const id = document.getElementById('epId')?.value;
  const isService = document.getElementById('epIsService')?.value === '1';
  const enableMultiUnit = !isService && Boolean(document.getElementById('epEnableMultiUnit')?.checked);
  const name = document.getElementById('epName')?.value.trim();
  const barcode = document.getElementById('epBarcode')?.value.trim();
  const hasSerial = isService ? false : (document.getElementById('epHasSerial')?.checked || false);

  let buyPrice = parseFloat(document.getElementById('epBuyPrice')?.value) || 0;
  let sellPriceRetail = parseFloat(document.getElementById('epSellRetail')?.value) || 0;
  let sellPriceWholesale = parseFloat(document.getElementById('epSellWholesale')?.value) || sellPriceRetail;
  let stockQuantity = isService ? 0 : (parseFloat(document.getElementById('epStock')?.value) || 0);
  let minStockAlert = isService ? 0 : (parseFloat(document.getElementById('epMinAlert')?.value) || 3);
  let unit = document.getElementById('epUnit')?.value.trim() || (isService ? 'خدمة' : 'قطعة');
  let multiFields = { enableMultiUnit: false };
  let serviceDiscountFields = { serviceDiscountType: 'amount', serviceDiscountValue: 0 };

  if (isService) {
    const svc = recalcServicePricing('ep');
    buyPrice = svc.cost;
    sellPriceRetail = svc.price;
    sellPriceWholesale = svc.netPrice;
    serviceDiscountFields = {
      serviceDiscountType: svc.discType,
      serviceDiscountValue: svc.discVal,
    };
  } else if (enableMultiUnit) {
    const m = computeMultiUnitMetrics('ep');
    buyPrice = parseFloat(document.getElementById('epPackBuy')?.value);
    if (isNaN(buyPrice)) buyPrice = m.suggestedPackBuy;
    sellPriceRetail = parseFloat(document.getElementById('epPackSell')?.value);
    if (isNaN(sellPriceRetail) || sellPriceRetail <= 0) sellPriceRetail = m.suggestedPackSell;
    sellPriceWholesale = m.cartonSell > 0 ? m.cartonSell : Number((sellPriceRetail * m.packsPerCarton).toFixed(2));
    stockQuantity = updateMultiUnitStockSummary('ep');
    minStockAlert = parseFloat(document.getElementById('epMuMinAlert')?.value) || 4;
    unit = m.packName;
    multiFields = {
      enableMultiUnit: true,
      cartonUnitMode: m.mode,
      cartonUnitCount: m.count,
      cartonTotalPieces: m.cartonTotalPieces,
      cartonBuyPrice: m.cartonBuy,
      cartonSellPrice: sellPriceWholesale,
      packName: m.packName,
      packPieces: m.packPieces,
      packsPerCarton: m.packsPerCarton,
      retailMarkupPct: m.markupPct,
    };
  }

  if (!id) return;
  if (!name || !barcode) {
    showToast('برجاء إدخال الاسم والكود بشكل صحيح', 'warning');
    return;
  }
  if (sellPriceRetail < 0) {
    showToast('السعر لا يمكن أن يكون سالباً', 'warning');
    return;
  }

  try {
    const res = await fetch(`/api/products/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        barcode,
        sku: barcode,
        buyPrice,
        sellPriceRetail,
        sellPriceWholesale,
        stockQuantity,
        minStockAlert,
        unit,
        hasSerial,
        isService,
        ...multiFields,
        ...serviceDiscountFields,
      }),
    });
    const data = await res.json();
    if (data.success) {
      showToast('تم تعديل كارت الصنف بنجاح! 💾', 'success');
      closeEditProductModal();
      await loadInventory();
      loadQuickProducts();
      refreshLowStockCount();
    } else {
      showToast('خطأ أثناء تعديل الصنف: ' + (data.error || 'خطأ غير معروف'), 'error');
    }
  } catch (err) {
    showToast('فشل الاتصال بسيرفر نقاط البيع أثناء تعديل الصنف', 'error');
  }
}

function deleteProductFromModal() {
  const id = document.getElementById('epId')?.value;
  const name = document.getElementById('epName')?.value || 'الصنف';
  const barcode = document.getElementById('epBarcode')?.value || '';
  if (!id) return;
  promptDeleteProduct(id, name, barcode);
}

// -------------------------------------------------------------
// Product Delete Confirmation & Execution Engine
// -------------------------------------------------------------
let pendingDeleteProductId = null;
let pendingDeleteProductName = '';
let pendingDeleteProductBarcode = '';

function promptDeleteProduct(productId, productName, productBarcode = '') {
  pendingDeleteProductId = productId;
  pendingDeleteProductName = productName;
  pendingDeleteProductBarcode = productBarcode;

  const modal = document.getElementById('confirmDeleteProductModal');
  const nameEl = document.getElementById('deleteModalProdName');
  const barcodeEl = document.getElementById('deleteModalProdBarcode');
  const warningEl = document.getElementById('deleteModalWarningText');
  const btn = document.getElementById('btnExecuteDeleteProduct');

  if (nameEl) nameEl.textContent = productName;
  if (barcodeEl) barcodeEl.textContent = productBarcode || 'بدون باركود';
  if (warningEl) {
    warningEl.innerHTML = 'سيؤدي تأكيد الحذف إلى إزالة الصنف وسيريالاته من المخزن نهائياً. لا يمكن التراجع عن هذه الخطوة بعد التأكيد.';
    warningEl.style.color = '';
  }

  if (btn) {
    btn.disabled = false;
    btn.innerHTML = '<span>🗑️</span> نعم، تأكيد الحذف النهائي';
    btn.onclick = () => executeDeleteProduct(false);
  }

  if (modal) modal.classList.add('active');
}

function closeConfirmDeleteProductModal() {
  const modal = document.getElementById('confirmDeleteProductModal');
  if (modal) modal.classList.remove('active');
  pendingDeleteProductId = null;
  pendingDeleteProductName = '';
  pendingDeleteProductBarcode = '';
}

async function executeDeleteProduct(force = false) {
  if (!pendingDeleteProductId) return;

  const btn = document.getElementById('btnExecuteDeleteProduct');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span>⏳</span> جاري الحذف...';
  }

  try {
    const res = await fetch(`/api/products/${pendingDeleteProductId}/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ force }),
    });
    const data = await res.json();

    if (!data.success) {
      if (data.canForce) {
        const warningEl = document.getElementById('deleteModalWarningText');
        if (warningEl) {
          warningEl.innerHTML = `⚠️ <b>تنبيه فواتير سابقة:</b> ${data.error}<br><br><span style="color:#f87171; font-weight:700;">هل ترغب في فرض الحذف الشامل وإزالة ارتباط الصنف بالفواتير السابقة؟</span>`;
          warningEl.style.color = '#f87171';
        }
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = '<span>⚠️</span> نعم، فرض الحذف الشامل';
          btn.onclick = () => executeDeleteProduct(true);
        }
        showToast('الصنف مرتبط بحركات فواتير سابقة', 'warning');
      } else {
        showToast(`فشل حذف الصنف: ${data.error || 'خطأ غير معروف'}`, 'error');
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = '<span>🗑️</span> نعم، تأكيد الحذف النهائي';
        }
      }
      return;
    }

    closeConfirmDeleteProductModal();
    closeEditProductModal();
    showToast(`✅ تم حذف الصنف "${pendingDeleteProductName}" بنجاح`, 'success');

    // Refresh UI
    if (typeof loadInventory === 'function') await loadInventory();
    if (typeof loadPosProductsCache === 'function') await loadPosProductsCache();
    if (typeof loadQuickProducts === 'function') loadQuickProducts();
    if (typeof refreshLowStockCount === 'function') refreshLowStockCount();
  } catch (err) {
    showToast(`حدث خطأ أثناء الحذف: ${err.message}`, 'error');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<span>🗑️</span> نعم، تأكيد الحذف النهائي';
    }
  }
}

function toggleSerialTextarea() {
  const checked = document.getElementById('npHasSerial').checked;
  document.getElementById('npSerialTextareaGroup').style.display = checked ? 'block' : 'none';
}

async function submitNewProduct() {
  const isService = document.getElementById('npIsService')?.value === '1';
  const enableMultiUnit = !isService && Boolean(document.getElementById('npEnableMultiUnit')?.checked);
  const name = document.getElementById('npName').value.trim();
  const barcode = document.getElementById('npBarcode').value.trim();
  const hasSerial = isService ? false : document.getElementById('npHasSerial').checked;

  let buyPrice = parseFloat(document.getElementById('npBuyPrice').value) || 0;
  let sellPriceRetail = parseFloat(document.getElementById('npSellRetail').value) || 0;
  let sellPriceWholesale = parseFloat(document.getElementById('npSellWholesale').value) || sellPriceRetail;
  let stockQuantity = isService ? 0 : (parseFloat(document.getElementById('npInitialStock').value) || 0);
  let minStockAlert = isService ? 0 : (parseFloat(document.getElementById('npMinAlert').value) || 3);
  let unit = isService ? 'خدمة' : 'قطعة';
  let multiFields = { enableMultiUnit: false };
  let serviceDiscountFields = { serviceDiscountType: 'amount', serviceDiscountValue: 0 };

  if (isService) {
    const svc = recalcServicePricing('np');
    buyPrice = svc.cost;
    sellPriceRetail = svc.price;
    sellPriceWholesale = svc.netPrice;
    serviceDiscountFields = {
      serviceDiscountType: svc.discType,
      serviceDiscountValue: svc.discVal,
    };
  } else if (enableMultiUnit) {
    const m = computeMultiUnitMetrics('np');
    buyPrice = parseFloat(document.getElementById('npPackBuy')?.value);
    if (isNaN(buyPrice)) buyPrice = m.suggestedPackBuy;
    sellPriceRetail = parseFloat(document.getElementById('npPackSell')?.value);
    if (isNaN(sellPriceRetail) || sellPriceRetail <= 0) sellPriceRetail = m.suggestedPackSell;
    sellPriceWholesale = m.cartonSell > 0 ? m.cartonSell : Number((sellPriceRetail * m.packsPerCarton).toFixed(2));
    stockQuantity = updateMultiUnitStockSummary('np');
    minStockAlert = parseFloat(document.getElementById('npMuMinAlert')?.value) || 4;
    unit = m.packName;
    multiFields = {
      enableMultiUnit: true,
      cartonUnitMode: m.mode,
      cartonUnitCount: m.count,
      cartonTotalPieces: m.cartonTotalPieces,
      cartonBuyPrice: m.cartonBuy,
      cartonSellPrice: sellPriceWholesale,
      packName: m.packName,
      packPieces: m.packPieces,
      packsPerCarton: m.packsPerCarton,
      retailMarkupPct: m.markupPct,
    };
  }

  if (!name || !barcode || sellPriceRetail <= 0) {
    showToast(
      isService
        ? 'برجاء إدخال اسم الخدمة، الكود، وسعر الخدمة بشكل صحيح.'
        : enableMultiUnit
          ? 'برجاء إدخال اسم المنتج، الباركود، وسعر الكرتونة أو سعر بيع العبوة بشكل صحيح.'
          : 'برجاء إدخال اسم المنتج، الباركود، وسعر البيع بشكل صحيح.',
      'warning'
    );
    return;
  }

  let initialSerials = [];
  if (hasSerial) {
    const raw = document.getElementById('npSerialsText').value.trim();
    if (raw) {
      initialSerials = raw.split('\n').map((s) => s.trim()).filter(Boolean);
    }
  }

  try {
    const res = await fetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        barcode,
        buyPrice,
        sellPriceRetail,
        sellPriceWholesale,
        stockQuantity: isService ? 0 : (hasSerial ? (initialSerials.length > 0 ? initialSerials.length : stockQuantity) : stockQuantity),
        minStockAlert,
        unit,
        hasSerial,
        isService,
        initialSerials,
        ...multiFields,
        ...serviceDiscountFields,
      }),
    });
    const data = await res.json();
    if (data.success) {
      showToast(
        isService
          ? 'تمت إضافة الخدمة بنجاح! 🛠️'
          : enableMultiUnit
            ? 'تمت إضافة الصنف بنظام الجملة والفرط بنجاح! 📦🛍️'
            : 'تمت إضافة المنتج بنجاح!',
        'success'
      );
      closeNewProductModal();
      loadInventory();
      loadQuickProducts();
      refreshLowStockCount();
    } else {
      showToast('خطأ أثناء الحفظ: ' + (data.error || ''), 'error');
    }
  } catch (err) {
    showToast('فشل الاتصال بالسيرفر أثناء الحفظ', 'error');
  }
}

// Bulk Serials Modal
let currentBulkProductId = null;
function openBulkSerialModal(productId, productName) {
  currentBulkProductId = productId;
  document.getElementById('bulkSerialProductName').textContent = productName;
  document.getElementById('bulkSerialsInput').value = '';
  document.getElementById('bulkWarrantyMonths').value = '12';
  document.getElementById('bulkSerialModal').classList.add('active');
}

function closeBulkSerialModal() {
  currentBulkProductId = null;
  document.getElementById('bulkSerialModal').classList.remove('active');
}

async function submitBulkSerials() {
  if (!currentBulkProductId) return;
  const raw = document.getElementById('bulkSerialsInput').value.trim();
  const serials = raw.split('\n').map((s) => s.trim()).filter(Boolean);
  const warrantyMonths = parseInt(document.getElementById('bulkWarrantyMonths').value, 10) || 12;

  if (serials.length === 0) {
    showToast('برجاء كتابة سيريال واحد على الأقل', 'warning');
    return;
  }

  try {
    const res = await fetch(`/api/products/${currentBulkProductId}/serials/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serials, warrantyMonths }),
    });
    const data = await res.json();
    if (data.success) {
      showToast(`تم بنجاح تسجيل ${data.count} سيريال وتحديث رصيد المخزن.`, 'success');
      closeBulkSerialModal();
      loadInventory();
    } else {
      showToast('خطأ أثناء إضافة السيريالات: ' + (data.error || ''), 'error');
    }
  } catch (err) {
    showToast('فشل الاتصال بالسيرفر', 'error');
  }
}

// Movements Modal
async function openMovementsModal(productId, productName) {
  document.getElementById('movementsProductName').textContent = `حركات الصنف: ${productName}`;
  const tbody = document.getElementById('movementsTableBody');
  tbody.innerHTML = '<tr><td colspan="5" style="text-align:center">جاري التحميل...</td></tr>';
  document.getElementById('movementsModal').classList.add('active');

  try {
    const res = await fetch(`/api/products/${productId}/movements`);
    const data = await res.json();
    if (data.success && data.movements) {
      tbody.innerHTML = '';
      if (data.movements.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--text-dim)">لا توجد حركات مسجلة لهذا الصنف</td></tr>';
        return;
      }
      data.movements.forEach((m) => {
        const typeLabels = {
          purchase: '📥 توريد شراء',
          sale: '📤 بيع فاتورة',
          sales_return: '↩️ مرتجع بيع',
          purchase_return: '↪️ مرتجع شراء',
          adjustment_in: '➕ تسوية جردية بالزيادة',
          adjustment_out: '➖ تسوية جردية بالنقص',
        };
        const dateStr = new Date(m.createdAt).toLocaleString('ar-EG');
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>${dateStr}</td>
          <td><b>${typeLabels[m.movementType] || m.movementType}</b></td>
          <td style="color:${m.quantityChange > 0 ? 'var(--accent-emerald)' : 'var(--accent-red)'}; font-weight:bold;">${m.quantityChange > 0 ? '+' : ''}${m.quantityChange}</td>
          <td><b>${m.stockAfter}</b></td>
          <td><code>${m.referenceId || '-'}</code></td>
        `;
        tbody.appendChild(tr);
      });
    }
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="5" style="color:var(--accent-red); text-align:center">فشل تحميل حركات الصنف</td></tr>';
  }
}

function closeMovementsModal() {
  document.getElementById('movementsModal').classList.remove('active');
}

// -------------------------------------------------------------
// Sales Invoices Hub & Management
// -------------------------------------------------------------
let cachedSalesInvoices = [];
let currentSalesFilter = 'all'; // 'all' | 'sale' | 'credit' | 'sale_return'
let currentViewingInvoiceData = null;
let currentReturnInvoiceData = null;

async function loadSalesInvoices() {
  const tbody = document.getElementById('salesInvoicesTableBody');
  if (tbody) {
    tbody.innerHTML = '<tr><td colspan="12" style="text-align:center; padding:25px; color:var(--text-dim)">جاري تحميل فواتير المبيعات...</td></tr>';
  }

  try {
    const res = await fetch('/api/invoices');
    const data = await res.json();
    if (data.success && data.invoices) {
      cachedSalesInvoices = data.invoices;
      updateSalesKpis(cachedSalesInvoices);
      filterSalesInvoicesTable();
    } else {
      if (tbody) tbody.innerHTML = '<tr><td colspan="12" style="text-align:center; padding:25px; color:var(--text-dim)">تعذر تحميل فواتير البيع</td></tr>';
    }
  } catch (err) {
    console.error('Error loading sales invoices:', err);
    if (tbody) tbody.innerHTML = '<tr><td colspan="12" style="text-align:center; padding:25px; color:var(--accent-red)">خطأ في الاتصال بسيرفر الفواتير</td></tr>';
  }
}

function updateSalesKpis(invoices) {
  let totalAmount = 0;
  let totalReturns = 0;
  let totalPaid = 0;
  let totalRemaining = 0;
  let saleCount = 0;
  let returnCount = 0;

  invoices.forEach((inv) => {
    if (inv.type === 'sale') {
      totalAmount += inv.finalAmount || 0;
      totalPaid += inv.paidAmount || 0;
      totalRemaining += inv.remainingAmount || 0;
      saleCount++;
    } else if (inv.type === 'sale_return') {
      const retAmt = Math.abs(inv.finalAmount || 0);
      const retPaid = Math.abs(inv.paidAmount !== undefined ? inv.paidAmount : retAmt);
      const retRem = Math.abs(inv.remainingAmount || 0);
      totalReturns += retAmt;
      totalAmount -= retAmt;
      totalPaid -= retPaid;
      totalRemaining -= retRem;
      returnCount++;
    }
  });

  const totalEl = document.getElementById('salesKpiTotalAmount');
  const returnsEl = document.getElementById('salesKpiReturnsAmount');
  const returnsCountEl = document.getElementById('salesKpiReturnsCount');
  const countEl = document.getElementById('salesKpiCount');
  const paidEl = document.getElementById('salesKpiPaid');
  const remEl = document.getElementById('salesKpiRemaining');

  if (totalEl) totalEl.textContent = `${totalAmount.toFixed(2)} EGP`;
  if (returnsEl) returnsEl.textContent = totalReturns > 0 ? `-${totalReturns.toFixed(2)} EGP` : '0.00 EGP';
  if (returnsCountEl) returnsCountEl.textContent = `${returnCount} مرتجع`;
  if (countEl) countEl.textContent = saleCount;
  if (paidEl) paidEl.textContent = `${totalPaid.toFixed(2)} EGP`;
  if (remEl) remEl.textContent = `${Math.max(0, totalRemaining).toFixed(2)} EGP`;
}

function setSalesInvoiceFilter(filterType) {
  currentSalesFilter = filterType;
  const btnAll = document.getElementById('btnSalesFilterAll');
  const btnSale = document.getElementById('btnSalesFilterSale');
  const btnCredit = document.getElementById('btnSalesFilterCredit');
  const btnReturn = document.getElementById('btnSalesFilterReturn');

  if (btnAll) btnAll.classList.toggle('active', filterType === 'all');
  if (btnSale) btnSale.classList.toggle('active', filterType === 'sale');
  if (btnCredit) btnCredit.classList.toggle('active', filterType === 'credit');
  if (btnReturn) btnReturn.classList.toggle('active', filterType === 'sale_return');

  filterSalesInvoicesTable();
}

function filterSalesInvoicesTable() {
  const q = (document.getElementById('salesSearchInput')?.value || '').toLowerCase().trim();
  let list = cachedSalesInvoices;

  if (currentSalesFilter === 'sale') {
    list = list.filter((inv) => inv.type === 'sale');
  } else if (currentSalesFilter === 'sale_return') {
    list = list.filter((inv) => inv.type === 'sale_return');
  } else if (currentSalesFilter === 'credit') {
    list = list.filter((inv) => inv.remainingAmount > 0);
  }

  if (q) {
    list = list.filter((inv) => {
      const numMatch = (inv.invoiceNumber || '').toLowerCase().includes(q);
      const nameMatch = (inv.contactName || '').toLowerCase().includes(q);
      const phoneMatch = (inv.contactPhone || '').toLowerCase().includes(q);
      return numMatch || nameMatch || phoneMatch;
    });
  }

  renderSalesInvoicesTable(list);
}

function renderSalesInvoicesTable(invoices) {
  const tbody = document.getElementById('salesInvoicesTableBody');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (!invoices || invoices.length === 0) {
    tbody.innerHTML = '<tr><td colspan="12" style="text-align:center; padding:35px; color:var(--text-dim)">لا توجد فواتير مطابقة للبحث أو الفلتر المحدد</td></tr>';
    return;
  }

  invoices.forEach((inv) => {
    const isReturn = inv.type === 'sale_return';
    const dateStr = new Date(inv.createdAt).toLocaleString('ar-EG', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const typeBadge = isReturn
      ? '<span style="background:rgba(239,68,68,0.15); border:1px solid rgba(239,68,68,0.3); color:#fca5a5; padding:2px 7px; border-radius:4px; font-size:0.72rem; font-weight:700;">↩️ مرتجع</span>'
      : '<span style="background:rgba(16,185,129,0.15); border:1px solid rgba(16,185,129,0.3); color:#6ee7b7; padding:2px 7px; border-radius:4px; font-size:0.72rem; font-weight:700;">🛒 بيع</span>';

    const remainingClass = inv.remainingAmount > 0 ? 'style="color:var(--accent-amber); font-weight:700;"' : 'style="color:var(--text-dim);"';
    const methodBadge = inv.paymentMethod === 'cash' ? 'نقداً' : inv.paymentMethod === 'credit' ? 'آجل' : inv.paymentMethod === 'vodafone_cash' ? 'محفظة' : 'فيزا/بنك';

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><code>${inv.invoiceNumber}</code></td>
      <td>${typeBadge}</td>
      <td>
        <span style="font-weight:700; display:block;">${inv.contactName}</span>
        ${inv.contactPhone ? `<span style="display:block; font-size:0.7rem; color:var(--text-dim); font-family:'JetBrains Mono',monospace;">${inv.contactPhone}</span>` : ''}
      </td>
      <td style="font-size:0.76rem; color:var(--text-muted);">${dateStr}</td>
      <td style="text-align:center;"><span class="badge-stock in-stock" style="padding:2px 6px;">${inv.itemCount || 1}</span></td>
      <td class="price-text" style="${isReturn ? 'color:#fca5a5;' : ''}">${isReturn ? `-${Math.abs(inv.subtotal).toFixed(2)}` : inv.subtotal.toFixed(2)} EGP</td>
      <td class="price-text" style="color:var(--accent-amber);">${inv.discountAmount > 0 ? `-${inv.discountAmount.toFixed(2)}` : '0.00'} EGP</td>
      <td class="price-text" style="color:${isReturn ? '#f87171' : 'var(--accent-emerald)'}; font-weight:800; font-size:0.88rem;">${isReturn ? `-${Math.abs(inv.finalAmount).toFixed(2)}` : inv.finalAmount.toFixed(2)} EGP</td>
      <td class="price-text" style="${isReturn ? 'color:#fca5a5; font-weight:700;' : ''}">${isReturn ? `-${Math.abs(inv.paidAmount).toFixed(2)}` : inv.paidAmount.toFixed(2)} EGP</td>
      <td class="price-text" ${remainingClass}>${inv.remainingAmount.toFixed(2)} EGP</td>
      <td><span class="badge-terminal">${methodBadge}</span></td>
      <td>
        <div class="table-actions-group">
          <button class="btn-action btn-action-cyan" onclick="openSaleInvoiceDetails('${inv.id}')" title="عرض تفاصيل الفاتورة">👁️ تفاصيل</button>
          ${!isReturn ? `<button class="btn-action btn-action-blue" onclick="openEditSaleInvoiceModal('${inv.id}')" title="تعديل بيانات وأصناف الفاتورة">✏️ تعديل</button>` : ''}
          <button class="btn-action btn-action-emerald" onclick="openInvoicePreviewModal('${inv.id}')" title="معاينة وطباعة الفاتورة (A4 • A5 • حراري)">🖨️ طباعة</button>
          <button class="btn-action btn-action-whatsapp" onclick="sendWhatsappForInvoice('${inv.id}')" title="إرسال عبر واتساب"><svg class="wa-svg-icon" viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.29-1.65a11.87 11.87 0 0 0 5.77 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42zM12.07 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.73.98 1-3.64-.24-.37a9.84 9.84 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.89-9.89 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.9 7c0 5.45-4.44 9.87-9.9 9.87zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35z"/></svg></button>
          ${!isReturn ? `<button class="btn-action btn-action-amber" onclick="openSalesReturnModal('${inv.id}')" title="عمل مرتجع للفاتورة">↩️ مرتجع</button>` : ''}
          <button class="btn-action btn-action-red" onclick="promptDeleteInvoice('${inv.id}', '${inv.invoiceNumber}', ${inv.finalAmount}, '${(inv.contactName || 'عميل نقدي').replace(/'/g, "\\'")}')" title="حذف الفاتورة نهائياً">🗑️ حذف</button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

// -------------------------------------------------------------
// Sales Invoice Details Modal
// -------------------------------------------------------------
async function openSaleInvoiceDetails(invoiceId) {
  try {
    const res = await fetch(`/api/invoices/${invoiceId}`);
    const data = await res.json();
    if (!data.success || !data.invoice) {
      showToast('تعذر العثور على بيانات الفاتورة', 'error');
      return;
    }

    currentViewingInvoiceData = data;
    const inv = data.invoice;
    const contact = data.contact;

    const modal = document.getElementById('saleInvoiceDetailsModal');
    const title = document.getElementById('invModalTitle');
    const sub = document.getElementById('invModalSubtitle');
    const cust = document.getElementById('invModalCustomer');
    const phone = document.getElementById('invModalPhone');
    const method = document.getElementById('invModalMethod');
    const dateEl = document.getElementById('invModalDate');

    if (title) title.textContent = `فاتورة رقم: ${inv.invoiceNumber}`;
    if (sub) sub.textContent = inv.type === 'sale_return' ? 'مرتجع مبيعات' : 'فاتورة مبيعات معتمدة';
    if (cust) cust.textContent = contact ? contact.name : (inv.contactName || 'عميل نقدي');
    if (phone) phone.textContent = contact?.phone || inv.contactPhone || 'غير مسجل';
    if (method) method.textContent = inv.paymentMethod === 'cash' ? 'نقداً (كاش)' : inv.paymentMethod === 'credit' ? 'آجل / دين' : inv.paymentMethod;
    if (dateEl) dateEl.textContent = new Date(inv.createdAt).toLocaleString('ar-EG');

    // Totals banner
    const subtotalEl = document.getElementById('invModalSubtotal');
    const discEl = document.getElementById('invModalDiscount');
    const vatEl = document.getElementById('invModalVat');
    const finalEl = document.getElementById('invModalFinal');

    if (subtotalEl) subtotalEl.textContent = `${inv.subtotal.toFixed(2)} EGP`;
    if (discEl) discEl.textContent = `-${inv.discountAmount.toFixed(2)} EGP`;
    if (vatEl) vatEl.textContent = `+${(inv.taxVat14 || 0).toFixed(2)} EGP`;
    if (finalEl) finalEl.textContent = `${inv.finalAmount.toFixed(2)} EGP`;

    // Items table
    const itemsTbody = document.getElementById('invModalItemsBody');
    if (itemsTbody) {
      itemsTbody.innerHTML = '';
      (data.items || []).forEach((item) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td style="font-weight:700;">
            ${item.productName}
            ${item.productBarcode ? `<span style="display:block; font-size:0.7rem; color:var(--text-dim); font-family:'JetBrains Mono',monospace;">[${item.productBarcode}]</span>` : ''}
          </td>
          <td class="price-text">${item.unitPrice.toFixed(2)} EGP</td>
          <td style="text-align:center; font-family:'JetBrains Mono',monospace; font-weight:700;">x${item.quantity}</td>
          <td class="price-text" style="color:var(--accent-emerald);">${item.totalPrice.toFixed(2)} EGP</td>
          <td>${item.serialNumber ? `<span class="serial-badge">${item.serialNumber}</span>` : '<span style="color:var(--text-dim);">-</span>'}</td>
        `;
        itemsTbody.appendChild(tr);
      });
    }

    if (modal) modal.classList.add('active');
  } catch (err) {
    showToast('خطأ أثناء جلب تفاصيل الفاتورة', 'error');
  }
}

function closeSaleInvoiceDetails() {
  const modal = document.getElementById('saleInvoiceDetailsModal');
  if (modal) modal.classList.remove('active');
}

function reprintCurrentModalInvoice(format) {
  if (!currentViewingInvoiceData?.invoice) return;
  const targetFormat = format || appSettingsCache.default_print_format || 'thermal';
  printInvoiceDocument(currentViewingInvoiceData.invoice.id, targetFormat);
}

function whatsappCurrentModalInvoice() {
  if (!currentViewingInvoiceData?.invoice) return;
  sendWhatsappForInvoice(currentViewingInvoiceData.invoice.id);
}

function startReturnForCurrentModalInvoice() {
  if (!currentViewingInvoiceData?.invoice) return;
  const id = currentViewingInvoiceData.invoice.id;
  closeSaleInvoiceDetails();
  openSalesReturnModal(id);
}

function editCurrentModalInvoice() {
  if (!currentViewingInvoiceData?.invoice) return;
  const id = currentViewingInvoiceData.invoice.id;
  closeSaleInvoiceDetails();
  openEditSaleInvoiceModal(id);
}

function deleteCurrentModalInvoice() {
  if (!currentViewingInvoiceData?.invoice) return;
  const inv = currentViewingInvoiceData.invoice;
  const contact = currentViewingInvoiceData.contact;
  promptDeleteInvoice(inv.id, inv.invoiceNumber, inv.finalAmount, contact?.name || inv.contactName || 'عميل نقدي');
}

// -------------------------------------------------------------
// DELETE INVOICE CONFIRMATION & EXECUTION
// -------------------------------------------------------------
let pendingDeleteInvoiceId = null;
let pendingDeleteInvoiceNumber = '';

function promptDeleteInvoice(invoiceId, invoiceNumber, finalAmount, contactName) {
  pendingDeleteInvoiceId = invoiceId;
  pendingDeleteInvoiceNumber = invoiceNumber;

  const modal = document.getElementById('confirmDeleteInvoiceModal');
  const numEl = document.getElementById('deleteModalInvNumber');
  const amtEl = document.getElementById('deleteModalInvAmount');
  const custEl = document.getElementById('deleteModalInvCustomer');

  if (numEl) numEl.textContent = invoiceNumber;
  if (amtEl) amtEl.textContent = `${Number(finalAmount || 0).toFixed(2)} EGP`;
  if (custEl) custEl.textContent = contactName || 'عميل نقدي';

  if (modal) modal.classList.add('active');
}

function closeConfirmDeleteModal() {
  const modal = document.getElementById('confirmDeleteInvoiceModal');
  if (modal) modal.classList.remove('active');
  pendingDeleteInvoiceId = null;
  pendingDeleteInvoiceNumber = '';
}

async function executeDeleteInvoice() {
  if (!pendingDeleteInvoiceId) return;

  const btn = document.getElementById('btnExecuteDeleteInvoice');
  const originalText = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span>⏳</span> جاري الحذف واسترجاع المخزون...';
  }

  try {
    const res = await fetch(`/api/invoices/${pendingDeleteInvoiceId}/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const data = await res.json();
    if (!data.success) {
      showToast(`فشل حذف الفاتورة: ${data.error || 'خطأ غير معروف'}`, 'error');
      return;
    }

    showToast(`✅ تم حذف الفاتورة ${pendingDeleteInvoiceNumber} واسترجاع محتوياتها للمخزن بنجاح`, 'success');
    closeConfirmDeleteModal();
    closeSaleInvoiceDetails();
    loadSalesInvoices();
    if (typeof loadInventory === 'function') loadInventory();
    if (typeof loadQuickProducts === 'function') loadQuickProducts();
  } catch (err) {
    console.error('Delete invoice error:', err);
    showToast('تعذر الاتصال بالسيرفر لحذف الفاتورة', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalText;
    }
  }
}

// -------------------------------------------------------------
// EDIT INVOICE MODAL & LOGIC
// -------------------------------------------------------------
let editingInvoiceId = null;
let editingInvoiceData = null;
let editingInvoiceItems = [];

async function openEditSaleInvoiceModal(invoiceId) {
  try {
    const res = await fetch(`/api/invoices/${invoiceId}`);
    const data = await res.json();
    if (!data.success || !data.invoice) {
      showToast('تعذر العثور على بيانات الفاتورة للتعديل', 'error');
      return;
    }

    if (data.invoice.type !== 'sale') {
      showToast('لا يمكن تعديل فواتير المرتجعات، التعديل متاح فقط لفواتير البيع.', 'warning');
      return;
    }

    editingInvoiceId = invoiceId;
    editingInvoiceData = data.invoice;
    editingInvoiceItems = (data.items || []).map((item) => ({
      productId: item.productId,
      productName: item.productName || 'صنف',
      productBarcode: item.productBarcode || '',
      hasSerial: Boolean(item.hasSerial),
      quantity: Number(item.quantity) || 1,
      unitPrice: Number(item.unitPrice) || 0,
      totalPrice: Number(item.totalPrice) || 0,
      serialNumber: item.serialNumber || '',
    }));

    const numBadge = document.getElementById('editInvNumberBadge');
    if (numBadge) numBadge.textContent = data.invoice.invoiceNumber;

    const notesInput = document.getElementById('editInvNotes');
    if (notesInput) notesInput.value = data.invoice.notes || '';

    const discInput = document.getElementById('editInvDiscountInput');
    if (discInput) discInput.value = data.invoice.discountAmount || 0;

    const vatCheckbox = document.getElementById('editInvVat14Checkbox');
    if (vatCheckbox) vatCheckbox.checked = (data.invoice.taxVat14 || 0) > 0;

    const methodSelect = document.getElementById('editInvPaymentMethod');
    if (methodSelect) methodSelect.value = data.invoice.paymentMethod || 'cash';

    const paidInput = document.getElementById('editInvPaidInput');
    if (paidInput) paidInput.value = data.invoice.paidAmount ?? data.invoice.finalAmount;

    await populateEditInvoiceCustomers(data.invoice.contactId);

    renderEditInvItems();
    recalcEditInvoiceTotals();

    const modal = document.getElementById('editSaleInvoiceModal');
    if (modal) modal.classList.add('active');
  } catch (err) {
    console.error('Error opening edit invoice modal:', err);
    showToast('خطأ أثناء تحميل بيانات الفاتورة للتعديل', 'error');
  }
}

async function populateEditInvoiceCustomers(selectedContactId) {
  const select = document.getElementById('editInvCustomerSelect');
  if (!select) return;
  select.innerHTML = '<option value="">عميل نقدي (بدون حساب)</option>';

  try {
    const res = await fetch('/api/contacts?type=customer');
    const data = await res.json();
    if (data.success && Array.isArray(data.contacts)) {
      data.contacts.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `${c.name} (${c.phone || 'بدون هاتف'})`;
        if (selectedContactId && c.id === selectedContactId) {
          opt.selected = true;
        }
        select.appendChild(opt);
      });
    }
  } catch (e) {
    console.warn('Failed to load customers for edit invoice:', e);
  }
}

function closeEditSaleInvoiceModal() {
  const modal = document.getElementById('editSaleInvoiceModal');
  if (modal) modal.classList.remove('active');
  editingInvoiceId = null;
  editingInvoiceData = null;
  editingInvoiceItems = [];
  const sugg = document.getElementById('editInvProductSuggestions');
  if (sugg) sugg.style.display = 'none';
}

function renderEditInvItems() {
  const tbody = document.getElementById('editInvItemsBody');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (editingInvoiceItems.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:25px; color:var(--text-dim);">لا توجد أصناف في الفاتورة! استخدم شريط البحث أعلاه لإضافة صنف.</td></tr>';
    return;
  }

  editingInvoiceItems.forEach((item, index) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <span style="font-weight:700; display:block;">${item.productName}</span>
        ${item.productBarcode ? `<span style="font-size:0.7rem; color:var(--text-dim); font-family:'JetBrains Mono',monospace;">[${item.productBarcode}]</span>` : ''}
      </td>
      <td>
        <input type="number" min="0" step="any" class="form-control pos-input-field edit-item-price-input" value="${item.unitPrice}" style="padding:4px 8px; font-size:0.85rem; font-family:'JetBrains Mono',monospace; width:95px;" oninput="updateEditInvItemPrice(${index}, this.value)">
      </td>
      <td style="text-align: center;">
        <div style="display:inline-flex; align-items:center; gap:3px;">
          <button type="button" class="btn-sub" style="padding:2px 7px; font-size:0.8rem;" onclick="changeEditInvItemQty(${index}, -1)">-</button>
          <input type="number" min="1" step="any" class="form-control pos-input-field edit-item-qty-input" value="${item.quantity}" style="width:55px; text-align:center; padding:4px 2px; font-size:0.85rem; font-family:'JetBrains Mono',monospace;" oninput="setEditInvItemQty(${index}, this.value)">
          <button type="button" class="btn-sub" style="padding:2px 7px; font-size:0.8rem;" onclick="changeEditInvItemQty(${index}, 1)">+</button>
        </div>
      </td>
      <td class="price-text" style="color:var(--accent-emerald); font-weight:700;">
        ${(item.quantity * item.unitPrice).toFixed(2)} EGP
      </td>
      <td>
        ${item.hasSerial 
          ? `<input type="text" class="form-control pos-input-field edit-item-serial-input" value="${item.serialNumber || ''}" placeholder="سيريال..." style="padding:4px 8px; font-size:0.78rem; font-family:'JetBrains Mono',monospace; width:115px;" oninput="setEditInvItemSerial(${index}, this.value)">`
          : '<span style="color:var(--text-dim); font-size:0.75rem;">-</span>'}
      </td>
      <td style="text-align: center;">
        <button type="button" class="btn-action btn-action-red" onclick="removeEditInvItem(${index})" title="حذف الصنف من الفاتورة">🗑️</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function changeEditInvItemQty(index, delta) {
  if (!editingInvoiceItems[index]) return;
  const newQty = Math.max(1, (editingInvoiceItems[index].quantity || 1) + delta);
  editingInvoiceItems[index].quantity = newQty;
  editingInvoiceItems[index].totalPrice = newQty * editingInvoiceItems[index].unitPrice;
  renderEditInvItems();
  recalcEditInvoiceTotals();
}

function setEditInvItemQty(index, val) {
  if (!editingInvoiceItems[index]) return;
  const q = Math.max(1, parseFloat(val) || 1);
  editingInvoiceItems[index].quantity = q;
  editingInvoiceItems[index].totalPrice = q * editingInvoiceItems[index].unitPrice;
  recalcEditInvoiceTotals();
}

function updateEditInvItemPrice(index, val) {
  if (!editingInvoiceItems[index]) return;
  const p = Math.max(0, parseFloat(val) || 0);
  editingInvoiceItems[index].unitPrice = p;
  editingInvoiceItems[index].totalPrice = editingInvoiceItems[index].quantity * p;
  recalcEditInvoiceTotals();
}

function setEditInvItemSerial(index, val) {
  if (!editingInvoiceItems[index]) return;
  editingInvoiceItems[index].serialNumber = (val || '').trim();
}

function removeEditInvItem(index) {
  editingInvoiceItems.splice(index, 1);
  renderEditInvItems();
  recalcEditInvoiceTotals();
}

async function handleEditInvProductSearch(query) {
  const cleanQ = (query || '').trim().toLowerCase();
  const dropdown = document.getElementById('editInvProductSuggestions');
  if (!dropdown) return;

  if (cleanQ.length === 0) {
    dropdown.style.display = 'none';
    dropdown.innerHTML = '';
    return;
  }

  let pool = cachedProducts || [];
  if (pool.length === 0) {
    try {
      const res = await fetch('/api/products');
      const data = await res.json();
      if (data.success && data.products) {
        cachedProducts = data.products;
        pool = cachedProducts;
      }
    } catch {}
  }

  const matched = pool.filter((p) => {
    const n = (p.name || '').toLowerCase();
    const b = (p.barcode || '').toLowerCase();
    const s = (p.sku || '').toLowerCase();
    return n.includes(cleanQ) || b.includes(cleanQ) || s.includes(cleanQ);
  }).slice(0, 8);

  if (matched.length === 0) {
    dropdown.innerHTML = '<div style="padding:10px 14px; color:var(--text-dim); font-size:0.8rem;">لا توجد أصناف مطابقة</div>';
    dropdown.style.display = 'block';
    return;
  }

  dropdown.innerHTML = '';
  matched.forEach((p) => {
    const div = document.createElement('div');
    div.style.padding = '8px 12px';
    div.style.cursor = 'pointer';
    div.style.display = 'flex';
    div.style.justifyContent = 'space-between';
    div.style.alignItems = 'center';
    div.style.borderBottom = '1px solid rgba(255,255,255,0.06)';
    div.innerHTML = `
      <div>
        <strong style="color:#fff; font-size:0.82rem; display:block;">${p.name}</strong>
        <span style="font-size:0.7rem; color:var(--text-dim); font-family:'JetBrains Mono',monospace;">كود: ${p.barcode || 'لا يوجد'} • ${p.isService ? '🛠️ خدمة (∞)' : `المخزن: ${p.stockQuantity}`}</span>
      </div>
      <span style="color:var(--accent-emerald); font-weight:800; font-family:'JetBrains Mono',monospace; font-size:0.85rem;">${p.sellPriceRetail.toFixed(2)} EGP</span>
    `;
    div.onmouseenter = () => { div.style.background = 'rgba(6,182,212,0.15)'; };
    div.onmouseleave = () => { div.style.background = 'transparent'; };
    div.onclick = () => {
      addEditInvProduct(p);
      dropdown.style.display = 'none';
      const searchInp = document.getElementById('editInvSearchProduct');
      if (searchInp) searchInp.value = '';
    };
    dropdown.appendChild(div);
  });
  dropdown.style.display = 'block';
}

function addEditInvProduct(prod) {
  const existing = editingInvoiceItems.find((i) => i.productId === prod.id && !prod.hasSerial);
  if (existing) {
    existing.quantity += 1;
    existing.totalPrice = existing.quantity * existing.unitPrice;
  } else {
    editingInvoiceItems.push({
      productId: prod.id,
      productName: prod.name,
      productBarcode: prod.barcode || '',
      hasSerial: Boolean(prod.hasSerial),
      quantity: 1,
      unitPrice: prod.sellPriceRetail || 0,
      totalPrice: prod.sellPriceRetail || 0,
      serialNumber: '',
    });
  }
  renderEditInvItems();
  recalcEditInvoiceTotals();
}

function recalcEditInvoiceTotals() {
  const subtotal = editingInvoiceItems.reduce((acc, item) => acc + (item.quantity * item.unitPrice), 0);
  const subtotalEl = document.getElementById('editInvSubtotalDisplay');
  if (subtotalEl) subtotalEl.textContent = `${subtotal.toFixed(2)} EGP`;

  const discInput = document.getElementById('editInvDiscountInput');
  const discount = Math.max(0, parseFloat(discInput ? discInput.value : 0) || 0);

  const taxable = Math.max(0, subtotal - discount);
  const vatCheckbox = document.getElementById('editInvVat14Checkbox');
  const vat14 = (vatCheckbox && vatCheckbox.checked) ? Number((taxable * 0.14).toFixed(2)) : 0;

  const finalAmount = Number((taxable + vat14).toFixed(2));
  const finalEl = document.getElementById('editInvFinalAmountDisplay');
  if (finalEl) finalEl.textContent = `${finalAmount.toFixed(2)} EGP`;

  const paidInput = document.getElementById('editInvPaidInput');
  let paid = parseFloat(paidInput ? paidInput.value : 0);
  if (isNaN(paid)) paid = finalAmount;

  const remaining = Math.max(0, Number((finalAmount - paid).toFixed(2)));
  const remEl = document.getElementById('editInvRemainingDisplay');
  if (remEl) {
    remEl.textContent = `${remaining.toFixed(2)} EGP`;
    remEl.style.color = remaining > 0 ? 'var(--accent-amber)' : 'var(--text-dim)';
  }
}

async function saveEditedInvoice() {
  if (!editingInvoiceId) return;

  if (editingInvoiceItems.length === 0) {
    showToast('لا يمكن حفظ الفاتورة بدون أي أصناف!', 'warning');
    return;
  }

  for (const item of editingInvoiceItems) {
    if (item.hasSerial && !item.serialNumber) {
      showToast(`الصنف [${item.productName}] يتطلب إدخال السيريال / IMEI.`, 'warning');
      return;
    }
  }

  const btn = document.getElementById('btnSaveEditedInvoice');
  const originalText = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span>⏳</span> جاري حفظ التعديلات وتحديث المخزن...';
  }

  const custSelect = document.getElementById('editInvCustomerSelect');
  const contactId = custSelect ? custSelect.value || null : null;

  const methodSelect = document.getElementById('editInvPaymentMethod');
  const paymentMethod = methodSelect ? methodSelect.value : 'cash';

  const notesInput = document.getElementById('editInvNotes');
  const notes = notesInput ? notesInput.value.trim() : null;

  const discInput = document.getElementById('editInvDiscountInput');
  const discountAmount = Math.max(0, parseFloat(discInput ? discInput.value : 0) || 0);

  const vatCheckbox = document.getElementById('editInvVat14Checkbox');
  const applyVat14 = vatCheckbox ? vatCheckbox.checked : false;

  const paidInput = document.getElementById('editInvPaidInput');
  const paidAmount = parseFloat(paidInput ? paidInput.value : 0);

  const payload = {
    contactId,
    paymentMethod,
    discountAmount,
    applyVat14,
    paidAmount,
    notes,
    items: editingInvoiceItems.map((i) => ({
      productId: i.productId,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      serialNumber: i.serialNumber || undefined,
    })),
  };

  try {
    const res = await fetch(`/api/invoices/${editingInvoiceId}/update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!data.success) {
      showToast(`خطأ أثناء حفظ تعديل الفاتورة: ${data.error || 'خطأ غير معروف'}`, 'error');
      return;
    }

    showToast(`✅ تم حفظ تعديلات الفاتورة وتحديث أرصدة المخزن بنجاح`, 'success');
    closeEditSaleInvoiceModal();
    closeSaleInvoiceDetails();
    loadSalesInvoices();
    if (typeof loadInventory === 'function') loadInventory();
    if (typeof loadQuickProducts === 'function') loadQuickProducts();
  } catch (err) {
    console.error('Error saving edited invoice:', err);
    showToast('تعذر الاتصال بالسيرفر لحفظ التعديلات', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalText;
    }
  }
}

async function reprintThermalInvoice(invoiceId, format) {
  const targetFormat = format || appSettingsCache.default_print_format || 'thermal';
  await printInvoiceDocument(invoiceId, targetFormat);
}

async function printCompletedInvoice(format) {
  if (!lastCompletedInvoiceId) {
    showToast('لا توجد فاتورة مكتملة للطباعة', 'warning');
    return;
  }
  const targetFormat = format || appSettingsCache.default_print_format || 'thermal';
  await printInvoiceDocument(lastCompletedInvoiceId, targetFormat);
}

// -------------------------------------------------------------
// Professional Invoice Printing Engine (A4, A5, and Thermal)
// -------------------------------------------------------------

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function tafqeetArabic(num) {
  num = Number(num) || 0;
  const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة',
    'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const hundreds = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

  function convertGroup(n) {
    if (n === 0) return '';
    let res = '';
    const h = Math.floor(n / 100);
    const rem = n % 100;
    if (h > 0) res += hundreds[h];
    if (rem > 0) {
      if (res) res += ' و';
      if (rem < 20) {
        res += ones[rem];
      } else {
        const o = rem % 10;
        const t = Math.floor(rem / 10);
        if (o > 0) res += ones[o] + ' و';
        res += tens[t];
      }
    }
    return res;
  }

  const intPart = Math.floor(num);
  const fracPart = Math.round((num - intPart) * 100);

  if (intPart === 0 && fracPart === 0) return 'فقط صفر جنيه مصري لا غير';

  let result = '';
  const millions = Math.floor(intPart / 1000000);
  const thousands = Math.floor((intPart % 1000000) / 1000);
  const remainder = intPart % 1000;

  if (millions > 0) {
    if (millions === 1) result += 'مليون';
    else if (millions === 2) result += 'مليونان';
    else if (millions >= 3 && millions <= 10) result += convertGroup(millions) + ' ملايين';
    else result += convertGroup(millions) + ' مليون';
  }

  if (thousands > 0) {
    if (result) result += ' و';
    if (thousands === 1) result += 'ألف';
    else if (thousands === 2) result += 'ألفان';
    else if (thousands >= 3 && thousands <= 10) result += convertGroup(thousands) + ' آلاف';
    else result += convertGroup(thousands) + ' ألف';
  }

  if (remainder > 0) {
    if (result) result += ' و';
    result += convertGroup(remainder);
  }

  let finalStr = 'فقط ' + result + ' جنيه مصري';
  if (fracPart > 0) {
    finalStr += ' و' + convertGroup(fracPart) + ' قرشاً';
  }
  return finalStr + ' لا غير';
}

function generateSvgQr(text, size = 110) {
  const matrixSize = 29;
  const matrix = Array.from({ length: matrixSize }, () => Array(matrixSize).fill(false));

  const drawFinder = (startRow, startCol) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        if (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)) {
          matrix[startRow + r][startCol + c] = true;
        }
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, matrixSize - 7);
  drawFinder(matrixSize - 7, 0);

  for (let i = 8; i < matrixSize - 8; i++) {
    if (i % 2 === 0) {
      matrix[6][i] = true;
      matrix[i][6] = true;
    }
  }

  const alignR = matrixSize - 7;
  const alignC = matrixSize - 7;
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      if (Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0)) {
        matrix[alignR + r][alignC + c] = true;
      }
    }
  }

  let hashVal = 0;
  for (let i = 0; i < text.length; i++) {
    hashVal = ((hashVal << 5) - hashVal + text.charCodeAt(i)) & 0xffffffff;
  }
  let seed = Math.abs(hashVal);

  for (let r = 9; r < matrixSize - 8; r++) {
    for (let c = 9; c < matrixSize - 8; c++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      matrix[r][c] = (seed % 3) === 0;
    }
  }

  let paths = '';
  const cell = (size / matrixSize).toFixed(2);
  for (let r = 0; r < matrixSize; r++) {
    for (let c = 0; c < matrixSize; c++) {
      if (matrix[r][c]) {
        paths += `<rect x="${(c * cell).toFixed(1)}" y="${(r * cell).toFixed(1)}" width="${cell}" height="${cell}" fill="#0f172a"/>`;
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" shape-rendering="crispEdges" style="background:#ffffff; border:1px solid #cbd5e1; border-radius:4px; padding:2px;">${paths}</svg>`;
}

function generateInvoiceHtml(invoice, items, contact, format = 'a4', settingsOverride = null) {
  const cfg = settingsOverride ? { ...appSettingsCache, ...settingsOverride } : appSettingsCache;
  const storeName = escapeHtml(cfg.store_name || 'كويزلينك ستور للتجارة');
  const primaryPhone = String(cfg.store_phone || '').trim();
  let extraPhonesArr = [];
  if (Array.isArray(cfg.store_extra_phones)) {
    extraPhonesArr = cfg.store_extra_phones;
  } else if (typeof cfg.store_extra_phones === 'string' && cfg.store_extra_phones.trim()) {
    try {
      const parsed = JSON.parse(cfg.store_extra_phones);
      if (Array.isArray(parsed)) extraPhonesArr = parsed;
    } catch {
      extraPhonesArr = cfg.store_extra_phones.split(/[,،\n]/);
    }
  }
  const allPhones = [primaryPhone, ...extraPhonesArr]
    .map((p) => String(p || '').trim())
    .filter(Boolean);
  const storePhone = escapeHtml(allPhones.length > 0 ? allPhones.join(' / ') : '01009876543');
  const storeAddress = escapeHtml(cfg.store_address || 'القاهرة، جمهورية مصر العربية');
  const taxNumber = escapeHtml(cfg.tax_number || '');
  const taxBranch = escapeHtml(cfg.tax_branch || cfg.branch_code || '');
  const currency = escapeHtml(cfg.currency || 'EGP');
  const printerWidth = cfg.printer_width === '58mm' ? '58mm' : '80mm';
  const is58 = printerWidth === '58mm';
  const etaEnabled = cfg.enable_eta_receipts !== 'false' && cfg.enable_eta_receipts !== false;
  const receiptFooter = escapeHtml(cfg.receipt_footer || 'البضاعة المباعة ترد وتستبدل خلال 14 يوماً وفق قانون حماية المستهلك');

  // v1.4.14: Invoice Designer Studio options (Templates, Brand Color, Custom Logo, Optional Tax/Title/Signatures)
  const invStyle = ['classic', 'modern', 'minimal', 'bold'].includes(cfg.invoice_style) ? cfg.invoice_style : 'classic';
  const rawAccent = String(cfg.invoice_accent_color || '#0f172a').trim();
  const accentColor = /^#[0-9a-fA-F]{3,8}$/.test(rawAccent) ? rawAccent : '#0f172a';
  const logoData = typeof cfg.invoice_logo_data === 'string' && cfg.invoice_logo_data.startsWith('data:image/') ? cfg.invoice_logo_data : '';
  const logoPos = ['right', 'center', 'left'].includes(cfg.invoice_logo_position) ? cfg.invoice_logo_position : 'right';
  const logoSizeKey = ['sm', 'md', 'lg'].includes(cfg.invoice_logo_size) ? cfg.invoice_logo_size : 'md';
  const showTitleBadge = cfg.invoice_show_title_badge !== 'false' && cfg.invoice_show_title_badge !== false;
  const customInvoiceTitle = escapeHtml(String(cfg.invoice_custom_title || '').trim());
  const showTaxInfo = cfg.invoice_show_tax_info !== 'false' && cfg.invoice_show_tax_info !== false;
  const showSignatures = cfg.invoice_show_signatures !== 'false' && cfg.invoice_show_signatures !== false;
  const showTafqeet = cfg.invoice_show_tafqeet !== 'false' && cfg.invoice_show_tafqeet !== false;
  const showBarcode = cfg.invoice_show_barcode !== 'false' && cfg.invoice_show_barcode !== false;
  const showPoweredBy = cfg.invoice_show_powered_by !== 'false' && cfg.invoice_show_powered_by !== false;

  const logoPxA4 = logoSizeKey === 'sm' ? 42 : logoSizeKey === 'lg' ? 84 : 62;
  const logoPxA5 = logoSizeKey === 'sm' ? 32 : logoSizeKey === 'lg' ? 62 : 46;
  const logoPxThermal = logoSizeKey === 'sm' ? 34 : logoSizeKey === 'lg' ? 68 : 50;

  const custName = escapeHtml(contact?.name || invoice.contactName || 'عميل نقدي');
  const custPhone = escapeHtml(contact?.phone || invoice.contactPhone || '-');
  const custAddress = escapeHtml(contact?.address || '-');
  const custTaxId = escapeHtml(contact?.taxId || '-');

  const invNumber = escapeHtml(invoice.invoiceNumber || 'INV-0000');
  const invDate = new Date(invoice.createdAt || Date.now()).toLocaleString('ar-EG');
  const methodStr = invoice.paymentMethod === 'cash' ? 'نقداً (كاش)' : invoice.paymentMethod === 'credit' ? 'آجل (دين)' : invoice.paymentMethod === 'vodafone_cash' ? 'محفظة إلكترونية' : 'دفع إلكتروني';

  const subtotal = Number(invoice.subtotal || 0).toFixed(2);
  const discount = Number(invoice.discountAmount || 0).toFixed(2);
  const vat = Number(invoice.taxVat14 || 0).toFixed(2);
  const finalAmount = Number(invoice.finalAmount || 0).toFixed(2);
  const paidAmount = Number(invoice.paidAmount !== undefined ? invoice.paidAmount : invoice.finalAmount || 0).toFixed(2);
  const remaining = Number(invoice.remainingAmount || 0).toFixed(2);
  const tafqeetText = tafqeetArabic(invoice.finalAmount || 0);

  const qrPayload = `Seller:${storeName}|Tax:${taxNumber}|Inv:${invNumber}|Date:${invDate}|Total:${finalAmount}|VAT:${vat}`;
  const qrSvg = generateSvgQr(qrPayload, format === 'a4' ? 115 : format === 'a5' ? 90 : 100);

  // Generate table rows safely
  let itemsHtml = '';
  (items || []).forEach((item, index) => {
    const pName = escapeHtml(item.productName || item.product?.name || 'صنف غير محدد');
    const pBarcode = escapeHtml(item.productBarcode || item.product?.barcode || '');
    const uLabel = escapeHtml(item.unitLabel || '');
    const sn = escapeHtml(item.serialNumber || '');
    const qty = item.quantity || 1;
    const price = Number(item.unitPrice || 0).toFixed(2);
    const lineTotal = Number(item.totalPrice !== undefined ? item.totalPrice : qty * item.unitPrice).toFixed(2);

    itemsHtml += `
      <tr>
        <td style="text-align: center; font-weight: 700;">${index + 1}</td>
        <td>
          <div style="font-weight: 800; font-size: ${format === 'a5' ? '11px' : '12.5px'}; color: #0f172a;">${pName}${uLabel ? ` <span style="font-size:10px; font-weight:700; color:#0f766e; background:#ccfbf1; padding:1px 5px; border-radius:3px;">${uLabel}</span>` : ''}</div>
          ${showBarcode && pBarcode ? `<span style="font-size: 10px; color: #64748b; font-family: monospace;">[${pBarcode}]</span>` : ''}
          ${sn ? `<div style="margin-top: 2px;"><span style="background: #e2e8f0; color: #1e293b; padding: 1px 6px; border-radius: 3px; font-size: 10px; font-family: monospace; font-weight: 700;">S/N: ${sn}</span></div>` : ''}
        </td>
        <td style="text-align: center; font-weight: 800; font-family: monospace;">${qty}</td>
        <td style="text-align: left; font-family: monospace; font-weight: 700;">${price}</td>
        <td style="text-align: left; font-family: monospace; font-weight: 800; color: #047857;">${lineTotal}</td>
      </tr>
    `;
  });

  if (format === 'thermal') {
    const thermalLogoAlign = logoPos === 'left' ? 'flex-end' : logoPos === 'right' ? 'flex-start' : 'center';
    const thermalHeaderBorder = invStyle === 'modern' || invStyle === 'bold' ? `border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 6px;` : '';
    // 80mm / 58mm POS Receipt Layout
    return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>${invNumber}</title>
  <style>
    @page { size: ${printerWidth} auto; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Courier New', Courier, monospace; }
    body { background: #fff; color: #000; direction: rtl; text-align: center; padding: ${is58 ? '6px 4px' : '8px 6px'}; font-size: ${is58 ? '10px' : '12px'}; line-height: 1.35; }
    .thermal-logo-wrap { display: flex; justify-content: ${thermalLogoAlign}; margin-bottom: 5px; }
    .thermal-logo-wrap img { max-height: ${logoPxThermal}px; max-width: 85%; object-fit: contain; }
    .store-name { font-size: ${is58 ? '13.5px' : '16px'}; font-weight: 900; margin-bottom: 2px; }
    .meta-line { font-size: ${is58 ? '9.5px' : '11px'}; margin-bottom: 2px; }
    .divider { border-bottom: ${invStyle === 'bold' ? '2px solid #000' : '1px dashed #000'}; margin: 6px 0; }
    .table-thermal { width: 100%; border-collapse: collapse; font-size: ${is58 ? '9.5px' : '11px'}; text-align: right; }
    .table-thermal th { border-bottom: 1.5px solid #000; padding: 3px 0; font-weight: 900; }
    .table-thermal td { padding: 4px 0; vertical-align: top; }
    .total-row { display: flex; justify-content: space-between; font-size: ${is58 ? '10px' : '12px'}; margin: 3px 0; }
    .final-row { font-size: ${is58 ? '12.5px' : '15px'}; font-weight: 900; border-top: 1.5px solid #000; border-bottom: 1.5px solid #000; padding: 4px 0; margin: 5px 0; }
    .qr-box { display: flex; flex-direction: column; align-items: center; gap: 3px; margin: 8px 0; }
    .footer-note { font-size: ${is58 ? '9px' : '10px'}; margin-top: 6px; }
  </style>
</head>
<body>
  <div style="${thermalHeaderBorder}">
    ${logoData ? `<div class="thermal-logo-wrap"><img src="${logoData}" alt="Logo" /></div>` : ''}
    <div class="store-name">${storeName}</div>
    <div class="meta-line">${storeAddress}</div>
    <div class="meta-line">هاتف: ${storePhone}</div>
    ${showTaxInfo && (taxNumber || taxBranch) ? `<div class="meta-line">${taxNumber ? `رقم ضريبي: ${taxNumber}` : ''}${taxNumber && taxBranch ? ' • ' : ''}${taxBranch ? `فرع: ${taxBranch}` : ''}</div>` : ''}
  </div>
  <div class="divider"></div>
  <div class="total-row"><span>رقم الفاتورة:</span><b>${invNumber}</b></div>
  <div class="total-row"><span>التاريخ:</span><span>${invDate}</span></div>
  <div class="total-row"><span>العميل:</span><span>${custName}</span></div>
  <div class="total-row"><span>طريقة الدفع:</span><span>${methodStr}</span></div>
  <div class="divider"></div>
  <table class="table-thermal">
    <thead>
      <tr>
        <th style="width:50%;">الصنف</th>
        <th style="text-align:center; width:15%;">الكمية</th>
        <th style="text-align:left; width:35%;">الإجمالي</th>
      </tr>
    </thead>
    <tbody>
      ${(items || []).map(i => `
        <tr>
          <td>
            <b>${escapeHtml(i.productName || i.product?.name || '')}</b>
            ${i.unitLabel ? `<br><small style="font-size:9px;">[${escapeHtml(i.unitLabel)}]</small>` : ''}
            ${showBarcode && (i.productBarcode || i.product?.barcode) ? `<br><small style="font-size:8.5px;">#${escapeHtml(i.productBarcode || i.product?.barcode)}</small>` : ''}
            ${i.serialNumber ? `<br><small style="font-size:9px;">[S/N: ${escapeHtml(i.serialNumber)}]</small>` : ''}
          </td>
          <td style="text-align:center;">${i.quantity || 1}</td>
          <td style="text-align:left; font-weight:bold;">${Number(i.totalPrice || (i.quantity || 1) * (i.unitPrice || 0)).toFixed(2)}</td>
        </tr>
      `).join('')}
    </tbody>
  </table>
  <div class="divider"></div>
  <div class="total-row"><span>المجموع الفرعي:</span><span>${subtotal} ${currency}</span></div>
  ${Number(discount) > 0 ? `<div class="total-row"><span>الخصم:</span><span>-${discount} ${currency}</span></div>` : ''}
  ${Number(vat) > 0 ? `<div class="total-row"><span>ضريبة القيمة المضافة (14%):</span><span>+${vat} ${currency}</span></div>` : ''}
  <div class="total-row final-row"><span>الصافي المطلوب:</span><span>${finalAmount} ${currency}</span></div>
  <div class="total-row"><span>المدفوع:</span><span>${paidAmount} ${currency}</span></div>
  <div class="total-row"><span>الباقي / المتبقي:</span><span>${remaining} ${currency}</span></div>
  <div class="divider"></div>
  ${etaEnabled ? `<div class="qr-box">${qrSvg}<span style="font-size:8.5px; color:#333;">ETA TLV E-Receipt Verified</span></div>` : ''}
  <div class="footer-note">${receiptFooter}</div>
  ${showPoweredBy ? `<div style="font-size:9px; color:#444; margin-top:4px;">Powered by QuazLink POS & ERP</div>` : ''}
</body>
</html>`;
  }

  // A4 and A5 Professional Vector ERP Templates (4 selectable design styles + Logo Placement + Brand Color)
  const isA4 = format === 'a4';
  const isA5 = format === 'a5';
  const pageMargin = isA4 ? '10mm' : '6mm';
  const pageSize = isA4 ? 'A4 portrait' : 'A5 portrait';
  const baseFontSize = isA4 ? '12px' : '10.5px';
  const titleSize = isA4 ? '20px' : '15px';
  const headerPadding = isA4 ? '16px' : '10px';
  const logoH = isA4 ? logoPxA4 : logoPxA5;

  const isModern = invStyle === 'modern';
  const isMinimal = invStyle === 'minimal';
  const isBold = invStyle === 'bold';

  const wrapperCss = isMinimal
    ? `width: 100%; border: none; border-radius: 0; padding: ${isA4 ? '8px' : '4px'}; background: #fff;`
    : isModern
    ? `width: 100%; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; padding: 0; background: #fff;`
    : isBold
    ? `width: 100%; border: 3px double ${accentColor}; border-radius: 4px; padding: ${headerPadding}; background: #fff;`
    : `width: 100%; border: 1.5px solid ${accentColor}; border-radius: 6px; padding: ${headerPadding}; background: #fff;`;

  const innerPadCss = isModern ? `padding: ${headerPadding};` : '';

  const logoImgHtml = logoData
    ? `<img src="${logoData}" alt="${storeName}" style="max-height:${logoH}px; max-width:${Math.round(logoH * 2.4)}px; object-fit:contain; border-radius:4px; ${isModern ? 'background:#ffffff; padding:3px;' : ''}" />`
    : '';

  const taxInfoParts = [];
  if (taxNumber) taxInfoParts.push(`سجل تجاري / ملف ضريبي: <b>${taxNumber}</b>`);
  if (taxBranch) taxInfoParts.push(`فرع ETA: <b>${taxBranch}</b>`);
  const taxInfoLineHtml = showTaxInfo && taxInfoParts.length > 0
    ? `<div class="store-sub">${taxInfoParts.join(' • ')}</div>`
    : '';

  const storeDetailsHtml = `
    <div>
      <div class="store-title">${!logoData ? '<span>⚡</span> ' : ''}${storeName}</div>
      <div class="store-sub">${storeAddress} • هاتف: <b>${storePhone}</b></div>
      ${taxInfoLineHtml}
    </div>
  `;

  const resolvedTitleAr = customInvoiceTitle || (isA4 ? 'فاتورة ضريبية رسمية' : 'فاتورة مبيعات معتمدة');
  const docBadgeHtml = showTitleBadge
    ? `
    <div class="doc-badge-box">
      <div class="doc-badge-title">${resolvedTitleAr}</div>
      ${!customInvoiceTitle ? `<span class="doc-badge-en">${isA4 ? 'OFFICIAL TAX INVOICE' : 'SALES INVOICE (A5)'}</span>` : ''}
    </div>
  `
    : '';

  let headerInnerHtml = '';
  if (logoPos === 'center') {
    headerInnerHtml = `
      <div class="inv-header inv-header-centered">
        ${logoImgHtml ? `<div style="margin-bottom:6px;">${logoImgHtml}</div>` : ''}
        <div class="store-title" style="justify-content:center;">${!logoData ? '<span>⚡</span> ' : ''}${storeName}</div>
        <div class="store-sub">${storeAddress} • هاتف: <b>${storePhone}</b></div>
        ${taxInfoLineHtml}
        ${docBadgeHtml ? `<div style="margin-top:8px;">${docBadgeHtml}</div>` : ''}
      </div>
    `;
  } else if (logoPos === 'left') {
    headerInnerHtml = `
      <div class="inv-header">
        ${storeDetailsHtml}
        <div style="display:flex; align-items:center; gap:12px;">
          ${docBadgeHtml}
          ${logoImgHtml}
        </div>
      </div>
    `;
  } else {
    headerInnerHtml = `
      <div class="inv-header">
        <div style="display:flex; align-items:center; gap:12px;">
          ${logoImgHtml}
          ${storeDetailsHtml}
        </div>
        ${docBadgeHtml}
      </div>
    `;
  }

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>${invNumber} - ${storeName}</title>
  <style>
    @page { size: ${pageSize}; margin: ${pageMargin}; }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Cairo', 'Segoe UI', Tahoma, Arial, sans-serif; }
    body {
      background: #ffffff;
      color: #0f172a;
      direction: rtl;
      text-align: right;
      font-size: ${baseFontSize};
      line-height: 1.4;
      padding: ${isA4 ? '12mm 10mm' : isA5 ? '8mm 6mm' : '6px'};
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    @media print {
      body { padding: 0 !important; }
    }
    .inv-wrapper { ${wrapperCss} box-sizing: border-box; }
    .inv-body-pad { ${innerPadCss} }

    /* Header Section */
    .inv-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      ${isModern
        ? `background: ${accentColor}; color: #ffffff; padding: ${isA4 ? '18px 20px' : '12px 14px'}; margin-bottom: 0;`
        : isMinimal
        ? `border-bottom: 1.5px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 14px;`
        : isBold
        ? `background: #f1f5f9; border-bottom: 3px solid ${accentColor}; padding: 10px 12px; margin-bottom: 12px; border-radius: 4px;`
        : `border-bottom: 2px solid ${accentColor}; padding-bottom: 12px; margin-bottom: 12px;`}
    }
    .inv-header-centered {
      flex-direction: column;
      text-align: center;
      align-items: center;
    }
    .inv-header-centered .doc-badge-box { text-align: center; }
    .store-title { font-size: ${titleSize}; font-weight: 900; color: ${isModern ? '#ffffff' : accentColor}; margin-bottom: 3px; display: flex; align-items: center; gap: 6px; }
    .store-sub { font-size: ${isA4 ? '11px' : '9.5px'}; color: ${isModern ? 'rgba(255,255,255,0.88)' : '#475569'}; }
    .doc-badge-box { text-align: left; flex-shrink: 0; }
    .doc-badge-title {
      background: ${isModern ? '#ffffff' : isMinimal ? 'transparent' : accentColor};
      color: ${isModern ? accentColor : isMinimal ? accentColor : '#ffffff'};
      ${isMinimal ? `border: 1.5px solid ${accentColor};` : ''}
      padding: 4px 14px;
      border-radius: ${isModern ? '999px' : '4px'};
      font-weight: 900;
      font-size: ${isA4 ? '14px' : '12px'};
      display: inline-block;
    }
    .doc-badge-en { font-size: 9px; font-weight: 700; color: ${isModern ? 'rgba(255,255,255,0.8)' : '#94a3b8'}; display: block; margin-top: 2px; }

    /* Metadata Cards Grid */
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px; }
    .meta-card {
      border: ${isMinimal ? 'none' : isBold ? `1.5px solid ${accentColor}` : '1px solid #cbd5e1'};
      ${isMinimal ? 'border-bottom: 1px solid #e2e8f0; border-radius: 0; background: transparent; padding: 6px 2px;' : `border-radius: ${isModern ? '8px' : '5px'}; padding: 8px 10px; background: #f8fafc;`}
      font-size: ${isA4 ? '11.5px' : '10px'};
    }
    .meta-card-title { font-weight: 900; color: ${accentColor}; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin-bottom: 6px; font-size: ${isA4 ? '12px' : '10.5px'}; }
    .meta-row { display: flex; justify-content: space-between; margin-bottom: 3px; }
    .meta-label { color: #64748b; font-weight: 600; }
    .meta-val { font-weight: 700; color: #0f172a; }

    /* Items Table */
    .items-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: ${isA4 ? '11.5px' : '10px'}; }
    .items-table th {
      background: ${isMinimal ? '#f8fafc' : accentColor};
      color: ${isMinimal ? accentColor : '#ffffff'};
      padding: 6px 8px;
      font-weight: 800;
      border: ${isMinimal ? 'none' : `1px solid ${accentColor}`};
      ${isMinimal ? `border-top: 2px solid ${accentColor}; border-bottom: 1.5px solid ${accentColor};` : ''}
    }
    .items-table td {
      padding: 6px 8px;
      border: ${isMinimal ? 'none' : '1px solid #cbd5e1'};
      ${isMinimal ? 'border-bottom: 1px solid #e2e8f0;' : ''}
      vertical-align: middle;
    }
    .items-table tr:nth-child(even) { background: ${isMinimal ? 'transparent' : '#f8fafc'}; }

    /* Summary & QR Section */
    .summary-grid { display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 12px; margin-bottom: 14px; align-items: start; }
    .tafqeet-box { border: 1px solid #cbd5e1; border-radius: ${isModern ? '8px' : '5px'}; padding: 8px 10px; background: #f8fafc; margin-bottom: 8px; }
    .tafqeet-label { font-size: 10px; font-weight: 800; color: #475569; display: block; margin-bottom: 2px; }
    .tafqeet-val { font-weight: 900; color: #047857; font-size: ${isA4 ? '12px' : '10.5px'}; }

    .financial-table { width: 100%; border-collapse: collapse; font-size: ${isA4 ? '11.5px' : '10px'}; }
    .financial-table td { padding: 5px 8px; border: ${isMinimal ? 'none' : '1px solid #cbd5e1'}; ${isMinimal ? 'border-bottom: 1px solid #e2e8f0;' : ''} }
    .financial-table td.val { text-align: left; font-family: monospace; font-weight: 800; }
    .financial-table tr.highlight td { background: ${accentColor}; color: #ffffff; font-size: ${isA4 ? '13px' : '11.5px'}; font-weight: 900; }
    .financial-table tr.highlight td.val { color: #fde68a; }

    /* Footer & Signatures */
    .legal-note { font-size: ${isA4 ? '10px' : '8.5px'}; color: #475569; line-height: 1.5; border-top: 1px dashed #cbd5e1; padding-top: 6px; margin-bottom: 10px; }
    .signatures-row { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; text-align: center; font-size: ${isA4 ? '11px' : '9.5px'}; }
    .sig-box { border: 1px dashed #94a3b8; border-radius: 4px; padding: 8px; min-height: ${isA4 ? '62px' : '46px'}; display: flex; flex-direction: column; justify-content: space-between; }
    .sig-title { font-weight: 800; color: #334155; }
    .sig-line { border-bottom: 1px dotted #94a3b8; width: 70%; margin: 0 auto; }
    .powered-footer { text-align: center; font-size: 9px; color: #94a3b8; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="inv-wrapper">
    ${headerInnerHtml}
    <div class="inv-body-pad">
      <!-- Metadata Grid -->
      <div class="meta-grid">
        <div class="meta-card">
          <div class="meta-card-title">بيانات الفاتورة (Invoice Details):</div>
          <div class="meta-row"><span class="meta-label">رقم الفاتورة:</span><span class="meta-val" style="font-family:monospace; color:${accentColor};">${invNumber}</span></div>
          <div class="meta-row"><span class="meta-label">تاريخ الإصدار:</span><span class="meta-val">${invDate}</span></div>
          <div class="meta-row"><span class="meta-label">طريقة السداد:</span><span class="meta-val">${methodStr}</span></div>
          <div class="meta-row"><span class="meta-label">نقطة البيع:</span><span class="meta-val">كاشير رئيسي (POS01)</span></div>
        </div>
        <div class="meta-card">
          <div class="meta-card-title">بيانات العميل / المنشأة (Customer):</div>
          <div class="meta-row"><span class="meta-label">الاسم:</span><span class="meta-val">${custName}</span></div>
          <div class="meta-row"><span class="meta-label">رقم الهاتف:</span><span class="meta-val" style="font-family:monospace;">${custPhone}</span></div>
          <div class="meta-row"><span class="meta-label">العنوان:</span><span class="meta-val">${custAddress}</span></div>
          ${custTaxId && custTaxId !== '-' ? `<div class="meta-row"><span class="meta-label">رقم التسجيل الضريبي:</span><span class="meta-val">${custTaxId}</span></div>` : ''}
        </div>
      </div>

      <!-- Items Table -->
      <table class="items-table">
        <thead>
          <tr>
            <th style="width: 35px; text-align: center;">م</th>
            <th>بيان الصنف والوصف (Description & Serials)</th>
            <th style="width: 50px; text-align: center;">الكمية</th>
            <th style="width: 85px; text-align: left;">سعر الوحدة</th>
            <th style="width: 95px; text-align: left;">الإجمالي (${currency})</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>

      <!-- Financial Breakdown & Verification -->
      <div class="summary-grid">
        <div>
          ${showTafqeet ? `<div class="tafqeet-box">
            <span class="tafqeet-label">المبلغ الإجمالي كتابةً (Tafqeet):</span>
            <span class="tafqeet-val">${tafqeetText}</span>
          </div>` : ''}
          ${etaEnabled ? `<div style="display: flex; align-items: center; gap: 12px; margin-top: 6px;">
            <div>${qrSvg}</div>
            <div style="font-size: ${isA4 ? '10px' : '8.5px'}; color: #64748b; line-height: 1.4;">
              <b>رمز التحقق الإلكتروني المعتمد ETA TLV QR:</b><br>
              معتمد طبقاً لمنظومة الإيصال والفاتورة الإلكترونية لمصلحة الضرائب المصرية.<br>
              مسجل بالنظام المحلي برقم: <b style="font-family:monospace; color:#0f172a;">${invNumber}</b>
            </div>
          </div>` : `<div style="font-size: ${isA4 ? '10px' : '8.5px'}; color: #64748b; margin-top: 6px; padding: 6px 8px; border: 1px dashed #cbd5e1; border-radius: 4px;">فاتورة تجارية صادرة عبر نظام ${storeName} — رقم مرجعي: <b style="font-family:monospace; color:#0f172a;">${invNumber}</b></div>`}
        </div>

        <!-- Totals Table -->
        <div>
          <table class="financial-table">
            <tr>
              <td>المجموع قبل الخصم:</td>
              <td class="val">${subtotal} ${currency}</td>
            </tr>
            ${Number(discount) > 0 ? `
            <tr>
              <td>الخصم التجاري الممنوح:</td>
              <td class="val" style="color:#d97706;">-${discount} ${currency}</td>
            </tr>` : ''}
            ${Number(vat) > 0 ? `
            <tr>
              <td>ضريبة القيمة المضافة (14% VAT):</td>
              <td class="val">+${vat} ${currency}</td>
            </tr>` : ''}
            <tr class="highlight">
              <td>الصافي النهائي المستحق:</td>
              <td class="val">${finalAmount} ${currency}</td>
            </tr>
            <tr>
              <td>المبلغ المدفوع:</td>
              <td class="val">${paidAmount} ${currency}</td>
            </tr>
            <tr>
              <td>المتبقي / الرصيد:</td>
              <td class="val">${remaining} ${currency}</td>
            </tr>
          </table>
        </div>
      </div>

      <!-- Legal & Terms Footer -->
      <div class="legal-note">
        💡 <b>شروط وسياسة الاستبدال والاسترجاع:</b> ${receiptFooter}
      </div>

      ${showSignatures ? `<!-- Signatures -->
      <div class="signatures-row">
        <div class="sig-box">
          <span class="sig-title">توقيع المستلم (العميل)</span>
          <div class="sig-line"></div>
        </div>
        <div class="sig-box">
          <span class="sig-title">توقيع المحاسب / الكاشير</span>
          <div class="sig-line"></div>
        </div>
        <div class="sig-box">
          <span class="sig-title">ختم واعتماد المنشأة الرسمي</span>
          <div class="sig-line"></div>
        </div>
      </div>` : ''}

      ${showPoweredBy ? `<div class="powered-footer">Powered by QuazLink POS & ERP</div>` : ''}
    </div>
  </div>
</body>
</html>`;
}

async function printInvoiceDocument(invoiceId, format = null) {
  const chosenFormat = format || appSettingsCache.default_print_format || 'thermal';
  showToast(`جاري تجهيز وطباعة الفاتورة بصيغة (${chosenFormat.toUpperCase()})...`, 'info');

  try {
    const res = await fetch(`/api/invoices/${invoiceId}`);
    const data = await res.json();
    if (!data.success || !data.invoice) {
      showToast('تعذر جلب بيانات الفاتورة لإتمام الطباعة', 'error');
      return;
    }

    const invoice = data.invoice;
    const items = data.items || [];
    const contact = data.contact;

    const html = generateInvoiceHtml(invoice, items, contact, chosenFormat);

    // Write to hidden printing iframe
    const printFrame = document.getElementById('posInvoicePrintFrame');
    if (!printFrame) {
      showToast('خطأ: تعذر العثور على إطار الطباعة في النظام', 'error');
      return;
    }

    const doc = printFrame.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();

    // Trigger native browser printing dialog
    setTimeout(() => {
      try {
        printFrame.contentWindow.focus();
        printFrame.contentWindow.print();
        showToast(`✅ تم إرسال أمر الطباعة (${chosenFormat.toUpperCase()}) بنجاح!`, 'success');
      } catch (printErr) {
        console.error('Print dialog error:', printErr);
      }
    }, 280);

  } catch (err) {
    console.error('Print execution error:', err);
    showToast('خطأ أثناء تشغيل أمر الطباعة', 'error');
  }
}

// -------------------------------------------------------------
// Interactive Invoice Preview Modal (A4, A5, and Thermal)
// -------------------------------------------------------------

let currentPreviewInvoiceData = null;
let currentPreviewFormat = 'thermal';
let previewSheetZoom = 1.0;
let isPreviewAutoFit = true;

function calcPreviewAutoFit(measuredHeight = 0) {
  const modalBody = document.querySelector('.preview-modal-body');
  if (!modalBody) return 0.85;

  const availW = modalBody.clientWidth - 48; // Breathing room on both sides
  const availH = modalBody.clientHeight - 48; // Breathing room top and bottom

  const sheetW = currentPreviewFormat === 'a4' ? 794 : (currentPreviewFormat === 'a5' ? 559 : 330);
  const defaultH = currentPreviewFormat === 'a4' ? 1100 : (currentPreviewFormat === 'a5' ? 780 : 520);
  const sheetH = measuredHeight > 0 ? measuredHeight : defaultH;

  if (availW <= 0 || availH <= 0) return 0.85;

  if (currentPreviewFormat === 'thermal') {
    const scale = Math.min(1.0, availW / sheetW);
    return Math.max(0.5, Math.round(scale * 20) / 20);
  }

  // For A4 & A5: Fit width cleanly first and keep page readable (min 0.55 so never tiny!)
  const scaleW = availW / sheetW;
  const scaleH = availH / sheetH;
  let fitScale = Math.min(scaleW, scaleH);

  return Math.min(1.0, Math.max(0.55, Math.round(fitScale * 20) / 20));
}

function applyPreviewZoomToSheet() {
  const sheet = document.getElementById('activePreviewSheet');
  const wrapper = document.getElementById('previewScaleWrapper');
  const badge = document.getElementById('previewZoomValBadge');
  const fitBtn = document.getElementById('btnPreviewZoomFit');
  if (!sheet || !wrapper) return;

  const pct = Math.round(previewSheetZoom * 100);
  if (badge) badge.textContent = `${pct}%`;
  if (fitBtn) fitBtn.classList.toggle('active', isPreviewAutoFit);

  const baseW = currentPreviewFormat === 'a4' ? 794 : (currentPreviewFormat === 'a5' ? 559 : 330);
  const baseH = sheet.offsetHeight || (currentPreviewFormat === 'a4' ? 1100 : (currentPreviewFormat === 'a5' ? 780 : 500));

  sheet.style.width = `${baseW}px`;
  sheet.style.maxWidth = 'none';
  sheet.style.transform = `translateX(-50%) scale(${previewSheetZoom})`;
  sheet.style.transformOrigin = 'top center';

  wrapper.style.width = `${Math.ceil(baseW * previewSheetZoom)}px`;
  wrapper.style.height = `${Math.ceil(baseH * previewSheetZoom)}px`;
}

function adjustPreviewZoom(delta) {
  isPreviewAutoFit = false;
  previewSheetZoom = Math.min(2.0, Math.max(0.35, Math.round((previewSheetZoom + delta) * 20) / 20));
  applyPreviewZoomToSheet();
}

function togglePreviewZoomFit() {
  isPreviewAutoFit = !isPreviewAutoFit;
  if (isPreviewAutoFit) {
    previewSheetZoom = calcPreviewAutoFit();
  } else {
    previewSheetZoom = 1.0;
  }
  applyPreviewZoomToSheet();
}

function resetPreviewZoom() {
  isPreviewAutoFit = false;
  previewSheetZoom = 1.0;
  applyPreviewZoomToSheet();
}

function updatePreviewSheetIfActive() {
  const modal = document.getElementById('invoicePrintPreviewModal');
  if (modal && modal.classList.contains('active')) {
    if (isPreviewAutoFit) {
      previewSheetZoom = calcPreviewAutoFit();
    }
    applyPreviewZoomToSheet();
  }
}

async function openInvoicePreviewModal(invoiceId, initialFormat = null) {
  try {
    const res = await fetch(`/api/invoices/${invoiceId}`);
    const data = await res.json();
    if (!data.success || !data.invoice) {
      showToast('تعذر العثور على الفاتورة للمعاينة', 'error');
      return;
    }

    currentPreviewInvoiceData = data;
    currentPreviewFormat = initialFormat || appSettingsCache.default_print_format || 'thermal';
    isPreviewAutoFit = true;

    const titleEl = document.getElementById('invoicePreviewModalTitle');
    const subEl = document.getElementById('invoicePreviewModalSubtitle');
    if (titleEl) titleEl.textContent = `معاينة الفاتورة: ${data.invoice.invoiceNumber}`;
    if (subEl) subEl.textContent = `التاريخ: ${new Date(data.invoice.createdAt).toLocaleString('ar-EG')} • العميل: ${data.contact?.name || 'عميل نقدي'}`;

    const modal = document.getElementById('invoicePrintPreviewModal');
    if (modal) modal.classList.add('active');

    // Render after modal is in DOM so clientWidth / clientHeight are measured accurately
    requestAnimationFrame(() => {
      renderCurrentPreviewSheet();
      applyPrintFormatVisibility();
    });
  } catch (e) {
    showToast('تعذر فتح معاينة الفاتورة', 'error');
  }
}

function closeInvoicePreviewModal() {
  const modal = document.getElementById('invoicePrintPreviewModal');
  if (modal) modal.classList.remove('active');
  currentPreviewInvoiceData = null;
}

function switchPreviewFormat(format) {
  currentPreviewFormat = format;
  isPreviewAutoFit = true;
  renderCurrentPreviewSheet();
}

function renderCurrentPreviewSheet() {
  if (!currentPreviewInvoiceData?.invoice) return;

  const btnThermal = document.getElementById('btnPreviewTabThermal');
  const btnA4 = document.getElementById('btnPreviewTabA4');
  const btnA5 = document.getElementById('btnPreviewTabA5');

  if (btnThermal) btnThermal.classList.toggle('active', currentPreviewFormat === 'thermal');
  if (btnA4) btnA4.classList.toggle('active', currentPreviewFormat === 'a4');
  if (btnA5) btnA5.classList.toggle('active', currentPreviewFormat === 'a5');

  const container = document.getElementById('invoicePreviewContainer');
  if (!container) return;

  const invoice = currentPreviewInvoiceData.invoice;
  const items = currentPreviewInvoiceData.items || [];
  const contact = currentPreviewInvoiceData.contact;

  const html = generateInvoiceHtml(invoice, items, contact, currentPreviewFormat);

  if (isPreviewAutoFit) {
    previewSheetZoom = calcPreviewAutoFit();
  }

  const baseW = currentPreviewFormat === 'a4' ? 794 : (currentPreviewFormat === 'a5' ? 559 : 330);
  const initialH = currentPreviewFormat === 'a4' ? 1100 : (currentPreviewFormat === 'a5' ? 780 : 500);

  container.innerHTML = `
    <div class="preview-scale-wrapper" id="previewScaleWrapper" style="width: ${Math.ceil(baseW * previewSheetZoom)}px; height: ${Math.ceil(initialH * previewSheetZoom)}px; margin: 0 auto; position: relative;">
      <div class="invoice-preview-sheet sheet-${currentPreviewFormat}" id="activePreviewSheet" style="position: absolute; top: 0; left: 50%; transform: translateX(-50%) scale(${previewSheetZoom}); transform-origin: top center; width: ${baseW}px; max-width: none;">
        <iframe id="invoicePreviewIframe" srcdoc="${html.replace(/"/g, '&quot;')}" style="width: ${baseW}px; height: ${initialH}px; border: none; display: block; background: #fff;" scrolling="no"></iframe>
      </div>
    </div>
  `;

  // Attach dynamic height listener to iframe
  const iframe = document.getElementById('invoicePreviewIframe');
  const sheet = document.getElementById('activePreviewSheet');
  if (iframe && sheet) {
    const syncHeight = () => {
      try {
        const doc = iframe.contentDocument || iframe.contentWindow?.document;
        if (doc && doc.body) {
          doc.body.style.overflow = 'hidden';
          doc.documentElement.style.overflow = 'hidden';
          const scrollH = Math.max(doc.body.scrollHeight, doc.documentElement.scrollHeight, doc.body.offsetHeight);
          const minH = currentPreviewFormat === 'a4' ? 1060 : (currentPreviewFormat === 'a5' ? 740 : 450);
          const finalH = Math.max(scrollH + 16, minH);
          iframe.style.height = `${finalH}px`;
          sheet.style.minHeight = `${finalH}px`;
          if (isPreviewAutoFit) {
            previewSheetZoom = calcPreviewAutoFit(finalH);
          }
          applyPreviewZoomToSheet();
        }
      } catch (err) {}
    };

    iframe.onload = syncHeight;
    setTimeout(syncHeight, 60);
    setTimeout(syncHeight, 250);
  }

  applyPreviewZoomToSheet();
}

function executeCurrentPreviewPrint() {
  if (!currentPreviewInvoiceData?.invoice) return;
  const id = currentPreviewInvoiceData.invoice.id;
  const format = currentPreviewFormat;
  closeInvoicePreviewModal();
  printInvoiceDocument(id, format);
}

window.addEventListener('resize', () => {
  if (typeof updatePreviewSheetIfActive === 'function') {
    updatePreviewSheetIfActive();
  }
});


// -------------------------------------------------------------
// Format Visibility & Safety Synchronization
// -------------------------------------------------------------

function applyPrintFormatVisibility() {
  const thermalEnabled = appSettingsCache.print_format_thermal !== 'false';
  const a4Enabled = appSettingsCache.print_format_a4 !== 'false';
  const a5Enabled = appSettingsCache.print_format_a5 !== 'false';

  // Receipt Modal Buttons
  const btnReceiptThermal = document.getElementById('btnReceiptPrintThermal');
  const btnReceiptA4 = document.getElementById('btnReceiptPrintA4');
  const btnReceiptA5 = document.getElementById('btnReceiptPrintA5');

  if (btnReceiptThermal) btnReceiptThermal.style.display = thermalEnabled ? 'inline-flex' : 'none';
  if (btnReceiptA4) btnReceiptA4.style.display = a4Enabled ? 'inline-flex' : 'none';
  if (btnReceiptA5) btnReceiptA5.style.display = a5Enabled ? 'inline-flex' : 'none';

  // Details Modal Buttons
  const btnDetailsThermal = document.getElementById('btnDetailsPrintThermal');
  const btnDetailsA4 = document.getElementById('btnDetailsPrintA4');
  const btnDetailsA5 = document.getElementById('btnDetailsPrintA5');

  if (btnDetailsThermal) btnDetailsThermal.style.display = thermalEnabled ? 'inline-flex' : 'none';
  if (btnDetailsA4) btnDetailsA4.style.display = a4Enabled ? 'inline-flex' : 'none';
  if (btnDetailsA5) btnDetailsA5.style.display = a5Enabled ? 'inline-flex' : 'none';

  // Preview Modal Tabs
  const tabThermal = document.getElementById('btnPreviewTabThermal');
  const tabA4 = document.getElementById('btnPreviewTabA4');
  const tabA5 = document.getElementById('btnPreviewTabA5');

  if (tabThermal) tabThermal.style.display = thermalEnabled ? 'inline-block' : 'none';
  if (tabA4) tabA4.style.display = a4Enabled ? 'inline-block' : 'none';
  if (tabA5) tabA5.style.display = a5Enabled ? 'inline-block' : 'none';
}

function onPrintFormatToggleChanged(format) {
  const thermalChecked = document.getElementById('setting_print_thermal')?.checked;
  const a4Checked = document.getElementById('setting_print_a4')?.checked;
  const a5Checked = document.getElementById('setting_print_a5')?.checked;

  // SAFETY GUARD: Prevent user from accidentally disabling all 3 formats!
  if (!thermalChecked && !a4Checked && !a5Checked) {
    const input = document.getElementById(`setting_print_${format}`);
    if (input) input.checked = true;
    showToast('⚠️ تحذير: يجب الإبقاء على نوع طباعة واحد مفعل على الأقل في النظام!', 'warning');
    return;
  }

  syncDefaultFormatDropdown();
  scheduleStoreLivePreview();
}

function syncDefaultFormatDropdown() {
  const thermalChecked = document.getElementById('setting_print_thermal')?.checked;
  const a4Checked = document.getElementById('setting_print_a4')?.checked;
  const a5Checked = document.getElementById('setting_print_a5')?.checked;
  const select = document.getElementById('setting_default_print_format');

  if (!select) return;

  // If currently selected format is disabled, automatically fallback to first available
  if (select.value === 'thermal' && !thermalChecked) {
    select.value = a4Checked ? 'a4' : 'a5';
  } else if (select.value === 'a4' && !a4Checked) {
    select.value = thermalChecked ? 'thermal' : 'a5';
  } else if (select.value === 'a5' && !a5Checked) {
    select.value = thermalChecked ? 'thermal' : 'a4';
  }

  // Sync sleek segmented UI buttons
  const seg = document.getElementById('segDefaultPrintFormat');
  if (seg) {
    seg.querySelectorAll('.sleek-seg-btn').forEach((btn) => {
      const v = btn.getAttribute('data-val');
      btn.classList.toggle('active', v === select.value);
      const isOff = (v === 'thermal' && !thermalChecked) || (v === 'a4' && !a4Checked) || (v === 'a5' && !a5Checked);
      btn.style.opacity = isOff ? '0.45' : '1';
    });
  }
}

function onDefaultPrintFormatChanged() {
  const select = document.getElementById('setting_default_print_format');
  if (!select) return;
  const chosen = select.value;
  const targetCheck = document.getElementById(`setting_print_${chosen}`);
  if (targetCheck && !targetCheck.checked) {
    targetCheck.checked = true;
    showToast(`تم تفعيل خيار طباعة (${chosen.toUpperCase()}) تلقائياً لأنه تم تحديده كافتراضي.`, 'info');
  }
  switchStorePreviewFormat(chosen);
}

async function sendWhatsappForInvoice(invoiceId) {
  try {
    const res = await fetch(`/api/invoices/${invoiceId}`);
    const data = await res.json();
    if (!data.success || !data.invoice) {
      showToast('تعذر العثور على الفاتورة', 'error');
      return;
    }

    const phone = data.contact?.phone;
    if (phone) {
      const waRes = await fetch(`/api/invoices/${invoiceId}/whatsapp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });
      const waData = await waRes.json();
      if (waData.success && waData.whatsappUrl) {
        window.open(waData.whatsappUrl, '_blank');
        showToast('تم فتح محادثة الواتساب بنجاح', 'success');
        return;
      }
    }

    // If no phone, prompt via receipt modal
    lastCompletedInvoiceId = data.invoice.id;
    lastCustomerPhone = '';
    const cartItems = (data.items || []).map((i) => ({
      product: { name: i.productName },
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      serialNumber: i.serialNumber,
    }));
    displayReceiptPreview(data.invoice, cartItems, data.invoice.paidAmount, data.invoice.finalAmount);
    showToast('برجاء كتابة رقم الواتساب لإرسال الفاتورة', 'warning');
  } catch (e) {
    showToast('خطأ أثناء تجهيز الواتساب', 'error');
  }
}

// -------------------------------------------------------------
// Sales Return Logic
// -------------------------------------------------------------
async function openSalesReturnModal(invoiceId) {
  try {
    const res = await fetch(`/api/invoices/${invoiceId}`);
    const data = await res.json();
    if (!data.success || !data.invoice) {
      showToast('تعذر العثور على الفاتورة للمرتجع', 'error');
      return;
    }

    currentReturnInvoiceData = data;
    const inv = data.invoice;
    const sub = document.getElementById('returnModalSubtitle');
    if (sub) sub.textContent = `للفاتورة الأصلية: ${inv.invoiceNumber} (بتاريخ ${new Date(inv.createdAt).toLocaleDateString('ar-EG')})`;

    const tbody = document.getElementById('returnModalItemsBody');
    if (tbody) {
      tbody.innerHTML = '';
      (data.items || []).forEach((item, idx) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td style="text-align:center;">
            <input type="checkbox" class="return-item-check" data-index="${idx}" onchange="calcReturnRefundTotal()">
          </td>
          <td style="font-weight:700;">${item.productName}</td>
          <td class="price-text">${item.unitPrice.toFixed(2)} EGP</td>
          <td style="text-align:center; font-family:'JetBrains Mono',monospace;">${item.quantity}</td>
          <td>
            <input type="number" class="return-item-qty" data-index="${idx}" min="1" max="${item.quantity}" value="1"
              style="width:60px; background:#0f172a; border:1px solid var(--border-glass); border-radius:4px; padding:3px 6px; color:#fff; text-align:center; font-family:'JetBrains Mono',monospace;"
              oninput="calcReturnRefundTotal()">
          </td>
          <td>${item.serialNumber ? `<span class="serial-badge">${item.serialNumber}</span>` : '<span style="color:var(--text-dim);">-</span>'}</td>
        `;
        tbody.appendChild(tr);
      });
    }

    const notesInput = document.getElementById('returnNotesInput');
    if (notesInput) notesInput.value = '';

    calcReturnRefundTotal();
    const modal = document.getElementById('salesReturnModal');
    if (modal) modal.classList.add('active');
  } catch (e) {
    showToast('تعذر تحميل بيانات مرتجع الفاتورة', 'error');
  }
}

function closeSalesReturnModal() {
  const modal = document.getElementById('salesReturnModal');
  if (modal) modal.classList.remove('active');
  currentReturnInvoiceData = null;
}

function calcReturnRefundTotal() {
  if (!currentReturnInvoiceData?.items) return;
  let totalRefund = 0;
  const checkboxes = document.querySelectorAll('.return-item-check');
  checkboxes.forEach((cb) => {
    if (cb.checked) {
      const idx = parseInt(cb.dataset.index, 10);
      const item = currentReturnInvoiceData.items[idx];
      const qtyInput = document.querySelector(`.return-item-qty[data-index="${idx}"]`);
      const qty = parseInt(qtyInput ? qtyInput.value : 1, 10) || 1;
      totalRefund += item.unitPrice * qty;
    }
  });

  const preview = document.getElementById('returnRefundTotalPreview');
  if (preview) preview.textContent = `${totalRefund.toFixed(2)} EGP`;
}

async function confirmSalesReturnSubmit() {
  if (!currentReturnInvoiceData?.invoice) return;
  const inv = currentReturnInvoiceData.invoice;
  const itemsToReturn = [];

  const checkboxes = document.querySelectorAll('.return-item-check');
  checkboxes.forEach((cb) => {
    if (cb.checked) {
      const idx = parseInt(cb.dataset.index, 10);
      const item = currentReturnInvoiceData.items[idx];
      const qtyInput = document.querySelector(`.return-item-qty[data-index="${idx}"]`);
      const qty = Math.min(item.quantity, Math.max(1, parseInt(qtyInput ? qtyInput.value : 1, 10) || 1));
      itemsToReturn.push({
        productId: item.productId,
        quantity: qty,
        unitPrice: item.unitPrice,
        serialNumber: item.serialNumber || undefined,
        isDefective: false,
      });
    }
  });

  if (itemsToReturn.length === 0) {
    showToast('برجاء تحديد صنف واحد على الأقل للمرتجع بالضغط على مربع الاختيار.', 'warning');
    return;
  }

  const notes = document.getElementById('returnNotesInput')?.value.trim();

  try {
    const res = await fetch('/api/invoices/return', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalInvoiceId: inv.id,
        contactId: inv.contactId || undefined,
        notes: notes || undefined,
        items: itemsToReturn,
      }),
    });
    const data = await res.json();
    if (data.success) {
      showToast(`تم تسجيل مرتجع المبيعات بنجاح برقم: ${data.returnInvoice.invoiceNumber}`, 'success');
      closeSalesReturnModal();
      loadSalesInvoices();
    } else {
      showToast('خطأ أثناء تسجيل المرتجع: ' + (data.error || ''), 'error');
    }
  } catch (e) {
    showToast('فشل الاتصال بالسيرفر لتسجيل المرتجع', 'error');
  }
}

// -------------------------------------------------------------
// Purchases Hub
// -------------------------------------------------------------
async function loadPurchases() {
  try {
    const res = await fetch('/api/purchases');
    const data = await res.json();
    if (data.success && data.purchases) {
      const tbody = document.getElementById('purchasesTableBody');
      tbody.innerHTML = '';
      if (data.purchases.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:30px; color:var(--text-dim)">لا توجد فواتير شراء مسجلة حتى الآن</td></tr>';
        return;
      }
      data.purchases.forEach((pur) => {
        const dateStr = new Date(pur.createdAt).toLocaleDateString('ar-EG');
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><code>${pur.invoiceNumber}</code></td>
          <td style="font-weight:bold;">${pur.supplierName || 'مورد عام'}</td>
          <td>${dateStr}</td>
          <td class="price-text" style="color:var(--accent-emerald)">${pur.totalAmount.toFixed(2)} EGP</td>
          <td class="price-text">${pur.paidAmount.toFixed(2)} EGP</td>
          <td class="price-text" style="color:${pur.remainingAmount > 0 ? 'var(--accent-amber)' : 'var(--text-dim)'}">${pur.remainingAmount.toFixed(2)} EGP</td>
          <td><span class="badge-terminal">${pur.paymentMethod}</span></td>
        `;
        tbody.appendChild(tr);
      });
    }
  } catch (err) {}
}

async function openNewPurchaseModal() {
  const suppSelect = document.getElementById('purSupplierSelect');
  const prodSelect = document.getElementById('purProductSelect');
  suppSelect.innerHTML = '<option value="">-- اختر مورد --</option>';
  prodSelect.innerHTML = '<option value="">-- اختر صنف --</option>';

  try {
    const [suppRes, prodRes] = await Promise.all([
      fetch('/api/contacts?type=supplier'),
      fetch('/api/products'),
    ]);
    const suppData = await suppRes.json();
    const prodData = await prodRes.json();

    if (suppData.success && suppData.contacts) {
      suppData.contacts.forEach((s) => {
        suppSelect.innerHTML += `<option value="${s.id}">${s.name} (${s.phone || 'بدون هاتف'})</option>`;
      });
    }

    if (prodData.success && prodData.products) {
      cachedProducts = prodData.products;
      prodData.products.forEach((p) => {
        prodSelect.innerHTML += `<option value="${p.id}" data-has-serial="${p.hasSerial}" data-buy-price="${p.buyPrice}">${p.name} [${p.barcode || p.sku}]</option>`;
      });
    }
  } catch (e) {}

  document.getElementById('purQty').value = '1';
  document.getElementById('purUnitPrice').value = '';
  document.getElementById('purTotalItem').value = '0.00 EGP';
  document.getElementById('purPaidAmount').value = '';
  document.getElementById('purRemainingLabel').textContent = '0.00 EGP';
  document.getElementById('purSerialsGroup').style.display = 'none';
  document.getElementById('purSerialsText').value = '';

  document.getElementById('newPurchaseModal').classList.add('active');
}

function closeNewPurchaseModal() {
  document.getElementById('newPurchaseModal').classList.remove('active');
}

function onPurchaseProductSelected() {
  const prodSelect = document.getElementById('purProductSelect');
  const opt = prodSelect.options[prodSelect.selectedIndex];
  if (!opt || !opt.value) return;

  const hasSerial = opt.dataset.hasSerial === 'true' || opt.dataset.hasSerial === '1';
  const buyPrice = parseFloat(opt.dataset.buyPrice) || 0;

  document.getElementById('purUnitPrice').value = buyPrice;
  document.getElementById('purSerialsGroup').style.display = hasSerial ? 'block' : 'none';
  calcPurchaseTotal();
}

function calcPurchaseTotal() {
  const qty = parseInt(document.getElementById('purQty').value, 10) || 0;
  const price = parseFloat(document.getElementById('purUnitPrice').value) || 0;
  const total = qty * price;
  document.getElementById('purTotalItem').value = `${total.toFixed(2)} EGP`;

  const paid = parseFloat(document.getElementById('purPaidAmount').value) || 0;
  const rem = Math.max(0, total - paid);
  document.getElementById('purRemainingLabel').textContent = `${rem.toFixed(2)} EGP`;
}

async function submitPurchaseInvoice() {
  const supplierId = document.getElementById('purSupplierSelect').value;
  const productId = document.getElementById('purProductSelect').value;
  const qty = parseInt(document.getElementById('purQty').value, 10) || 0;
  const unitPrice = parseFloat(document.getElementById('purUnitPrice').value) || 0;
  const paidAmount = parseFloat(document.getElementById('purPaidAmount').value) || 0;

  if (!productId || qty <= 0 || unitPrice <= 0) {
    showToast('برجاء اختيار الصنف وتحديد الكمية وسعر الشراء.', 'warning');
    return;
  }

  const opt = document.getElementById('purProductSelect').options[document.getElementById('purProductSelect').selectedIndex];
  const hasSerial = opt.dataset.hasSerial === 'true' || opt.dataset.hasSerial === '1';
  let serialNumbers = [];

  if (hasSerial) {
    const raw = document.getElementById('purSerialsText').value.trim();
    if (raw) {
      serialNumbers = raw.split('\n').map((s) => s.trim()).filter(Boolean);
    }
    if (serialNumbers.length !== qty) {
      showToast(`تنبيه: عدد السيريالات المدخلة (${serialNumbers.length}) لا يطابق الكمية المشتراة (${qty})!`, 'warning');
      return;
    }
  }

  try {
    const res = await fetch('/api/purchases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        supplierId: supplierId || undefined,
        items: [{
          productId,
          quantity: qty,
          unitCost: unitPrice,
          serialNumbers: hasSerial ? serialNumbers : undefined,
        }],
        paidAmount,
        paymentMethod: 'cash',
      }),
    });
    const data = await res.json();
    if (data.success) {
      showToast(`تم تسجيل فاتورة الشراء بنجاح برقم: ${data.invoice.invoiceNumber}`, 'success');
      closeNewPurchaseModal();
      loadPurchases();
      refreshLowStockCount();
    } else {
      showToast('خطأ أثناء تسجيل فاتورة الشراء: ' + (data.error || ''), 'error');
    }
  } catch (err) {
    showToast('فشل الاتصال بالسيرفر', 'error');
  }
}

// -------------------------------------------------------------
// CRM & Ledgers Hub
// -------------------------------------------------------------
function switchCrmTab(type) {
  currentCrmTab = type;
  document.getElementById('btnCustomersTab').classList.toggle('active', type === 'customer');
  document.getElementById('btnSuppliersTab').classList.toggle('active', type === 'supplier');
  loadCrm(type);
}

async function loadCrm(type) {
  try {
    const res = await fetch(`/api/contacts?type=${type}`);
    const data = await res.json();
    if (data.success && data.contacts) {
      const tbody = document.getElementById('crmTableBody');
      tbody.innerHTML = '';
      if (data.contacts.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:30px; color:var(--text-dim)">لا يوجد ${type === 'customer' ? 'عملاء' : 'موردين'} مسجلين حالياً</td></tr>`;
        return;
      }
      data.contacts.forEach((c) => {
        const balanceColor = c.currentBalance > 0 ? 'var(--accent-red)' : (c.currentBalance < 0 ? 'var(--accent-emerald)' : 'var(--text-dim)');
        const balanceLabel = c.currentBalance > 0 ? `${c.currentBalance.toFixed(2)} EGP (عليه)` : (c.currentBalance < 0 ? `${Math.abs(c.currentBalance).toFixed(2)} EGP (له)` : '0.00 EGP');

        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td style="font-weight:bold;">${c.name}</td>
          <td><code>${c.phone || '-'}</code></td>
          <td>${c.taxNumber || '-'}</td>
          <td>${c.address || '-'}</td>
          <td style="font-family:'JetBrains Mono', monospace; font-weight:bold; color:${balanceColor}">${balanceLabel}</td>
          <td><span class="badge-terminal">${c.status === 'active' ? 'نشط' : c.status}</span></td>
          <td>
            <div class="table-actions-group">
              <button class="btn-action btn-action-cyan" onclick="openStatementModal('${c.id}', '${escapeQuotes(c.name)}', '${escapeQuotes(c.phone || '')}')">📊 كشف حساب</button>
              <button class="btn-action btn-action-emerald" onclick="openPaymentModal('${c.id}', '${escapeQuotes(c.name)}', '${c.type}')">💰 تسجيل دفعة</button>
            </div>
          </td>
        `;
        tbody.appendChild(tr);
      });
    }
  } catch (err) {}
}

function openAddContactModal() {
  const modal = document.getElementById('addContactModal');
  const title = document.getElementById('addContactModalTitle');
  const typeLabel = currentCrmTab === 'customer' ? 'عميل جديد' : currentCrmTab === 'supplier' ? 'مورد جديد' : 'جهة اتصال جديدة';
  if (title) title.textContent = `إضافة ${typeLabel}`;

  const nameInput = document.getElementById('contactNameInput');
  const phoneInput = document.getElementById('contactPhoneInput');
  const addrInput = document.getElementById('contactAddressInput');
  const taxInput = document.getElementById('contactTaxIdInput');

  if (nameInput) nameInput.value = '';
  if (phoneInput) phoneInput.value = '';
  if (addrInput) addrInput.value = '';
  if (taxInput) taxInput.value = '';

  if (modal) modal.classList.add('active');
  setTimeout(() => {
    if (nameInput) nameInput.focus();
  }, 60);
}

function closeAddContactModal() {
  const modal = document.getElementById('addContactModal');
  if (modal) modal.classList.remove('active');
}

async function saveContactFromModal() {
  const name = document.getElementById('contactNameInput').value.trim();
  const phone = document.getElementById('contactPhoneInput').value.trim();
  const address = document.getElementById('contactAddressInput').value.trim();
  const taxId = document.getElementById('contactTaxIdInput') ? document.getElementById('contactTaxIdInput').value.trim() : '';

  if (!name) {
    showToast('برجاء كتابة اسم العميل أو المورد', 'warning');
    document.getElementById('contactNameInput').focus();
    return;
  }

  try {
    const res = await fetch('/api/contacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: currentCrmTab,
        name,
        phone: phone || undefined,
        address: address || undefined,
        taxId: taxId || undefined,
      }),
    });
    const data = await res.json();
    if (data.success) {
      showToast('تمت إضافة جهة الاتصال بنجاح', 'success');
      closeAddContactModal();
      loadCrm(currentCrmTab);
    } else {
      showToast('خطأ: ' + (data.error || 'تعذر الحفظ'), 'error');
    }
  } catch (e) {
    showToast('تعذر الاتصال بالسيرفر لحفظ جهة الاتصال', 'error');
  }
}


// Statement of Account Modal
async function openStatementModal(contactId, name, phone) {
  document.getElementById('stmtContactName').textContent = `كشف حساب: ${name}`;
  document.getElementById('stmtContactPhone').textContent = phone ? `هاتف: ${phone}` : '';
  const tbody = document.getElementById('statementTableBody');
  tbody.innerHTML = '<tr><td colspan="6" style="text-align:center">جاري تحميل كشف الحساب...</td></tr>';
  document.getElementById('statementModal').classList.add('active');

  try {
    const res = await fetch(`/api/contacts/${contactId}/statement`);
    const data = await res.json();
    if (data.success && data.statement) {
      const stmt = data.statement;
      document.getElementById('stmtTotalDebit').textContent = `${stmt.totalDebit.toFixed(2)} EGP`;
      document.getElementById('stmtTotalCredit').textContent = `${stmt.totalCredit.toFixed(2)} EGP`;
      document.getElementById('stmtCurrentBalance').textContent = `${stmt.closingBalance.toFixed(2)} EGP`;

      tbody.innerHTML = '';
      if (stmt.transactions.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--text-dim)">لا توجد معاملات مسجلة في كشف الحساب</td></tr>';
        return;
      }

      stmt.transactions.forEach((t) => {
        const dateStr = new Date(t.createdAt).toLocaleDateString('ar-EG');
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>${dateStr}</td>
          <td>${t.description}</td>
          <td><code>${t.referenceId || '-'}</code></td>
          <td style="color:var(--accent-cyan); font-weight:bold;">${t.debitAmount > 0 ? t.debitAmount.toFixed(2) : '-'}</td>
          <td style="color:var(--accent-emerald); font-weight:bold;">${t.creditAmount > 0 ? t.creditAmount.toFixed(2) : '-'}</td>
          <td style="font-weight:bold;">${t.cumulativeBalance.toFixed(2)}</td>
        `;
        tbody.appendChild(tr);
      });
    }
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="6" style="color:var(--accent-red); text-align:center">فشل تحميل كشف الحساب</td></tr>';
  }
}

function closeStatementModal() {
  document.getElementById('statementModal').classList.remove('active');
}

// Payment Voucher Modal
let currentPaymentContactId = null;
let currentPaymentContactType = 'customer';

function openPaymentModal(contactId, name, type) {
  currentPaymentContactId = contactId;
  currentPaymentContactType = type;
  document.getElementById('pvTitle').textContent = type === 'customer' ? 'تسجيل سند قبض من عميل (+)' : 'تسجيل سند صرف لمورد (-)';
  document.getElementById('pvContactName').textContent = name;
  document.getElementById('pvAmount').value = '';
  document.getElementById('pvNotes').value = '';
  document.getElementById('paymentVoucherModal').classList.add('active');
}

function closePaymentModal() {
  currentPaymentContactId = null;
  document.getElementById('paymentVoucherModal').classList.remove('active');
}

async function submitPaymentVoucher() {
  if (!currentPaymentContactId) return;
  const amount = parseFloat(document.getElementById('pvAmount').value) || 0;
  const paymentMethod = document.getElementById('pvMethod').value;
  const notes = document.getElementById('pvNotes').value.trim();

  if (amount <= 0) {
    showToast('برجاء إدخال مبلغ صحيح.', 'warning');
    return;
  }

  const voucherType = currentPaymentContactType === 'customer' ? 'receipt' : 'payment';

  try {
    const res = await fetch('/api/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contactId: currentPaymentContactId,
        voucherType,
        amount,
        paymentMethod,
        notes,
      }),
    });
    const data = await res.json();
    if (data.success) {
      showToast('تم تسجيل وترحيل سند الدفعة بنجاح.', 'success');
      closePaymentModal();
      loadCrm(currentCrmTab);
    } else {
      showToast('خطأ أثناء تسجيل الدفعة: ' + (data.error || ''), 'error');
    }
  } catch (err) {
    showToast('فشل الاتصال بالسيرفر', 'error');
  }
}

// -------------------------------------------------------------
// Low Stock Alerts Hub
// -------------------------------------------------------------
async function loadLowStock() {
  try {
    const res = await fetch('/api/inventory/low-stock');
    const data = await res.json();
    if (data.success && data.lowStock) {
      const tbody = document.getElementById('lowStockTableBody');
      tbody.innerHTML = '';
      const lowBadge = document.getElementById('lowStockCountBadge');
      if (lowBadge) {
        const cnt = Number(data.lowStock.length || 0);
        lowBadge.textContent = String(cnt);
        lowBadge.style.display = cnt > 0 ? 'inline-flex' : 'none';
      }

      if (data.lowStock.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:30px; color:var(--accent-emerald)">🎉 ممتاز! لا توجد نواقص في المخزن، جميع الأرصدة فوق حد الأمان.</td></tr>';
        return;
      }

      data.lowStock.forEach((p) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><code>${p.barcode || p.sku}</code></td>
          <td style="font-weight:bold;">${p.name}</td>
          <td><span class="badge-stock ${p.stockQuantity <= 0 ? 'zero' : 'low'}">${p.stockQuantity}</span></td>
          <td><span style="color:var(--text-dim)">${p.minStockAlert}</span></td>
          <td class="price-text">${p.buyPrice.toFixed(2)} EGP</td>
          <td class="price-text" style="color:var(--accent-cyan)">${p.sellPriceRetail.toFixed(2)} EGP</td>
          <td>
            <div class="table-actions-group">
              <button class="btn-action btn-action-emerald" onclick="switchView('purchasesView'); openNewPurchaseModal();">🚚 طلب توريد</button>
            </div>
          </td>
        `;
        tbody.appendChild(tr);
      });
    }
  } catch (err) {}
}

function escapeQuotes(str) {
  if (!str) return '';
  return str.replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

// -------------------------------------------------------------
// Phase 4: AI Ad Generator Modal Logic
// -------------------------------------------------------------
let currentAiProductId = null;
let currentAiPreset = 'facebook_post';

async function openAiAdModal(productId, productName) {
  currentAiProductId = productId;
  document.getElementById('aiAdProductName').textContent = productName;
  document.getElementById('aiCustomPrompt').value = '';
  document.getElementById('aiAdResultText').value = 'جاري التوليد بالذكاء الاصطناعي...';
  selectAdPreset('facebook_post', false);
  document.getElementById('aiAdModal').classList.add('active');
  await generateAiAd();
}

function closeAiAdModal() {
  currentAiProductId = null;
  document.getElementById('aiAdModal').classList.remove('active');
}

function selectAdPreset(preset, autoGenerate = true) {
  currentAiPreset = preset;
  document.getElementById('btnPresetFacebook').classList.toggle('active', preset === 'facebook_post');
  document.getElementById('btnPresetWhatsapp').classList.toggle('active', preset === 'whatsapp_broadcast');
  document.getElementById('btnPresetFlash').classList.toggle('active', preset === 'flash_sale');
  document.getElementById('btnPresetTech').classList.toggle('active', preset === 'tech_review');
  if (autoGenerate) {
    generateAiAd();
  }
}

async function generateAiAd(isRegen = false) {
  if (!currentAiProductId) return;
  const textarea = document.getElementById('aiAdResultText');
  textarea.value = '⏳ جاري كتابة إعلان تسويقي مخصص بالذكاء الاصطناعي...';
  const customPrompt = document.getElementById('aiCustomPrompt').value.trim();

  try {
    const res = await fetch('/api/ai/generate-ad', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: currentAiProductId,
        preset: currentAiPreset,
        customPrompt: customPrompt || undefined,
      }),
    });
    const data = await res.json();
    if (data.success && data.adText) {
      textarea.value = data.adText;
    } else {
      textarea.value = 'تعذر توليد الإعلان: ' + (data.error || 'خطأ غير معروف');
    }
  } catch (err) {
    textarea.value = 'فشل الاتصال بسيرفر الذكاء الاصطناعي';
  }
}

function copyAiAdText() {
  const textarea = document.getElementById('aiAdResultText');
  if (!textarea || !textarea.value) return;
  navigator.clipboard.writeText(textarea.value).then(() => {
    const btn = document.getElementById('btnCopyAd');
    const old = btn.textContent;
    btn.textContent = '✅ تم النسخ!';
    setTimeout(() => {
      btn.textContent = old;
    }, 2000);
  });
}

function shareAiAdWhatsapp() {
  const textarea = document.getElementById('aiAdResultText');
  if (!textarea || !textarea.value) return;
  const encoded = encodeURIComponent(textarea.value);
  window.open(`https://wa.me/?text=${encoded}`, '_blank');
}

// =============================================================
// PHASE 5: Modular Settings, Machine Lock Licensing & Z-Report
// =============================================================

// appSettingsCache initialized at top of module

let currentLicenseCache = null;
let currentActiveShift = null;
let currentShiftSummary = null;
let lastClosedZReportText = '';

// Subtab switcher in Settings
function switchSettingsSubtab(tabName) {
  const tabs = ['license', 'credits', 'sync', 'backups', 'store', 'modules', 'shifts', 'theme', 'updates'];
  tabs.forEach((t) => {
    const btn = document.getElementById(`btnSubtab${t.charAt(0).toUpperCase() + t.slice(1)}`);
    const pane = document.getElementById(`paneSettings${t.charAt(0).toUpperCase() + t.slice(1)}`);
    if (btn) btn.classList.toggle('active', t === tabName);
    if (pane) {
      pane.style.display = t === tabName ? 'flex' : 'none';
      if (t === tabName) {
        pane.scrollTop = 0;
      }
    }
  });

  // Sync Settings-only hover-expandable side icon rail
  document.querySelectorAll('#settingsHoverRail .shr-item').forEach((el) => {
    el.classList.toggle('active', el.getAttribute('data-tab') === tabName);
  });

  if (tabName === 'credits') {
    loadCreditWallet();
  } else if (tabName === 'sync') {
    loadSyncStatus();
    if (typeof loadAutomationRunnerStatus === 'function') loadAutomationRunnerStatus();
  } else if (tabName === 'backups') {
    loadBackupsList();
    loadGoogleDriveStatus();
    loadBackupSchedule();
  } else if (tabName === 'store') {
    loadStoreAndTaxSettings();
  } else if (tabName === 'shifts') {
    refreshShiftStatus();
    loadShiftsHistory();
  } else if (tabName === 'theme') {
    initThemeSettingsTab();
  } else if (tabName === 'updates') {
    loadUpdatesTab();
  }
}

// -------------------------------------------------------------
// Auto-Updater & In-App Release Management Engine
// -------------------------------------------------------------
let cachedUpdateInfo = null;
let updateDownloadPollInterval = null;
let isSilentAutoUpdating = false;
let silentUpdatePollInterval = null;
let pendingAutoRelaunch = false;
let updateCountdownTimer = null;
let updateCountdownSeconds = 5;

async function autoCheckForUpdatesOnStartup() {
  try {
    const res = await fetch('/api/update/check');
    const data = await res.json();

    if (data.currentVersion) {
      const curDisplay = document.getElementById('currentAppVerDisplay');
      if (curDisplay) curDisplay.textContent = data.currentVersion;
      const headerVer = document.getElementById('headerAppVersionBadge');
      if (headerVer) headerVer.textContent = 'v' + data.currentVersion;
    }

    if (data.success && data.hasUpdate) {
      cachedUpdateInfo = data;

      // Check if Silent Auto-Update is enabled (Default: true)
      const silentEnabled = localStorage.getItem('quazlink_silent_auto_update') !== 'false';

      if (silentEnabled) {
        // 1. Automatically trigger background download and show top pill indicator
        startSilentAutoUpdate(data);
      } else {
        // Fallback: Show Top Floating Update Alert Banner
        const banner = document.getElementById('updateAlertBanner');
        const bannerVer = document.getElementById('bannerLatestVer');
        if (banner && bannerVer) {
          bannerVer.textContent = 'v' + data.latestVersion;
          banner.style.display = 'flex';
        }
        showToast(`🚀 يتوفر إصدار جديد لبرنامج الكاشير (v${data.latestVersion})! تفضل بزيارة الإعدادات للتحديث.`, 'info');
      }

      // 2. Show Update Badges on Navigation & Settings
      const navBadge = document.getElementById('navUpdateBadge');
      if (navBadge) navBadge.style.display = 'inline-block';

      const dot = document.getElementById('subtabUpdateDot');
      if (dot) dot.style.display = 'inline-block';
    }
  } catch (err) {
    console.warn('[AutoUpdater] Silent background check skipped:', err);
  }
}

async function startSilentAutoUpdate(data) {
  if (isSilentAutoUpdating) return;
  isSilentAutoUpdating = true;

  const pill = document.getElementById('headerAutoUpdateIndicator');
  const txt = document.getElementById('headerUpdateText');
  const bar = document.getElementById('headerUpdateBar');
  const icon = document.getElementById('headerUpdateIcon');

  if (pill) {
    pill.classList.remove('ready');
    pill.style.display = 'inline-flex';
  }
  if (icon) {
    icon.className = 'header-update-icon spin-update';
    icon.innerHTML = `
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/>
      </svg>
    `;
  }
  if (txt) txt.textContent = `تحديث v${data.latestVersion} (جاري التحميل 0%)`;
  if (bar) bar.style.width = '3%';

  showToast(`⚡ يتوفر تحديث جديد (v${data.latestVersion})! جاري التنزيل تلقائياً في الخلفية بدون تعطيل عملك...`, 'info');

  try {
    // Stage update silently in the background (Standby mode — NEVER auto-restarts until user clicks "Update Now")
    await fetch('/api/update/stage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patchUrl: data.patchUrl || undefined,
        downloadUrl: data.downloadUrl || undefined,
        latestVersion: data.latestVersion || undefined,
      }),
    }).catch((e) => console.warn('[AutoUpdater] Stage request dispatched:', e));

    // Poll background download progress until stagedReady === true
    if (silentUpdatePollInterval) clearInterval(silentUpdatePollInterval);
    silentUpdatePollInterval = setInterval(async () => {
      try {
        const sRes = await fetch('/api/update/status');
        const sData = await sRes.json();

        if (sData.success) {
          const pct = sData.percent || 0;
          if (bar) bar.style.width = `${pct}%`;
          if (txt) txt.textContent = `جاري تحميل v${data.latestVersion} (${pct}%)`;

          // Also mirror to settings tab progress bar if visible
          const progBar = document.getElementById('updateProgressBar');
          const progStats = document.getElementById('updateProgressStats');
          if (progBar) progBar.style.width = `${pct}%`;
          if (progStats) progStats.textContent = `${pct}% (${sData.downloadedMB || '0'} MB / ${sData.totalMB || '0'} MB)`;

          if (sData.stagedError) {
            clearInterval(silentUpdatePollInterval);
            isSilentAutoUpdating = false;
            if (txt) txt.textContent = 'تعذر تحميل التحديث';
            setTimeout(() => {
              if (pill && !pill.classList.contains('ready')) pill.style.display = 'none';
            }, 4000);
            return;
          }

          if (sData.stagedReady || (!sData.isDownloading && pct >= 100)) {
            clearInterval(silentUpdatePollInterval);
            isSilentAutoUpdating = false;
            onSilentUpdateComplete(data);
          }
        }
      } catch (pollErr) {
        // Ignored during network hiccup
      }
    }, 650);

  } catch (err) {
    console.error('[AutoUpdater] Silent update error:', err);
    if (txt) txt.textContent = 'تعذر التحديث التلقائي';
    setTimeout(() => {
      if (pill) pill.style.display = 'none';
      isSilentAutoUpdating = false;
    }, 4000);
  }
}

function onSilentUpdateComplete(data) {
  const pill = document.getElementById('headerAutoUpdateIndicator');
  const txt = document.getElementById('headerUpdateText');
  const bar = document.getElementById('headerUpdateBar');
  const icon = document.getElementById('headerUpdateIcon');

  pendingAutoRelaunch = true;

  if (pill) {
    pill.classList.add('ready');
    pill.style.display = 'inline-flex';
    pill.title = `التحديث v${data.latestVersion} محمّل وجاهز — اضغط هنا لإعادة التشغيل وتطبيق التحديث فوراً`;
  }
  if (bar) bar.style.width = '100%';
  if (icon) {
    icon.className = 'header-update-icon';
    icon.innerHTML = '<span style="font-size:12px;">🚀</span>';
  }
  if (txt) {
    txt.textContent = `تحديث الآن (v${data.latestVersion})`;
  }

  // Also update Settings -> Updates CTA button to instant "Update Now"
  const dlBtn = document.getElementById('btnDownloadUpdate');
  if (dlBtn) {
    dlBtn.disabled = false;
    dlBtn.innerHTML = `🚀 تحديث الآن وإعادة التشغيل (v${data.latestVersion} جاهز)`;
    dlBtn.onclick = () => applyStagedUpdateNow();
  }

  // Stay in Standby (NEVER force-restart while user is working!)
  showToast(`✅ التحديث v${data.latestVersion} محمّل وجاهز في الخلفية! اضغط على زر "تحديث الآن" في الأعلى وقتما تشاء.`, 'success');
}

function checkPendingAutoUpdateRestart() {
  // Standby mode: keep the "تحديث الآن / Update Now" button visible until user clicks it
}

async function applyStagedUpdateNow() {
  const pill = document.getElementById('headerAutoUpdateIndicator');
  const txt = document.getElementById('headerUpdateText');
  const ver = cachedUpdateInfo?.latestVersion || '';

  const hasActiveCart = typeof state !== 'undefined' && Array.isArray(state.cart) && state.cart.length > 0;
  if (hasActiveCart) {
    const ok = confirm(`يوجد أصناف مفتوحة في السلة حالياً!\n\nهل تريد إعادة تشغيل البرنامج الآن لتطبيق التحديث v${ver}؟`);
    if (!ok) return;
  }

  if (txt) txt.textContent = `🚀 جاري التحديث وإعادة التشغيل...`;
  if (pill) pill.style.pointerEvents = 'none';
  showToast(`🚀 جاري تطبيق التحديث v${ver} وإعادة التشغيل في ثوانٍ...`, 'success');

  try {
    const res = await fetch('/api/update/apply-now', { method: 'POST' });
    const data = await res.json();
    if (!data.success) {
      if (pill) pill.style.pointerEvents = '';
      if (txt) txt.textContent = `تحديث الآن (v${ver})`;
      showToast(`تعذر تطبيق التحديث: ${data.error || 'خطأ غير معروف'}`, 'error');
    }
  } catch (err) {
    // Expected if app closes immediately during restart
  }
}

function handleHeaderUpdateClick() {
  const pill = document.getElementById('headerAutoUpdateIndicator');
  if (!cachedUpdateInfo) {
    manualCheckForUpdates();
    return;
  }

  if (pill && pill.classList.contains('ready')) {
    applyStagedUpdateNow();
  } else if (isSilentAutoUpdating) {
    showToast(`⚡ جاري تحميل التحديث v${cachedUpdateInfo.latestVersion} في الخلفية — سيظهر زر "تحديث الآن" فور الاكتمال.`, 'info');
  } else {
    switchView('settingsView');
    switchSettingsSubtab('updates');
  }
}

function toggleSilentAutoUpdatePref(enabled) {
  localStorage.setItem('quazlink_silent_auto_update', enabled ? 'true' : 'false');
  const label = document.getElementById('labelSilentAutoUpdateStatus');
  if (label) {
    label.textContent = enabled ? 'مفعل تلقائياً ✅' : 'معطل (إشعار يدوي) ⚠️';
    label.style.color = enabled ? '#34d399' : '#f59e0b';
  }
  showToast(enabled ? '✅ تم تفعيل التحديث التلقائي الصامت في الخلفية' : 'تم تحويل التحديث إلى الإشعار اليدوي', 'info');
}

function dismissUpdateBanner() {
  const banner = document.getElementById('updateAlertBanner');
  if (banner) banner.style.display = 'none';
}

function loadUpdatesTab() {
  const curDisplay = document.getElementById('currentAppVerDisplay');
  if (curDisplay && cachedUpdateInfo?.currentVersion) {
    curDisplay.textContent = cachedUpdateInfo.currentVersion;
  }

  if (cachedUpdateInfo) {
    renderUpdateCard(cachedUpdateInfo);
  } else {
    manualCheckForUpdates(true);
  }
}

async function manualCheckForUpdates(silent = false) {
  const btn = document.getElementById('btnManualCheckUpdate');
  const btnText = document.getElementById('btnUpdateText');
  const btnSpinner = document.getElementById('btnUpdateSpinner');
  const statusCard = document.getElementById('updateStatusCard');

  if (btnText && !silent) btnText.textContent = 'جاري الفحص عبر منصة QuazLink والسحابة...';
  if (btnSpinner) btnSpinner.style.display = 'inline';

  try {
    const res = await fetch('/api/update/check');
    const data = await res.json();

    if (btnText) btnText.textContent = '🔄 التحقق من وجود تحديثات (Check for Update)';
    if (btnSpinner) btnSpinner.style.display = 'none';

    if (data.success) {
      cachedUpdateInfo = data;
      const curDisplay = document.getElementById('currentAppVerDisplay');
      if (curDisplay) curDisplay.textContent = data.currentVersion || '1.2.9';
      const headerVer = document.getElementById('headerAppVersionBadge');
      if (headerVer && data.currentVersion) headerVer.textContent = 'v' + data.currentVersion;

      renderUpdateCard(data);

      if (data.hasUpdate) {
        if (!silent) showToast(`🚀 يتوفر تحديث جديد: v${data.latestVersion}`, 'success');
        const navBadge = document.getElementById('navUpdateBadge');
        if (navBadge) navBadge.style.display = 'inline-block';
        const dot = document.getElementById('subtabUpdateDot');
        if (dot) dot.style.display = 'inline-block';
      } else {
        if (!silent) showToast('✅ برنامج الكاشير محدث لأحدث إصدار رسمي!', 'success');
      }
    } else {
      if (statusCard) {
        statusCard.style.display = 'block';
        statusCard.innerHTML = `
          <div style="color: var(--accent-amber); font-size: 0.88rem;">
            ⚠️ تعذر الاتصال بخادم التحديثات: ${data.error || 'يرجى التحقق من اتصالك بالإنترنت.'}
          </div>
        `;
      }
    }
  } catch (err) {
    if (btnText) btnText.textContent = '🔄 التحقق من وجود تحديثات (Check for Update)';
    if (btnSpinner) btnSpinner.style.display = 'none';
    if (!silent) showToast('تعذر فحص التحديثات حالياً', 'error');
  }
}

function renderUpdateCard(data) {
  const card = document.getElementById('updateStatusCard');
  if (!card) return;
  card.style.display = 'block';

  if (data.hasUpdate) {
    const sizeMB = data.assetSize > 0 ? (data.assetSize / (1024 * 1024)).toFixed(1) + ' MB' : '153.6 MB';
    const pubDate = data.publishedAt ? new Date(data.publishedAt).toLocaleDateString('ar-EG') : 'اليوم';

    card.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 14px;">
        <div>
          <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
            <span style="font-size: 1.3rem;">🚀</span>
            <strong class="update-card-title" style="font-size: 1.05rem;">يتوفر إصدار جديد جاهز للتثبيت!</strong>
            <span class="update-version-badge">
              الإصدار الجديد: v${data.latestVersion}
            </span>
          </div>
          <div class="update-meta-text" style="font-size: 0.78rem; margin-bottom: 10px;">
            📅 تاريخ الإطلاق: <b>${pubDate}</b> • 📦 حجم التحديث: <b>${sizeMB}</b>
          </div>
          <div class="update-notes-box">
            <span class="update-notes-title" style="font-size: 0.74rem; font-weight: 700; display: block; margin-bottom: 4px;">ملاحظات الإصدار والتحسينات الجديدة:</span>
            <p class="update-notes-body" style="margin: 0; font-size: 0.76rem; line-height: 1.5; white-space: pre-line;">${data.releaseNotes || 'تحسينات عامة على سرعة الطباعة، حوكمة السيريالات، واستقرار النظام.'}</p>
          </div>
        </div>

        ${data.patchUrl ? `
        <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
          <button type="button" class="btn-checkout primary" style="width: auto; padding: 12px 22px; font-weight: 800; font-size: 0.95rem; background: linear-gradient(135deg, #10b981, #06b6d4); box-shadow: 0 4px 15px rgba(16, 185, 129, 0.35);" onclick="startFastPatchUpdate()">
            ⚡ تحديث فوري سريع (ثانيتين فقط)
          </button>
          <button type="button" class="btn-secondary" style="width: auto; padding: 10px 18px; font-weight: 700; font-size: 0.85rem; border: 1px solid rgba(56, 189, 248, 0.4); color: #38bdf8;" onclick="startUpdateDownload()">
            📦 تثبيت الحزمة الكاملة (Full Setup)
          </button>
        </div>
        ` : `
        <button type="button" class="btn-checkout primary" style="width: auto; padding: 12px 26px; font-weight: 800; font-size: 0.95rem; background: linear-gradient(135deg, #10b981, #06b6d4);" onclick="startUpdateDownload()">
          ⚡ تحميل وتثبيت التحديث الآن
        </button>
        `}
      </div>
    `;
  } else {
    card.innerHTML = `
      <div style="display: flex; align-items: center; gap: 12px;">
        <span style="font-size: 1.5rem;">✅</span>
        <div>
          <strong class="update-card-title" style="font-size: 0.95rem; display: block;">برنامج الكاشير محدث بالكامل (Up-to-Date)!</strong>
          <span class="update-subtext" style="font-size: 0.76rem;">أنت تستخدم أحدث إصدار رسمي معتمد (v${data.currentVersion || '1.0.0'}). لا توجد تحديثات معلقة.</span>
        </div>
      </div>
    `;
  }
}

async function startFastPatchUpdate() {
  const statusCard = document.getElementById('updateStatusCard');
  const progCard = document.getElementById('updateProgressCard');
  const progStats = document.getElementById('updateProgressStats');
  const progBar = document.getElementById('updateProgressBar');

  if (statusCard) statusCard.style.display = 'none';
  if (progCard) progCard.style.display = 'block';

  showToast('⚡ جاري تطبيق التحديث السريع وإعادة التشغيل في ثانيتين...', 'info');

  try {
    const res = await fetch('/api/update/fast-patch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patchUrl: cachedUpdateInfo?.patchUrl || '' }),
    });
    const data = await res.json();

    if (data.success) {
      if (progBar) progBar.style.width = '100%';
      if (progStats) progStats.textContent = '100% (اكتمل التحديث السريع بنجاح)';
      showToast('✅ تم تطبيق التحديث في ثانيتين! جاري تشغيل البرنامج...', 'success');
    } else {
      showToast('خطأ: ' + (data.error || 'تعذر تطبيق التحديث السريع'), 'error');
      if (statusCard) statusCard.style.display = 'block';
      if (progCard) progCard.style.display = 'none';
    }
  } catch (err) {
    showToast('تعذر تطبيق التحديث السريع', 'error');
    if (statusCard) statusCard.style.display = 'block';
    if (progCard) progCard.style.display = 'none';
  }
}

async function startUpdateDownload() {
  const statusCard = document.getElementById('updateStatusCard');
  const progCard = document.getElementById('updateProgressCard');
  const progStats = document.getElementById('updateProgressStats');
  const progBar = document.getElementById('updateProgressBar');

  if (statusCard) statusCard.style.display = 'none';
  if (progCard) progCard.style.display = 'block';

  showToast('⚡ بدأ تحميل حزمة التحديث في الخلفية...', 'info');

  try {
    const res = await fetch('/api/update/download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ downloadUrl: cachedUpdateInfo?.downloadUrl || '' }),
    });
    const data = await res.json();

    if (!data.success) {
      showToast('خطأ: ' + (data.error || 'تعذر بدء التنزيل'), 'error');
      if (statusCard) statusCard.style.display = 'block';
      if (progCard) progCard.style.display = 'none';
      return;
    }

    // Start polling download progress
    if (updateDownloadPollInterval) clearInterval(updateDownloadPollInterval);
    updateDownloadPollInterval = setInterval(async () => {
      try {
        const sRes = await fetch('/api/update/status');
        const sData = await sRes.json();

        if (sData.success) {
          const pct = sData.percent || 0;
          if (progBar) progBar.style.width = pct + '%';
          if (progStats) progStats.textContent = `${pct}% (${sData.downloadedMB || '0'} MB / ${sData.totalMB || '0'} MB)`;

          if (pct >= 100 || !sData.isDownloading) {
            clearInterval(updateDownloadPollInterval);
            if (progStats) progStats.textContent = '100% (اكتمل التنزيل)';
            showToast('✅ اكتمل التنزيل! جاري فتح شاشة التثبيت التفاعلية وإعادة تشغيل البرنامج...', 'success');
          }
        }
      } catch (pollErr) {
        // Ignored during restart
      }
    }, 700);

  } catch (err) {
    showToast('تعذر تنزيل التحديث', 'error');
    if (statusCard) statusCard.style.display = 'block';
    if (progCard) progCard.style.display = 'none';
  }
}


// -------------------------------------------------------------
// Load Settings & License Info
// -------------------------------------------------------------
async function initAppSettings() {
  try {
    const res = await fetch('/api/settings');
    const data = await res.json();
    if (data.success && data.settings) {
      appSettingsCache = { ...appSettingsCache, ...data.settings };
      applyAppSettingsUI();
    }
  } catch (e) {}

  refreshShiftStatus();
  loadGoogleDriveStatus();
  loadBackupSchedule();
}

function applyAppSettingsUI() {
  const shiftsEnabled = appSettingsCache.enable_shifts === 'true';

  // Toggle shift indicator in header & POS shortcut ribbon
  const shiftHeader = document.getElementById('shiftHeaderPill');
  const shiftShortcut = document.getElementById('posShiftShortcutBtn');
  if (shiftHeader) shiftHeader.style.display = shiftsEnabled ? 'flex' : 'none';
  if (shiftShortcut) shiftShortcut.style.display = shiftsEnabled ? 'inline-flex' : 'none';

  // Update modules switches in settings
  const toggleShifts = document.getElementById('setting_enable_shifts');
  const toggleSerials = document.getElementById('setting_enable_serials');
  const toggleAi = document.getElementById('setting_enable_ai_ad');
  const toggleWa = document.getElementById('setting_enable_whatsapp');
  const toggleLedgers = document.getElementById('setting_enable_credit_ledgers');
  const toggleTheme = document.getElementById('setting_theme_light');

  if (toggleShifts) toggleShifts.checked = shiftsEnabled;
  if (toggleSerials) toggleSerials.checked = appSettingsCache.enable_serials !== 'false';
  if (toggleAi) toggleAi.checked = appSettingsCache.enable_ai_ad === 'true';
  if (toggleWa) toggleWa.checked = appSettingsCache.enable_whatsapp !== 'false';
  if (toggleLedgers) toggleLedgers.checked = appSettingsCache.enable_credit_ledgers !== 'false';
  if (toggleTheme) toggleTheme.checked = (localStorage.getItem('quazlink_pos_theme') === 'light' || appSettingsCache.theme === 'light');

  // Update Store fields
  const sName = document.getElementById('setting_store_name');
  const sPhone = document.getElementById('setting_store_phone');
  const sAddr = document.getElementById('setting_store_address');
  const sFooter = document.getElementById('setting_receipt_footer');
  const sWidth = document.getElementById('setting_printer_width');

  if (sName) sName.value = appSettingsCache.store_name || '';
  if (sPhone) sPhone.value = appSettingsCache.store_phone || '';
  if (sAddr) sAddr.value = appSettingsCache.store_address || '';
  if (sFooter) sFooter.value = appSettingsCache.receipt_footer || '';
  if (sWidth) sWidth.value = appSettingsCache.printer_width || '80mm';

  // Update Print Formats switches in settings
  const togglePrintThermal = document.getElementById('setting_print_thermal');
  const togglePrintA4 = document.getElementById('setting_print_a4');
  const togglePrintA5 = document.getElementById('setting_print_a5');
  const selectDefaultPrint = document.getElementById('setting_default_print_format');

  if (togglePrintThermal) togglePrintThermal.checked = appSettingsCache.print_format_thermal !== 'false';
  if (togglePrintA4) togglePrintA4.checked = appSettingsCache.print_format_a4 !== 'false';
  if (togglePrintA5) togglePrintA5.checked = appSettingsCache.print_format_a5 !== 'false';
  if (selectDefaultPrint) selectDefaultPrint.value = appSettingsCache.default_print_format || 'thermal';

  // Update Silent Auto-Update switch in settings
  const toggleSilent = document.getElementById('toggleSilentAutoUpdate');
  const labelSilent = document.getElementById('labelSilentAutoUpdateStatus');
  const isSilent = localStorage.getItem('quazlink_silent_auto_update') !== 'false';
  if (toggleSilent) toggleSilent.checked = isSilent;
  if (labelSilent) {
    labelSilent.textContent = isSilent ? 'مفعل تلقائياً ✅' : 'معطل (إشعار يدوي) ⚠️';
    labelSilent.style.color = isSilent ? '#34d399' : '#f59e0b';
  }

  applyPrintFormatVisibility();
  updateCashierPrintFormatUI();
}

async function loadSettingsAndLicense() {
  await Promise.all([
    initAppSettings(),
    loadLicenseData(),
    loadCreditWallet(),
    loadSyncStatus(),
    loadStoreAndTaxSettings(),
  ]);
  if (appSettingsCache.enable_shifts === 'true') {
    refreshShiftStatus();
    loadShiftsHistory();
  }
}

async function loadLicenseData() {
  try {
    const res = await fetch('/api/license');
    const data = await res.json();
    if (data.success && data.license) {
      currentLicenseCache = data.license;
      renderLicenseUI(data.license);
      if (data.license.isPaywallLocked) {
        showPaywallModal();
      } else {
        hidePaywallModal();
      }
    }
  } catch (e) {}
}

function renderLicenseUI(lic) {
  const hwDisplay = document.getElementById('licenseHwDisplay');
  const statusBadge = document.getElementById('licStatusBadge');
  const tierName = document.getElementById('licTierName');
  const expDate = document.getElementById('licExpiryDate');
  const daysRem = document.getElementById('licDaysRemaining');

  if (hwDisplay) hwDisplay.textContent = lic.hardwareId;

  if (statusBadge) {
    statusBadge.style.color = '';
    statusBadge.style.background = '';
    if (lic.status === 'active') {
      statusBadge.textContent = '✅ مفعل رسمياً';
      statusBadge.className = 'lic-status-badge badge-active';
    } else if (lic.status === 'clock_tampered') {
      statusBadge.textContent = '⛔ ساعة الويندوز متلاعب بها';
      statusBadge.className = 'lic-status-badge badge-warning';
      statusBadge.style.background = 'rgba(239, 68, 68, 0.2)';
      statusBadge.style.color = '#f87171';
    } else if (lic.status === 'trial') {
      statusBadge.textContent = `⚡ تجريبي نشط (${lic.daysRemaining ?? 30} يوم)`;
      statusBadge.className = 'lic-status-badge badge-trial';
    } else {
      statusBadge.textContent = '🔒 منتهي الصلاحية';
      statusBadge.className = 'lic-status-badge badge-warning';
      statusBadge.style.background = 'rgba(239, 68, 68, 0.2)';
      statusBadge.style.color = '#f87171';
    }
  }

  if (tierName) {
    tierName.textContent = lic.tier === 'lifetime'
      ? 'ترخيص دائم (Lifetime License)'
      : lic.tier === 'saas_subscription'
        ? 'اشتراك سنوي دوري (Cloud SaaS)'
        : 'نسخة تجريبية مؤمنة (30-Day Protected Trial)';
  }

  if (expDate) {
    expDate.textContent = lic.expiresAt ? new Date(lic.expiresAt).toLocaleDateString('ar-EG') : 'دائم (غير محدد بأجل)';
  }

  if (daysRem) {
    if (lic.status === 'active' || lic.tier === 'lifetime') {
      daysRem.textContent = 'مدى الحياة ∞';
    } else if (lic.status === 'clock_tampered') {
      daysRem.textContent = 'مغلق (تلاعب بالوقت)';
    } else {
      daysRem.textContent = lic.daysRemaining !== null ? `${lic.daysRemaining} يوم متبقي` : '0 يوم';
    }
  }
}

function copyHardwareId() {
  if (!currentLicenseCache?.hardwareId) return;
  navigator.clipboard.writeText(currentLicenseCache.hardwareId).then(() => {
    showToast('تم نسخ بصمة الجهاز بنجاح. أرسلها لإدارة QuazLink لاستخراج الكود.', 'success');
  });
}

function showPaywallModal(customMessage) {
  const modal = document.getElementById('paywallModal');
  if (!modal) return;
  const hwDisplay = document.getElementById('paywallHwDisplay');
  const title = document.getElementById('paywallTitle');
  const desc = document.getElementById('paywallDesc');
  const waBtn = document.getElementById('btnPaywallWhatsapp');

  const hwId = currentLicenseCache?.hardwareId || 'QL-HW-UNKNOWN';
  if (hwDisplay) hwDisplay.textContent = hwId;

  if (currentLicenseCache?.status === 'clock_tampered') {
    if (title) title.textContent = '⚠️ تم قفل النظام: تلاعب في ساعة وتاريخ الويندوز';
    if (desc) desc.textContent = 'تم اكتشاف تأخير أو تلاعب في ساعة وتاريخ جهاز الكمبيوتر. تم إيقاف عمليات البيع لحماية المنظومة. يرجى ضبط توقيت الويندوز تلقائياً بدقة أو التواصل مع الدعم الفني.';
  } else {
    if (title) title.textContent = '🔒 انتهت فترة التجربة المجانية (30 يوماً)';
    if (desc) desc.textContent = customMessage || 'شكراً لاستخدامك نظام QuazLink POS & ERP. لقد انتهت فترة الـ 30 يوماً التجريبية المصرح بها لهذا العتاد. بياناتك ومخزونك وفواتيرك السابقة محفوظة بأمان 100%. لمواصلة إصدار الفواتير، يرجى تفعيل ترخيص معتمد.';
  }

  if (waBtn) {
    const textMsg = encodeURIComponent(`مرحباً فريق QuazLink، أرغب في شراء وتفعيل ترخيص لبرنامج الكاشير POS. بصمة جهازي هي: ${hwId}`);
    waBtn.href = `https://wa.me/201019078440?text=${textMsg}`;
  }

  modal.style.display = 'flex';
}

function hidePaywallModal() {
  const modal = document.getElementById('paywallModal');
  if (modal) modal.style.display = 'none';
}

function copyPaywallHwId() {
  const hwId = currentLicenseCache?.hardwareId;
  if (!hwId) return;
  navigator.clipboard.writeText(hwId).then(() => {
    showToast('تم نسخ بصمة الجهاز بنجاح. أرسلها لإدارة QuazLink لتوليد كود التفعيل.', 'success');
  });
}

function openPaywallSettings() {
  hidePaywallModal();
  switchView('settingsView');
  switchSettingsSubtab('license');
}

async function submitPaywallActivate() {
  const input = document.getElementById('paywallKeyInput');
  const key = input ? input.value.trim() : '';
  if (!key) {
    showToast('برجاء كتابة أو لصق مفتاح الترخيص.', 'warning');
    return;
  }

  try {
    const res = await fetch('/api/license/activate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    });
    const data = await res.json();
    if (data.success) {
      showToast(data.message || 'تم تفعيل الترخيص بنجاح!', 'success');
      hidePaywallModal();
      loadLicenseData();
    } else {
      showToast(data.message || 'فشل التفعيل: مفتاح غير صالح', 'error');
    }
  } catch (e) {
    showToast('تعذر الاتصال بخدمة التراخيص', 'error');
  }
}

async function submitActivateLicense() {
  const input = document.getElementById('licenseKeyInput');
  const key = input ? input.value.trim() : '';
  if (!key) {
    showToast('برجاء كتابة أو لصق مفتاح الترخيص.', 'warning');
    return;
  }

  try {
    const res = await fetch('/api/license/activate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    });
    const data = await res.json();
    if (data.success) {
      showToast(data.message || 'تم تفعيل الترخيص بنجاح!', 'success');
      if (input) input.value = '';
      hidePaywallModal();
      loadLicenseData();
    } else {
      showToast(data.message || 'فشل التفعيل: مفتاح غير صالح', 'error');
    }
  } catch (e) {
    showToast('تعذر الاتصال بخدمة التراخيص', 'error');
  }
}

function onShiftToggleChanged() {
  const checked = document.getElementById('setting_enable_shifts')?.checked;
  if (checked) {
    showToast('تم تحديد تفعيل إدارة الورديات. اضغط "حفظ إعدادات الموديولات" لتطبيق التغيير.', 'info');
  } else {
    showToast('تم إلغاء تفعيل الورديات. سيتمكن الكاشير من البيع المباشر دون الحاجة لفتح وردية.', 'info');
  }
}

async function onAiAdToggleChanged() {
  const isEnabled = document.getElementById('setting_enable_ai_ad')?.checked ? 'true' : 'false';
  appSettingsCache.enable_ai_ad = isEnabled;
  try {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enable_ai_ad: isEnabled }),
    });
    showToast(isEnabled === 'true' ? 'تم تفعيل زر إعلانات الذكاء الاصطناعي في المخزن ✨' : 'تم إخفاء زر إعلانات الذكاء الاصطناعي بنجاح', 'info');
    if (cachedProducts && cachedProducts.length > 0) {
      renderInventoryTable(cachedProducts);
    }
  } catch (e) {
    showToast('تعذر حفظ إعداد إعلانات الذكاء الاصطناعي', 'error');
  }
}

async function saveModuleSettings() {
  const enableShifts = document.getElementById('setting_enable_shifts')?.checked ? 'true' : 'false';
  const enableSerials = document.getElementById('setting_enable_serials')?.checked ? 'true' : 'false';
  const enableAi = document.getElementById('setting_enable_ai_ad')?.checked ? 'true' : 'false';
  const enableWa = document.getElementById('setting_enable_whatsapp')?.checked ? 'true' : 'false';
  const enableLedgers = document.getElementById('setting_enable_credit_ledgers')?.checked ? 'true' : 'false';
  const themeVal = document.getElementById('setting_theme_light')?.checked ? 'light' : 'dark';

  const payload = {
    enable_shifts: enableShifts,
    enable_serials: enableSerials,
    enable_ai_ad: enableAi,
    enable_whatsapp: enableWa,
    enable_credit_ledgers: enableLedgers,
    theme: themeVal,
  };

  try {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (data.success) {
      appSettingsCache = { ...appSettingsCache, ...data.settings };
      applyAppSettingsUI();
      if (cachedProducts && cachedProducts.length > 0) {
        renderInventoryTable(cachedProducts);
      }
      showToast('تم حفظ وتطبيق تخصيص الموديولات بنجاح!', 'success');
      refreshShiftStatus();
    }
  } catch (e) {
    showToast('تعذر حفظ الإعدادات', 'error');
  }
}

// -------------------------------------------------------------
// Store, Business Profile & ETA Egyptian Tax Authority Settings
// -------------------------------------------------------------
async function loadStoreAndTaxSettings() {
  try {
    const [settingsRes, profileRes] = await Promise.all([
      fetch('/api/settings').then((r) => r.json()).catch(() => ({})),
      fetch('/api/business-profile').then((r) => r.json()).catch(() => ({})),
    ]);

    const s = settingsRes.success ? settingsRes.settings : {};
    const p = profileRes.success ? profileRes.profile : {};

    const sName = document.getElementById('setting_store_name');
    const sTax = document.getElementById('setting_tax_number');
    const sPhone = document.getElementById('setting_store_phone');
    const sAddr = document.getElementById('setting_store_address');
    const sBranch = document.getElementById('setting_tax_branch');
    const sCurr = document.getElementById('setting_currency');
    const sFooter = document.getElementById('setting_receipt_footer');
    const sWidth = document.getElementById('setting_printer_width');
    const sEta = document.getElementById('setting_enable_eta_receipts');

    if (sName) sName.value = p?.business_name || s?.store_name || '';
    if (sTax) sTax.value = p?.tax_number || s?.tax_number || '';
    if (sPhone) sPhone.value = p?.phone || s?.store_phone || '';
    if (sAddr) sAddr.value = p?.address || s?.store_address || '';
    if (sBranch) sBranch.value = p?.branch_code || '0';
    if (sCurr) sCurr.value = p?.currency || 'EGP';
    if (sFooter) sFooter.value = p?.receipt_footer || s?.receipt_footer || '';
    if (sWidth) sWidth.value = s?.printer_width || '80mm';
    if (sEta) sEta.checked = s?.enable_eta_receipts !== 'false';

    const togglePrintThermal = document.getElementById('setting_print_thermal');
    const togglePrintA4 = document.getElementById('setting_print_a4');
    const togglePrintA5 = document.getElementById('setting_print_a5');
    const selectDefaultPrint = document.getElementById('setting_default_print_format');

    if (togglePrintThermal) togglePrintThermal.checked = s?.print_format_thermal !== 'false';
    if (togglePrintA4) togglePrintA4.checked = s?.print_format_a4 !== 'false';
    if (togglePrintA5) togglePrintA5.checked = s?.print_format_a5 !== 'false';
    if (selectDefaultPrint) selectDefaultPrint.value = s?.default_print_format || 'thermal';

    // v1.4.11: Sync Sleek Segmented Controls & Invoice Designer Studio State
    syncSegmentedGroup('segPrinterWidth', s?.printer_width || '80mm');
    const styleVal = s?.invoice_style || 'classic';
    const accentVal = s?.invoice_accent_color || '#0f172a';
    const logoPosVal = s?.invoice_logo_position || 'right';
    const logoSizeVal = s?.invoice_logo_size || 'md';
    liveInvoiceLogoData = s?.invoice_logo_data || '';

    const elStyle = document.getElementById('setting_invoice_style');
    const elAccent = document.getElementById('setting_invoice_accent_color');
    const elLogoPos = document.getElementById('setting_invoice_logo_position');
    const elLogoSize = document.getElementById('setting_invoice_logo_size');
    const elShowTitle = document.getElementById('setting_invoice_show_title_badge');
    const elCustomTitle = document.getElementById('setting_invoice_custom_title');
    const elShowTax = document.getElementById('setting_invoice_show_tax_info');
    const elShowSig = document.getElementById('setting_invoice_show_signatures');
    const elShowTaf = document.getElementById('setting_invoice_show_tafqeet');
    const elShowBar = document.getElementById('setting_invoice_show_barcode');
    const elShowPow = document.getElementById('setting_invoice_show_powered_by');

    if (elStyle) elStyle.value = styleVal;
    if (elAccent) elAccent.value = accentVal;
    if (elLogoPos) elLogoPos.value = logoPosVal;
    if (elLogoSize) elLogoSize.value = logoSizeVal;
    if (elShowTitle) elShowTitle.checked = s?.invoice_show_title_badge !== 'false';
    if (elCustomTitle) elCustomTitle.value = s?.invoice_custom_title || '';
    if (elShowTax) elShowTax.checked = s?.invoice_show_tax_info !== 'false';
    if (elShowSig) elShowSig.checked = s?.invoice_show_signatures !== 'false';
    if (elShowTaf) elShowTaf.checked = s?.invoice_show_tafqeet !== 'false';
    if (elShowBar) elShowBar.checked = s?.invoice_show_barcode !== 'false';
    if (elShowPow) elShowPow.checked = s?.invoice_show_powered_by !== 'false';

    // Load extra store mobile numbers
    let loadedExtraPhones = [];
    if (typeof s?.store_extra_phones === 'string' && s.store_extra_phones.trim()) {
      try {
        const parsed = JSON.parse(s.store_extra_phones);
        if (Array.isArray(parsed)) loadedExtraPhones = parsed;
      } catch {
        loadedExtraPhones = s.store_extra_phones.split(/[,،\n]/).map((x) => x.trim()).filter(Boolean);
      }
    }
    renderExtraStorePhonesInputs(loadedExtraPhones);
    onInvoiceTitleBadgeToggle(true);

    syncInvoiceStyleCards(styleVal);
    syncAccentSwatches(accentVal);
    syncSegmentedGroup('segLogoPosition', logoPosVal);
    syncSegmentedGroup('segLogoSize', logoSizeVal);
    updateLogoThumbPreview();

    syncDefaultFormatDropdown();
    applyPrintFormatVisibility();
    updateCashierPrintFormatUI();
    storePreviewFormat = s?.default_print_format || 'thermal';
    storePreviewZoomOverride = null;
    requestAnimationFrame(() => {
      renderStoreLivePreview();
      setTimeout(renderStoreLivePreview, 120);
    });
  } catch (e) {
    console.error('Error loading store & tax settings:', e);
  }
}

async function saveStoreSettings() {
  const sName = document.getElementById('setting_store_name')?.value.trim();
  const sTax = document.getElementById('setting_tax_number')?.value.trim();
  const sPhone = document.getElementById('setting_store_phone')?.value.trim();
  const sAddr = document.getElementById('setting_store_address')?.value.trim();
  const sBranch = document.getElementById('setting_tax_branch')?.value.trim();
  const sCurr = document.getElementById('setting_currency')?.value.trim();
  const sFooter = document.getElementById('setting_receipt_footer')?.value.trim();
  const sWidth = document.getElementById('setting_printer_width')?.value;
  const enableEta = document.getElementById('setting_enable_eta_receipts')?.checked ? 'true' : 'false';

  const printThermal = document.getElementById('setting_print_thermal')?.checked ? 'true' : 'false';
  const printA4 = document.getElementById('setting_print_a4')?.checked ? 'true' : 'false';
  const printA5 = document.getElementById('setting_print_a5')?.checked ? 'true' : 'false';
  let defaultFormat = document.getElementById('setting_default_print_format')?.value || 'thermal';

  // Safety guard: ensure at least one format is enabled
  if (printThermal === 'false' && printA4 === 'false' && printA5 === 'false') {
    showToast('⚠️ لا يمكن حفظ الإعدادات: يجب الإبقاء على نوع طباعة واحد مفعل على الأقل!', 'warning');
    return;
  }

  // Ensure default format is an enabled format
  if (defaultFormat === 'thermal' && printThermal === 'false') {
    defaultFormat = printA4 === 'true' ? 'a4' : 'a5';
  } else if (defaultFormat === 'a4' && printA4 === 'false') {
    defaultFormat = printThermal === 'true' ? 'thermal' : 'a5';
  } else if (defaultFormat === 'a5' && printA5 === 'false') {
    defaultFormat = printThermal === 'true' ? 'thermal' : 'a4';
  }

  const settingsPayload = {
    store_name: sName || appSettingsCache.store_name,
    tax_number: sTax || '',
    store_phone: sPhone || appSettingsCache.store_phone,
    store_extra_phones: JSON.stringify(getExtraStorePhonesFromForm()),
    store_address: sAddr || appSettingsCache.store_address,
    receipt_footer: sFooter || appSettingsCache.receipt_footer,
    printer_width: sWidth || '80mm',
    enable_eta_receipts: enableEta,
    print_format_thermal: printThermal,
    print_format_a4: printA4,
    print_format_a5: printA5,
    default_print_format: defaultFormat,
    invoice_style: document.getElementById('setting_invoice_style')?.value || 'classic',
    invoice_accent_color: document.getElementById('setting_invoice_accent_color')?.value || '#0f172a',
    invoice_logo_data: liveInvoiceLogoData || '',
    invoice_logo_position: document.getElementById('setting_invoice_logo_position')?.value || 'right',
    invoice_logo_size: document.getElementById('setting_invoice_logo_size')?.value || 'md',
    invoice_show_title_badge: document.getElementById('setting_invoice_show_title_badge')?.checked ? 'true' : 'false',
    invoice_custom_title: document.getElementById('setting_invoice_custom_title')?.value?.trim() || '',
    invoice_show_tax_info: document.getElementById('setting_invoice_show_tax_info')?.checked ? 'true' : 'false',
    invoice_show_signatures: document.getElementById('setting_invoice_show_signatures')?.checked ? 'true' : 'false',
    invoice_show_tafqeet: document.getElementById('setting_invoice_show_tafqeet')?.checked ? 'true' : 'false',
    invoice_show_barcode: document.getElementById('setting_invoice_show_barcode')?.checked ? 'true' : 'false',
    invoice_show_powered_by: document.getElementById('setting_invoice_show_powered_by')?.checked ? 'true' : 'false',
  };

  const profilePayload = {
    businessName: sName || undefined,
    taxNumber: sTax || undefined,
    phone: sPhone || undefined,
    address: sAddr || undefined,
    receiptFooter: sFooter || undefined,
    currency: sCurr || 'EGP',
    branchCode: sBranch || '0',
  };

  try {
    const [resSet, resProf] = await Promise.all([
      fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settingsPayload),
      }),
      fetch('/api/business-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profilePayload),
      }),
    ]);

    const dataSet = await resSet.json();
    if (dataSet.success) {
      appSettingsCache = { ...appSettingsCache, ...dataSet.settings, currency: sCurr || 'EGP', tax_branch: sBranch || '0' };
      applyPrintFormatVisibility();
      updateCashierPrintFormatUI();
      renderStoreLivePreview();
      showToast('✅ تم حفظ بيانات المنشأة وخيارات الطباعة بنجاح!', 'success');
    }
  } catch (e) {
    showToast('تعذر حفظ بيانات المحل والملف الضريبي', 'error');
  }
}

// -------------------------------------------------------------
// v1.4.11: Pro Invoice Designer Studio + Live Zoom Preview (Settings → Store)
// -------------------------------------------------------------
let storePreviewFormat = 'thermal';
let storePreviewSampleMode = 'products';
let storePreviewZoomOverride = null; // null = Auto-Fit, number = manual zoom factor (0.4 to 1.8)
let storePreviewLastAutoScale = 1;
let liveInvoiceLogoData = '';
let storeLivePreviewDebounce = null;
let storePreviewResizeObserver = null;

function syncSegmentedGroup(containerId, activeVal) {
  const grp = document.getElementById(containerId);
  if (!grp) return;
  grp.querySelectorAll('.sleek-seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-val') === activeVal);
  });
}

function syncInvoiceStyleCards(styleVal) {
  const grp = document.getElementById('invoiceStyleSelector');
  if (!grp) return;
  grp.querySelectorAll('.invoice-style-card').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-style') === styleVal);
  });
}

function syncAccentSwatches(hex) {
  const norm = String(hex || '#0f172a').toLowerCase();
  const grp = document.getElementById('invoiceAccentSwatches');
  if (grp) {
    grp.querySelectorAll('.accent-swatch').forEach((btn) => {
      btn.classList.toggle('active', String(btn.getAttribute('data-color') || '').toLowerCase() === norm);
    });
  }
  const picker = document.getElementById('setting_invoice_accent_color');
  if (picker && /^#[0-9a-f]{6}$/i.test(norm)) {
    picker.value = norm;
  }
}

function updateLogoThumbPreview() {
  const box = document.getElementById('storeLogoThumbBox');
  const rmBtn = document.getElementById('btnRemoveInvoiceLogo');
  if (box) {
    if (liveInvoiceLogoData) {
      box.innerHTML = `<img src="${liveInvoiceLogoData}" alt="Store Logo" />`;
    } else {
      box.innerHTML = `<span class="logo-thumb-placeholder">🖼️</span>`;
    }
  }
  if (rmBtn) {
    rmBtn.style.display = liveInvoiceLogoData ? 'inline-flex' : 'none';
  }
}

function selectPrinterWidth(widthVal) {
  const input = document.getElementById('setting_printer_width');
  if (input) input.value = widthVal;
  syncSegmentedGroup('segPrinterWidth', widthVal);
  onStorePrinterWidthChanged();
}

function selectDefaultPrintFormat(fmt) {
  const input = document.getElementById('setting_default_print_format');
  if (input) input.value = fmt;
  onDefaultPrintFormatChanged();
  syncDefaultFormatDropdown();
}

function selectInvoiceStyle(styleVal) {
  const input = document.getElementById('setting_invoice_style');
  if (input) input.value = styleVal;
  syncInvoiceStyleCards(styleVal);
  renderStoreLivePreview();
}

function selectInvoiceAccentColor(hex, fromPicker = false) {
  const picker = document.getElementById('setting_invoice_accent_color');
  if (picker && !fromPicker) picker.value = hex;
  syncAccentSwatches(hex);
  scheduleStoreLivePreview();
}

function selectLogoPosition(pos) {
  const input = document.getElementById('setting_invoice_logo_position');
  if (input) input.value = pos;
  syncSegmentedGroup('segLogoPosition', pos);
  renderStoreLivePreview();
}

function selectLogoSize(sz) {
  const input = document.getElementById('setting_invoice_logo_size');
  if (input) input.value = sz;
  syncSegmentedGroup('segLogoSize', sz);
  renderStoreLivePreview();
}

function handleInvoiceLogoUpload(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    showToast('⚠️ يرجى اختيار ملف صورة صالح (PNG / JPG / WebP)', 'warning');
    return;
  }
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 320;
        let w = img.width || maxDim;
        let h = img.height || maxDim;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        liveInvoiceLogoData = canvas.toDataURL('image/png');
        updateLogoThumbPreview();
        renderStoreLivePreview();
        showToast('✅ تم تحميل شعار المتجر — اضغط "حفظ" لتثبيته على جميع الفواتير.', 'success');
      } catch (err) {
        showToast('تعذر معالجة صورة الشعار', 'error');
      }
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
  event.target.value = '';
}

function removeInvoiceLogo() {
  liveInvoiceLogoData = '';
  updateLogoThumbPreview();
  renderStoreLivePreview();
  showToast('تم إزالة اللوجو من المعاينة (اضغط حفظ للتأكيد).', 'info');
}

function adjustStorePreviewZoom(delta) {
  const current = storePreviewZoomOverride !== null ? storePreviewZoomOverride : storePreviewLastAutoScale;
  storePreviewZoomOverride = Math.max(0.35, Math.min(1.8, Math.round((current + delta) * 100) / 100));
  renderStoreLivePreview();
}

function resetStorePreviewZoom() {
  storePreviewZoomOverride = null;
  renderStoreLivePreview();
}

function openStorePreviewFullscreen() {
  const liveCfg = getLiveStoreFormSettings();
  const sample = getStorePreviewSampleData();
  const html = generateInvoiceHtml(sample.invoice, sample.items, sample.contact, storePreviewFormat, liveCfg);
  const w = window.open('', '_blank', 'width=940,height=980');
  if (!w) {
    showToast('⚠️ تعذر فتح نافذة المعاينة المكبرة', 'warning');
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
}

function getExtraStorePhonesFromForm() {
  const container = document.getElementById('storeExtraPhonesList');
  if (!container) return [];
  return Array.from(container.querySelectorAll('input.extra-store-phone-input'))
    .map((inp) => inp.value.trim())
    .filter(Boolean);
}

function renderExtraStorePhonesInputs(phones = []) {
  const container = document.getElementById('storeExtraPhonesList');
  if (!container) return;
  container.innerHTML = '';
  (phones || []).forEach((val) => appendExtraStorePhoneRow(val));
}

function appendExtraStorePhoneRow(initialVal = '') {
  const container = document.getElementById('storeExtraPhonesList');
  if (!container) return;
  const row = document.createElement('div');
  row.className = 'extra-phone-row';
  row.innerHTML = `
    <input type="text" class="extra-store-phone-input" placeholder="رقم موبايل / واتساب إضافي (مثال: 010xxxxxxxx)" value="${escapeHtml(initialVal)}" oninput="scheduleStoreLivePreview()">
    <button type="button" class="btn-remove-extra-phone" title="حذف الرقم" onclick="this.parentElement.remove(); scheduleStoreLivePreview();">×</button>
  `;
  container.appendChild(row);
}

function addExtraStorePhone() {
  appendExtraStorePhoneRow('');
  const container = document.getElementById('storeExtraPhonesList');
  const lastInp = container?.querySelector('.extra-phone-row:last-child input');
  if (lastInp) lastInp.focus();
}

function onInvoiceTitleBadgeToggle(skipPreview = false) {
  const checked = document.getElementById('setting_invoice_show_title_badge')?.checked !== false;
  const row = document.getElementById('customInvoiceTitleRow');
  if (row) row.style.display = checked ? 'flex' : 'none';
  if (!skipPreview) scheduleStoreLivePreview();
}

function getLiveStoreFormSettings() {
  const sName = document.getElementById('setting_store_name')?.value?.trim();
  const sTax = document.getElementById('setting_tax_number')?.value?.trim();
  const sPhone = document.getElementById('setting_store_phone')?.value?.trim();
  const sAddr = document.getElementById('setting_store_address')?.value?.trim();
  const sBranch = document.getElementById('setting_tax_branch')?.value?.trim();
  const sCurr = document.getElementById('setting_currency')?.value?.trim();
  const sFooter = document.getElementById('setting_receipt_footer')?.value?.trim();
  const sWidth = document.getElementById('setting_printer_width')?.value || '80mm';
  const sEta = document.getElementById('setting_enable_eta_receipts');

  return {
    store_name: sName || appSettingsCache.store_name || 'اسم متجرك هنا',
    tax_number: sTax !== undefined ? sTax : (appSettingsCache.tax_number || ''),
    store_phone: sPhone || appSettingsCache.store_phone || '01000000000',
    store_extra_phones: getExtraStorePhonesFromForm(),
    store_address: sAddr || appSettingsCache.store_address || 'القاهرة، مصر',
    tax_branch: sBranch || '',
    currency: sCurr || 'EGP',
    receipt_footer: sFooter || appSettingsCache.receipt_footer || 'البضاعة المباعة ترد وتستبدل خلال 14 يوماً وفقاً لقانون حماية المستهلك',
    printer_width: sWidth,
    enable_eta_receipts: sEta ? (sEta.checked ? 'true' : 'false') : 'true',
    invoice_style: document.getElementById('setting_invoice_style')?.value || 'classic',
    invoice_accent_color: document.getElementById('setting_invoice_accent_color')?.value || '#0f172a',
    invoice_logo_data: liveInvoiceLogoData || '',
    invoice_logo_position: document.getElementById('setting_invoice_logo_position')?.value || 'right',
    invoice_logo_size: document.getElementById('setting_invoice_logo_size')?.value || 'md',
    invoice_show_title_badge: document.getElementById('setting_invoice_show_title_badge')?.checked !== false ? 'true' : 'false',
    invoice_custom_title: document.getElementById('setting_invoice_custom_title')?.value?.trim() || '',
    invoice_show_tax_info: document.getElementById('setting_invoice_show_tax_info')?.checked !== false ? 'true' : 'false',
    invoice_show_signatures: document.getElementById('setting_invoice_show_signatures')?.checked !== false ? 'true' : 'false',
    invoice_show_tafqeet: document.getElementById('setting_invoice_show_tafqeet')?.checked !== false ? 'true' : 'false',
    invoice_show_barcode: document.getElementById('setting_invoice_show_barcode')?.checked !== false ? 'true' : 'false',
    invoice_show_powered_by: document.getElementById('setting_invoice_show_powered_by')?.checked !== false ? 'true' : 'false',
  };
}

function getStorePreviewSampleData() {
  const nowIso = new Date().toISOString();
  if (storePreviewSampleMode === 'services') {
    return {
      invoice: {
        invoiceNumber: 'INV-SRV-2026-0094',
        createdAt: nowIso,
        paymentMethod: 'cash',
        subtotal: 5100,
        discountAmount: 560,
        taxVat14: 0,
        finalAmount: 4540,
        paidAmount: 4540,
        remainingAmount: 0,
      },
      items: [
        {
          productName: 'باقة برنامج QuazLink ERP (رخصة دائمة)',
          productBarcode: 'SRV-ERP-PRO',
          unitLabel: 'خدمة / باقة',
          quantity: 1,
          unitPrice: 4500,
          totalPrice: 4000,
        },
        {
          productName: 'تركيب وتعريف طابعة حرارية + قارئ باركود',
          productBarcode: 'SRV-SETUP-01',
          unitLabel: 'خدمة فنية',
          quantity: 1,
          unitPrice: 600,
          totalPrice: 540,
        },
      ],
      contact: {
        name: 'أكاديمية المستقبل للتدريب',
        phone: '01099887766',
        address: 'مدينة نصر، القاهرة',
        taxId: '489-182-502',
      },
    };
  }

  return {
    invoice: {
      invoiceNumber: 'INV-B01-POS01-0042',
      createdAt: nowIso,
      paymentMethod: 'cash',
      subtotal: 6600,
      discountAmount: 0,
      taxVat14: 0,
      finalAmount: 6600,
      paidAmount: 6600,
      remainingAmount: 0,
    },
    items: [
      {
        productName: 'طقم كاسات كريستال بوهيمي فاخر',
        productBarcode: '6224008812005',
        unitLabel: 'كرتونة (4 عبوات)',
        quantity: 2,
        unitPrice: 2400,
        totalPrice: 4800,
      },
      {
        productName: 'طقم شاي بورسلين حراري 18 قطعة',
        productBarcode: '6224008819901',
        unitLabel: 'عبوة فرط',
        serialNumber: 'PR-2026-8841',
        quantity: 2,
        unitPrice: 900,
        totalPrice: 1800,
      },
    ],
    contact: {
      name: 'شركة النيل للتجارة (عميل نموذجي)',
      phone: '01122334455',
      address: 'المعادي، القاهرة',
      taxId: '310-445-900',
    },
  };
}

function switchStorePreviewFormat(fmt) {
  if (!['thermal', 'a4', 'a5'].includes(fmt)) return;
  storePreviewFormat = fmt;
  renderStoreLivePreview();
}

function switchStorePreviewSample(mode) {
  storePreviewSampleMode = mode === 'services' ? 'services' : 'products';
  renderStoreLivePreview();
}

function onStorePrinterWidthChanged() {
  storePreviewFormat = 'thermal';
  renderStoreLivePreview();
}

function scheduleStoreLivePreview() {
  if (storeLivePreviewDebounce) clearTimeout(storeLivePreviewDebounce);
  storeLivePreviewDebounce = setTimeout(() => {
    renderStoreLivePreview();
  }, 45);
}

function renderStoreLivePreview() {
  const stage = document.getElementById('storeLivePreviewStage');
  const host = document.getElementById('storeLivePreviewHost');
  if (!stage || !host) return;

  const liveCfg = getLiveStoreFormSettings();
  const is58 = liveCfg.printer_width === '58mm';

  // Update active format tabs & disabled states
  const thermalEnabled = document.getElementById('setting_print_thermal')?.checked !== false;
  const a4Enabled = document.getElementById('setting_print_a4')?.checked !== false;
  const a5Enabled = document.getElementById('setting_print_a5')?.checked !== false;

  const btnT = document.getElementById('btnStorePreviewThermal');
  const btnA4 = document.getElementById('btnStorePreviewA4');
  const btnA5 = document.getElementById('btnStorePreviewA5');
  const thermalLbl = document.getElementById('storePreviewThermalTabLabel');
  const metaPill = document.getElementById('storePreviewPaperMeta');

  if (thermalLbl) thermalLbl.textContent = is58 ? 'حراري 58mm' : 'حراري 80mm';
  if (btnT) {
    btnT.classList.toggle('active', storePreviewFormat === 'thermal');
    btnT.classList.toggle('format-disabled', !thermalEnabled);
  }
  if (btnA4) {
    btnA4.classList.toggle('active', storePreviewFormat === 'a4');
    btnA4.classList.toggle('format-disabled', !a4Enabled);
  }
  if (btnA5) {
    btnA5.classList.toggle('active', storePreviewFormat === 'a5');
    btnA5.classList.toggle('format-disabled', !a5Enabled);
  }

  const btnSampProd = document.getElementById('btnStoreSampleProducts');
  const btnSampSrv = document.getElementById('btnStoreSampleServices');
  if (btnSampProd) btnSampProd.classList.toggle('active', storePreviewSampleMode === 'products');
  if (btnSampSrv) btnSampSrv.classList.toggle('active', storePreviewSampleMode === 'services');

  if (metaPill) {
    if (storePreviewFormat === 'a4') metaPill.textContent = 'A4 • 210 × 297 mm';
    else if (storePreviewFormat === 'a5') metaPill.textContent = 'A5 • 148 × 210 mm';
    else metaPill.textContent = is58 ? '58mm Thermal (384px)' : '80mm Thermal (576px)';
  }

  const sample = getStorePreviewSampleData();
  const html = generateInvoiceHtml(sample.invoice, sample.items, sample.contact, storePreviewFormat, liveCfg);

  const baseW = storePreviewFormat === 'a4'
    ? 794
    : storePreviewFormat === 'a5'
      ? 559
      : (is58 ? 235 : 320);

  const availW = Math.max((stage.clientWidth || 400) - 24, 220);
  const availH = Math.max((stage.clientHeight || 480) - 24, 240);
  const initialH = storePreviewFormat === 'a4' ? 980 : storePreviewFormat === 'a5' ? 720 : 520;

  // Smart Full-Page Auto-Fit: fits BOTH width & height cleanly when in Fit mode!
  const calcScaleForHeight = (docH) => {
    const fitW = availW / baseW;
    const fitH = availH / docH;
    const autoS = Math.max(0.28, Math.min(1, fitW, fitH));
    storePreviewLastAutoScale = autoS;
    return storePreviewZoomOverride !== null ? storePreviewZoomOverride : autoS;
  };

  let scale = calcScaleForHeight(initialH);
  const applyScaleLayout = (docH, s) => {
    const scaledW = Math.ceil(baseW * s);
    const scaledH = Math.ceil(docH * s);
    const isOverflowX = scaledW > availW;
    stage.classList.toggle('zoomed-mode', isOverflowX);
    host.style.width = `${scaledW}px`;
    host.style.height = `${scaledH}px`;
    const frame = document.getElementById('storePreviewPaperFrame');
    if (frame) {
      frame.style.left = isOverflowX ? '0' : '50%';
      frame.style.transform = isOverflowX ? `scale(${s})` : `translateX(-50%) scale(${s})`;
      frame.style.transformOrigin = isOverflowX ? 'top left' : 'top center';
    }
    const zoomPctEl = document.getElementById('storePreviewZoomPct');
    if (zoomPctEl) {
      zoomPctEl.textContent = `${Math.round(s * 100)}%`;
    }
  };

  host.innerHTML = `
    <div class="store-preview-paper-frame paper-${storePreviewFormat}" id="storePreviewPaperFrame" style="position:absolute; top:0; width:${baseW}px;">
      <iframe id="storeLivePreviewIframe" srcdoc="${html.replace(/"/g, '&quot;')}" style="width:${baseW}px; height:${initialH}px; border:none; display:block; background:#fff;" scrolling="no"></iframe>
    </div>
  `;
  applyScaleLayout(initialH, scale);

  const iframe = document.getElementById('storeLivePreviewIframe');
  if (iframe) {
    const syncFrameHeight = () => {
      try {
        const doc = iframe.contentDocument || iframe.contentWindow?.document;
        if (doc && doc.body) {
          doc.body.style.overflow = 'hidden';
          doc.documentElement.style.overflow = 'hidden';
          const contentH = Math.max(doc.body.scrollHeight, doc.documentElement.scrollHeight, doc.body.offsetHeight);
          const finalH = Math.max(contentH + 14, storePreviewFormat === 'thermal' ? 360 : 540);
          iframe.style.height = `${finalH}px`;
          scale = calcScaleForHeight(finalH);
          applyScaleLayout(finalH, scale);
        }
      } catch (err) {}
    };
    iframe.onload = syncFrameHeight;
    setTimeout(syncFrameHeight, 50);
    setTimeout(syncFrameHeight, 220);
  }

  // Keep preview cleanly fitted when window/panel resizes
  if (!storePreviewResizeObserver && typeof ResizeObserver !== 'undefined') {
    storePreviewResizeObserver = new ResizeObserver(() => {
      const pane = document.getElementById('paneSettingsStore');
      if (pane && pane.style.display !== 'none') {
        scheduleStoreLivePreview();
      }
    });
    storePreviewResizeObserver.observe(stage);
  }
}

function printStoreLivePreviewSample() {
  const liveCfg = getLiveStoreFormSettings();
  const sample = getStorePreviewSampleData();
  const html = generateInvoiceHtml(sample.invoice, sample.items, sample.contact, storePreviewFormat, liveCfg);
  const w = window.open('', '_blank', 'width=860,height=920');
  if (!w) {
    showToast('⚠️ تعذر فتح نافذة الطباعة التجريبية', 'warning');
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  setTimeout(() => {
    try {
      w.focus();
      w.print();
    } catch (e) {}
  }, 260);
}

// -------------------------------------------------------------
// Credit Wallet & Cloud Services Vouchers
// -------------------------------------------------------------
async function loadCreditWallet() {
  try {
    const res = await fetch('/api/credits');
    const data = await res.json();
    if (data.success && data.credits) {
      const ai = data.credits.ai_tokens || { balance: 0, totalConsumed: 0 };
      const wa = data.credits.whatsapp_messages || { balance: 0, totalConsumed: 0 };

      const aiEl = document.getElementById('creditsAiTokens');
      const aiConsEl = document.getElementById('creditsAiConsumed');
      const waEl = document.getElementById('creditsWaMessages');
      const waConsEl = document.getElementById('creditsWaConsumed');

      if (aiEl) aiEl.textContent = ai.balance;
      if (aiConsEl) aiConsEl.textContent = `${ai.totalConsumed || 0} توكن`;
      if (waEl) waEl.textContent = wa.balance;
      if (waConsEl) waConsEl.textContent = `${wa.totalConsumed || 0} رسالة`;
    }
  } catch (e) {
    console.error('Error loading credits:', e);
  }
}

async function submitRedeemVoucher() {
  const input = document.getElementById('voucherCodeInput');
  const voucher = input ? input.value.trim() : '';
  if (!voucher) {
    showToast('برجاء إدخال كود الكوبون للشحن.', 'warning');
    return;
  }

  try {
    const res = await fetch('/api/credits/redeem', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voucher }),
    });
    const data = await res.json();
    if (data.success) {
      showToast(data.message || '✅ تم شحن الرصيد بنجاح!', 'success');
      if (input) input.value = '';
      loadCreditWallet();
    } else {
      showToast(data.message || 'كود الكوبون غير صالح أو تم استخدامه مسبقاً', 'error');
    }
  } catch (e) {
    showToast('تعذر الاتصال بخدمة شحن الكريديت', 'error');
  }
}

async function generateDemoVoucher(type = 'ai') {
  const randomHex = Math.random().toString(16).substring(2, 10).toUpperCase();
  const code = type === 'ai' ? `QLV-AI-50-${randomHex}` : `QLV-WA-100-${randomHex}`;
  const input = document.getElementById('voucherCodeInput');
  if (input) {
    input.value = code;
    showToast(`تم إدراج كود تجريبي: ${code}. اضغط "شحن الكوبون الآن" للتأكيد.`, 'info');
  }
}

// -------------------------------------------------------------
// Cloud Sync Engine & Offline-First Monitoring
// -------------------------------------------------------------
async function loadSyncStatus() {
  try {
    const res = await fetch('/api/sync/status');
    const data = await res.json();
    if (data.success) {
      const statusBadge = document.getElementById('syncCloudStatusBadge');
      const pendingBadge = document.getElementById('syncPendingCountBadge');
      const lastTimeDisplay = document.getElementById('syncLastTimeDisplay');
      const endpointInput = document.getElementById('setting_cloud_api_endpoint');
      const intervalInput = document.getElementById('setting_cloud_sync_interval_mins');
      const enabledToggle = document.getElementById('setting_cloud_sync_enabled');

      if (statusBadge) {
        statusBadge.style.color = '';
        statusBadge.style.background = '';
        if (data.online) {
          statusBadge.textContent = `🟢 متصل بالسحابة (${data.latencyMs}ms)`;
          statusBadge.className = 'sync-status-badge badge-online';
        } else {
          statusBadge.textContent = '🔴 وضع عدم الاتصال (Offline-First)';
          statusBadge.className = 'sync-status-badge badge-offline';
        }
      }

      if (pendingBadge) {
        const count = data.pendingCounts?.invoices || 0;
        pendingBadge.textContent = `${count} فواتير`;
        pendingBadge.style.color = count > 0 ? 'var(--accent-amber)' : 'var(--accent-emerald)';
      }

      if (lastTimeDisplay) {
        lastTimeDisplay.textContent = data.lastSyncAt ? new Date(data.lastSyncAt).toLocaleString('ar-EG') : 'لم تتم بعد';
      }

      if (endpointInput && !endpointInput.value) {
        endpointInput.value = data.endpoint || 'https://api.quazlink.com/v1/pos';
      }
      if (intervalInput && !intervalInput.value) {
        intervalInput.value = data.autoSyncIntervalMins || 15;
      }
      if (enabledToggle) {
        enabledToggle.checked = data.autoSyncEnabled !== false;
      }

      renderSyncLog(data.syncLog || []);
    }
  } catch (e) {
    console.error('Error loading sync status:', e);
  }
}

function renderSyncLog(logs) {
  const tbody = document.getElementById('syncLogTableBody');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (!logs || logs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:18px; color:var(--text-dim)">لا توجد عمليات مزامنة سابقة حتى الآن</td></tr>';
    return;
  }

  logs.forEach((log) => {
    const isSuccess = log.status === 'success';
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><span class="badge-terminal">${log.sync_direction === 'push' ? '⬆️ رفع (Push)' : '⬇️ سحب (Pull)'}</span></td>
      <td><span class="badge-terminal" style="color: ${isSuccess ? 'var(--accent-emerald)' : 'var(--accent-red)'}">${isSuccess ? '✅ نجاح' : '❌ فشل'}</span></td>
      <td style="font-family:'JetBrains Mono'; color:var(--accent-cyan);">${log.pushed_count || 0}</td>
      <td style="font-family:'JetBrains Mono';">${log.pulled_count || 0}</td>
      <td style="font-family:'JetBrains Mono'; font-size:0.75rem;">${log.duration_ms || 0}ms</td>
      <td style="font-size:0.75rem; color:var(--text-muted);">${log.created_at ? new Date(log.created_at).toLocaleString('ar-EG') : '-'}</td>
      <td style="font-size:0.75rem; color:var(--text-dim);">${log.details || log.error_message || '-'}</td>
    `;
    tbody.appendChild(tr);
  });
}

async function triggerManualSync() {
  showToast('جاري بدء المزامنة السحابية للفواتير والبيانات...', 'info');
  try {
    const res = await fetch('/api/sync/trigger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ force: true }),
    });
    const data = await res.json();
    if (data.success) {
      showToast(data.message || '✅ اكتملت المزامنة السحابية بنجاح!', 'success');
      loadSyncStatus();
    } else {
      showToast('خطأ أثناء المزامنة: ' + (data.message || 'تعذر الاتصال'), 'error');
    }
  } catch (e) {
    showToast('تعذر الاتصال بخادم المزامنة', 'error');
  }
}

async function testCloudConnection() {
  showToast('جاري فحص سرعة الاتصال بالسحابة...', 'info');
  try {
    const res = await fetch('/api/sync/status');
    const data = await res.json();
    if (data.success) {
      showToast(`فحص الاتصال: ${data.online ? 'متصل بنجاح 🟢' : 'غير متصل 🔴'} (زمن الاستجابة: ${data.latencyMs}ms)`, data.online ? 'success' : 'warning');
      loadSyncStatus();
    }
  } catch (e) {
    showToast('فشل فحص الاتصال بالسحابة', 'error');
  }
}

async function saveSyncSettings() {
  const endpoint = document.getElementById('setting_cloud_api_endpoint')?.value.trim();
  const interval = document.getElementById('setting_cloud_sync_interval_mins')?.value.trim();
  const enabled = document.getElementById('setting_cloud_sync_enabled')?.checked ? 'true' : 'false';

  const payload = {
    cloud_api_endpoint: endpoint || undefined,
    cloud_sync_interval_mins: interval || '15',
    cloud_sync_enabled: enabled,
  };

  try {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (data.success) {
      showToast('تم حفظ إعدادات المزامنة السحابية بنجاح!', 'success');
      loadSyncStatus();
    }
  } catch (e) {
    showToast('تعذر حفظ إعدادات السحابة', 'error');
  }
}

// -------------------------------------------------------------
// Atomic Backups & Disaster Recovery (.qzbk)
// -------------------------------------------------------------
let gdrivePollTimer = null;
let cachedGdriveConnected = false;

async function loadBackupsList() {
  const tbody = document.getElementById('backupsTableBody');
  if (!tbody) return;

  try {
    const res = await fetch('/api/backups');
    const data = await res.json();
    tbody.innerHTML = '';

    if (!data.success || !data.backups || data.backups.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:25px; color:var(--text-dim)">لا توجد نسخ احتياطية مسجلة على هذا الجهاز حتى الآن</td></tr>';
      return;
    }

    data.backups.forEach((b) => {
      const sizeKb = (b.fileSizeBytes / 1024).toFixed(1);
      const isCloud = b.backupType === 'cloud';
      const truncatedHash = b.checksumSha256 ? `${b.checksumSha256.substring(0, 8)}...${b.checksumSha256.substring(56)}` : '-';
      const createdStr = b.createdAt ? new Date(b.createdAt).toLocaleString('ar-EG') : '-';

      // Google Drive column content
      let gdriveHtml = '';
      if (b.gdrive_file_id) {
        gdriveHtml = `
          <div style="display:inline-flex; align-items:center; gap:5px;">
            <span class="badge-terminal" style="color:var(--accent-emerald); font-size:0.75rem;">☁️ مرفوع</span>
            ${b.gdrive_web_link ? `<a href="${b.gdrive_web_link}" target="_blank" class="btn-action" style="font-size:0.75rem; text-decoration:none; padding:2px 6px;" title="عرض الملف في Google Drive">🔗</a>` : ''}
          </div>
        `;
      } else if (cachedGdriveConnected) {
        gdriveHtml = `
          <button type="button" class="btn-action" style="border-color:var(--accent-cyan); color:var(--accent-cyan); font-size:0.72rem; padding:2px 8px;" onclick="uploadBackupToDrive('${b.id}')" title="رفع هذه النسخة إلى حساب Google Drive">☁️ رفع للـ Drive</button>
        `;
      } else {
        gdriveHtml = `<span style="color:var(--text-dim); font-size:0.75rem;">غير مرفوع</span>`;
      }

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong class="table-bold-id" style="font-family:'JetBrains Mono'; font-size:0.8rem;">${b.id}</strong></td>
        <td><span class="badge-terminal" style="color:${isCloud ? 'var(--accent-cyan)' : 'var(--accent-emerald)'}">${isCloud ? '☁️ سحابية' : '💾 محلية'}</span></td>
        <td style="font-family:'JetBrains Mono'; font-size:0.8rem;">${sizeKb} KB</td>
        <td>
          <code title="${b.checksumSha256}" style="cursor:pointer;" onclick="navigator.clipboard.writeText('${b.checksumSha256}').then(() => showToast('تم نسخ بصمة SHA-256', 'info'))">${truncatedHash}</code>
        </td>
        <td style="font-size:0.75rem; color:var(--text-muted);">${createdStr}</td>
        <td>${gdriveHtml}</td>
        <td style="font-size:0.75rem; color:var(--text-dim);">${b.notes || '-'}</td>
        <td>
          <div class="table-actions-group">
            <a href="/api/backups/${b.id}/download" download="quazlink_backup_${b.id}.qzbk" class="btn-action btn-action-cyan" style="text-decoration:none;" title="تحميل ملف النسخة">📥 تحميل</a>
            <button class="btn-action" style="border-color:var(--accent-amber); color:var(--accent-amber);" onclick="restoreBackupSubmit('${b.id}')" title="استعادة هذه النسخة">🔄 استعادة</button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (e) {
    console.error('Error loading backups:', e);
  }
}

async function createBackupSubmit(type = 'local') {
  showToast(`جاري إنشاء نسخة احتياطية ${type === 'cloud' ? 'سحابية' : 'محلية'} مشفرة...`, 'info');
  try {
    const res = await fetch('/api/backups/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type,
        notes: `نسخة ${type === 'cloud' ? 'سحابية' : 'محلية'} من واجهة المستخدم - ${new Date().toLocaleTimeString('ar-EG')}`,
      }),
    });
    const data = await res.json();
    if (data.success && data.backup) {
      showToast(`✅ تم إنشاء النسخة الاحتياطية بنجاح بنظام .qzbk (${(data.backup.fileSizeBytes / 1024).toFixed(1)} KB)`, 'success');
      loadBackupsList();
    } else {
      showToast('خطأ أثناء إنشاء النسخة: ' + (data.error || ''), 'error');
    }
  } catch (e) {
    showToast('تعذر الاتصال بالسيرفر لإنشاء النسخة الاحتياطية', 'error');
  }
}

async function restoreBackupSubmit(backupId) {
  if (!confirm('⚠️ تحذير أمان واستعادة:\nهل أنت متأكد من استعادة هذه النسخة الاحتياطية؟\nسيتم استبدال المنتجات والفواتير الحالية بما هو محفوظ بالنسخة.')) {
    return;
  }

  showToast('جاري استعادة قاعدة البيانات ذرياً وفك تشفير النسخة...', 'info');
  try {
    const res = await fetch('/api/backups/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: backupId }),
    });
    const data = await res.json();
    if (data.success) {
      showToast('✅ تمت استعادة قاعدة البيانات بنجاح واسترجاع كافة المنتجات والفواتير!', 'success');
      loadQuickProducts();
      refreshLowStockCount();
      loadSettingsAndLicense();
    } else {
      showToast('فشلت عملية الاستعادة: ' + (data.message || ''), 'error');
    }
  } catch (e) {
    showToast('تعذر إتمام عملية الاستعادة', 'error');
  }
}

function handleRestoreFromFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const content = e.target.result;
      if (!confirm('⚠️ تحذير:\nهل أنت متأكد من استعادة قاعدة البيانات من الملف المختار؟')) {
        event.target.value = '';
        return;
      }

      showToast('جاري معالجة واستعادة الملف...', 'info');
      const res = await fetch('/api/backups/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload: content }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('✅ تمت استعادة النسخة من الملف بنجاح!', 'success');
        loadQuickProducts();
        refreshLowStockCount();
        loadSettingsAndLicense();
      } else {
        showToast('فشل الاستيراد: ' + (data.message || 'الملف تالف'), 'error');
      }
    } catch (err) {
      showToast('ملف غير صالح', 'error');
    } finally {
      event.target.value = '';
    }
  };
  reader.readAsText(file);
}

// -------------------------------------------------------------
// Automated Backup Schedule Management Engine
// -------------------------------------------------------------
async function loadBackupSchedule() {
  try {
    const res = await fetch('/api/backups/schedule');
    const data = await res.json();
    if (!data.success || !data.schedule) return;

    const { enabled, intervalMins, uploadToDrive, lastRun, nextRun } = data.schedule;

    const enabledToggle = document.getElementById('autoBackupEnabledToggle');
    if (enabledToggle) enabledToggle.checked = !!enabled;

    const intervalSelect = document.getElementById('autoBackupIntervalSelect');
    if (intervalSelect) intervalSelect.value = String(intervalMins || '60');

    const uploadDriveToggle = document.getElementById('autoBackupUploadDriveToggle');
    if (uploadDriveToggle) uploadDriveToggle.checked = !!uploadToDrive;

    const statusBadge = document.getElementById('backupScheduleStatusBadge');
    if (statusBadge) {
      if (enabled) {
        statusBadge.textContent = 'مفعلة وتعمل في الخلفية 🟢';
        statusBadge.className = 'sync-status-badge badge-online';
        statusBadge.style.background = 'rgba(16, 185, 129, 0.18)';
        statusBadge.style.color = '#34d399';
        statusBadge.style.borderColor = 'rgba(16, 185, 129, 0.4)';
      } else {
        statusBadge.textContent = 'الجدولة متوقفة ⚪';
        statusBadge.className = 'sync-status-badge badge-offline';
        statusBadge.style.background = 'rgba(255, 255, 255, 0.08)';
        statusBadge.style.color = '#94a3b8';
        statusBadge.style.borderColor = 'rgba(255, 255, 255, 0.2)';
      }
    }

    const lastRunLabel = document.getElementById('autoBackupLastRunLabel');
    if (lastRunLabel) {
      if (lastRun) {
        const d = new Date(lastRun);
        lastRunLabel.textContent = `${d.toLocaleDateString('ar-EG')} - ${d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}`;
      } else {
        lastRunLabel.textContent = 'لم يتم بعد';
      }
    }

    const nextRunLabel = document.getElementById('autoBackupNextRunLabel');
    if (nextRunLabel) {
      if (enabled && nextRun) {
        const d = new Date(nextRun);
        nextRunLabel.textContent = `${d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}`;
      } else {
        nextRunLabel.textContent = 'متوقف';
      }
    }
  } catch (err) {
    console.error('Error loading backup schedule:', err);
  }
}

async function saveBackupSchedule(showToastMsg = true) {
  try {
    const enabled = document.getElementById('autoBackupEnabledToggle')?.checked ?? true;
    const intervalMins = parseInt(document.getElementById('autoBackupIntervalSelect')?.value || '60', 10);
    const uploadToDrive = document.getElementById('autoBackupUploadDriveToggle')?.checked ?? true;

    const res = await fetch('/api/backups/schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled, intervalMins, uploadToDrive }),
    });
    const data = await res.json();
    if (data.success) {
      if (showToastMsg) {
        const intervalText = intervalMins >= 60 ? `${intervalMins / 60} ساعة` : `${intervalMins} دقيقة`;
        showToast(enabled ? `✅ تم حفظ جدولة النسخ الاحتياطي (كل ${intervalText}) بنجاح!` : '⏸️ تم إيقاف جدولة النسخ الاحتياطي الآلي', 'success');
      }
      loadBackupSchedule();
    } else {
      if (showToastMsg) showToast('حدث خطأ أثناء حفظ الإعدادات', 'error');
    }
  } catch (e) {
    if (showToastMsg) showToast('تعذر الاتصال بالسيرفر لحفظ الجدولة', 'error');
  }
}

function onAutoBackupSettingChanged() {
  saveBackupSchedule(false);
}

// -------------------------------------------------------------
// Google Drive Cloud Backup Integration Engine
// -------------------------------------------------------------
async function loadGoogleDriveStatus() {
  try {
    const res = await fetch('/api/gdrive/status');
    const data = await res.json();
    if (!data.success) return;

    cachedGdriveConnected = !!data.connected;

    const badge = document.getElementById('gdriveStatusBadge');
    const connBox = document.getElementById('gdriveConnectedBox');
    const disconnBox = document.getElementById('gdriveDisconnectedBox');
    const emailEl = document.getElementById('gdriveAccountEmail');
    const timeEl = document.getElementById('gdriveLastBackupTime');
    const toggle = document.getElementById('gdriveAutoBackupToggle');

    if (data.connected) {
      if (badge) {
        badge.textContent = `🟢 متصل: ${data.userEmail || 'Google Drive'}`;
        badge.className = 'sync-status-badge badge-online';
      }
      if (connBox) connBox.style.display = 'block';
      if (disconnBox) disconnBox.style.display = 'none';
      if (emailEl) emailEl.textContent = `${data.userName ? data.userName + ' (' + data.userEmail + ')' : data.userEmail || 'حساب متصل'}`;
      if (timeEl) timeEl.textContent = data.lastBackupAt ? new Date(data.lastBackupAt).toLocaleString('ar-EG') : 'لم يتم الرفع بعد';
      if (toggle) toggle.checked = data.autoBackup !== false;
    } else {
      if (badge) {
        badge.textContent = '⚪ غير متصل بـ Google Drive';
        badge.className = 'sync-status-badge badge-offline';
      }
      if (connBox) connBox.style.display = 'none';
      if (disconnBox) disconnBox.style.display = 'flex';
    }
  } catch (e) {
    console.error('Error loading Google Drive status:', e);
  }
}

async function connectGoogleDrive() {
  showToast('جاري فتح المتصفح لتسجيل الدخول بحساب Google...', 'info');
  try {
    const res = await fetch('/api/gdrive/connect', { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast('برجاء تأكيد الدخول ومنح الصلاحية في صفحة المتصفح المفتوحة الآن 🌐', 'info');
      // Poll for connection completion
      if (gdrivePollTimer) clearInterval(gdrivePollTimer);
      let attempts = 0;
      gdrivePollTimer = setInterval(async () => {
        attempts++;
        try {
          const sRes = await fetch('/api/gdrive/status');
          const sData = await sRes.json();
          if (sData.success && sData.connected) {
            clearInterval(gdrivePollTimer);
            gdrivePollTimer = null;
            showToast(`✅ تم ربط حساب Google Drive بنجاح: ${sData.userEmail || ''}`, 'success');
            loadGoogleDriveStatus();
            loadBackupsList();
          }
        } catch {}
        if (attempts > 60) {
          clearInterval(gdrivePollTimer);
          gdrivePollTimer = null;
        }
      }, 2500);
    } else {
      showToast('تعذر بدء جلسة الربط: ' + (data.error || ''), 'error');
    }
  } catch (e) {
    showToast('خطأ أثناء الاتصال بخدمة Google Drive', 'error');
  }
}

async function disconnectGoogleDrive() {
  if (!confirm('هل أنت متأكد من رغبتك في إلغاء ربط حساب Google Drive من هذا الجهاز؟')) {
    return;
  }
  try {
    const res = await fetch('/api/gdrive/disconnect', { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast(data.message || 'تم إلغاء ربط Google Drive بنجاح', 'success');
      loadGoogleDriveStatus();
      loadBackupsList();
    }
  } catch (e) {
    showToast('تعذر إلغاء الربط', 'error');
  }
}

async function toggleGoogleDriveAutoBackup(enabled) {
  try {
    const res = await fetch('/api/gdrive/toggle-auto', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    const data = await res.json();
    if (data.success) {
      showToast(enabled ? 'تم تفعيل النسخ التلقائي إلى Google Drive ☁️' : 'تم تعطيل النسخ التلقائي إلى Drive', 'info');
    }
  } catch (e) {
    showToast('تعذر تحديث إعداد النسخ التلقائي', 'error');
  }
}

async function createAndUploadGoogleDriveBackup() {
  showToast('جاري إنشاء نسخة احتياطية محلية ورفعها إلى Google Drive...', 'info');
  try {
    const res = await fetch('/api/gdrive/create-and-upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        notes: `نسخة سحابية يدوية عبر Google Drive - ${new Date().toLocaleTimeString('ar-EG')}`,
      }),
    });
    const data = await res.json();
    if (data.success) {
      showToast('✅ تم إنشاء النسخة ورفعها بنجاح إلى Google Drive!', 'success');
      loadGoogleDriveStatus();
      loadBackupsList();
    } else {
      showToast('فشل الرفع إلى Google Drive: ' + (data.error || ''), 'error');
    }
  } catch (e) {
    showToast('تعذر الاتصال لرفع النسخة الاحتياطية', 'error');
  }
}

async function uploadBackupToDrive(backupId) {
  showToast(`جاري رفع النسخة الاحتياطية (${backupId}) إلى Google Drive...`, 'info');
  try {
    const res = await fetch(`/api/gdrive/upload/${backupId}`, { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast(data.message || '✅ تم رفع النسخة بنجاح إلى مجلد Google Drive!', 'success');
      loadGoogleDriveStatus();
      loadBackupsList();
    } else {
      showToast('خطأ أثناء الرفع: ' + (data.error || ''), 'error');
    }
  } catch (e) {
    showToast('تعذر إتمام رفع النسخة إلى Drive', 'error');
  }
}

function openGoogleDriveModal() {
  const modal = document.getElementById('modalGdriveBackups');
  if (modal) modal.style.display = 'flex';
  loadDriveRemoteBackups();
}

function closeGoogleDriveModal() {
  const modal = document.getElementById('modalGdriveBackups');
  if (modal) modal.style.display = 'none';
}

async function loadDriveRemoteBackups() {
  const tbody = document.getElementById('gdriveRemoteTableBody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:25px; color:var(--text-dim)">جاري فحص النسخ السحابية على Google Drive... 🔄</td></tr>';

  try {
    const res = await fetch('/api/gdrive/list');
    const data = await res.json();
    tbody.innerHTML = '';

    if (!data.success || !data.files || data.files.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:25px; color:var(--text-dim)">لا توجد ملفات نسخ احتياطية مسجلة في مجلد QuazLink POS Backups على حسابك حتى الآن.</td></tr>';
      return;
    }

    data.files.forEach((f) => {
      const dateStr = f.createdTime ? new Date(f.createdTime).toLocaleString('ar-EG') : '-';
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong style="color:var(--accent-cyan); font-family:'JetBrains Mono'; font-size:0.82rem;">${f.name}</strong></td>
        <td style="font-family:'JetBrains Mono'; font-size:0.8rem;">${f.size}</td>
        <td style="font-size:0.75rem; color:var(--text-muted);">${dateStr}</td>
        <td>
          <a href="${f.webViewLink}" target="_blank" class="btn-action" style="text-decoration:none; font-size:0.75rem;" title="فتح الملف في متصفح Google Drive">🔗 فتح في Drive</a>
        </td>
        <td>
          <button type="button" class="btn-checkout primary" style="width:auto; padding:4px 12px; font-size:0.75rem;" onclick="restoreFromGoogleDrive('${f.id}', '${f.name}')">🔄 استعادة النظام من هذه النسخة</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (e) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:25px; color:var(--accent-red)">تعذر الاتصال بـ Google Drive لجلب الملفات</td></tr>';
  }
}

async function restoreFromGoogleDrive(fileId, fileName) {
  if (!confirm(`⚠️ تحذير أمان واستعادة:\nهل أنت متأكد من تنزيل واستعادة قاعدة البيانات من النسخة السحابية:\n"${fileName}"؟\nسيتم استبدال البيانات الحالية بالكامل بما تحتويه النسخة.`)) {
    return;
  }

  showToast('جاري تنزيل النسخة من Google Drive واستعادة قاعدة البيانات ذرياً...', 'info');
  try {
    const res = await fetch(`/api/gdrive/restore/${fileId}`, { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast(data.message || '✅ تمت الاستعادة بنجاح من Google Drive!', 'success');
      closeGoogleDriveModal();
      loadQuickProducts();
      refreshLowStockCount();
      loadSettingsAndLicense();
      loadBackupsList();
    } else {
      showToast('فشلت الاستعادة من Google Drive: ' + (data.error || ''), 'error');
    }
  } catch (e) {
    showToast('تعذر إتمام عملية الاستعادة من Google Drive', 'error');
  }
}

// -------------------------------------------------------------
// Shift Management & Cash Drawer Reconciliation
// -------------------------------------------------------------
async function refreshShiftStatus() {
  try {
    const res = await fetch('/api/shifts/current');
    const data = await res.json();

    const indicator = document.getElementById('shiftStatusIndicator');
    const statusText = document.getElementById('shiftStatusText');
    const title = document.getElementById('shiftCurrentTitle');
    const sub = document.getElementById('shiftCurrentSubtitle');
    const btnGroup = document.getElementById('shiftActionsBtnGroup');

    if (data.success && data.hasActiveShift && data.shift) {
      currentActiveShift = data.shift;
      currentShiftSummary = data.summary;

      // Update header pill
      if (indicator) indicator.style.background = '#10b981';
      if (statusText) statusText.textContent = `وردية مفتوحة (#${data.shift.shift_number})`;

      // Update settings widget
      if (title) title.textContent = `الوردية الحالية: #${data.shift.shift_number} (${data.shift.cashier_name})`;
      if (sub) sub.textContent = `مفتوحة منذ: ${new Date(data.shift.opened_at).toLocaleString('ar-EG')}`;

      if (btnGroup) {
        btnGroup.innerHTML = `
          <button type="button" class="btn-sub" style="border-color:var(--accent-amber); color:var(--accent-amber);" onclick="openPettyExpenseModal()">💸 تسجيل مصروف نثري</button>
          <button type="button" class="btn-checkout primary" style="width:auto; padding:6px 16px;" onclick="openCloseShiftModal()">🔒 تقفيل الوردية Z-Report</button>
        `;
      }

      // Populate Live Drawer Matrix
      const s = data.summary;
      if (s) {
        document.getElementById('sdOpeningCash').textContent = `${s.openingAmount.toFixed(2)} EGP`;
        document.getElementById('sdSalesCash').textContent = `+${s.totalSalesCash.toFixed(2)} EGP`;
        document.getElementById('sdPaymentsIn').textContent = `+${s.totalPaymentsReceivedCash.toFixed(2)} EGP`;
        document.getElementById('sdReturnsOut').textContent = `-${s.totalReturnsCash.toFixed(2)} EGP`;
        document.getElementById('sdExpensesOut').textContent = `-${s.totalExpenses.toFixed(2)} EGP`;
        document.getElementById('sdExpectedDrawer').textContent = `${s.expectedDrawerAmount.toFixed(2)} EGP`;
      }
    } else {
      currentActiveShift = null;
      currentShiftSummary = null;

      if (indicator) indicator.style.background = '#ef4444';
      if (statusText) statusText.textContent = 'الوردية مغلقة';

      if (title) title.textContent = 'الخزينة مغلقة حالياً (لا توجد وردية مفتوحة)';
      if (sub) sub.textContent = 'افتح وردية كاشير جديدة لبدء تسجيل وحصر النقدية اليومية.';

      if (btnGroup) {
        btnGroup.innerHTML = `
          <button type="button" class="btn-primary" onclick="openOpenShiftModal()">+ فتح وردية كاشير جديدة</button>
        `;
      }

      const opEl = document.getElementById('sdOpeningCash');
      if (opEl) {
        document.getElementById('sdOpeningCash').textContent = '0.00 EGP';
        document.getElementById('sdSalesCash').textContent = '0.00 EGP';
        document.getElementById('sdPaymentsIn').textContent = '0.00 EGP';
        document.getElementById('sdReturnsOut').textContent = '0.00 EGP';
        document.getElementById('sdExpensesOut').textContent = '0.00 EGP';
        document.getElementById('sdExpectedDrawer').textContent = '0.00 EGP';
      }
    }
  } catch (e) {}
}

function openShiftControlModal() {
  if (!currentActiveShift) {
    openOpenShiftModal();
  } else {
    switchView('settingsView');
    switchSettingsSubtab('shifts');
  }
}

// 1. Open Shift Modal Logic
function openOpenShiftModal() {
  document.getElementById('openShiftCashierInput').value = 'الكاشير الرئيسي';
  document.getElementById('openShiftFloatInput').value = '0';
  document.getElementById('openShiftNotesInput').value = '';
  document.getElementById('openShiftModal').classList.add('active');
  setTimeout(() => document.getElementById('openShiftFloatInput').focus(), 60);
}

function closeOpenShiftModal() {
  document.getElementById('openShiftModal').classList.remove('active');
}

async function confirmOpenShiftSubmit() {
  const cashier = document.getElementById('openShiftCashierInput').value.trim();
  const floatVal = parseFloat(document.getElementById('openShiftFloatInput').value) || 0;
  const notes = document.getElementById('openShiftNotesInput').value.trim();

  try {
    const res = await fetch('/api/shifts/open', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        openingAmount: floatVal,
        cashierName: cashier || undefined,
        notes: notes || undefined,
      }),
    });
    const data = await res.json();
    if (data.success) {
      showToast(`تم فتح الوردية رقم #${data.shift.shift_number} بنجاح بعُهدة ${floatVal.toFixed(2)} EGP`, 'success');
      closeOpenShiftModal();
      refreshShiftStatus();
      loadShiftsHistory();
    } else {
      showToast('خطأ: ' + (data.error || 'تعذر فتح الوردية'), 'error');
    }
  } catch (e) {
    showToast('تعذر الاتصال بالسيرفر لفتح الوردية', 'error');
  }
}

// 2. Petty Expense Modal Logic
function openPettyExpenseModal() {
  document.getElementById('pettyExpenseAmountInput').value = '';
  document.getElementById('pettyExpenseReasonInput').value = '';
  document.getElementById('pettyExpenseModal').classList.add('active');
  setTimeout(() => document.getElementById('pettyExpenseAmountInput').focus(), 60);
}

function closePettyExpenseModal() {
  document.getElementById('pettyExpenseModal').classList.remove('active');
}

async function confirmPettyExpenseSubmit() {
  const amount = parseFloat(document.getElementById('pettyExpenseAmountInput').value) || 0;
  const category = document.getElementById('pettyExpenseCategorySelect').value;
  const reason = document.getElementById('pettyExpenseReasonInput').value.trim();

  if (amount <= 0 || !reason) {
    showToast('برجاء كتابة مبلغ المصروف والسبب بشكل صحيح.', 'warning');
    return;
  }

  try {
    const res = await fetch('/api/shifts/expense', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount, category, reason }),
    });
    const data = await res.json();
    if (data.success) {
      showToast(`تم تسجيل المصروف بقيمة ${amount.toFixed(2)} EGP وخصمه من الدرج`, 'success');
      closePettyExpenseModal();
      refreshShiftStatus();
    } else {
      showToast('خطأ: ' + (data.error || 'تعذر تسجيل المصروف'), 'error');
    }
  } catch (e) {
    showToast('تعذر الاتصال بالسيرفر', 'error');
  }
}

// 3. Close Shift Modal Logic (Z-Report)
async function openCloseShiftModal() {
  if (!currentActiveShift) {
    showToast('لا توجد وردية نشطة لتقفيلها حالياً.', 'warning');
    return;
  }

  await refreshShiftStatus();
  const summary = currentShiftSummary;
  const expectedVal = summary ? summary.expectedDrawerAmount : 0;

  document.getElementById('closeShiftSubtitle').textContent = `الوردية #${currentActiveShift.shift_number} — ${currentActiveShift.cashier_name}`;
  document.getElementById('closeShiftExpectedVal').textContent = `${expectedVal.toFixed(2)} EGP`;
  document.getElementById('closeShiftActualInput').value = expectedVal.toFixed(2);
  document.getElementById('closeShiftNotesInput').value = '';

  calcCloseShiftDifference();
  document.getElementById('closeShiftModal').classList.add('active');
  setTimeout(() => {
    const el = document.getElementById('closeShiftActualInput');
    if (el) {
      el.focus();
      el.select();
    }
  }, 60);
}

function closeCloseShiftModal() {
  document.getElementById('closeShiftModal').classList.remove('active');
}

function calcCloseShiftDifference() {
  const expected = currentShiftSummary ? currentShiftSummary.expectedDrawerAmount : 0;
  const actual = parseFloat(document.getElementById('closeShiftActualInput').value) || 0;
  const diff = Number((actual - expected).toFixed(2));

  const diffVal = document.getElementById('closeShiftDiffVal');
  const diffCard = document.getElementById('closeShiftDiffCard');

  if (diff === 0) {
    diffVal.textContent = '0.00 EGP (مطابق تماماً ✓)';
    diffVal.style.color = 'var(--accent-emerald)';
    diffCard.style.borderColor = 'rgba(16,185,129,0.4)';
    diffCard.style.background = 'rgba(16,185,129,0.1)';
  } else if (diff > 0) {
    diffVal.textContent = `+${diff.toFixed(2)} EGP (زيادة بالدرج 💰)`;
    diffVal.style.color = 'var(--accent-cyan)';
    diffCard.style.borderColor = 'rgba(6,182,212,0.4)';
    diffCard.style.background = 'rgba(6,182,212,0.1)';
  } else {
    diffVal.textContent = `${diff.toFixed(2)} EGP (عجز بالدرج ⚠️)`;
    diffVal.style.color = 'var(--accent-amber)';
    diffCard.style.borderColor = 'rgba(245,158,11,0.4)';
    diffCard.style.background = 'rgba(245,158,11,0.1)';
  }
}

async function confirmCloseShiftSubmit() {
  if (!currentActiveShift) return;
  const actual = parseFloat(document.getElementById('closeShiftActualInput').value) || 0;
  const notes = document.getElementById('closeShiftNotesInput').value.trim();

  try {
    const res = await fetch('/api/shifts/close', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shiftId: currentActiveShift.id,
        actualCountedAmount: actual,
        notes: notes || undefined,
      }),
    });
    const data = await res.json();
    if (data.success) {
      closeCloseShiftModal();
      showToast(`تم إغلاق الوردية #${data.shift.shift_number} واعتماد تقرير Z-Report بنجاح!`, 'success');
      refreshShiftStatus();
      loadShiftsHistory();

      if (data.zReportText) {
        lastClosedZReportText = data.zReportText;
        openZReportModal(data.zReportText);
      }
    } else {
      showToast('خطأ أثناء تقفيل الوردية: ' + (data.error || ''), 'error');
    }
  } catch (e) {
    showToast('تعذر الاتصال بالسيرفر لتقفيل الوردية', 'error');
  }
}

// 4. Z-Report View & Print Modal
function openZReportModal(zReportText) {
  lastClosedZReportText = zReportText;
  const paper = document.getElementById('zReportPaper');
  if (paper) paper.textContent = zReportText;
  document.getElementById('zReportModal').classList.add('active');
}

function closeZReportModal() {
  document.getElementById('zReportModal').classList.remove('active');
}

async function printZReportThermal() {
  if (!lastClosedZReportText) return;
  try {
    const res = await fetch('/api/printer/print-receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        storeName: appSettingsCache.store_name,
        invoiceNumber: 'Z-REPORT',
        dateStr: new Date().toLocaleString('ar-EG'),
        cashierName: 'POS MANAGER',
        currency: 'EGP',
        subtotal: 0,
        finalAmount: 0,
        paidAmount: 0,
        items: [{ name: 'Z-Report Daily Reconciliation', quantity: 1, unitPrice: 0, totalPrice: 0 }],
      }),
    });
    showToast('تم إرسال أمر طباعة تقرير Z-Report للطابعة الحرارية', 'success');
  } catch (e) {
    showToast('خطأ أثناء إرسال أمر الطباعة', 'error');
  }
}

async function loadShiftsHistory() {
  const tbody = document.getElementById('shiftsHistoryTableBody');
  if (!tbody) return;

  try {
    const res = await fetch('/api/shifts');
    const data = await res.json();
    tbody.innerHTML = '';

    if (!data.success || !data.shifts || data.shifts.length === 0) {
      tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:25px; color:var(--text-dim)">لا توجد ورديات مسجلة حتى الآن</td></tr>';
      return;
    }

    data.shifts.forEach((shift) => {
      const isClosed = shift.status === 'closed';
      const openTime = new Date(shift.opened_at).toLocaleString('ar-EG', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      const closeTime = shift.closed_at
        ? new Date(shift.closed_at).toLocaleString('ar-EG', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
        : '<span style="color:var(--accent-emerald)">مفتوحة حالياً</span>';

      const diff = shift.difference_amount !== null && shift.difference_amount !== undefined ? shift.difference_amount : null;
      let diffHtml = '<span style="color:var(--text-dim);">-</span>';
      if (diff !== null) {
        if (diff === 0) diffHtml = '<span style="color:var(--accent-emerald); font-weight:700;">0.00 EGP ✓</span>';
        else if (diff > 0) diffHtml = `<span style="color:var(--accent-cyan); font-weight:700;">+${diff.toFixed(2)} EGP</span>`;
        else diffHtml = `<span style="color:var(--accent-amber); font-weight:700;">${diff.toFixed(2)} EGP</span>`;
      }

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong class="table-bold-id">#${shift.shift_number}</strong></td>
        <td>${shift.cashier_name}</td>
        <td style="font-size:0.75rem; color:var(--text-muted);">${openTime}</td>
        <td style="font-size:0.75rem;">${closeTime}</td>
        <td class="price-text">${shift.opening_amount.toFixed(2)} EGP</td>
        <td class="price-text" style="color:var(--accent-emerald);">${(shift.total_sales_cash || 0).toFixed(2)} EGP</td>
        <td class="price-text">${(shift.expected_amount || 0).toFixed(2)} EGP</td>
        <td class="price-text">${(shift.closing_amount !== null && shift.closing_amount !== undefined) ? `${shift.closing_amount.toFixed(2)} EGP` : '-'}</td>
        <td>${diffHtml}</td>
        <td>
          <div class="table-actions-group">
            ${isClosed ? `<button class="btn-action btn-action-cyan" onclick="viewHistoricalZReport('${shift.id}')">📊 عرض Z-Report</button>` : '<span class="badge-stock in-stock">نشطة</span>'}
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (e) {}
}

async function viewHistoricalZReport(shiftId) {
  try {
    const res = await fetch(`/api/shifts/${shiftId}/summary`);
    const data = await res.json();
    if (data.success && data.zReportText) {
      openZReportModal(data.zReportText);
    }
  } catch (e) {
    showToast('تعذر جلب تقرير الوردية', 'error');
  }
}



// -------------------------------------------------------------
// Dynamic Quick Settings Header Drawer (Hover + Touch Click)
// -------------------------------------------------------------
function toggleQuickSettingsDrawer(e) {
  if (e) e.stopPropagation();
  const pill = document.getElementById('quickSettingsPill');
  if (pill) pill.classList.toggle('open');
}

document.addEventListener('click', (e) => {
  const pill = document.getElementById('quickSettingsPill');
  if (pill && pill.classList.contains('open') && !pill.contains(e.target)) {
    pill.classList.remove('open');
  }
});

// -------------------------------------------------------------
// Smart Right-Edge Command Sidebar (Drag + Smart Arabic Search)
// -------------------------------------------------------------
let smartSbKbdIndex = -1;

function normalizeSmartSearchText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u065F]/g, '')
    .trim();
}

const SMART_QUICK_STORAGE_KEY = 'quazlink_smart_quick_prefs_v1';
const DEFAULT_SMART_QUICK_PREFS = {
  search: { visible: true, key: 'F1' },
  toggleType: { visible: true, key: 'F2' },
  togglePrice: { visible: true, key: '' },
  customer: { visible: true, key: 'F3' },
  discount: { visible: true, key: 'F9' },
  shift: { visible: true, key: 'F8' },
  checkout: { visible: true, key: 'F12' },
};
let smartQuickEditMode = false;
let smartQuickRecordingId = null;

function loadSmartQuickPrefs() {
  try {
    const raw = localStorage.getItem(SMART_QUICK_STORAGE_KEY);
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT_SMART_QUICK_PREFS));
    const parsed = JSON.parse(raw);
    const merged = {};
    for (const id of Object.keys(DEFAULT_SMART_QUICK_PREFS)) {
      merged[id] = {
        visible: typeof parsed?.[id]?.visible === 'boolean' ? parsed[id].visible : DEFAULT_SMART_QUICK_PREFS[id].visible,
        key: typeof parsed?.[id]?.key === 'string' ? parsed[id].key : DEFAULT_SMART_QUICK_PREFS[id].key,
      };
    }
    return merged;
  } catch {
    return JSON.parse(JSON.stringify(DEFAULT_SMART_QUICK_PREFS));
  }
}

function saveSmartQuickPrefs(prefs) {
  try {
    localStorage.setItem(SMART_QUICK_STORAGE_KEY, JSON.stringify(prefs));
  } catch {}
}

function formatKeyCombo(e) {
  const k = e.key;
  if (!k || ['Control', 'Shift', 'Alt', 'Meta'].includes(k)) return null;
  const parts = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey && !/^F\d+$/i.test(k)) parts.push('Shift');
  const normKey = k.length === 1 ? k.toUpperCase() : k;
  parts.push(normKey);
  return parts.join('+');
}

function applySmartQuickPrefsUI() {
  const prefs = loadSmartQuickPrefs();
  const editBtn = document.getElementById('smartSbQuickEditBtn');
  const resetBtn = document.getElementById('smartSbQuickResetBtn');
  const hint = document.getElementById('smartSbQuickEditHint');

  if (editBtn) {
    editBtn.classList.toggle('active', smartQuickEditMode);
    editBtn.textContent = smartQuickEditMode ? '✓ تم' : '✏️ تخصيص';
  }
  if (resetBtn) resetBtn.style.display = smartQuickEditMode ? 'inline-block' : 'none';
  if (hint) hint.style.display = smartQuickEditMode ? 'block' : 'none';

  document.querySelectorAll('#smartSbQuickGroup .smart-sb-item[data-quick-id]').forEach((item) => {
    const id = item.dataset.quickId;
    const p = prefs[id] || { visible: true, key: '' };

    // Visibility handling
    item.classList.toggle('quick-hidden', !p.visible);
    item.classList.toggle('quick-editing', smartQuickEditMode);
    if (!smartQuickEditMode && !p.visible) {
      item.style.display = 'none';
    } else if (!document.getElementById('smartSidebarSearch')?.value?.trim()) {
      item.style.display = '';
    }

    // Remove old edit controls
    const oldCtrl = item.querySelector('.smart-sb-quick-ctrl');
    if (oldCtrl) oldCtrl.remove();

    const kbdEl = item.querySelector(`kbd[data-kbd-for="${id}"]`);
    if (smartQuickEditMode) {
      if (kbdEl) kbdEl.style.display = 'none';
      const ctrl = document.createElement('span');
      ctrl.className = 'smart-sb-quick-ctrl';

      const keyBtn = document.createElement('span');
      keyBtn.className = 'smart-sb-key-btn' + (smartQuickRecordingId === id ? ' recording' : '');
      keyBtn.textContent = smartQuickRecordingId === id ? 'اضغط زر...' : (p.key || 'تعيين');
      keyBtn.title = 'اضغط ثم اضغط أي مفتاح على الكيبورد لتعيينه';
      keyBtn.onclick = (ev) => {
        ev.stopPropagation();
        smartQuickRecordingId = smartQuickRecordingId === id ? null : id;
        applySmartQuickPrefsUI();
      };

      const eyeBtn = document.createElement('span');
      eyeBtn.className = 'smart-sb-eye-btn' + (!p.visible ? ' is-hidden' : '');
      eyeBtn.textContent = p.visible ? '👁️' : '🙈';
      eyeBtn.title = p.visible ? 'إخفاء هذا الإجراء' : 'إظهار هذا الإجراء';
      eyeBtn.onclick = (ev) => {
        ev.stopPropagation();
        const next = loadSmartQuickPrefs();
        next[id].visible = !next[id].visible;
        saveSmartQuickPrefs(next);
        applySmartQuickPrefsUI();
      };

      ctrl.appendChild(keyBtn);
      ctrl.appendChild(eyeBtn);
      item.appendChild(ctrl);
    } else if (kbdEl) {
      kbdEl.style.display = '';
      kbdEl.textContent = p.key || '—';
    }
  });
}

function toggleSmartQuickEditMode() {
  smartQuickEditMode = !smartQuickEditMode;
  smartQuickRecordingId = null;
  applySmartQuickPrefsUI();
}

function resetSmartQuickPrefs() {
  saveSmartQuickPrefs(DEFAULT_SMART_QUICK_PREFS);
  smartQuickRecordingId = null;
  applySmartQuickPrefsUI();
  if (typeof showToast === 'function') showToast('تمت استعادة الإعدادات والاختصارات الافتراضية.', 'info');
}

function toggleSmartSettingsAccordion(forceExpand) {
  const acc = document.getElementById('smartSbSettingsAccordion');
  const trigger = document.getElementById('smartSbSettingsToggle');
  if (!acc) return;
  const shouldOpen = typeof forceExpand === 'boolean' ? forceExpand : !acc.classList.contains('expanded');
  acc.classList.toggle('expanded', shouldOpen);
  if (trigger) trigger.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
}

function syncSmartSidebarState() {
  // Sync low stock badge count
  const srcBadge = document.getElementById('lowStockCountBadge');
  const dstBadge = document.getElementById('smartSbLowStockBadge');
  if (srcBadge && dstBadge) dstBadge.textContent = srcBadge.textContent || '0';

  // Sync active main view
  const activeView = document.querySelector('.app-view.active')?.id || '';
  document.querySelectorAll('.smart-sb-item[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === activeView);
  });

  // Sync active settings subtab
  const activeSubtabBtn = document.querySelector('.settings-subtabs-nav .subtab.active');
  const activeSubtabId = activeSubtabBtn?.id || '';
  const subtabMap = {
    btnSubtabLicense: 'license',
    btnSubtabCredits: 'credits',
    btnSubtabSync: 'sync',
    btnSubtabBackups: 'backups',
    btnSubtabStore: 'store',
    btnSubtabModules: 'modules',
    btnSubtabShifts: 'shifts',
    btnSubtabTheme: 'theme',
    btnSubtabUpdates: 'updates',
  };
  const activeKey = subtabMap[activeSubtabId] || '';
  document.querySelectorAll('.smart-sb-item[data-subtab]').forEach((btn) => {
    btn.classList.toggle('active', activeView === 'settingsView' && btn.dataset.subtab === activeKey);
  });

  // Sync active print format pill
  const sel = document.getElementById('posActivePrintFormatSelect');
  const fmt = sel ? sel.value : 'thermal';
  document.querySelectorAll('.smart-print-pill').forEach((p) => {
    p.classList.toggle('active', p.dataset.fmt === fmt);
  });

  applySmartQuickPrefsUI();
}

function openSmartSidebar(focusGroup) {
  const sb = document.getElementById('smartCommandSidebar');
  const handle = document.getElementById('smartEdgeHandle');
  const backdrop = document.getElementById('smartEdgeBackdrop');
  const input = document.getElementById('smartSidebarSearch');
  if (!sb || !handle || !backdrop) return;

  sb.style.transform = '';
  handle.style.right = '';
  sb.classList.add('open');
  handle.classList.add('open');
  backdrop.classList.add('open');
  syncSmartSidebarState();

  setTimeout(() => {
    if (input) input.focus();
    if (focusGroup === 'settings') {
      toggleSmartSettingsAccordion(true);
      const g = sb.querySelector('.smart-sb-group[data-group="settings"]');
      if (g) g.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, 80);
}

function closeSmartSidebar() {
  const sb = document.getElementById('smartCommandSidebar');
  const handle = document.getElementById('smartEdgeHandle');
  const backdrop = document.getElementById('smartEdgeBackdrop');
  if (!sb || !handle || !backdrop) return;

  sb.style.transform = '';
  handle.style.right = '';
  sb.classList.remove('open');
  handle.classList.remove('open');
  backdrop.classList.remove('open');
  smartSbKbdIndex = -1;
  document.querySelectorAll('.smart-sb-item.kbd-focus').forEach((el) => el.classList.remove('kbd-focus'));
}

function toggleSmartSidebar() {
  const sb = document.getElementById('smartCommandSidebar');
  if (sb && sb.classList.contains('open')) {
    closeSmartSidebar();
  } else {
    openSmartSidebar();
  }
}

function clearSmartSidebarSearch() {
  const input = document.getElementById('smartSidebarSearch');
  if (input) {
    input.value = '';
    filterSmartSidebar('');
    input.focus();
  }
}

function filterSmartSidebar(rawQuery) {
  const q = normalizeSmartSearchText(rawQuery);
  const clearBtn = document.getElementById('smartSidebarSearchClear');
  const metaRow = document.getElementById('smartSbMetaRow');
  const countEl = document.getElementById('smartSbResultCount');
  const emptyEl = document.getElementById('smartSbEmpty');

  if (clearBtn) clearBtn.style.display = q ? 'inline-block' : 'none';

  const groups = document.querySelectorAll('#smartSbBody .smart-sb-group');
  let totalVisible = 0;

  groups.forEach((group) => {
    const items = group.querySelectorAll('.smart-sb-item, .smart-sb-print-row');
    let groupVisible = 0;
    items.forEach((item) => {
      const hay = normalizeSmartSearchText((item.dataset.search || '') + ' ' + item.textContent);
      const match = !q || q.split(/\s+/).every((tok) => hay.includes(tok));
      item.style.display = match ? '' : 'none';
      item.classList.remove('kbd-focus');
      if (match) {
        groupVisible++;
        totalVisible++;
      }
    });
    group.style.display = groupVisible > 0 ? '' : 'none';
    if (group.dataset.group === 'settings' && q && groupVisible > 0) {
      toggleSmartSettingsAccordion(true);
    }
  });

  if (metaRow && countEl) {
    if (q) {
      metaRow.style.display = 'flex';
      countEl.textContent = `${totalVisible} نتيجة مطابقة`;
    } else {
      metaRow.style.display = 'none';
    }
  }
  if (emptyEl) emptyEl.style.display = totalVisible === 0 ? 'block' : 'none';
  smartSbKbdIndex = -1;
}

function smartNavView(viewId) {
  if (typeof switchView === 'function') switchView(viewId);
  closeSmartSidebar();
}

function smartNavSettings(subtabKey) {
  if (typeof switchView === 'function') switchView('settingsView');
  if (typeof switchSettingsSubtab === 'function') switchSettingsSubtab(subtabKey);
  closeSmartSidebar();
}

function smartQuickAction(action) {
  if (smartQuickEditMode) return;
  closeSmartSidebar();
  if (action === 'search') {
    if (typeof switchView === 'function') switchView('posView');
    setTimeout(() => { if (typeof focusSearch === 'function') focusSearch(); }, 60);
  } else if (action === 'toggleType') {
    if (typeof switchView === 'function') switchView('posView');
    if (typeof toggleInvoiceType === 'function') toggleInvoiceType();
  } else if (action === 'togglePrice') {
    if (typeof switchView === 'function') switchView('posView');
    if (typeof setPriceMode === 'function') {
      setPriceMode(state.priceType === 'wholesale' ? 'retail' : 'wholesale');
    }
  } else if (action === 'customer') {
    if (typeof switchView === 'function') switchView('posView');
    if (typeof openCustomerModal === 'function') openCustomerModal();
  } else if (action === 'discount') {
    if (typeof switchView === 'function') switchView('posView');
    if (typeof openDiscountModal === 'function') openDiscountModal();
  } else if (action === 'shift') {
    if (typeof openShiftControlModal === 'function') openShiftControlModal();
  } else if (action === 'checkout') {
    if (typeof switchView === 'function') switchView('posView');
    if (typeof handleCheckout === 'function') handleCheckout(true);
  }
}

function smartSetPrintFormat(fmt) {
  const sel = document.getElementById('posActivePrintFormatSelect');
  if (sel) {
    sel.value = fmt;
    if (typeof onCashierPrintFormatChange === 'function') onCashierPrintFormatChange(fmt);
  }
  syncSmartSidebarState();
}

// Initialize Handle Drag Gesture + Search + Keyboard Shortcuts (Ctrl+K / Esc / Arrows)
document.addEventListener('DOMContentLoaded', () => {
  const handle = document.getElementById('smartEdgeHandle');
  const sb = document.getElementById('smartCommandSidebar');
  const searchInput = document.getElementById('smartSidebarSearch');

  if (searchInput) {
    searchInput.addEventListener('input', (e) => filterSmartSidebar(e.target.value));
    searchInput.addEventListener('keydown', (e) => {
      const visibleItems = Array.from(document.querySelectorAll('#smartSbBody .smart-sb-item')).filter(
        (el) => el.style.display !== 'none' && el.closest('.smart-sb-group')?.style.display !== 'none'
      );
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!visibleItems.length) return;
        smartSbKbdIndex = (smartSbKbdIndex + 1) % visibleItems.length;
        visibleItems.forEach((el, idx) => el.classList.toggle('kbd-focus', idx === smartSbKbdIndex));
        visibleItems[smartSbKbdIndex].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!visibleItems.length) return;
        smartSbKbdIndex = (smartSbKbdIndex - 1 + visibleItems.length) % visibleItems.length;
        visibleItems.forEach((el, idx) => el.classList.toggle('kbd-focus', idx === smartSbKbdIndex));
        visibleItems[smartSbKbdIndex].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const target = visibleItems[smartSbKbdIndex >= 0 ? smartSbKbdIndex : 0];
        if (target) target.click();
      }
    });
  }

  // Smooth interactive pointer drag on the half-circle handle
  if (handle && sb) {
    let dragging = false;
    let startX = 0;
    let moved = false;
    let wasOpen = false;
    const width = 320;

    handle.addEventListener('pointerdown', (e) => {
      dragging = true;
      moved = false;
      startX = e.clientX;
      wasOpen = sb.classList.contains('open');
      handle.setPointerCapture(e.pointerId);
      sb.classList.add('dragging');
      handle.classList.add('dragging');
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 5) moved = true;
      if (!moved) return;

      const baseOffset = wasOpen ? 0 : width;
      const nextTranslate = Math.max(0, Math.min(width, baseOffset + dx));
      sb.style.transform = `translateX(${nextTranslate}px)`;
      handle.style.right = `${width - nextTranslate}px`;
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      sb.classList.remove('dragging');
      handle.classList.remove('dragging');

      if (!moved) {
        toggleSmartSidebar();
        return;
      }
      const dx = e.clientX - startX;
      sb.style.transform = '';
      handle.style.right = '';
      if (!wasOpen && dx < -45) {
        openSmartSidebar();
      } else if (wasOpen && dx > 45) {
        closeSmartSidebar();
      } else if (wasOpen) {
        openSmartSidebar();
      } else {
        closeSmartSidebar();
      }
    };

    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);
  }

  // Global Ctrl+K, Escape, Custom Keybind Recording & Custom Quick Shortcut Dispatch
  document.addEventListener('keydown', (e) => {
    // 1. If recording a custom shortcut key inside Quick Options Edit Mode
    if (smartQuickRecordingId) {
      if (e.key === 'Escape') {
        e.preventDefault();
        smartQuickRecordingId = null;
        applySmartQuickPrefsUI();
        return;
      }
      const combo = formatKeyCombo(e);
      if (combo) {
        e.preventDefault();
        e.stopPropagation();
        const prefs = loadSmartQuickPrefs();
        // Clear duplicate if already assigned to another action
        for (const k of Object.keys(prefs)) {
          if (k !== smartQuickRecordingId && prefs[k].key.toLowerCase() === combo.toLowerCase()) {
            prefs[k].key = '';
          }
        }
        prefs[smartQuickRecordingId].key = combo;
        saveSmartQuickPrefs(prefs);
        const savedId = smartQuickRecordingId;
        smartQuickRecordingId = null;
        applySmartQuickPrefsUI();
        if (typeof showToast === 'function') showToast(`✅ تم تعيين الاختصار (${combo}) بنجاح!`, 'success');
        void savedId;
      }
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      toggleSmartSidebar();
      return;
    }

    if (e.key === 'Escape' && sb && sb.classList.contains('open')) {
      closeSmartSidebar();
      return;
    }

    // 2. Dispatch user-customized quick shortcuts (skip when typing inside text inputs unless Function key)
    const combo = formatKeyCombo(e);
    if (!combo) return;
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';
    const isFnOrMod = /^F\d+$/i.test(e.key) || e.ctrlKey || e.altKey;
    if (isTyping && !isFnOrMod) return;

    const prefs = loadSmartQuickPrefs();
    for (const id of Object.keys(prefs)) {
      if (prefs[id].key && prefs[id].key.toLowerCase() === combo.toLowerCase()) {
        // Only intercept if different from built-in default OR togglePrice (no built-in)
        const defKey = DEFAULT_SMART_QUICK_PREFS[id]?.key || '';
        if (prefs[id].key.toLowerCase() !== defKey.toLowerCase() || id === 'togglePrice') {
          e.preventDefault();
          smartQuickAction(id);
          return;
        }
      }
    }
  }, true);

  applySmartQuickPrefsUI();

  // Global guard: prevent mouse wheel from accidentally changing ANY number input value
  document.addEventListener('wheel', (e) => {
    const active = document.activeElement;
    if (active && active.tagName === 'INPUT' && active.type === 'number') {
      active.blur();
    }
  }, { passive: true });
});

// =========================================================================
// TREASURY & REAL CASH DRAWER CONTROLLER (الخزنة والدرج — Executive Split Layout)
// =========================================================================
let treasuryState = {
  scope: 'today',
  fromDate: '',
  toDate: '',
  expectedCash: 0,
  transactions: [],
};

function getTodayIsoLocal() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function setTreasuryScope(scope) {
  treasuryState.scope = scope;
  document.querySelectorAll('.treasury-scope-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.scope === scope);
  });
  const fromEl = document.getElementById('treasuryFromDateInput');
  const toEl = document.getElementById('treasuryToDateInput');
  const disabled = scope !== 'today';
  if (fromEl) {
    fromEl.disabled = disabled;
    fromEl.style.opacity = disabled ? '0.45' : '1';
  }
  if (toEl) {
    toEl.disabled = disabled;
    toEl.style.opacity = disabled ? '0.45' : '1';
  }
  loadTreasury();
}

function onTreasuryDateChange() {
  const fromEl = document.getElementById('treasuryFromDateInput');
  const toEl = document.getElementById('treasuryToDateInput');
  if (fromEl && fromEl.value) treasuryState.fromDate = fromEl.value;
  if (toEl && toEl.value) treasuryState.toDate = toEl.value;
  if (treasuryState.fromDate && treasuryState.toDate && treasuryState.toDate < treasuryState.fromDate) {
    treasuryState.toDate = treasuryState.fromDate;
    if (toEl) toEl.value = treasuryState.toDate;
  }
  if (treasuryState.scope !== 'today') {
    setTreasuryScope('today');
    return;
  }
  loadTreasury();
}

function formatTreasuryTime(val) {
  if (!val) return '-';
  const raw = String(val).replace(' ', 'T');
  const dt = new Date(raw);
  if (isNaN(dt.getTime())) return String(val);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  let hh = dt.getHours();
  const min = String(dt.getMinutes()).padStart(2, '0');
  const ampm = hh >= 12 ? 'PM' : 'AM';
  hh = hh % 12 || 12;
  const hhStr = String(hh).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} • ${hhStr}:${min} ${ampm}`;
}

function formatMoneyAr(n) {
  const val = Number(n || 0);
  return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function getTreasuryBadgeClass(type) {
  if (type === 'sale' || type === 'purchase_return') return 'sale';
  if (type === 'receipt' || type === 'payment') return 'receipt';
  if (type === 'purchase') return 'purchase';
  if (type === 'sale_return') return 'return';
  return 'expense';
}

async function loadTreasury() {
  const fromEl = document.getElementById('treasuryFromDateInput');
  const toEl = document.getElementById('treasuryToDateInput');
  if (!treasuryState.fromDate) treasuryState.fromDate = getTodayIsoLocal();
  if (!treasuryState.toDate) treasuryState.toDate = treasuryState.fromDate;
  if (fromEl && !fromEl.value) fromEl.value = treasuryState.fromDate;
  if (toEl && !toEl.value) toEl.value = treasuryState.toDate;

  const includeCarried = Boolean(document.getElementById('treasuryIncludeCarriedChk')?.checked);
  const inList = document.getElementById('treasuryInList');
  const outList = document.getElementById('treasuryOutList');

  try {
    const qs = new URLSearchParams({
      scope: treasuryState.scope,
      date: treasuryState.fromDate,
      fromDate: treasuryState.fromDate,
      toDate: treasuryState.toDate,
      includeCarried: includeCarried ? 'true' : 'false',
    });
    const res = await fetch(`/api/treasury?${qs.toString()}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'تعذر تحميل بيانات الخزنة');

    const s = data.summary || {};
    const cf = data.carriedForward || {};
    treasuryState.expectedCash = Number(s.expectedCashInDrawer || 0);
    treasuryState.transactions = Array.isArray(data.transactions) ? data.transactions : [];

    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    // Carried forward card
    const carriedCard = document.getElementById('treasuryCarriedCard');
    if (carriedCard) {
      carriedCard.style.display = includeCarried ? 'flex' : 'none';
    }
    setText('treasuryCarriedUntil', `قبل ${cf.untilDate || treasuryState.fromDate}`);
    setText('treasuryCarriedIn', formatMoneyAr(cf.in));
    setText('treasuryCarriedOut', formatMoneyAr(cf.out));
    setText('treasuryCarriedBalance', formatMoneyAr(cf.balance));

    // KPI Cards
    setText('treasuryTotalIn', `${formatMoneyAr(s.totalIn)} ج.م`);
    setText(
      'treasuryInBreakdown',
      `مبيعات كاش: ${formatMoneyAr(s.totalSalesCash)} | تحصيل: ${formatMoneyAr(s.totalPaymentsInCash)}`
    );

    setText('treasuryTotalOut', `${formatMoneyAr(s.totalOut)} ج.م`);
    setText(
      'treasuryOutBreakdown',
      `مصروفات: ${formatMoneyAr(s.totalExpenses)} | مشتريات: ${formatMoneyAr(s.totalPurchasesCash)} | مرتجعات: ${formatMoneyAr(s.totalSaleReturnsCash)}`
    );

    setText('treasuryExpectedCash', `${formatMoneyAr(treasuryState.expectedCash)} ج.م`);
    setText(
      'treasuryFormulaText',
      `افتتاحي ${formatMoneyAr((s.openingBalance || 0) + (includeCarried ? (cf.balance || 0) : 0))} + وارد ${formatMoneyAr(s.totalIn)} − منصرف ${formatMoneyAr(s.totalOut)}`
    );

    // Shift Pill
    const shiftPill = document.getElementById('treasuryShiftPill');
    if (shiftPill) {
      if (data.hasActiveShift && data.activeShift) {
        shiftPill.textContent = `وردية نشطة #${data.activeShift.shiftNumber || ''}`.trim();
        shiftPill.style.background = 'rgba(16, 185, 129, 0.16)';
        shiftPill.style.color = '#6ee7b7';
        shiftPill.style.borderColor = 'rgba(16, 185, 129, 0.4)';
      } else {
        shiftPill.textContent = 'بدون وردية مفتوحة';
        shiftPill.style.background = 'rgba(148, 163, 184, 0.15)';
        shiftPill.style.color = '#cbd5e1';
        shiftPill.style.borderColor = 'rgba(148, 163, 184, 0.35)';
      }
    }

    // Footer non-cash summary
    setText('treasuryElectronic', `${formatMoneyAr(s.totalElectronic)} ج.م`);
    setText('treasuryCreditPending', `${formatMoneyAr(s.totalCreditPending)} ج.م`);

    updateTreasuryCashDiff();
    renderTreasurySplit();
  } catch (err) {
    const msg = `<div class="tr-empty" style="color:#f87171;">حدث خطأ: ${escapeHtml(err.message || String(err))}</div>`;
    if (inList) inList.innerHTML = msg;
    if (outList) outList.innerHTML = msg;
  }
}

function updateTreasuryCashDiff() {
  const input = document.getElementById('treasuryActualCountInput');
  const pill = document.getElementById('treasuryDiffPill');
  if (!input || !pill) return;

  const raw = input.value.trim();
  if (raw === '') {
    pill.className = 'treasury-diff-pill neutral';
    pill.textContent = 'أدخل الجرد للمطابقة';
    return;
  }

  const actual = Number(raw);
  if (isNaN(actual)) {
    pill.className = 'treasury-diff-pill neutral';
    pill.textContent = 'رقم غير صالح';
    return;
  }

  const diff = Math.round((actual - treasuryState.expectedCash) * 100) / 100;
  if (Math.abs(diff) < 0.01) {
    pill.className = 'treasury-diff-pill match';
    pill.textContent = 'مطابق تماماً (0.00)';
  } else if (diff > 0) {
    pill.className = 'treasury-diff-pill over';
    pill.textContent = `زيادة +${formatMoneyAr(diff)} ج`;
  } else {
    pill.className = 'treasury-diff-pill short';
    pill.textContent = `عجز ${formatMoneyAr(diff)} ج`;
  }
}

function formatTreasuryMethodLabel(method) {
  const m = String(method || 'cash').toLowerCase();
  if (m === 'transfer' || m === 'bank' || m === 'instapay') return 'تحويل / إنستاباي';
  if (m === 'card' || m === 'visa') return 'فيزا / بطاقة';
  if (m === 'wallet' || m === 'vodafone_cash') return 'محفظة إلكترونية';
  if (m === 'partial') return 'جزئي';
  return 'نقداً';
}

function renderTreasuryCard(tx, isIn) {
  const remVal = Number(tx.remainingAmount || 0);
  const title = tx.type === 'expense' ? (tx.notes || tx.typeLabel) : (tx.partyName || tx.typeLabel);
  const noteText = tx.type === 'expense' ? (tx.partyName && tx.partyName !== 'الخزنة' ? tx.partyName : '') : (tx.notes || '');
  const badgeCls = getTreasuryBadgeClass(tx.type);
  const methodNorm = String(tx.method || 'cash').toLowerCase();
  const isNonCash = methodNorm && methodNorm !== 'cash' && methodNorm !== 'partial';
  const methodBadge = `<span class="tr-method-badge ${isNonCash ? 'elec' : 'cash'}">${escapeHtml(formatTreasuryMethodLabel(methodNorm))}</span>`;
  return `
    <div class="tr-tx-item">
      <div class="tr-tx-top">
        <span class="tr-tx-name">${escapeHtml(title)}</span>
        <span style="display:inline-flex; align-items:center; gap:7px; flex-shrink:0;">
          <span class="tr-tx-amount ${isIn ? 'in' : 'out'}">${formatMoneyAr(tx.amount)} ج.م</span>
          <button type="button" class="tr-tx-edit-btn" onclick="openTreasuryEditModal('${escapeHtml(tx.id)}')" title="تعديل / حذف" aria-label="تعديل أو حذف السند">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
        </span>
      </div>
      ${isIn && remVal > 0 ? `<div class="tr-tx-rem"><span>المتبقي</span><span>${formatMoneyAr(remVal)} ج.م</span></div>` : ''}
      <div class="tr-tx-meta">
        <span class="tr-tx-date">📅 ${escapeHtml(formatTreasuryTime(tx.time))}</span>
        <span style="display:inline-flex; align-items:center; gap:5px; flex-wrap:wrap;">
          ${methodBadge}
          <span class="tr-tx-badge ${badgeCls}">${escapeHtml(tx.typeLabel || tx.type)}</span>
        </span>
      </div>
      ${noteText ? `<div class="tr-tx-note">${escapeHtml(noteText)}</div>` : ''}
    </div>
  `;
}

let activeTreasuryEditTx = null;

function openTreasuryEditModal(txId) {
  const tx = (treasuryState.transactions || []).find((t) => String(t.id) === String(txId));
  if (!tx) return;
  activeTreasuryEditTx = tx;

  const isInv = String(tx.id).startsWith('inv_');
  const isExp = String(tx.id).startsWith('exp_');

  const titleEl = document.getElementById('trEditModalTitle');
  if (titleEl) {
    titleEl.textContent = isInv
      ? `✏️ تعديل حركة فاتورة (${tx.reference || ''})`
      : isExp
        ? '✏️ تعديل مصروف / خارج'
        : `✏️ تعديل ${tx.typeLabel || 'السند'}`;
  }

  const invWarn = document.getElementById('trEditInvoiceWarning');
  const invRef = document.getElementById('trEditRefText');
  if (invWarn) invWarn.style.display = isInv ? 'block' : 'none';
  if (invRef) invRef.textContent = tx.reference || tx.id;

  const amtEl = document.getElementById('trEditAmount');
  if (amtEl) amtEl.value = String(Math.abs(Number(tx.amount || 0)));

  const methodWrap = document.getElementById('trEditMethodWrap');
  const methodEl = document.getElementById('trEditMethod');
  if (methodWrap) methodWrap.style.display = isExp ? 'none' : 'flex';
  if (methodEl) methodEl.value = String(tx.method || 'cash').toLowerCase() === 'partial' ? 'cash' : String(tx.method || 'cash').toLowerCase();

  const catWrap = document.getElementById('trEditCategoryWrap');
  const catEl = document.getElementById('trEditCategory');
  if (catWrap) catWrap.style.display = isExp ? 'flex' : 'none';
  if (catEl && isExp) {
    const m = String(tx.typeLabel || '').match(/\(([^)]+)\)/);
    catEl.value = m ? m[1] : 'نثريات';
  }

  const notesEl = document.getElementById('trEditNotes');
  if (notesEl) {
    const rawNote = String(tx.notes || '').replace(/^فاتورة\s+\S+\s*—\s*/i, '').replace(/\[سند خزنة\]\s*/g, '').trim();
    notesEl.value = rawNote;
  }

  cancelTreasuryDeleteBox();
  const modal = document.getElementById('treasuryEditModal');
  if (modal) modal.classList.add('active');
}

function closeTreasuryEditModal() {
  const modal = document.getElementById('treasuryEditModal');
  if (modal) modal.classList.remove('active');
  activeTreasuryEditTx = null;
  cancelTreasuryDeleteBox();
}

function cancelTreasuryDeleteBox() {
  const box = document.getElementById('trEditDeleteBox');
  const inp = document.getElementById('trEditDeleteConfirmInput');
  const wrap = document.getElementById('trEditDeleteConfirmWrap');
  const btn = document.getElementById('trEditFinalDeleteBtn');
  if (box) box.style.display = 'none';
  if (wrap) wrap.style.display = 'none';
  if (inp) inp.value = '';
  if (btn) btn.disabled = false;
}

function requestTreasuryDelete() {
  if (!activeTreasuryEditTx) return;
  const isInv = String(activeTreasuryEditTx.id).startsWith('inv_');
  const box = document.getElementById('trEditDeleteBox');
  const msg = document.getElementById('trEditDeleteWarningText');
  const wrap = document.getElementById('trEditDeleteConfirmWrap');
  const inp = document.getElementById('trEditDeleteConfirmInput');
  const btn = document.getElementById('trEditFinalDeleteBtn');

  if (!box || !msg) return;
  box.style.display = 'block';

  if (isInv) {
    msg.innerHTML = `⚠️ <b>تحذير صارم:</b> هذه الحركة أصلها <b>فاتورة رسمية (${escapeHtml(activeTreasuryEditTx.reference || '')})</b>!<br>ممنوع مسحها مباشرة من الخزنة لأن ذلك سيحذف الفاتورة ويؤثر على التقارير والأرباح. لو مصمّم تمسحها اكتب <b>DELETE</b> بالأسفل للتأكيد.`;
    if (wrap) wrap.style.display = 'block';
    if (inp) {
      inp.value = '';
      setTimeout(() => inp.focus(), 50);
    }
    if (btn) btn.disabled = true;
  } else {
    msg.innerHTML = `هل أنت متأكد من حذف <b>${escapeHtml(activeTreasuryEditTx.typeLabel || 'هذا السند')}</b> بمبلغ <b>${formatMoneyAr(activeTreasuryEditTx.amount)} ج.م</b>؟ سيتم تحديث الخزنة ورصيد الطرف تلقائياً.`;
    if (wrap) wrap.style.display = 'none';
    if (btn) btn.disabled = false;
  }
}

function onTreasuryDeleteConfirmInput() {
  const inp = document.getElementById('trEditDeleteConfirmInput');
  const btn = document.getElementById('trEditFinalDeleteBtn');
  if (!btn || !inp) return;
  btn.disabled = String(inp.value || '').trim() !== 'DELETE';
}

async function saveTreasuryEdit() {
  if (!activeTreasuryEditTx) return;
  const amount = Number(document.getElementById('trEditAmount')?.value || 0);
  const method = String(document.getElementById('trEditMethod')?.value || 'cash');
  const category = String(document.getElementById('trEditCategory')?.value || 'نثريات');
  const notes = String(document.getElementById('trEditNotes')?.value || '').trim();

  if (!amount || amount <= 0) {
    showToast('⚠️ أدخل مبلغاً صحيحاً أكبر من صفر', 'warning');
    return;
  }

  const saveBtn = document.getElementById('trEditSaveBtn');
  if (saveBtn) saveBtn.disabled = true;
  try {
    const res = await fetch('/api/treasury/entry', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: activeTreasuryEditTx.id,
        amount,
        method,
        category,
        notes,
      }),
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'تعذر حفظ التعديلات');
    showToast('✅ تم تعديل الحركة وتحديث الخزنة بنجاح', 'success');
    closeTreasuryEditModal();
    await loadTreasuryData();
  } catch (err) {
    showToast('❌ ' + (err.message || 'خطأ أثناء الحفظ'), 'error');
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
}

async function confirmTreasuryDelete() {
  if (!activeTreasuryEditTx) return;
  const isInv = String(activeTreasuryEditTx.id).startsWith('inv_');
  const confirmText = isInv
    ? String(document.getElementById('trEditDeleteConfirmInput')?.value || '').trim()
    : '';

  if (isInv && confirmText !== 'DELETE') {
    showToast('⚠️ اكتب DELETE بالضبط لتأكيد حذف الفاتورة', 'warning');
    return;
  }

  const btn = document.getElementById('trEditFinalDeleteBtn');
  if (btn) btn.disabled = true;
  try {
    const res = await fetch('/api/treasury/entry', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: activeTreasuryEditTx.id,
        confirmText,
      }),
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'تعذر حذف الحركة');
    showToast('🗑️ تم حذف الحركة وتحديث الخزنة بنجاح', 'success');
    closeTreasuryEditModal();
    await loadTreasuryData();
  } catch (err) {
    showToast('❌ ' + (err.message || 'خطأ أثناء الحذف'), 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function renderTreasurySplit() {
  const inList = document.getElementById('treasuryInList');
  const outList = document.getElementById('treasuryOutList');
  const qIn = (document.getElementById('treasurySearchIn')?.value || '').trim().toLowerCase();
  const qOut = (document.getElementById('treasurySearchOut')?.value || '').trim().toLowerCase();

  const matches = (tx, q) => {
    if (!q) return true;
    const hay = `${tx.typeLabel || ''} ${tx.reference || ''} ${tx.partyName || ''} ${tx.notes || ''}`.toLowerCase();
    return hay.includes(q);
  };

  const inRows = treasuryState.transactions.filter((tx) => tx.direction === 'in' && matches(tx, qIn));
  const outRows = treasuryState.transactions.filter((tx) => tx.direction === 'out' && matches(tx, qOut));

  const inCount = document.getElementById('treasuryInCount');
  const outCount = document.getElementById('treasuryOutCount');
  if (inCount) inCount.textContent = `${inRows.length} عملية`;
  if (outCount) outCount.textContent = `${outRows.length} عملية`;

  if (inList) {
    inList.innerHTML = inRows.length
      ? inRows.map((tx) => renderTreasuryCard(tx, true)).join('')
      : '<div class="tr-empty">لا توجد حركات واردة في هذه الفترة.</div>';
  }
  if (outList) {
    outList.innerHTML = outRows.length
      ? outRows.map((tx) => renderTreasuryCard(tx, false)).join('')
      : '<div class="tr-empty">لا توجد حركات منصرفة في هذه الفترة.</div>';
  }
}

let treasuryModalTab = 'expense';
let treasuryContactsCache = [];

function openTreasuryExpenseModal() {
  openTreasuryVoucherModal('expense');
}

function openTreasuryVoucherModal(tab = 'receipt') {
  const modal = document.getElementById('treasuryExpenseModal');
  if (!modal) return;
  modal.style.display = 'flex';
  switchTreasuryModalTab(tab);
}

function switchTreasuryModalTab(tab) {
  treasuryModalTab = tab;
  document.querySelectorAll('.tr-modal-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });

  const voucherBody = document.getElementById('trModalVoucherBody');
  const expenseBody = document.getElementById('trModalExpenseBody');
  const titleEl = document.getElementById('trModalTitle');
  const submitBtn = document.getElementById('trModalSubmitBtn');
  const contactLabel = document.getElementById('trVoucherContactLabel');
  const invLabel = document.getElementById('trVoucherInvoiceLabel');

  if (tab === 'expense') {
    if (voucherBody) voucherBody.style.display = 'none';
    if (expenseBody) expenseBody.style.display = 'flex';
    if (titleEl) titleEl.textContent = '💸 تسجيل مصروف / خارج من الدرج';
    if (submitBtn) submitBtn.textContent = '💾 حفظ وخصم من الدرج';
    const amt = document.getElementById('treasuryExpenseAmount');
    const rsn = document.getElementById('treasuryExpenseReason');
    if (amt) amt.value = '';
    if (rsn) rsn.value = '';
    setTimeout(() => amt?.focus(), 60);
    return;
  }

  if (voucherBody) voucherBody.style.display = 'flex';
  if (expenseBody) expenseBody.style.display = 'none';
  if (tab === 'receipt') {
    if (titleEl) titleEl.textContent = '↓ سند دفع عميل';
    if (contactLabel) contactLabel.textContent = 'اختر العميل (بحث ذكي بالاسم أو الموبايل)';
    if (invLabel) invLabel.textContent = 'ربط بفاتورة بيع مفتوحة (اختياري)';
    if (submitBtn) submitBtn.textContent = '💾 حفظ السند وإضافة للدرج';
  } else {
    if (titleEl) titleEl.textContent = '↑ دفعة لمورد (سداد مشتريات)';
    if (contactLabel) contactLabel.textContent = 'اختر المورد (بحث ذكي بالاسم أو الموبايل)';
    if (invLabel) invLabel.textContent = 'ربط بفاتورة شراء مفتوحة (اختياري)';
    if (submitBtn) submitBtn.textContent = '💾 حفظ الدفعة وخصم من الدرج';
  }

  const vAmt = document.getElementById('trVoucherAmount');
  const vNotes = document.getElementById('trVoucherNotes');
  const balEl = document.getElementById('trVoucherContactBalance');
  const invSel = document.getElementById('trVoucherInvoiceSelect');
  const searchEl = document.getElementById('trVoucherContactSearch');
  const hiddenSel = document.getElementById('trVoucherContactSelect');
  const clearBtn = document.getElementById('trVoucherContactClear');
  const resultsEl = document.getElementById('trVoucherContactResults');
  if (vAmt) vAmt.value = '';
  if (vNotes) vNotes.value = '';
  if (balEl) balEl.style.display = 'none';
  if (invSel) invSel.innerHTML = '<option value="">بدون ربط بفاتورة محددة (على الحساب العام)</option>';
  if (searchEl) searchEl.value = '';
  if (hiddenSel) hiddenSel.value = '';
  if (clearBtn) clearBtn.style.display = 'none';
  if (resultsEl) resultsEl.style.display = 'none';

  loadTreasuryContacts(tab === 'receipt' ? 'customer' : 'supplier');
}

let trSmartActiveIdx = -1;
let trSmartFiltered = [];

function normalizeArabicSmart(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // strip diacritics & tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

function smartSimilarityScore(targetRaw, queryRaw) {
  const t = normalizeArabicSmart(targetRaw);
  const q = normalizeArabicSmart(queryRaw);
  if (!q) return 1;
  if (!t) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 90;
  if (t.includes(q)) return 78;

  // Token-level matching (order independent)
  const qTokens = q.split(' ').filter(Boolean);
  let tokenHits = 0;
  for (const tok of qTokens) {
    if (t.includes(tok)) tokenHits++;
  }
  if (tokenHits > 0) return 55 + (tokenHits / qTokens.length) * 20;

  // Subsequence fuzzy match (e.g. "محمد" matches "م ح م د" or skipped chars)
  let qi = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) qi++;
  }
  if (qi === q.length) return 42;

  // Bigram Dice similarity (typo-tolerant: finds closest names!)
  if (q.length >= 2 && t.length >= 2) {
    const bigrams = new Set();
    for (let i = 0; i < t.length - 1; i++) bigrams.add(t.slice(i, i + 2));
    let matches = 0;
    for (let i = 0; i < q.length - 1; i++) {
      if (bigrams.has(q.slice(i, i + 2))) matches++;
    }
    const dice = (2 * matches) / ((t.length - 1) + (q.length - 1));
    if (dice >= 0.22) return 15 + dice * 40;
  }

  return 0;
}

function scoreContactMatch(contact, query) {
  const q = String(query || '').trim();
  if (!q) return 1;
  const qDigits = q.replace(/\D/g, '');
  const phoneDigits = String(contact.phone || '').replace(/\D/g, '');
  let phoneScore = 0;
  if (qDigits.length >= 2 && phoneDigits) {
    if (phoneDigits === qDigits) phoneScore = 100;
    else if (phoneDigits.startsWith(qDigits)) phoneScore = 92;
    else if (phoneDigits.includes(qDigits)) phoneScore = 84;
  }
  const nameScore = smartSimilarityScore(contact.name || '', q);
  return Math.max(phoneScore, nameScore);
}

function renderTreasurySmartResults(query) {
  const resultsEl = document.getElementById('trVoucherContactResults');
  if (!resultsEl) return;

  const scored = treasuryContactsCache
    .map((c) => ({ contact: c, score: scoreContactMatch(c, query) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (Number(b.contact.balance || 0) - Number(a.contact.balance || 0)))
    .slice(0, 40);

  trSmartFiltered = scored.map((x) => x.contact);
  trSmartActiveIdx = trSmartFiltered.length > 0 ? 0 : -1;

  if (!trSmartFiltered.length) {
    resultsEl.innerHTML = '<div class="tr-smart-empty">لا توجد نتائج مطابقة — جرّب جزء من الاسم أو رقم الموبايل</div>';
    resultsEl.style.display = 'flex';
    return;
  }

  resultsEl.innerHTML = trSmartFiltered
    .map((c, idx) => {
      const bal = Number(c.balance || 0);
      const balColor = bal > 0 ? '#fca5a5' : '#6ee7b7';
      const phoneTxt = c.phone ? c.phone : 'بدون رقم';
      return `
        <div class="tr-smart-option ${idx === trSmartActiveIdx ? 'active' : ''}" data-idx="${idx}" onmousedown="selectTreasuryContact('${escapeHtml(c.id)}')">
          <div class="tr-smart-opt-main">
            <span class="tr-smart-opt-name">${escapeHtml(c.name)}</span>
            <span class="tr-smart-opt-phone">📱 ${escapeHtml(phoneTxt)}</span>
          </div>
          <span class="tr-smart-opt-bal" style="color:${balColor};">${formatMoneyAr(bal)} ج</span>
        </div>
      `;
    })
    .join('');
  resultsEl.style.display = 'flex';
}

function onTreasuryContactSearchInput() {
  const val = document.getElementById('trVoucherContactSearch')?.value || '';
  const clearBtn = document.getElementById('trVoucherContactClear');
  const hiddenSel = document.getElementById('trVoucherContactSelect');
  if (hiddenSel) hiddenSel.value = '';
  if (clearBtn) clearBtn.style.display = val ? 'inline-flex' : 'none';
  renderTreasurySmartResults(val);
}

function onTreasuryContactSearchFocus() {
  const val = document.getElementById('trVoucherContactSearch')?.value || '';
  renderTreasurySmartResults(val);
}

function onTreasuryContactSearchKeydown(e) {
  const resultsEl = document.getElementById('trVoucherContactResults');
  if (!resultsEl || resultsEl.style.display === 'none' || !trSmartFiltered.length) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    trSmartActiveIdx = (trSmartActiveIdx + 1) % trSmartFiltered.length;
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    trSmartActiveIdx = (trSmartActiveIdx - 1 + trSmartFiltered.length) % trSmartFiltered.length;
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const pick = trSmartFiltered[trSmartActiveIdx];
    if (pick) selectTreasuryContact(pick.id);
    return;
  } else if (e.key === 'Escape') {
    resultsEl.style.display = 'none';
    return;
  } else {
    return;
  }
  resultsEl.querySelectorAll('.tr-smart-option').forEach((el, i) => {
    el.classList.toggle('active', i === trSmartActiveIdx);
    if (i === trSmartActiveIdx) el.scrollIntoView({ block: 'nearest' });
  });
}

function selectTreasuryContact(contactId) {
  const c = treasuryContactsCache.find((x) => x.id === contactId);
  const hiddenSel = document.getElementById('trVoucherContactSelect');
  const searchEl = document.getElementById('trVoucherContactSearch');
  const clearBtn = document.getElementById('trVoucherContactClear');
  const resultsEl = document.getElementById('trVoucherContactResults');
  if (!c || !hiddenSel || !searchEl) return;
  hiddenSel.value = c.id;
  searchEl.value = c.phone ? `${c.name} (${c.phone})` : c.name;
  if (clearBtn) clearBtn.style.display = 'inline-flex';
  if (resultsEl) resultsEl.style.display = 'none';
  onTreasuryVoucherContactChange();
}

function clearTreasurySelectedContact() {
  const hiddenSel = document.getElementById('trVoucherContactSelect');
  const searchEl = document.getElementById('trVoucherContactSearch');
  const clearBtn = document.getElementById('trVoucherContactClear');
  const balEl = document.getElementById('trVoucherContactBalance');
  const invSel = document.getElementById('trVoucherInvoiceSelect');
  if (hiddenSel) hiddenSel.value = '';
  if (searchEl) searchEl.value = '';
  if (clearBtn) clearBtn.style.display = 'none';
  if (balEl) balEl.style.display = 'none';
  if (invSel) invSel.innerHTML = '<option value="">بدون ربط بفاتورة محددة (على الحساب العام)</option>';
  searchEl?.focus();
  renderTreasurySmartResults('');
}

document.addEventListener('click', (e) => {
  const picker = document.getElementById('trSmartPicker');
  const resultsEl = document.getElementById('trVoucherContactResults');
  if (picker && resultsEl && !picker.contains(e.target)) {
    resultsEl.style.display = 'none';
  }
});

async function loadTreasuryContacts(type) {
  try {
    const res = await fetch(`/api/contacts?type=${encodeURIComponent(type)}`);
    const data = await res.json();
    const list = Array.isArray(data.contacts) ? data.contacts : Array.isArray(data) ? data : [];
    treasuryContactsCache = list;
  } catch {
    treasuryContactsCache = [];
  }
}

async function onTreasuryVoucherContactChange() {
  const contactId = document.getElementById('trVoucherContactSelect')?.value || '';
  const balEl = document.getElementById('trVoucherContactBalance');
  const invSel = document.getElementById('trVoucherInvoiceSelect');
  if (!invSel) return;

  invSel.innerHTML = '<option value="">بدون ربط بفاتورة محددة (على الحساب العام)</option>';
  if (!contactId) {
    if (balEl) balEl.style.display = 'none';
    return;
  }

  const c = treasuryContactsCache.find((x) => x.id === contactId);
  if (balEl && c) {
    const bal = Number(c.balance || 0);
    balEl.style.display = 'block';
    balEl.innerHTML = `الرصيد الحالي على حساب <strong>${escapeHtml(c.name)}</strong>: <strong style="color:${bal > 0 ? '#fca5a5' : '#6ee7b7'}; font-family:'JetBrains Mono',monospace;">${formatMoneyAr(bal)} ج.م</strong>`;
  }

  try {
    const invType = treasuryModalTab === 'receipt' ? 'sale' : 'purchase';
    const res = await fetch(
      `/api/treasury/open-invoices?contactId=${encodeURIComponent(contactId)}&type=${invType}`
    );
    const data = await res.json();
    const invs = Array.isArray(data.invoices) ? data.invoices : [];
    for (const inv of invs) {
      const opt = document.createElement('option');
      opt.value = inv.id;
      opt.textContent = `${inv.invoice_number} — المتبقي: ${formatMoneyAr(inv.remaining_amount)} ج.م`;
      invSel.appendChild(opt);
    }
  } catch {}
}

function submitTreasuryModal() {
  if (treasuryModalTab === 'expense') {
    return submitTreasuryExpense();
  }
  return submitTreasuryVoucher();
}

async function submitTreasuryVoucher() {
  const contactId = document.getElementById('trVoucherContactSelect')?.value || '';
  const invoiceId = document.getElementById('trVoucherInvoiceSelect')?.value || '';
  const amount = Number(document.getElementById('trVoucherAmount')?.value || 0);
  const method = document.getElementById('trVoucherMethod')?.value || 'cash';
  const notes = (document.getElementById('trVoucherNotes')?.value || '').trim();

  if (!contactId) {
    showToast(treasuryModalTab === 'receipt' ? 'يرجى اختيار العميل' : 'يرجى اختيار المورد', 'error');
    return;
  }
  if (!amount || amount <= 0) {
    showToast('يرجى إدخال مبلغ صحيح أكبر من صفر', 'error');
    return;
  }

  try {
    const res = await fetch('/api/treasury/voucher', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: treasuryModalTab,
        contactId,
        invoiceId: invoiceId || null,
        amount,
        method,
        notes,
      }),
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'تعذر حفظ السند');
    showToast(
      treasuryModalTab === 'receipt'
        ? `تم تسجيل سند دفع عميل بقيمة ${formatMoneyAr(amount)} ج من ${data.contactName} ✅`
        : `تم تسجيل دفعة مورد بقيمة ${formatMoneyAr(amount)} ج إلى ${data.contactName} ✅`,
      'success'
    );
    closeTreasuryExpenseModal();
    loadTreasury();
  } catch (err) {
    showToast(err.message || 'حدث خطأ أثناء حفظ السند', 'error');
  }
}

function closeTreasuryExpenseModal() {
  const modal = document.getElementById('treasuryExpenseModal');
  if (modal) modal.style.display = 'none';
}

async function submitTreasuryExpense() {
  const category = document.getElementById('treasuryExpenseCategory')?.value || 'نثريات';
  const amount = Number(document.getElementById('treasuryExpenseAmount')?.value || 0);
  const reason = (document.getElementById('treasuryExpenseReason')?.value || '').trim();

  if (!amount || amount <= 0) {
    showToast('يرجى إدخال مبلغ صحيح أكبر من صفر', 'error');
    return;
  }
  if (!reason) {
    showToast('يرجى كتابة سبب المصروف أو البيان', 'error');
    return;
  }

  try {
    const res = await fetch('/api/treasury/expense', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category, amount, reason }),
    });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || 'تعذر حفظ المصروف');
    }
    showToast(`تم تسجيل مصروف بقيمة ${amount.toFixed(2)} ج وخصمه من الدرج`, 'success');
    closeTreasuryExpenseModal();
    loadTreasury();
  } catch (err) {
    showToast(err.message || 'حدث خطأ أثناء حفظ المصروف', 'error');
  }
}

// =========================================================================
// CLOUD-TRIGGERED AUTOMATION RUNNER INTEGRATION CONTROLLER
// =========================================================================
function setAutoBadge(id, text, tone) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  if (tone === 'ok') {
    el.style.background = 'rgba(16, 185, 129, 0.18)';
    el.style.color = '#6ee7b7';
  } else if (tone === 'warn') {
    el.style.background = 'rgba(245, 158, 11, 0.18)';
    el.style.color = '#fcd34d';
  } else if (tone === 'err') {
    el.style.background = 'rgba(239, 68, 68, 0.18)';
    el.style.color = '#fca5a5';
  } else {
    el.style.background = 'rgba(148, 163, 184, 0.18)';
    el.style.color = '#cbd5e1';
  }
}

async function loadAutomationRunnerStatus() {
  try {
    const res = await fetch('/api/automation/status');
    const data = await res.json();
    if (!data.success) return;

    const cfg = data.config || {};
    const st = data.status || {};

    const enabledChk = document.getElementById('autoEnabledChk');
    const invChk = document.getElementById('autoInvoiceWaChk');
    const phoneInput = document.getElementById('autoOwnerPhoneInput');
    if (enabledChk) enabledChk.checked = Boolean(cfg.enabled);
    if (invChk) invChk.checked = Boolean(cfg.autoInvoiceWhatsapp);
    if (phoneInput && !phoneInput.value) phoneInput.value = cfg.ownerPhone || '';

    const keyInput = document.getElementById('autoApiKeyInput');
    if (keyInput && cfg.hasApiKey && !keyInput.value) {
      keyInput.placeholder = '•••••••••••••••• (محفوظ مسبقاً — اتركه فارغاً للإبقاء عليه)';
    }

    // Toggle 1-Click Connect Panel vs Connected Bar + update Smart Command Sidebar header
    const connectPanel = document.getElementById('autoConnectPanel');
    const connectedBar = document.getElementById('autoConnectedBar');
    const connectedEmailEl = document.getElementById('autoConnectedEmail');
    const sbTitle = document.getElementById('smartSbBrandTitle');
    const sbSubtitle = document.getElementById('smartSbBrandSubtitle');
    if (cfg.hasApiKey) {
      const displayEmail = cfg.connectedEmail || 'حساب QuazLink مربوط';
      if (connectPanel) connectPanel.style.display = 'none';
      if (connectedBar) connectedBar.style.display = 'flex';
      if (connectedEmailEl) connectedEmailEl.textContent = displayEmail;
      if (sbTitle) {
        sbTitle.textContent = displayEmail;
        sbTitle.title = displayEmail;
        sbTitle.style.color = '#6ee7b7';
      }
      if (sbSubtitle) {
        sbSubtitle.textContent = st.subscriptionActive ? '🟢 متصل • اشتراك فعّال' : '✅ حساب QuazLink مربوط';
      }
    } else {
      if (connectPanel) connectPanel.style.display = 'flex';
      if (connectedBar) connectedBar.style.display = 'none';
      if (sbTitle) {
        sbTitle.textContent = 'QuazLink Command';
        sbTitle.title = 'QuazLink Command';
        sbTitle.style.color = '';
      }
      if (sbSubtitle) {
        sbSubtitle.textContent = 'انتقل لأي قسم أو إعداد أو أمر فوراً';
      }
    }

    setAutoBadge(
      'autoBadgeSub',
      st.subscriptionActive ? `الاشتراك: فعّال (${st.plan || 'Pro'})` : 'الاشتراك: غير فعّال',
      st.subscriptionActive ? 'ok' : st.configured ? 'err' : 'neutral'
    );
    setAutoBadge(
      'autoBadgeRunner',
      st.runnerOnline ? 'الـ Runner: متصل الآن 🟢' : 'الـ Runner: غير متصل',
      st.runnerOnline ? 'ok' : 'warn'
    );
    setAutoBadge(
      'autoBadgeWa',
      st.whatsappConnected ? 'واتساب: جاهز ✅' : 'واتساب: غير متصل',
      st.whatsappConnected ? 'ok' : 'warn'
    );

    const ob = st.outbox || {};
    const pill = document.getElementById('autoOutboxPill');
    if (pill) {
      pill.textContent = `الطابور المحلي: ${ob.pending || 0} معلّق • ${ob.sent || 0} مرسل${ob.subscriptionBlocked ? ` • ${ob.subscriptionBlocked} موقوف (اشتراك)` : ''}`;
    }

    const msgEl = document.getElementById('autoStatusMsg');
    if (msgEl) {
      if (st.error) {
        msgEl.style.display = 'block';
        msgEl.style.background = 'rgba(239,68,68,0.14)';
        msgEl.style.color = '#fca5a5';
        msgEl.style.border = '1px solid rgba(239,68,68,0.35)';
        msgEl.textContent = st.error;
      } else {
        msgEl.style.display = 'none';
      }
    }
  } catch {}
}

let autoBrowserPollTimer = null;

async function startBrowserSignInConnect() {
  const btn = document.getElementById('btnAutoConnect');
  const hint = document.getElementById('autoBrowserWaitHint');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '🌐 تم فتح المتصفح...';
  }
  if (hint) hint.style.display = 'inline';

  try {
    const res = await fetch('/api/automation/browser-auth/start', { method: 'POST' });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'تعذر بدء الربط عبر المتصفح');
    const manualLink = document.getElementById('autoBrowserManualLink');
    if (manualLink && data.authUrl) {
      manualLink.href = data.authUrl;
    }
    // Guarantee fallback opening via renderer if backend couldn't invoke shell
    if (data.authUrl && !data.openedByServer) {
      try {
        window.open(data.authUrl, '_blank', 'noopener');
      } catch {}
    }
    showToast('تم فتح المتصفح — سجّل دخولك واضغط موافقة ليتم الربط تلقائياً ✅', 'info');

    // Poll local status every 2s for up to 3 minutes so UI auto-switches to Connected
    if (autoBrowserPollTimer) clearInterval(autoBrowserPollTimer);
    let tries = 0;
    autoBrowserPollTimer = setInterval(async () => {
      tries++;
      if (tries > 90) {
        clearInterval(autoBrowserPollTimer);
        autoBrowserPollTimer = null;
        if (hint) hint.style.display = 'none';
        if (btn) {
          btn.disabled = false;
          btn.textContent = '🌐 تسجيل الدخول والربط عبر المتصفح';
        }
        return;
      }
      try {
        const sr = await fetch('/api/automation/status');
        const sd = await sr.json();
        if (sd?.config?.hasApiKey) {
          clearInterval(autoBrowserPollTimer);
          autoBrowserPollTimer = null;
          if (hint) hint.style.display = 'none';
          if (btn) {
            btn.disabled = false;
            btn.textContent = '🌐 تسجيل الدخول والربط عبر المتصفح';
          }
          showToast(`تم ربط حساب ${sd.config.connectedEmail || ''} تلقائياً! 🎉`, 'success');
          loadAutomationRunnerStatus();
        }
      } catch {}
    }, 2000);
  } catch (err) {
    if (hint) hint.style.display = 'none';
    if (btn) {
      btn.disabled = false;
      btn.textContent = '🌐 تسجيل الدخول والربط عبر المتصفح';
    }
    showToast(err.message || 'تعذر فتح المتصفح', 'error');
  }
}

async function connectQuazLinkAccount() {
  const email = (document.getElementById('autoLoginEmail')?.value || '').trim();
  const password = document.getElementById('autoLoginPassword')?.value || '';
  const btn = document.getElementById('btnAutoConnect');

  if (!email || !password) {
    showToast('أدخل البريد الإلكتروني وكلمة المرور لحساب QuazLink', 'error');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ جاري التحقق والربط...';
  }

  try {
    const res = await fetch('/api/automation/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || 'تعذر ربط الحساب');
    }
    const pwEl = document.getElementById('autoLoginPassword');
    if (pwEl) pwEl.value = '';
    showToast(`تم ربط حساب ${data.email || email} وتفعيل الأتمتة بنجاح! ✅`, 'success');
    loadAutomationRunnerStatus();
  } catch (err) {
    showToast(err.message || 'فشل ربط الحساب', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '⚡ ربط وتفعيل الأتمتة الآن';
    }
  }
}

async function disconnectQuazLinkAccount() {
  try {
    const res = await fetch('/api/automation/disconnect', { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast('تم فصل حساب QuazLink', 'info');
      loadAutomationRunnerStatus();
    }
  } catch (err) {
    showToast(err.message || 'تعذر فصل الحساب', 'error');
  }
}

async function saveAutomationRunnerSettings() {
  const apiKey = (document.getElementById('autoApiKeyInput')?.value || '').trim();
  const ownerPhone = (document.getElementById('autoOwnerPhoneInput')?.value || '').trim();
  const enabled = Boolean(document.getElementById('autoEnabledChk')?.checked);
  const autoInvoiceWa = Boolean(document.getElementById('autoInvoiceWaChk')?.checked);

  const payload = {
    automation_enabled: enabled ? 'true' : 'false',
    automation_auto_invoice_wa: autoInvoiceWa ? 'true' : 'false',
    automation_owner_phone: ownerPhone,
  };
  if (apiKey) {
    payload.automation_api_key = apiKey;
  }

  try {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'تعذر الحفظ');
    const keyInput = document.getElementById('autoApiKeyInput');
    if (keyInput && apiKey) keyInput.value = '';
    showToast('تم حفظ إعدادات ربط الأتمتة السحابية ✅', 'success');
    loadAutomationRunnerStatus();
  } catch (err) {
    showToast(err.message || 'حدث خطأ أثناء الحفظ', 'error');
  }
}

async function sendAutomationTestMessage() {
  const phone = (document.getElementById('autoOwnerPhoneInput')?.value || '').trim();
  if (!phone) {
    showToast('أدخل رقم واتساب صاحب المحل أولاً', 'error');
    return;
  }
  try {
    const res = await fetch('/api/automation/trigger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType: 'test_ping', phone, force: true }),
    });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || 'فشل الإرسال — تحقق من الاشتراك والربط');
    }
    showToast('تم إرسال رسالة الاختبار إلى الـ Runner بنجاح 🚀', 'success');
    loadAutomationRunnerStatus();
  } catch (err) {
    showToast(err.message || 'فشل إرسال الرسالة التجريبية', 'error');
  }
}

async function flushAutomationOutbox() {
  try {
    const res = await fetch('/api/automation/flush', { method: 'POST' });
    const data = await res.json();
    showToast(`تم فحص الطابور: ${data.sent || 0} مرسل / ${data.attempted || 0} محاولة`, 'info');
    loadAutomationRunnerStatus();
  } catch (err) {
    showToast(err.message || 'حدث خطأ', 'error');
  }
}

async function sendTreasuryWhatsAppReport() {
  try {
    const res = await fetch('/api/automation/treasury-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || 'تعذر إرسال تقرير الخزنة — تأكد من الاشتراك والربط');
    }
    showToast('تم إرسال تقرير الخزنة والدرج اليومي عبر واتساب ✅', 'success');
  } catch (err) {
    showToast(err.message || 'تعذر إرسال تقرير الخزنة', 'error');
  }
}

// =========================================================================
// CUSTOMIZABLE FLOATING GLASS ICON DOCK ENGINE (Reorder / Add / Icons / Labels)
// =========================================================================
const DOCK_STORAGE_KEY = 'quazlink_dock_config_v1';

const DOCK_ICON_LIBRARY = {
  cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>',
  receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/></svg>',
  truck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  vault: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  zap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>',
  card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>',
  cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
};

const DOCK_TARGET_OPTIONS = [
  { value: 'posView', label: 'الكاشير (POS)' },
  { value: 'salesInvoicesView', label: 'فواتير البيع' },
  { value: 'purchasesView', label: 'فواتير الشراء' },
  { value: 'inventoryView', label: 'المخزن والمنتجات' },
  { value: 'crmView', label: 'العملاء والموردين والآجل' },
  { value: 'lowStockView', label: 'النواقص' },
  { value: 'treasuryView', label: 'الخزنة والدرج' },
  { value: 'settingsView', label: 'الإعدادات والترخيص' },
  { value: 'settings:sync', label: 'المزامنة السحابية والأتمتة' },
  { value: 'settings:store', label: 'بيانات المحل والفاتورة' },
  { value: 'settings:backups', label: 'النسخ الاحتياطي' },
  { value: 'settings:shifts', label: 'إدارة الورديات' },
  { value: 'settings:updates', label: 'التحديثات (Updates)' },
];

const DEFAULT_DOCK_ITEMS = [
  { id: 'pos', label: 'الكاشير (POS)', icon: 'cart', target: 'posView', visible: true, builtin: true },
  { id: 'sales', label: 'فواتير البيع', icon: 'receipt', target: 'salesInvoicesView', visible: true, builtin: true },
  { id: 'purchases', label: 'فواتير الشراء', icon: 'truck', target: 'purchasesView', visible: true, builtin: true },
  { id: 'inventory', label: 'المخزن والمنتجات', icon: 'box', target: 'inventoryView', visible: true, builtin: true },
  { id: 'crm', label: 'العملاء والموردين والآجل', icon: 'users', target: 'crmView', visible: true, builtin: true },
  { id: 'lowstock', label: 'النواقص', icon: 'alert', target: 'lowStockView', visible: true, builtin: true },
  { id: 'treasury', label: 'الخزنة والدرج', icon: 'vault', target: 'treasuryView', visible: true, builtin: true },
  { id: 'settings', label: 'الإعدادات والترخيص', icon: 'settings', target: 'settingsView', visible: true, builtin: true },
];

let dockDraftItems = [];

function loadDockConfig() {
  try {
    const raw = localStorage.getItem(DOCK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return DEFAULT_DOCK_ITEMS.map((x) => ({ ...x }));
}

function handleDockItemClick(target) {
  if (!target) return;
  if (target.startsWith('settings:')) {
    const sub = target.split(':')[1];
    switchView('settingsView');
    if (typeof switchSettingsSubtab === 'function') {
      setTimeout(() => switchSettingsSubtab(sub), 60);
    }
    if (sub === 'sync') {
      setTimeout(() => {
        document.querySelector('.auto-runner-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 180);
    }
    return;
  }
  switchView(target);
}

function renderIconDock() {
  const dock = document.getElementById('qlMainDock');
  if (!dock) return;
  const items = loadDockConfig().filter((x) => x.visible !== false);
  const existingLowCount = document.getElementById('lowStockCountBadge')?.textContent || '0';
  const hadUpdateDot = document.getElementById('navUpdateBadge')?.style.display !== 'none';

  const html = items
    .map((item) => {
      const isActive = item.target === currentView;
      const svg = DOCK_ICON_LIBRARY[item.icon] || DOCK_ICON_LIBRARY.star;
      const badgeHtml =
        item.target === 'lowStockView'
          ? `<span id="lowStockCountBadge" class="ql-dock-badge amber" style="display: ${Number(existingLowCount) > 0 ? 'inline-flex' : 'none'};">${escapeHtml(existingLowCount)}</span>`
          : item.target === 'settingsView'
            ? `<span id="navUpdateBadge" class="ql-dock-dot" style="display: ${hadUpdateDot ? 'block' : 'none'};"></span>`
            : '';
      return `<button type="button" class="nav-tab ${isActive ? 'active' : ''}" data-view="${escapeHtml(item.target)}" data-tooltip="${escapeHtml(item.label)}" onclick="handleDockItemClick('${escapeHtml(item.target)}')" aria-label="${escapeHtml(item.label)}">${svg}${badgeHtml}</button>`;
    })
    .join('');

  dock.innerHTML =
    html +
    `<button type="button" class="nav-tab ql-dock-edit-btn" data-tooltip="تخصيص الشريط" onclick="openDockEditorModal()" aria-label="تخصيص الشريط">${DOCK_ICON_LIBRARY.pencil}</button>`;
}

function openDockEditorModal() {
  dockDraftItems = loadDockConfig().map((x) => ({ ...x }));
  const modal = document.getElementById('dockEditorModal');
  if (!modal) return;
  renderDockEditorList();
  modal.style.display = 'flex';
}

function closeDockEditorModal() {
  const modal = document.getElementById('dockEditorModal');
  if (modal) modal.style.display = 'none';
}

function renderDockEditorList() {
  const list = document.getElementById('dockEditorList');
  if (!list) return;
  const iconKeys = Object.keys(DOCK_ICON_LIBRARY).filter((k) => k !== 'pencil');

  list.innerHTML = dockDraftItems
    .map((item, idx) => {
      const previewSvg = DOCK_ICON_LIBRARY[item.icon] || DOCK_ICON_LIBRARY.star;
      const targetOpts = DOCK_TARGET_OPTIONS.map(
        (t) => `<option value="${t.value}" ${item.target === t.value ? 'selected' : ''}>${escapeHtml(t.label)}</option>`
      ).join('');
      const palette = iconKeys
        .map(
          (k) => `<button type="button" class="dock-icon-choice ${item.icon === k ? 'active' : ''}" onclick="setDockDraftIcon(${idx}, '${k}')" title="${k}">${DOCK_ICON_LIBRARY[k]}</button>`
        )
        .join('');
      return `
        <div class="dock-ed-row">
          <div class="dock-ed-top">
            <span class="dock-ed-preview">${previewSvg}</span>
            <input type="text" class="auto-input" style="max-width:170px; padding:6px 10px !important;" value="${escapeHtml(item.label)}" placeholder="اسم الزر..." oninput="dockDraftItems[${idx}].label = this.value">
            <select class="auto-input" style="max-width:185px; padding:6px 10px !important;" onchange="dockDraftItems[${idx}].target = this.value">${targetOpts}</select>
            <div class="dock-ed-controls">
              <label title="إظهار / إخفاء" style="display:inline-flex; align-items:center; gap:3px; font-size:0.72rem; color:#cbd5e1; margin-left:4px; cursor:pointer;">
                <input type="checkbox" ${item.visible !== false ? 'checked' : ''} onchange="dockDraftItems[${idx}].visible = this.checked" style="accent-color:#10b981;">
              </label>
              <button type="button" class="dock-ed-mini-btn" onclick="moveDockDraft(${idx}, -1)" title="تحريك لأعلى" ${idx === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="dock-ed-mini-btn" onclick="moveDockDraft(${idx}, 1)" title="تحريك لأسفل" ${idx === dockDraftItems.length - 1 ? 'disabled' : ''}>↓</button>
              ${!item.builtin ? `<button type="button" class="dock-ed-mini-btn del" onclick="removeDockDraft(${idx})" title="حذف">✕</button>` : ''}
            </div>
          </div>
          <div class="dock-icon-palette">${palette}</div>
        </div>
      `;
    })
    .join('');
}

function moveDockDraft(idx, dir) {
  const next = idx + dir;
  if (next < 0 || next >= dockDraftItems.length) return;
  const tmp = dockDraftItems[idx];
  dockDraftItems[idx] = dockDraftItems[next];
  dockDraftItems[next] = tmp;
  renderDockEditorList();
}

function setDockDraftIcon(idx, iconKey) {
  if (!dockDraftItems[idx]) return;
  dockDraftItems[idx].icon = iconKey;
  renderDockEditorList();
}

function removeDockDraft(idx) {
  dockDraftItems.splice(idx, 1);
  renderDockEditorList();
}

function addCustomDockButton() {
  dockDraftItems.push({
    id: `custom_${Date.now()}`,
    label: 'اختصار جديد',
    icon: 'zap',
    target: 'settings:sync',
    visible: true,
    builtin: false,
  });
  renderDockEditorList();
}

function resetIconDockDefaults() {
  dockDraftItems = DEFAULT_DOCK_ITEMS.map((x) => ({ ...x }));
  renderDockEditorList();
}

function saveDockEditorChanges() {
  try {
    localStorage.setItem(DOCK_STORAGE_KEY, JSON.stringify(dockDraftItems));
  } catch {}
  renderIconDock();
  closeDockEditorModal();
  showToast('تم حفظ وتطبيق تخصيص شريط الأيقونات ✅', 'success');
}

/* =====================================================================
   POS MINI SHORTCUT ICON DOCK — CUSTOM EDITOR & KEYBOARD BINDINGS
   ===================================================================== */
const POS_SHORTCUT_STORAGE_KEY = 'quazlink_pos_shortcut_dock_v1';
const DEFAULT_POS_SHORTCUT_ITEMS = [
  { id: 'search', label: 'بحث / باركود', icon: 'search', hotkey: 'F1', visible: true, btnId: '', action: 'focusSearch' },
  { id: 'toggleType', label: 'تبديل بيع / شراء', icon: 'swap', hotkey: 'F2', visible: true, btnId: 'posInvoiceTypeShortcutBtn', action: 'toggleInvoiceType' },
  { id: 'customer', label: 'العميل / المورد', icon: 'users', hotkey: 'F3', visible: true, btnId: 'posContactShortcutBtn', action: 'openCustomerModal' },
  { id: 'shift', label: 'الخزينة والوردية', icon: 'bank', hotkey: 'F8', visible: true, btnId: 'posShiftShortcutBtn', action: 'openShiftControlModal' },
  { id: 'discount', label: 'خصم فوري', icon: 'tag', hotkey: 'F9', visible: true, btnId: '', action: 'openDiscountModal' },
  { id: 'checkout', label: 'دفع وطباعة', icon: 'printer', hotkey: 'F12', visible: true, btnId: 'posPrintCheckoutShortcutBtn', action: 'handleCheckout' },
];

let posShortcutDraftItems = [];
let recordingShortcutIdx = -1;

function loadPosShortcutDockConfig() {
  try {
    const raw = localStorage.getItem(POS_SHORTCUT_STORAGE_KEY);
    if (!raw) return DEFAULT_POS_SHORTCUT_ITEMS.map((x) => ({ ...x }));
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.length) return DEFAULT_POS_SHORTCUT_ITEMS.map((x) => ({ ...x }));
    const byId = new Map(DEFAULT_POS_SHORTCUT_ITEMS.map((d) => [d.id, d]));
    const merged = parsed
      .filter((x) => x && byId.has(x.id))
      .map((x) => ({ ...byId.get(x.id), ...x }));
    DEFAULT_POS_SHORTCUT_ITEMS.forEach((d) => {
      if (!merged.some((m) => m.id === d.id)) merged.push({ ...d });
    });
    return merged;
  } catch {
    return DEFAULT_POS_SHORTCUT_ITEMS.map((x) => ({ ...x }));
  }
}

function triggerPosShortcutAction(action) {
  if (action === 'focusSearch' && typeof focusSearch === 'function') focusSearch();
  else if (action === 'toggleInvoiceType' && typeof toggleInvoiceType === 'function') toggleInvoiceType();
  else if (action === 'openCustomerModal' && typeof openCustomerModal === 'function') openCustomerModal();
  else if (action === 'openShiftControlModal' && typeof openShiftControlModal === 'function') openShiftControlModal();
  else if (action === 'openDiscountModal' && typeof openDiscountModal === 'function') openDiscountModal();
  else if (action === 'handleCheckout' && typeof handleCheckout === 'function') handleCheckout(true);
}

function renderPosShortcutDock() {
  const group = document.querySelector('#posShortcutsBar .shortcuts-group');
  if (!group) return;
  const switcher = document.getElementById('invoiceModeSwitcher');
  const printPill = document.getElementById('posPrintTypeSelectorPill');
  const editBtn = document.getElementById('posShortcutEditDockBtn');

  // Preserve JS-referenced inner spans inside their buttons
  const items = loadPosShortcutDockConfig();
  items.forEach((item) => {
    let btn = item.btnId ? document.getElementById(item.btnId) : group.querySelector(`[data-shortcut-id="${item.id}"]`);
    if (!btn) {
      btn = group.querySelector(`button[onclick*="${item.action}"]`);
    }
    if (!btn) return;
    btn.setAttribute('data-shortcut-id', item.id);
    const tip = item.hotkey ? `${item.label} (${item.hotkey})` : item.label;
    btn.setAttribute('data-tooltip', tip);
    btn.setAttribute('aria-label', tip);
    btn.style.display = item.visible === false ? 'none' : '';
    const iconSvg = (typeof DOCK_ICON_LIBRARY !== 'undefined' && DOCK_ICON_LIBRARY[item.icon]) ? DOCK_ICON_LIBRARY[item.icon] : null;
    if (iconSvg) {
      const existingSvg = btn.querySelector('svg');
      if (existingSvg) {
        const tmp = document.createElement('span');
        tmp.innerHTML = iconSvg;
        const newSvg = tmp.querySelector('svg');
        if (newSvg) existingSvg.replaceWith(newSvg);
      }
    }
    // Reorder cleanly before the edit button / print dropdown
    if (editBtn) group.insertBefore(btn, editBtn);
    else if (printPill) group.insertBefore(btn, printPill);
  });

  if (switcher && group.firstElementChild !== switcher) {
    group.insertBefore(switcher, group.firstElementChild);
  }
}

function openPosShortcutDockEditor() {
  posShortcutDraftItems = loadPosShortcutDockConfig().map((x) => ({ ...x }));
  recordingShortcutIdx = -1;
  renderPosShortcutEditorList();
  const modal = document.getElementById('posShortcutDockEditorModal');
  if (modal) modal.classList.add('active');
}

function closePosShortcutDockEditor() {
  recordingShortcutIdx = -1;
  const modal = document.getElementById('posShortcutDockEditorModal');
  if (modal) modal.classList.remove('active');
}

function renderPosShortcutEditorList() {
  const list = document.getElementById('posShortcutEditorList');
  if (!list) return;
  const iconKeys = Object.keys(DOCK_ICON_LIBRARY || {}).filter((k) => k !== 'pencil');
  list.innerHTML = posShortcutDraftItems
    .map((item, idx) => {
      const isRec = recordingShortcutIdx === idx;
      const previewSvg = (DOCK_ICON_LIBRARY && DOCK_ICON_LIBRARY[item.icon]) || '';
      const iconButtons = iconKeys
        .map(
          (k) => `<button type="button" class="dock-icon-choice ${item.icon === k ? 'active' : ''}" onclick="setPosShortcutDraftIcon(${idx}, '${k}')" title="${k}">${DOCK_ICON_LIBRARY[k]}</button>`
        )
        .join('');
      return `
        <div class="dock-editor-row">
          <div class="dock-editor-top">
            <span class="dock-editor-preview">${previewSvg}</span>
            <input type="text" class="dock-editor-label" value="${escapeHtml(item.label)}" oninput="posShortcutDraftItems[${idx}].label = this.value" placeholder="اسم الاختصار">
            <button type="button" class="ql-mini-hotkey-btn ${isRec ? 'recording' : ''}" onclick="startCapturePosShortcutHotkey(${idx})" title="اضغط ثم اضغط أي زر من الكيبورد">
              ${isRec ? 'اضغط مفتاح…' : escapeHtml(item.hotkey || 'بدون مفتاح')}
            </button>
            <button type="button" class="tr-btn" style="padding:4px 8px;" onclick="movePosShortcutDraft(${idx}, -1)" ${idx === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="tr-btn" style="padding:4px 8px;" onclick="movePosShortcutDraft(${idx}, 1)" ${idx === posShortcutDraftItems.length - 1 ? 'disabled' : ''}>↓</button>
            <label style="display:inline-flex; align-items:center; gap:4px; font-size:0.74rem; color:#cbd5e1; cursor:pointer;">
              <input type="checkbox" ${item.visible !== false ? 'checked' : ''} onchange="posShortcutDraftItems[${idx}].visible = this.checked">
              إظهار
            </label>
          </div>
          <div class="dock-icon-grid">${iconButtons}</div>
        </div>
      `;
    })
    .join('');
}

function movePosShortcutDraft(idx, dir) {
  const next = idx + dir;
  if (next < 0 || next >= posShortcutDraftItems.length) return;
  const tmp = posShortcutDraftItems[idx];
  posShortcutDraftItems[idx] = posShortcutDraftItems[next];
  posShortcutDraftItems[next] = tmp;
  renderPosShortcutEditorList();
}

function setPosShortcutDraftIcon(idx, iconKey) {
  if (!posShortcutDraftItems[idx]) return;
  posShortcutDraftItems[idx].icon = iconKey;
  renderPosShortcutEditorList();
}

function startCapturePosShortcutHotkey(idx) {
  recordingShortcutIdx = idx;
  renderPosShortcutEditorList();
}

function formatHotkeyFromEvent(e) {
  const rawKey = String(e.key || '');
  if (!rawKey || ['Control', 'Shift', 'Alt', 'Meta'].includes(rawKey)) return null;
  const parts = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  let k = rawKey;
  if (/^F\d{1,2}$/i.test(k)) k = k.toUpperCase();
  else if (k === ' ') k = 'Space';
  else if (k.length === 1) k = k.toUpperCase();
  parts.push(k);
  return parts.join('+');
}

function resetPosShortcutDockDefaults() {
  posShortcutDraftItems = DEFAULT_POS_SHORTCUT_ITEMS.map((x) => ({ ...x }));
  recordingShortcutIdx = -1;
  renderPosShortcutEditorList();
}

function savePosShortcutDockEditor() {
  recordingShortcutIdx = -1;
  try {
    localStorage.setItem(POS_SHORTCUT_STORAGE_KEY, JSON.stringify(posShortcutDraftItems));
  } catch {}
  renderPosShortcutDock();
  closePosShortcutDockEditor();
  showToast('تم حفظ وتطبيق اختصارات الأيقونات والكيبورد ✅', 'success');
}

// Capture-phase listener: records hotkeys in Editor, or executes custom POS icon bindings
document.addEventListener(
  'keydown',
  (e) => {
    if (recordingShortcutIdx >= 0 && document.getElementById('posShortcutDockEditorModal')?.classList.contains('active')) {
      if (e.key === 'Escape') {
        recordingShortcutIdx = -1;
        renderPosShortcutEditorList();
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        posShortcutDraftItems[recordingShortcutIdx].hotkey = '';
        recordingShortcutIdx = -1;
        renderPosShortcutEditorList();
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const combo = formatHotkeyFromEvent(e);
      if (combo) {
        posShortcutDraftItems[recordingShortcutIdx].hotkey = combo;
        recordingShortcutIdx = -1;
        renderPosShortcutEditorList();
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }

    // Active execution only inside POS Cashier View
    if (typeof currentView !== 'undefined' && currentView !== 'posView') return;
    if (document.querySelector('.tr-modal-overlay.active, .modal-overlay.active')) return;
    const combo = formatHotkeyFromEvent(e);
    if (!combo) return;

    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);
    const isFunctionOrMod = /^F\d{1,2}$/i.test(e.key) || e.ctrlKey || e.altKey;
    if (isTyping && !isFunctionOrMod) return;

    const items = loadPosShortcutDockConfig();
    const matched = items.find((x) => x.hotkey && x.hotkey.toLowerCase() === combo.toLowerCase());
    if (matched) {
      e.preventDefault();
      e.stopPropagation();
      triggerPosShortcutAction(matched.action);
    }
  },
  true
);

// Initialize POS shortcut dock once DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(renderPosShortcutDock, 80));
} else {
  setTimeout(renderPosShortcutDock, 80);
}
