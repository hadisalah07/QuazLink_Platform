import { Router, type Response as ExpressResponse } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { encrypt, decrypt } from '../lib/crypto';

const router = Router();

export const TV_LATEST_VERSION = '1.2.21';
export const TV_MIN_REQUIRED_VERSION = '1.0.0';
export const TV_RELEASE_DATE = '2026-12-10';
export const TV_RELEASE_NOTES = `• عرض سطر ترجمة واحد ثابت ومباشر أسفل الشاشة مع تلاشي ناعم في مكانه بدون رفع سطر قديم للأعلى.
• إصلاح تداخل أسطر الترجمة وإرجاع حركة الانزلاق السينمائي المتزامنة (720ms) بسلاسة كاملة مع بقاء الظل على مقاس الكلام فقط.
• إرجاع ظل خلفية شفاف ومضبوط على مقاس نص الترجمة فقط (Wrap Content) دون تظليل عرض الشاشة بالكامل.
• إزالة الظل السفلي الداكن من شريط الترجمة السينمائي بالكامل ليظهر النص صافياً تماماً فوق اللعبة.
• خدمة خلفية مستمرة (Foreground Keep-Alive Service) تمنع تجميد Android TV 14 لسيرفر الترجمة الفورية أثناء اللعب على HDMI.
• شريط ترجمة سينمائي موحّد (Cinema Bottom Bar) مدمج بدون بطاقات أو حواف في أسفل الشاشة تماماً تحت الترجمة الإنجليزية بحركة انسيابية ناعمة (680ms).
• مرآة حية للتلفزيون داخل لوحة التحكم (TV Mirror Studio) مع دعم الأتمتة Automations ومزامنة فورية خلال ثانيتين.
• إصلاح تداخل شريط الإغلاق التلقائي أسفل القائمة العائمة (QuickBar).`;

// Storage paths for persistent TV device configs
const STORAGE_DIR = process.env.DATA_DIR || path.join(__dirname, '../../../data');
const CONFIG_FILE = path.join(STORAGE_DIR, 'tv_devices.json');

export interface TvLayoutConfig {
  quickbarSide: 'right' | 'left';
  quickbarWidthDp: number;
  quickbarOpacity: number;
  autoCloseSeconds: number;
  showEntityId: boolean;
  showMusicMode: boolean;
  showGroupHeaders: boolean;
  groupOrder: string[];
  mainGridColumns: 1 | 2;
  lightSpanFullWidth: boolean;
}

const DEFAULT_GROUP_ORDER = ['lights', 'triggers', 'switches', 'climate', 'curtains', 'media'];

export const DEFAULT_TV_LAYOUT_CONFIG: TvLayoutConfig = {
  quickbarSide: 'right',
  quickbarWidthDp: 440,
  quickbarOpacity: 94,
  autoCloseSeconds: 15,
  showEntityId: false,
  showMusicMode: true,
  showGroupHeaders: true,
  groupOrder: [...DEFAULT_GROUP_ORDER],
  mainGridColumns: 2,
  lightSpanFullWidth: true,
};

function resolveLayoutConfig(partial?: Partial<TvLayoutConfig>): TvLayoutConfig {
  const src = partial || {};
  const widthRaw = Number(src.quickbarWidthDp ?? DEFAULT_TV_LAYOUT_CONFIG.quickbarWidthDp);
  const opacityRaw = Number(src.quickbarOpacity ?? DEFAULT_TV_LAYOUT_CONFIG.quickbarOpacity);
  const autoCloseRaw = Number(src.autoCloseSeconds ?? DEFAULT_TV_LAYOUT_CONFIG.autoCloseSeconds);
  const colsRaw = Number(src.mainGridColumns ?? DEFAULT_TV_LAYOUT_CONFIG.mainGridColumns);

  const validGroupSet = new Set(DEFAULT_GROUP_ORDER);
  const incomingOrder = Array.isArray(src.groupOrder) ? src.groupOrder.filter((g) => validGroupSet.has(g)) : [];
  const mergedGroupOrder = [
    ...incomingOrder,
    ...DEFAULT_GROUP_ORDER.filter((g) => !incomingOrder.includes(g)),
  ];

  return {
    quickbarSide: src.quickbarSide === 'left' ? 'left' : 'right',
    quickbarWidthDp: Number.isFinite(widthRaw) ? Math.max(360, Math.min(540, Math.round(widthRaw))) : 440,
    quickbarOpacity: Number.isFinite(opacityRaw) ? Math.max(75, Math.min(100, Math.round(opacityRaw))) : 94,
    autoCloseSeconds: Number.isFinite(autoCloseRaw) ? Math.max(0, Math.min(120, Math.round(autoCloseRaw))) : 15,
    showEntityId: src.showEntityId !== undefined ? Boolean(src.showEntityId) : DEFAULT_TV_LAYOUT_CONFIG.showEntityId,
    showMusicMode: src.showMusicMode !== undefined ? Boolean(src.showMusicMode) : DEFAULT_TV_LAYOUT_CONFIG.showMusicMode,
    showGroupHeaders: src.showGroupHeaders !== undefined ? Boolean(src.showGroupHeaders) : DEFAULT_TV_LAYOUT_CONFIG.showGroupHeaders,
    groupOrder: mergedGroupOrder,
    mainGridColumns: colsRaw === 1 ? 1 : 2,
    lightSpanFullWidth: src.lightSpanFullWidth !== undefined ? Boolean(src.lightSpanFullWidth) : DEFAULT_TV_LAYOUT_CONFIG.lightSpanFullWidth,
  };
}

function findCompanionSubButtons(lightEntityId: string, switchesMap: Map<string, any>, consumedSwitchIds?: Set<string>) {
  const match = lightEntityId.match(/(\d+)$/);
  const num = match ? match[1] : '';
  if (!num) return null;

  let musicMode: any = null;
  let reactBass: any = null;
  let reactMids: any = null;
  let reactTreble: any = null;

  for (const [sId, sItem] of switchesMap.entries()) {
    const matchesNum = sId.includes(`dimmer_hub_${num}_`) || sId.includes(`hub_${num}_`) || sId.includes(`_${num}_`);
    if (matchesNum) {
      if (sId.includes('music_mode')) {
        musicMode = sItem;
        consumedSwitchIds?.add(sId);
      } else if (sId.includes('react_to_bass')) {
        reactBass = sItem;
        consumedSwitchIds?.add(sId);
      } else if (sId.includes('react_to_mids')) {
        reactMids = sItem;
        consumedSwitchIds?.add(sId);
      } else if (sId.includes('react_to_treble')) {
        reactTreble = sItem;
        consumedSwitchIds?.add(sId);
      }
    }
  }

  if (!musicMode && !reactBass && !reactMids && !reactTreble) return null;

  return {
    musicMode: musicMode ? { entityId: musicMode.entity_id, name: 'Music Mode', state: musicMode.state, isOn: musicMode.state === 'on' } : null,
    reactBass: reactBass ? { entityId: reactBass.entity_id, name: 'Bass', state: reactBass.state, isOn: reactBass.state === 'on' } : null,
    reactMids: reactMids ? { entityId: reactMids.entity_id, name: 'Mids', state: reactMids.state, isOn: reactMids.state === 'on' } : null,
    reactTreble: reactTreble ? { entityId: reactTreble.entity_id, name: 'Treble', state: reactTreble.state, isOn: reactTreble.state === 'on' } : null,
  };
}

function isCompanionDimmerSwitch(entityId: string): boolean {
  return (
    entityId.startsWith('switch.') &&
    (entityId.includes('music_mode') ||
      entityId.includes('react_to_bass') ||
      entityId.includes('react_to_mids') ||
      entityId.includes('react_to_treble'))
  );
}

interface TvDeviceConfig {
  deviceToken: string;
  name: string;
  haUrl: string;
  encryptedHaToken: string;
  pairedAt: string;
  lastSeenAt: string;
  ipAddress?: string;
  appVersion?: string;
  selectedEntities?: string[]; // IDs of entities selected to display on TV
  entityOrder?: string[];      // Explicit card order configured in TV Mirror Studio
  customNames?: Record<string, string>; // Per-entity custom display labels
  layoutConfig?: Partial<TvLayoutConfig>;
  layoutVersion?: number;
}

interface PairingSession {
  code: string;
  secret: string;
  expiresAt: number;
  status: 'pending' | 'paired' | 'expired';
  deviceToken?: string;
  haUrl?: string;
}

const activeSessions = new Map<string, PairingSession>();

// Ensure storage directory and file exist
function getSavedDevices(): Record<string, TvDeviceConfig> {
  try {
    if (!fs.existsSync(STORAGE_DIR)) {
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
    }
    if (fs.existsSync(CONFIG_FILE)) {
      const data = fs.readFileSync(CONFIG_FILE, 'utf-8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.warn('[TV] Error reading tv_devices.json:', err);
  }
  return {};
}

function saveDevice(config: TvDeviceConfig) {
  try {
    const devices = getSavedDevices();
    devices[config.deviceToken] = config;
    if (!fs.existsSync(STORAGE_DIR)) {
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
    }
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(devices, null, 2), 'utf-8');
  } catch (err) {
    console.error('[TV] Error saving tv device config:', err);
  }
}

function findDeviceByToken(token?: string): TvDeviceConfig | null {
  if (!token) return null;
  const devices = getSavedDevices();
  return devices[token] || null;
}

const liveLastSeenMap = new Map<string, number>();
const lastDiskTouchMap = new Map<string, number>();

function touchDevicePresence(deviceToken?: string, ipAddress?: string) {
  if (!deviceToken) return;
  const now = Date.now();
  liveLastSeenMap.set(deviceToken, now);

  const lastDisk = lastDiskTouchMap.get(deviceToken) || 0;
  if (now - lastDisk >= 60_000) {
    const device = findDeviceByToken(deviceToken);
    if (device) {
      device.lastSeenAt = new Date(now).toISOString();
      if (ipAddress) device.ipAddress = ipAddress;
      saveDevice(device);
      lastDiskTouchMap.set(deviceToken, now);
    }
  }
}

function setNoCache(res: ExpressResponse) {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
}

/**
 * 1. POST /api/tv/pair/init
 * TV requests a new pairing session. Returns pairing code + QR URL.
 */
router.post('/pair/init', (req, res) => {
  try {
    // Generate 6-char clean alphanumeric code, e.g. QL-4821
    const randomHex = crypto.randomBytes(2).toString('hex').toUpperCase();
    const code = `QL-${randomHex}`;
    const secret = crypto.randomBytes(16).toString('hex');
    const expiresAt = Date.now() + 15 * 60 * 1000; // 15 mins

    const session: PairingSession = {
      code,
      secret,
      expiresAt,
      status: 'pending',
    };

    activeSessions.set(code, session);

    // Clean up expired sessions
    for (const [key, sess] of activeSessions.entries()) {
      if (sess.expiresAt < Date.now()) {
        activeSessions.delete(key);
      }
    }

    const qrUrl = `https://app.quazlink.site/tv/pair?code=${code}`;

    res.json({
      success: true,
      code,
      secret,
      qrUrl,
      expiresInSeconds: 900,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 2. GET /api/tv/pair/status
 * TV polls to see if mobile has authorized this session.
 */
router.get('/pair/status', (req, res) => {
  try {
    const code = String(req.query.code || '').trim().toUpperCase();
    const secret = String(req.query.secret || '').trim();

    const session = activeSessions.get(code);
    if (!session || session.secret !== secret) {
      return res.status(404).json({ error: 'Pairing session not found or secret mismatch' });
    }

    if (session.expiresAt < Date.now()) {
      session.status = 'expired';
      return res.json({ status: 'expired' });
    }

    if (session.status === 'paired' && session.deviceToken) {
      return res.json({
        status: 'paired',
        deviceToken: session.deviceToken,
        haUrl: session.haUrl,
      });
    }

    res.json({ status: 'pending' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 3. POST /api/tv/pair/test-ha
 * Mobile calls to test Home Assistant connectivity before saving.
 */
router.post('/pair/test-ha', async (req, res) => {
  try {
    let { haUrl, haToken } = req.body;
    if (!haUrl || !haToken) {
      return res.status(400).json({ error: 'يرجى إدخال رابط Home Assistant ورمز الوصول (Token)' });
    }

    haUrl = haUrl.trim().replace(/\/+$/, '');
    if (!haUrl.startsWith('http://') && !haUrl.startsWith('https://')) {
      haUrl = 'https://' + haUrl;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    const testRes = await fetch(`${haUrl}/api/`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${haToken.trim()}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (testRes.ok) {
      const data: any = await testRes.json().catch(() => ({}));
      return res.json({
        success: true,
        message: 'تم الاتصال بسيرفر Home Assistant بنجاح! 🚀',
        haMessage: data.message || 'API running',
      });
    } else {
      return res.status(400).json({
        success: false,
        error: `رفض Home Assistant الاتصال (كود ${testRes.status}). تأكد من صحة الرمز (Long-Lived Token).`,
      });
    }
  } catch (err: any) {
    res.status(502).json({
      success: false,
      error: `تعذر الوصول إلى دومين Home Assistant (${err.message}). تأكد من إمكانية الوصول إلى الرابط عبر الإنترنت.`,
    });
  }
});

/**
 * 4. POST /api/tv/pair/authorize
 * Mobile calls this to approve TV pairing with Home Assistant credentials.
 */
router.post('/pair/authorize', async (req, res) => {
  try {
    let { code, haUrl, haToken, tvName = 'Living Room TV' } = req.body;
    code = String(code || '').trim().toUpperCase();

    const session = activeSessions.get(code);
    if (!session) {
      return res.status(404).json({ error: 'كود الاقتران غير صالح أو منتهي الصلاحية' });
    }

    if (!haUrl || !haToken) {
      return res.status(400).json({ error: 'بيانات Home Assistant مطلوبة' });
    }

    haUrl = haUrl.trim().replace(/\/+$/, '');
    if (!haUrl.startsWith('http://') && !haUrl.startsWith('https://')) {
      haUrl = 'https://' + haUrl;
    }

    // Verify Home Assistant connection
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const testRes = await fetch(`${haUrl}/api/`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${haToken.trim()}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!testRes.ok) {
      return res.status(400).json({ error: 'فشل التحقق من صحة توكن Home Assistant' });
    }

    // Generate unique deviceToken for this TV
    const deviceToken = 'tv_' + crypto.randomBytes(16).toString('hex');
    const encryptedHaToken = encrypt(haToken.trim());

    // Save TV device config
    saveDevice({
      deviceToken,
      name: tvName,
      haUrl,
      encryptedHaToken,
      pairedAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      ipAddress: req.ip || '',
      selectedEntities: [], // Default to all until user customizes
    });

    // Update active session so TV picks it up on next poll
    session.status = 'paired';
    session.deviceToken = deviceToken;
    session.haUrl = haUrl;

    res.json({
      success: true,
      message: 'تم ربط التلفزيون بـ Home Assistant بنجاح! ✨',
      deviceToken,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 5. GET /api/tv/updates
 * In-App OTA Update Checker for QuazHome TV Client
 */
router.get('/updates', (req, res) => {
  try {
    const clientVersion = String(req.query.currentVersion || '1.0.0').replace(/^v/i, '').trim();
    const isNewer = compareVersions(TV_LATEST_VERSION, clientVersion) > 0;

    res.json({
      success: true,
      hasUpdate: isNewer,
      currentVersion: clientVersion,
      latestVersion: TV_LATEST_VERSION,
      minRequiredVersion: TV_MIN_REQUIRED_VERSION,
      releaseName: `QuazHome TV v${TV_LATEST_VERSION} (Official Edition)`,
      releaseNotes: TV_RELEASE_NOTES,
      downloadUrl: `https://app.quazlink.site/downloads/QuazHomeTV.apk?v=${TV_LATEST_VERSION}`,
      publishedAt: new Date(TV_RELEASE_DATE).toISOString(),
      mandatory: false,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 6. POST /api/tv/heartbeat
 * TV telemetry and online heartbeat
 */
router.post('/heartbeat', (req, res) => {
  try {
    const deviceToken = String(req.headers['x-device-token'] || req.body.deviceToken || '');
    const { appVersion } = req.body;

    touchDevicePresence(deviceToken, req.ip);
    const device = findDeviceByToken(deviceToken);
    if (device && appVersion && device.appVersion !== appVersion) {
      device.lastSeenAt = new Date().toISOString();
      device.appVersion = appVersion;
      device.ipAddress = req.ip;
      saveDevice(device);
    }

    res.json({ success: true, timestamp: Date.now() });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * Helper to fetch states from Home Assistant for a TV
 */
async function getHaClient(deviceToken?: string) {
  const device = findDeviceByToken(deviceToken);
  if (!device) return null;
  const haToken = decrypt(device.encryptedHaToken);
  return {
    device,
    haUrl: device.haUrl,
    haToken,
  };
}

/**
 * 7. GET /api/tv/devices
 * List all paired TVs for management portal
 */
router.get('/devices', (req, res) => {
  try {
    setNoCache(res);
    const now = Date.now();
    const devices = getSavedDevices();
    const list = Object.values(devices)
      .map((d) => {
        const storedMs = Date.parse(d.lastSeenAt || '') || 0;
        const liveMs = liveLastSeenMap.get(d.deviceToken) || 0;
        const lastSeenMs = Math.max(storedMs, liveMs);
        const isOnline = now - lastSeenMs < 20_000;
        return {
          deviceToken: d.deviceToken,
          shortId: d.deviceToken.slice(-6),
          name: d.name,
          haUrl: d.haUrl,
          pairedAt: d.pairedAt,
          lastSeenAt: lastSeenMs ? new Date(lastSeenMs).toISOString() : d.lastSeenAt,
          isOnline,
          ipAddress: d.ipAddress,
          appVersion: d.appVersion,
          selectedCount: (d.selectedEntities || []).length,
          layoutVersion: d.layoutVersion || 1,
          layoutConfig: resolveLayoutConfig(d.layoutConfig),
          _lastSeenMs: lastSeenMs,
          _pairedMs: Date.parse(d.pairedAt || '') || 0,
        };
      })
      .sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        if (a._lastSeenMs !== b._lastSeenMs) return b._lastSeenMs - a._lastSeenMs;
        return b._pairedMs - a._pairedMs;
      })
      .map(({ _lastSeenMs, _pairedMs, ...rest }) => rest);

    res.json({ success: true, devices: list });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 7b. DELETE /api/tv/devices/:token
 * Delete an old / stale duplicate TV pairing
 */
router.delete('/devices/:token', (req, res) => {
  try {
    const { token } = req.params;
    const devices = getSavedDevices();
    if (!devices[token]) {
      return res.status(404).json({ error: 'شاشة التلفزيون غير موجودة' });
    }
    delete devices[token];
    liveLastSeenMap.delete(token);
    lastDiskTouchMap.delete(token);
    if (!fs.existsSync(STORAGE_DIR)) {
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
    }
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(devices, null, 2), 'utf-8');
    res.json({ success: true, deletedToken: token });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 8. GET /api/tv/devices/:token/entities
 * Fetches all Home Assistant entities for customization, with selected state
 */
router.get('/devices/:token/entities', async (req, res) => {
  try {
    setNoCache(res);
    const { token } = req.params;
    const ha = await getHaClient(token);
    if (!ha) {
      return res.status(404).json({ error: 'شاشة التلفزيون غير موجودة أو تم إلغاء ربطها' });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    const statesRes = await fetch(`${ha.haUrl}/api/states`, {
      headers: {
        Authorization: `Bearer ${ha.haToken}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!statesRes.ok) {
      throw new Error(`Home Assistant returned HTTP ${statesRes.status}`);
    }

    const rawStates: any[] = await statesRes.json();
    const selectedList = ha.device.selectedEntities || [];
    const customNames = ha.device.customNames || {};
    const entityOrder = ha.device.entityOrder || [];
    const layoutConfig = resolveLayoutConfig(ha.device.layoutConfig);

    const switchesMap = new Map<string, any>();
    for (const item of rawStates) {
      const eId: string = item.entity_id || '';
      if (eId.startsWith('switch.')) {
        switchesMap.set(eId, item);
      }
    }

    const entities: any[] = [];
    for (const item of rawStates) {
      const entityId: string = item.entity_id || '';
      if (isCompanionDimmerSwitch(entityId)) continue;

      const friendlyName = item.attributes?.friendly_name || entityId;
      const customName = typeof customNames[entityId] === 'string' && customNames[entityId].trim() ? customNames[entityId].trim() : undefined;
      const state = String(item.state || '').toLowerCase();
      const isOn = state === 'on';

      let type: string | null = null;
      let category = 'other';
      let icon = 'power';
      let extra: Record<string, any> = {};

      if (entityId.startsWith('light.')) {
        type = 'light';
        category = 'lights';
        icon = 'lamp';
        const rawBrightness = item.attributes?.brightness;
        const brightnessPercent = rawBrightness != null ? Math.round((Number(rawBrightness) / 255) * 100) : (isOn ? 100 : 0);
        extra = {
          brightness: rawBrightness || null,
          brightnessPercent,
          subButtons: findCompanionSubButtons(entityId, switchesMap),
        };
      } else if (entityId.startsWith('switch.')) {
        const isTrigger = entityId.includes('room_motion') || entityId.includes('my_room') || entityId.includes('arm');
        type = 'switch';
        category = isTrigger ? 'triggers' : 'switches';
        icon = isTrigger ? 'trigger' : 'switch';
      } else if (entityId.startsWith('climate.')) {
        type = 'climate';
        category = 'climate';
        icon = 'ac';
        extra = {
          state: item.attributes?.hvac_action || state,
          isOn: state !== 'off',
          currentTemp: item.attributes?.current_temperature ?? 24.0,
          targetTemp: item.attributes?.temperature ?? 22.0,
          minTemp: item.attributes?.min_temp ?? 16.0,
          maxTemp: item.attributes?.max_temp ?? 30.0,
        };
      } else if (entityId.startsWith('input_boolean.')) {
        type = 'switch';
        category = 'switches';
        icon = 'switch';
      } else if (entityId.startsWith('automation.')) {
        type = 'automation';
        category = 'triggers';
        icon = 'automation';
      } else if (entityId.startsWith('script.')) {
        type = 'script';
        category = 'triggers';
        icon = 'script';
      } else if (entityId.startsWith('button.') || entityId.startsWith('input_button.')) {
        type = 'script';
        category = 'triggers';
        icon = 'trigger';
      } else if (entityId.startsWith('scene.')) {
        type = 'scene';
        category = 'triggers';
        icon = 'film';
      } else if (entityId.startsWith('cover.')) {
        type = 'cover';
        category = 'curtains';
        icon = 'curtain';
        extra = { isOn: state === 'open' };
      } else if (entityId.startsWith('media_player.')) {
        type = 'media_player';
        category = 'media';
        icon = 'media';
        extra = { isOn: state === 'playing' || state === 'on' };
      }

      // Filter only actionable entities for TV
      if (type) {
        entities.push({
          entityId,
          name: friendlyName,
          customName: customName || null,
          type,
          category,
          icon,
          state,
          isOn,
          selected: selectedList.length === 0 ? true : selectedList.includes(entityId),
          attributes: item.attributes || {},
          ...extra,
        });
      }
    }

    if (entityOrder.length > 0) {
      const orderMap = new Map(entityOrder.map((id, idx) => [id, idx]));
      entities.sort((a, b) => {
        const ia = orderMap.has(a.entityId) ? orderMap.get(a.entityId)! : 999999;
        const ib = orderMap.has(b.entityId) ? orderMap.get(b.entityId)! : 999999;
        return ia - ib;
      });
    }

    res.json({
      success: true,
      tvName: ha.device.name,
      haUrl: ha.haUrl,
      selectedEntities: selectedList,
      entityOrder,
      customNames,
      layoutConfig,
      layoutVersion: ha.device.layoutVersion || 1,
      totalCount: entities.length,
      selectedCount: selectedList.length,
      entities,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 9. POST /api/tv/devices/:token/customize
 * Save selected entities to appear on TV overlay
 */
router.post('/devices/:token/customize', (req, res) => {
  try {
    const { token } = req.params;
    const { selectedEntities, entityOrder, customNames, layoutConfig, name } = req.body;

    const device = findDeviceByToken(token);
    if (!device) {
      return res.status(404).json({ error: 'شاشة التلفزيون غير موجودة' });
    }

    if (Array.isArray(selectedEntities)) {
      device.selectedEntities = selectedEntities.filter((id: unknown) => typeof id === 'string');
    }
    if (Array.isArray(entityOrder)) {
      device.entityOrder = entityOrder.filter((id: unknown) => typeof id === 'string');
    }
    if (customNames && typeof customNames === 'object' && !Array.isArray(customNames)) {
      const cleaned: Record<string, string> = {};
      for (const [k, v] of Object.entries(customNames)) {
        if (typeof k === 'string' && typeof v === 'string' && v.trim()) {
          cleaned[k] = v.trim();
        }
      }
      device.customNames = cleaned;
    }
    if (layoutConfig && typeof layoutConfig === 'object') {
      device.layoutConfig = resolveLayoutConfig({
        ...(device.layoutConfig || {}),
        ...layoutConfig,
      });
    }
    if (typeof name === 'string' && name.trim()) {
      device.name = name.trim();
    }

    device.layoutVersion = Date.now();
    saveDevice(device);

    res.json({
      success: true,
      message: 'تم حفظ ومزامنة تصميم التلفزيون بنجاح! ✨',
      selectedCount: (device.selectedEntities || []).length,
      layoutVersion: device.layoutVersion,
      layoutConfig: resolveLayoutConfig(device.layoutConfig),
      customNames: device.customNames || {},
      entityOrder: device.entityOrder || [],
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 9b. GET /api/tv/layout-version
 * Ultra-fast local JSON check (no Home Assistant roundtrip) for real-time 2s TV mirror sync
 */
router.get('/layout-version', (req, res) => {
  try {
    setNoCache(res);
    const deviceToken = String(req.headers['x-device-token'] || req.query.token || '');
    touchDevicePresence(deviceToken, req.ip);
    const device = findDeviceByToken(deviceToken);
    if (!device) {
      return res.json({
        success: true,
        layoutVersion: 1,
        layoutConfig: DEFAULT_TV_LAYOUT_CONFIG,
        timestamp: Date.now(),
      });
    }

    res.json({
      success: true,
      layoutVersion: device.layoutVersion || 1,
      layoutConfig: resolveLayoutConfig(device.layoutConfig),
      timestamp: Date.now(),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 10. GET /api/tv/quick-menu
 * Formats Home Assistant entities into QuazHome Quick Menu groups, honoring user customization
 */
router.get('/quick-menu', async (req, res) => {
  try {
    setNoCache(res);
    const deviceToken = String(req.headers['x-device-token'] || req.query.token || '');
    touchDevicePresence(deviceToken, req.ip);
    const ha = await getHaClient(deviceToken);

    if (!ha) {
      return res.json({
        success: true,
        timestamp: Date.now(),
        title: 'QuazHome (في انتظار الاقتران)',
        groups: [],
      });
    }

    // Fetch real states from Home Assistant OS
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    const statesRes = await fetch(`${ha.haUrl}/api/states`, {
      headers: {
        Authorization: `Bearer ${ha.haToken}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!statesRes.ok) {
      throw new Error(`Home Assistant returned HTTP ${statesRes.status}`);
    }

    const rawStates: any[] = await statesRes.json();
    const selectedList = ha.device.selectedEntities || [];
    const customNames = ha.device.customNames || {};
    const entityOrder = ha.device.entityOrder || [];
    const layoutConfig = resolveLayoutConfig(ha.device.layoutConfig);
    const hasCustomSelection = selectedList.length > 0;

    // Index all switches for companion lookup
    const switchesMap = new Map<string, any>();
    for (const item of rawStates) {
      const eId: string = item.entity_id || '';
      if (eId.startsWith('switch.')) {
        switchesMap.set(eId, item);
      }
    }

    const consumedSwitchIds = new Set<string>();
    const lightsGroup: any[] = [];
    const triggersGroup: any[] = [];
    const switchesGroup: any[] = [];
    const climateGroup: any[] = [];
    const curtainsGroup: any[] = [];
    const mediaGroup: any[] = [];

    const resolveName = (entityId: string, fallback: string) =>
      typeof customNames[entityId] === 'string' && customNames[entityId].trim() ? customNames[entityId].trim() : fallback;

    // First pass: Process Lights and link companion switches
    for (const item of rawStates) {
      const entityId: string = item.entity_id || '';
      if (hasCustomSelection && !selectedList.includes(entityId)) continue;

      const friendlyName = resolveName(entityId, item.attributes?.friendly_name || entityId);
      const state = String(item.state || '').toLowerCase();
      const isOn = state === 'on';

      if (entityId.startsWith('light.')) {
        const rawBrightness = item.attributes?.brightness;
        const brightnessPercent = rawBrightness != null ? Math.round((Number(rawBrightness) / 255) * 100) : (isOn ? 100 : 0);
        const subButtons = findCompanionSubButtons(entityId, switchesMap, consumedSwitchIds);

        lightsGroup.push({
          entityId,
          name: friendlyName,
          type: 'light',
          icon: 'lamp',
          state,
          isOn,
          brightness: rawBrightness || null,
          brightnessPercent,
          subButtons,
        });
      }
    }

    // Second pass: Process remaining entities (excluding consumed sub-button switches)
    for (const item of rawStates) {
      const entityId: string = item.entity_id || '';
      if (hasCustomSelection && !selectedList.includes(entityId)) continue;

      const friendlyName = resolveName(entityId, item.attributes?.friendly_name || entityId);
      const state = String(item.state || '').toLowerCase();
      const isOn = state === 'on';

      if (entityId.startsWith('switch.')) {
        if (consumedSwitchIds.has(entityId)) {
          // Already embedded inside a Light Dimmer card
          continue;
        }

        const isTrigger = entityId.includes('room_motion') || entityId.includes('my_room') || entityId.includes('arm');
        const switchObj = {
          entityId,
          name: friendlyName,
          type: 'switch',
          icon: isTrigger ? 'trigger' : 'switch',
          state,
          isOn,
        };

        if (isTrigger) {
          triggersGroup.push(switchObj);
        } else {
          switchesGroup.push(switchObj);
        }
      } else if (entityId.startsWith('input_boolean.')) {
        switchesGroup.push({
          entityId,
          name: friendlyName,
          type: 'switch',
          icon: 'switch',
          state,
          isOn,
        });
      } else if (entityId.startsWith('automation.')) {
        triggersGroup.push({
          entityId,
          name: friendlyName,
          type: 'scene', // Renders one-tap "تشغيل" action card & executes via /device/scene/trigger
          icon: 'automation',
          state,
          isOn,
        });
      } else if (entityId.startsWith('script.') || entityId.startsWith('button.') || entityId.startsWith('input_button.')) {
        triggersGroup.push({
          entityId,
          name: friendlyName,
          type: 'scene',
          icon: 'trigger',
          state: 'off',
          isOn: false,
        });
      } else if (entityId.startsWith('scene.')) {
        triggersGroup.push({
          entityId,
          name: friendlyName,
          type: 'scene',
          icon: 'film',
          state: 'off',
          isOn: false,
        });
      } else if (entityId.startsWith('climate.')) {
        climateGroup.push({
          entityId,
          name: friendlyName,
          type: 'climate',
          icon: 'ac',
          state: item.attributes?.hvac_action || state,
          isOn: state !== 'off',
          currentTemp: item.attributes?.current_temperature || 24.0,
          targetTemp: item.attributes?.temperature || 22.0,
          minTemp: item.attributes?.min_temp || 16.0,
          maxTemp: item.attributes?.max_temp || 30.0,
        });
      } else if (entityId.startsWith('cover.')) {
        curtainsGroup.push({
          entityId,
          name: friendlyName,
          type: 'cover',
          icon: 'curtain',
          state,
          isOn: state === 'open',
        });
      } else if (entityId.startsWith('media_player.')) {
        mediaGroup.push({
          entityId,
          name: friendlyName,
          type: 'media_player',
          icon: 'media',
          state,
          isOn: state === 'playing' || state === 'on',
        });
      }
    }

    // Apply explicit entityOrder (falling back to selectedEntities order)
    const activeOrderList = entityOrder.length > 0 ? entityOrder : selectedList;
    if (activeOrderList.length > 0) {
      const orderIndex = new Map(activeOrderList.map((id, idx) => [id, idx]));
      const sortGroup = (arr: any[]) =>
        arr.sort((a, b) => {
          const ia = orderIndex.has(a.entityId) ? orderIndex.get(a.entityId)! : 999999;
          const ib = orderIndex.has(b.entityId) ? orderIndex.get(b.entityId)! : 999999;
          return ia - ib;
        });
      sortGroup(lightsGroup);
      sortGroup(triggersGroup);
      sortGroup(switchesGroup);
      sortGroup(climateGroup);
      sortGroup(curtainsGroup);
      sortGroup(mediaGroup);
    }

    // Build categories and sort by layoutConfig.groupOrder
    const groupMap: Record<string, any> = {};
    if (lightsGroup.length > 0) {
      groupMap.lights = { id: 'lights', name: 'الإضاءة والتحكم بالسطوع (Lights & Dimmers)', icon: 'lamp', entities: lightsGroup };
    }
    if (triggersGroup.length > 0) {
      groupMap.triggers = { id: 'triggers', name: 'المحفزات والسيناريوهات (Triggers)', icon: 'trigger', entities: triggersGroup };
    }
    if (switchesGroup.length > 0) {
      groupMap.switches = { id: 'switches', name: 'الأجهزة والمقابس الذكية (Connected Devices)', icon: 'switch', entities: switchesGroup };
    }
    if (climateGroup.length > 0) {
      groupMap.climate = { id: 'climate', name: 'التكييف والمناخ (AC-Power Control)', icon: 'ac', entities: climateGroup };
    }
    if (curtainsGroup.length > 0) {
      groupMap.curtains = { id: 'curtains', name: 'الستائر الذكية (Smart Curtain)', icon: 'curtain', entities: curtainsGroup };
    }
    if (mediaGroup.length > 0) {
      groupMap.media = { id: 'media', name: 'أجهزة الترفيه والصوتيات (Media Control)', icon: 'media', entities: mediaGroup };
    }

    const groups: any[] = layoutConfig.groupOrder
      .map((gid) => groupMap[gid])
      .filter(Boolean);

    res.json({
      success: true,
      timestamp: Date.now(),
      title: ha.device.name || 'QuazHome Smart TV',
      layoutVersion: ha.device.layoutVersion || 1,
      layoutConfig,
      groups,
    });
  } catch (err: any) {
    console.error('[TV] Quick Menu error:', err.message);
    res.json({
      success: false,
      timestamp: Date.now(),
      title: 'QuazHome (خطأ في جلب الأجهزة)',
      error: err.message,
      groups: [], // Never return fake mock entities!
    });
  }
});

/**
 * 11. POST /api/tv/device/light/set-brightness
 * Adjusts light brightness (0 to 100%) in Home Assistant
 */
router.post('/device/light/set-brightness', async (req, res) => {
  try {
    const deviceToken = String(req.headers['x-device-token'] || req.query.token || req.body.token || '');
    touchDevicePresence(deviceToken, req.ip);
    const { entityId, brightnessPercent } = req.body;
    if (!entityId || brightnessPercent === undefined) {
      return res.status(400).json({ error: 'entityId and brightnessPercent are required' });
    }

    const ha = await getHaClient(deviceToken);
    if (!ha) {
      return res.json({ success: true, entityId, brightnessPercent });
    }

    const pct = Math.max(0, Math.min(100, Number(brightnessPercent)));
    let haRes: Response;
    if (pct === 0) {
      haRes = await fetch(`${ha.haUrl}/api/services/light/turn_off`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ha.haToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ entity_id: entityId }),
      });
    } else {
      haRes = await fetch(`${ha.haUrl}/api/services/light/turn_on`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ha.haToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          entity_id: entityId,
          brightness_pct: pct,
        }),
      });
    }

    res.json({ success: haRes.ok, entityId, brightnessPercent: pct });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 11. POST /api/tv/device/toggle
 * Toggles a light or switch in Home Assistant
 */
router.post('/device/toggle', async (req, res) => {
  try {
    const deviceToken = String(req.headers['x-device-token'] || req.query.token || req.body.token || '');
    touchDevicePresence(deviceToken, req.ip);
    const { entityId } = req.body;
    if (!entityId) return res.status(400).json({ error: 'entityId is required' });

    const ha = await getHaClient(deviceToken);
    if (!ha) {
      return res.json({ success: true, entityId, newState: 'toggled_demo' });
    }

    let haRes: globalThis.Response;
    if (entityId.startsWith('automation.')) {
      haRes = await fetch(`${ha.haUrl}/api/services/automation/trigger`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ha.haToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ entity_id: entityId, skip_condition: true }),
      });
    } else if (entityId.startsWith('script.')) {
      haRes = await fetch(`${ha.haUrl}/api/services/script/turn_on`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ha.haToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ entity_id: entityId }),
      });
    } else if (entityId.startsWith('button.') || entityId.startsWith('input_button.')) {
      const btnDomain = entityId.split('.')[0];
      haRes = await fetch(`${ha.haUrl}/api/services/${btnDomain}/press`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ha.haToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ entity_id: entityId }),
      });
    } else {
      const domain = entityId.split('.')[0] || 'light';
      haRes = await fetch(`${ha.haUrl}/api/services/${domain}/toggle`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ha.haToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ entity_id: entityId }),
      });
    }

    res.json({
      success: haRes.ok,
      entityId,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 12. POST /api/tv/device/climate/set-temp
 * Sets AC temperature in Home Assistant
 */
router.post('/device/climate/set-temp', async (req, res) => {
  try {
    const deviceToken = String(req.headers['x-device-token'] || req.query.token || req.body.token || '');
    touchDevicePresence(deviceToken, req.ip);
    const { entityId, temperature } = req.body;
    if (!entityId || temperature === undefined) {
      return res.status(400).json({ error: 'entityId and temperature are required' });
    }

    const ha = await getHaClient(deviceToken);
    if (!ha) {
      return res.json({ success: true, entityId, temperature });
    }

    const haRes = await fetch(`${ha.haUrl}/api/services/climate/set_temperature`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ha.haToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        entity_id: entityId,
        temperature: Number(temperature),
      }),
    });

    res.json({ success: haRes.ok });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 13. POST /api/tv/device/scene/trigger
 * Triggers a scene in Home Assistant
 */
router.post('/device/scene/trigger', async (req, res) => {
  try {
    const deviceToken = String(req.headers['x-device-token'] || req.query.token || req.body.token || '');
    touchDevicePresence(deviceToken, req.ip);
    const { sceneId } = req.body;
    if (!sceneId) return res.status(400).json({ error: 'sceneId is required' });

    const ha = await getHaClient(deviceToken);
    if (!ha) {
      return res.json({ success: true, sceneId });
    }

    let servicePath = `${ha.haUrl}/api/services/scene/turn_on`;
    let payload: Record<string, any> = { entity_id: sceneId };
    if (sceneId.startsWith('automation.')) {
      servicePath = `${ha.haUrl}/api/services/automation/trigger`;
      payload = { entity_id: sceneId, skip_condition: true };
    } else if (sceneId.startsWith('script.')) {
      servicePath = `${ha.haUrl}/api/services/script/turn_on`;
    } else if (sceneId.startsWith('button.')) {
      servicePath = `${ha.haUrl}/api/services/button/press`;
    } else if (sceneId.startsWith('input_button.')) {
      servicePath = `${ha.haUrl}/api/services/input_button/press`;
    }

    const haRes = await fetch(servicePath, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ha.haToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    res.json({ success: haRes.ok });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

function compareVersions(v1: string, v2: string): number {
  const p1 = v1.split('.').map((n) => parseInt(n, 10) || 0);
  const p2 = v2.split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(p1.length, p2.length);
  for (let i = 0; i < len; i++) {
    const n1 = p1[i] ?? 0;
    const n2 = p2[i] ?? 0;
    if (n1 > n2) return 1;
    if (n1 < n2) return -1;
  }
  return 0;
}

export default router;
