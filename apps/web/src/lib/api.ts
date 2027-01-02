// Thin fetch helpers over the Express API. No axios/swr in this project —
// native fetch only. Everything hits NEXT_PUBLIC_API_URL.
//
// Auth: Express owns the session (httpOnly `session` cookie). Every request
// must send that cookie, so all calls go through `apiFetch`, which forces
// `credentials: "include"`. Server-side callers (layouts) have no cookie jar,
// so they forward the incoming cookie header explicitly (see getMe).

const API =
  typeof window !== 'undefined'
    ? ''
    : process.env.INTERNAL_API_URL ||
      (process.env.NODE_ENV === 'production' ? 'http://api:3001' : 'http://localhost:3001');

// Central fetch wrapper. `credentials` is spread LAST so no caller can
// accidentally drop the session cookie by passing their own init.
async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${API}${path}`, { ...init, credentials: "include" });
}

export interface Account {
  id: string;
  platform: string;
  status: "connecting" | "active" | "error" | string;
  lastUsedAt: string | null;
  createdAt: string;
  destinations?: { name: string; url: string }[] | null;
}

export interface Job {
  id: string;
  status: string;
  result: string | null;
  targetUrl?: string | null;
  screenshotUrl: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  post: { id: string; content: string | null; mediaUrls?: string[] } | null;
  socialAccount: { id: string; platform: string } | null;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  role?: string;
  subscriptionPlan?: string;
  subscriptionExpiresAt?: string | null;
  hasEnterpriseCloud?: boolean;
  hasActiveSubscription?: boolean;
  country?: string | null;
  city?: string | null;
  countryCode?: string | null;
}

async function jsonOrThrow(res: Response) {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json();
}

// --- Auth ---

export type AuthResponse = AuthUser & {
  requiresVerification?: boolean;
  message?: string;
};

export async function login(input: { email: string; password: string }): Promise<AuthResponse> {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 403 && body?.requiresVerification) {
      return { ...body, requiresVerification: true } as AuthResponse;
    }
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return body;
}

export async function signup(input: {
  email: string;
  password: string;
  name?: string;
  phone?: string;
  inviteCode?: string;
}): Promise<AuthResponse> {
  const res = await apiFetch("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

export async function verifyEmail(input: { email: string; code: string }): Promise<AuthUser> {
  const res = await apiFetch("/api/auth/verify-email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

export async function resendVerification(email: string): Promise<{ success: boolean; message: string }> {
  const res = await apiFetch("/api/auth/resend-verification", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  return jsonOrThrow(res);
}

export async function forgotPassword(email: string): Promise<{ success: boolean; message: string }> {
  const res = await apiFetch("/api/auth/forgot-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  return jsonOrThrow(res);
}

export async function resetPassword(input: {
  email: string;
  token: string;
  password: string;
}): Promise<{ success: boolean; message: string }> {
  const res = await apiFetch("/api/auth/reset-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

export async function logout(): Promise<void> {
  // 204, no body. Ignore failures — the client redirects to /login regardless.
  await apiFetch("/api/auth/logout", { method: "POST" });
}

// Returns the current user, or null if not authenticated. Works server-side
// (pass the request's cookie header) and browser-side (cookie auto-attached).
export async function getMe(cookieHeader?: string): Promise<AuthUser | null> {
  try {
    const res = await apiFetch("/api/auth/me", {
      cache: "no-store",
      headers: cookieHeader ? { cookie: cookieHeader } : undefined,
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

// --- Accounts ---

export async function connectAccount(platform: string = "facebook"): Promise<{ id: string; status: string; platform: string }> {
  const res = await apiFetch(`/api/accounts/connect`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ platform }),
  });
  return jsonOrThrow(res);
}

export async function getAccounts(): Promise<Account[]> {
  const res = await apiFetch(`/api/accounts`, { cache: "no-store" });
  return jsonOrThrow(res);
}

export async function deleteAccount(id: string): Promise<void> {
  const res = await apiFetch(`/api/accounts/${id}`, {
    method: "DELETE",
  });
  if (!res.ok && res.status !== 204) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Failed to delete account (${res.status})`);
  }
}

export async function addDestination(accountId: string, destination: { name: string; url: string }): Promise<Account> {
  const res = await apiFetch(`/api/accounts/${accountId}/destinations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(destination),
  });
  return jsonOrThrow(res);
}

export async function removeDestination(accountId: string, url: string): Promise<Account> {
  const res = await apiFetch(`/api/accounts/${accountId}/destinations`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  return jsonOrThrow(res);
}

export async function redetectPages(id: string): Promise<{ status: string }> {
  const res = await apiFetch(`/api/accounts/${id}/detect-pages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  return jsonOrThrow(res);
}


export async function createPost(input: {
  content: string;
  socialAccountId: string;
  mediaUrls?: string[];
  targetUrl?: string;
}): Promise<{ jobId: string; postId: string }> {
  const res = await apiFetch(`/api/posts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

export async function getJobs(limit: number = 200): Promise<Job[]> {
  const res = await apiFetch(`/api/jobs?limit=${limit}`, { cache: "no-store" });
  return jsonOrThrow(res);
}

export function screenshotUrl(jobId: string): string {
  return `${API}/api/jobs/${jobId}/screenshot`;
}

export async function retryJob(jobId: string): Promise<{ success: boolean; job: Job; dispatched: boolean }> {
  const res = await apiFetch(`/api/jobs/${jobId}/retry`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  return jsonOrThrow(res);
}

export async function retryAllFailedJobs(): Promise<{ success: boolean; count: number; dispatchedCount: number }> {
  const res = await apiFetch(`/api/jobs/retry-all-failed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  return jsonOrThrow(res);
}

export interface Catalog {
  id: string;
  name: string;
  sourceType: string;
  apiUrl: string;
  authScheme: string;
  lastSyncAt: string | null;
  createdAt: string;
}

export async function getCatalogs(): Promise<Catalog[]> {
  const res = await apiFetch(`/api/catalogs`, { cache: "no-store" });
  return jsonOrThrow(res);
}

export async function addCatalog(input: {
  name: string;
  sourceType?: string;
  apiUrl: string;
  apiKey?: string;
  authScheme?: string;
  authHeader?: string;
}): Promise<Catalog> {
  const res = await apiFetch(`/api/catalogs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

export async function deleteCatalog(id: string): Promise<void> {
  const res = await apiFetch(`/api/catalogs/${id}`, {
    method: "DELETE",
  });
  return jsonOrThrow(res);
}

export interface Product {
  id: string;
  title: string;
  description: string;
  price: string;
  currency: string;
  imageUrl: string | null;
  images: string[];
  productUrl: string | null;
}

export async function getCatalogProducts(id: string): Promise<Product[]> {
  const res = await apiFetch(`/api/catalogs/${id}/products`, { cache: "no-store" });
  return jsonOrThrow(res);
}

export interface AiAdPreset {
  id?: string;
  presetKey: string;
  title: string;
  category: 'social' | 'video' | 'messaging' | 'urgency' | 'wholesale' | string;
  systemPrompt: string;
  isDefault?: boolean;
  isCustomized?: boolean;
}

export interface VideoAdOptions {
  enabled?: boolean;
  videoOnly?: boolean;
  showBadge?: boolean;
  showBrandHeader?: boolean;
  showPrice?: boolean;
  showDiscount?: boolean;
  showFeatures?: boolean;
  showCtaButton?: boolean;
  showWebsite?: boolean;
  showMusic?: boolean;
  musicMood?: "auto" | "warm" | "luxury" | "tech" | "upbeat" | "lofi" | "piano" | "oriental";
  musicTrackId?: string;
  musicTrackUrl?: string;
  brandName?: string;
  brandLogoUrl?: string;
  ctaText?: string;
  website?: string;
  accentColor?: string;
}

export interface GenerateVideoAdResponse {
  node?: string;
  success: boolean;
  rendered: boolean;
  renderedOn?: "runner" | "cloud" | "none";
  runnerOnline?: boolean;
  videoUrl?: string;
  filename?: string;
  sizeBytes?: number;
  durationSec: number;
  elapsedMs?: number;
  script?: Record<string, any>;
  code?: string;
  error?: string;
}

export async function generateVideoAd(input: {
  product: {
    title: string;
    description?: string;
    price?: number | string | null;
    compareAtPrice?: number | string | null;
    currency?: string;
    imageUrl?: string;
    images?: string[];
  };
  videoOptions?: VideoAdOptions;
}): Promise<GenerateVideoAdResponse> {
  const res = await apiFetch(`/api/ai/video-ad`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

export interface BrandLogoItem {
  id: string;
  name: string;
  dataUri: string;
  createdAt: string;
}

export async function getBrandLogos(): Promise<BrandLogoItem[]> {
  const res = await apiFetch(`/api/reel-video/logos`, { cache: "no-store" });
  const data = await jsonOrThrow(res);
  return (data?.logos as BrandLogoItem[]) || [];
}

export async function saveBrandLogo(name: string, dataUri: string): Promise<BrandLogoItem[]> {
  const res = await apiFetch(`/api/reel-video/logos`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, dataUri }),
  });
  const data = await jsonOrThrow(res);
  return (data?.logos as BrandLogoItem[]) || [];
}

export async function deleteBrandLogo(id: string): Promise<BrandLogoItem[]> {
  const res = await apiFetch(`/api/reel-video/logos/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  const data = await jsonOrThrow(res);
  return (data?.logos as BrandLogoItem[]) || [];
}

// --- Credit Vouchers (WhatsApp Receipts & AI Ad Posts) ---

export interface CreditVoucherItem {
  code: string;
  type: "whatsapp_receipts" | "ai_ads";
  amount: number;
  priceEgp: number;
  note?: string;
  createdBy: string;
  createdAt: string;
  redeemedBy?: string;
  redeemedByEmail?: string;
  redeemedAt?: string;
}

export async function listCreditVouchers(): Promise<CreditVoucherItem[]> {
  const res = await apiFetch(`/api/credits/admin/list`, { cache: "no-store" });
  const data = await jsonOrThrow(res);
  return (data?.vouchers as CreditVoucherItem[]) || [];
}

export async function generateCreditVouchers(input: {
  presetKey?: string;
  type?: "whatsapp_receipts" | "ai_ads";
  amount?: number;
  priceEgp?: number;
  quantity?: number;
  note?: string;
}): Promise<{ created: CreditVoucherItem[]; vouchers: CreditVoucherItem[] }> {
  const res = await apiFetch(`/api/credits/admin/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await jsonOrThrow(res);
  return {
    created: (data?.created as CreditVoucherItem[]) || [],
    vouchers: (data?.vouchers as CreditVoucherItem[]) || [],
  };
}

export async function deleteCreditVoucher(code: string): Promise<CreditVoucherItem[]> {
  const res = await apiFetch(`/api/credits/admin/${encodeURIComponent(code)}`, {
    method: "DELETE",
  });
  const data = await jsonOrThrow(res);
  return (data?.vouchers as CreditVoucherItem[]) || [];
}

export async function getCreditBalance(): Promise<{
  whatsappReceipts: number;
  aiAds: number;
  history: Array<{ code: string; type: string; amount: number; redeemedAt: string }>;
}> {
  const res = await apiFetch(`/api/credits/balance`, { cache: "no-store" });
  const data = await jsonOrThrow(res);
  return {
    whatsappReceipts: Number(data?.whatsappReceipts || 0),
    aiAds: Number(data?.aiAds || 0),
    history: Array.isArray(data?.history) ? data.history : [],
  };
}

export async function redeemCreditCode(code: string): Promise<any> {
  const res = await apiFetch(`/api/credits/redeem`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  return jsonOrThrow(res);
}

export interface AdCopyOptions {
  includePrice?: boolean;
  includeHashtags?: boolean;
  includeEmojis?: boolean;
  includeBullets?: boolean;
  includeShippingCod?: boolean;
  includeCta?: boolean;
  includeUrgency?: boolean;
  includeWebsiteLink?: boolean;
  includeWhatsappChannel?: boolean;
  includeCustomLink?: boolean;
  length?: "short" | "medium" | "detailed";
  fixedHashtags?: string;
  websiteUrl?: string;
  whatsappChannelUrl?: string;
  customLinkLabel?: string;
  customLinkUrl?: string;
  videoOptions?: VideoAdOptions;
}

export interface GenerateAdInput {
  product: Product;
  presetKey?: string;
  customPrompt?: string;
  tone?: string;
  language?: string;
  options?: AdCopyOptions;
}

export interface GenerateAdResponse {
  copy: string;
  source?: string;
  presetKey?: string;
}

export async function getAiPresets(): Promise<AiAdPreset[]> {
  const res = await apiFetch(`/api/ai/presets`, { cache: "no-store" });
  return jsonOrThrow(res);
}

export async function saveAiPreset(input: {
  presetKey: string;
  systemPrompt: string;
  title?: string;
  category?: string;
}): Promise<AiAdPreset> {
  const res = await apiFetch(`/api/ai/presets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

export async function generateAd(input: GenerateAdInput): Promise<GenerateAdResponse> {
  const res = await apiFetch(`/api/ai/generate-ad`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

export async function generateCopy(input: {
  product: Product;
  tone?: string;
  language?: string;
}): Promise<{ copy: string }> {
  const res = await apiFetch(`/api/ai/generate-copy`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

// --- Local Desktop Runner & Devices ---

export interface DeviceItem {
  id: string;
  name: string;
  platform: string;
  status: "online" | "busy" | "offline" | string;
  appVersion: string | null;
  lastHeartbeat: string | null;
  keepAwake: boolean;
  createdAt: string;
}

export interface DevicesResponse {
  devices: DeviceItem[];
  isOnline: boolean;
  activeCount: number;
}

export async function getDevices(): Promise<DevicesResponse> {
  const res = await apiFetch(`/api/devices`, { cache: "no-store" });
  return jsonOrThrow(res);
}

export async function createDevicePairing(name?: string): Promise<{ deviceId: string; pairingToken: string; deepLink?: string; instructions: string }> {
  const res = await apiFetch(`/api/devices/pair`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  return jsonOrThrow(res);
}

export async function reconnectDevice(id: string): Promise<{ deviceId: string; deviceName: string; pairingToken: string; deepLink?: string; instructions: string }> {
  const res = await apiFetch(`/api/devices/${id}/reconnect`, {
    method: "POST",
  });
  return jsonOrThrow(res);
}

export async function updateDevice(id: string, data: { name?: string; keepAwake?: boolean }): Promise<DeviceItem> {
  const res = await apiFetch(`/api/devices/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return jsonOrThrow(res);
}

export async function deleteDevice(id: string): Promise<void> {
  const res = await apiFetch(`/api/devices/${id}`, {
    method: "DELETE",
  });
  if (!res.ok && res.status !== 204) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Failed to remove device (${res.status})`);
  }
}

// --- Downloads & Desktop POS Client ---

export interface DownloadsInfoResponse {
  posClient: {
    name: string;
    version: string;
    description: string;
    recommended: boolean;
    installer: {
      filename: string;
      downloadUrl: string;
      apiDownloadUrl: string;
      exists: boolean;
      sizeBytes: number;
      sizeMB: number;
      modifiedAt: string | null;
    };
    portable: {
      filename: string;
      downloadUrl: string;
      apiDownloadUrl: string;
      exists: boolean;
      sizeBytes: number;
      sizeMB: number;
      modifiedAt: string | null;
    };
    requirements: {
      os: string;
      ram: string;
      disk: string;
      peripherals: string;
    };
  };
  posLegacyClient?: {
    name: string;
    version: string;
    description: string;
    recommended: boolean;
    isLegacy?: boolean;
    installer: {
      filename: string;
      downloadUrl: string;
      apiDownloadUrl: string;
      exists: boolean;
      sizeBytes: number;
      sizeMB: number;
      modifiedAt: string | null;
    };
    portable: {
      filename: string;
      downloadUrl: string;
      apiDownloadUrl: string;
      exists: boolean;
      sizeBytes: number;
      sizeMB: number;
      modifiedAt: string | null;
    };
    requirements: {
      os: string;
      ram: string;
      disk: string;
      peripherals: string;
    };
  };
  runner: {
    name: string;
    version: string;
    description: string;
    recommended: boolean;
    installer: {
      filename: string;
      downloadUrl: string;
      apiDownloadUrl: string;
      exists: boolean;
      sizeBytes: number;
      sizeMB: number;
      modifiedAt: string | null;
    };
  };
}

export async function getDownloadsInfo(): Promise<DownloadsInfoResponse> {
  const res = await apiFetch(`/api/downloads/info`, { cache: "no-store" });
  return jsonOrThrow(res);
}

export async function generatePosLicense(input: {
  hardwareId: string;
  businessName?: string;
  tier?: "lifetime" | "saas_subscription";
  expDays?: number;
}): Promise<{
  success: boolean;
  hardwareId: string;
  licenseKey: string;
  tier: string;
  expiresAt: string | null;
  businessName: string;
  instructions: string;
}> {
  const res = await apiFetch(`/api/downloads/pos/license`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

// --- Admin Control Center ---

export interface AdminKPIs {
  totalUsers: number;
  activeUsersNow: number;
  totalDevices: number;
  onlineDevicesCount: number;
  totalJobs: number;
  completedJobs: number;
  failedJobs: number;
  activeJobs: number;
  successRate: number;
  totalCampaigns: number;
  totalSocialAccounts: number;
  totalPosTerminals?: number;
  activePosTerminals?: number;
}

export interface AdminGeoDistribution {
  country: string;
  countryCode: string;
  flag: string;
  count: number;
  percentage: number;
  cities: string[];
}

export interface AdminActiveSession {
  deviceId: string;
  deviceName: string;
  platform: string;
  appVersion: string;
  status: string;
  lastHeartbeat: string | null;
  ipAddress: string | null;
  user: {
    id: string;
    name: string | null;
    email: string;
  };
  location: {
    country: string;
    city: string;
    countryCode: string;
    flag: string;
  };
}

export interface PosTerminalItem {
  id: string;
  hardwareId: string;
  hostname: string;
  username: string;
  businessName: string;
  osPlatform: string;
  osRelease: string;
  osArch: string;
  cpuModel: string;
  cpuProcessorId?: string | null;
  cpuCores?: number | null;
  totalMemoryMB: number;
  freeMemoryMB?: number | null;
  motherboardUuid?: string;
  motherboardSerial?: string | null;
  motherboardMfr?: string | null;
  motherboardModel?: string | null;
  diskModel?: string | null;
  diskSizeGB?: number | null;
  biosVersion?: string | null;
  appVersion: string;
  licenseType: string;
  licenseKey: string | null;
  ipAddress: string;
  location: {
    country: string;
    city: string;
    countryCode: string;
    flag: string;
  };
  launchCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  trialStartedAt?: string;
  expiresAt?: string;
  daysRemaining?: number | null;
  daysElapsed?: number;
  isTrialExpired?: boolean;
  trialProgressPercent?: number;
  rawHardware?: any;
  isOnline: boolean;
}

export interface AdminUserItem {
  id: string;
  name: string | null;
  email: string;
  role: string;
  subscriptionPlan?: string;
  subscriptionExpiresAt?: string | null;
  hasEnterpriseCloud?: boolean;
  hasActiveSubscription?: boolean;
  isMasterAdmin: boolean;
  isOnline: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  location: {
    country: string;
    city: string;
    countryCode: string;
    flag: string;
  };
  devices: {
    id: string;
    name: string;
    platform: string;
    status: string;
    isOnline: boolean;
    ipAddress: string | null;
    appVersion: string;
    lastHeartbeat: string | null;
    country: string;
    city: string;
    flag: string;
  }[];
  socialAccountsCount: number;
  socialPlatforms: string[];
  campaignsCount: number;
}

export interface AdminAnalyticsData {
  kpis: AdminKPIs;
  geoDistribution: AdminGeoDistribution[];
  activeSessions: AdminActiveSession[];
  users: AdminUserItem[];
  posTerminals?: PosTerminalItem[];
  serverTime: string;
}

export async function getAdminAnalytics(): Promise<AdminAnalyticsData> {
  const res = await apiFetch(`/api/admin/analytics`, { cache: "no-store" });
  return jsonOrThrow(res);
}

export async function updateUserRole(
  userId: string,
  role: "admin" | "user"
): Promise<{ success: boolean; user: { id: string; email: string; role: string } }> {
  const res = await apiFetch(`/api/admin/users/${userId}/role`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });
  return jsonOrThrow(res);
}

export async function updateUserSubscription(
  userId: string,
  subscriptionPlan: "free" | "starter" | "business_pro" | "enterprise_cloud",
  durationDays?: number
): Promise<{
  success: boolean;
  user: {
    id: string;
    email: string;
    subscriptionPlan: string;
    subscriptionExpiresAt: string | null;
    hasEnterpriseCloud: boolean;
  };
}> {
  const res = await apiFetch(`/api/admin/users/${userId}/subscription`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subscriptionPlan, durationDays }),
  });
  return jsonOrThrow(res);
}

export async function deletePosTerminal(
  terminalId: string
): Promise<{ success: boolean; message: string }> {
  const res = await apiFetch(`/api/admin/pos-terminals/${terminalId}`, {
    method: "DELETE",
  });
  return jsonOrThrow(res);
}

// --- POS Live Monitor & Multi-Branch Enterprise ERP ---

export interface PosBranchItem {
  id: string;
  branchCode: string;
  name: string;
  city?: string | null;
  phone?: string | null;
  address?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface PosLiveKPIs {
  todaySales: number;
  todayInvoices: number;
  averageTicket: number;
  todayCash: number;
  todayCard: number;
  todayCredit: number;
  cashInDrawers: number;
  estimatedNetProfit: number;
  activeShiftsCount: number;
}

export interface PosActiveShiftItem {
  id: string;
  branchCode: string;
  branchName: string;
  cashierName: string;
  openedAt: string;
  startingCash: number;
  currentSales: number;
  currentInvoices: number;
  estimatedDrawerCash: number;
  status: string;
}

export interface PosRecentSaleItem {
  id: string;
  localInvoiceId: string;
  invoiceNumber: string;
  branchCode: string;
  branchName: string;
  customerName: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentMethod: string;
  cashierName: string;
  itemsCount: number;
  createdAt: string;
  timeAgoMinutes: number;
  rawItems?: any;
}

export interface PosBranchComparisonItem {
  branchCode: string;
  name: string;
  city?: string | null;
  sales: number;
  invoices: number;
  percentage: number;
  activeShifts: number;
}

export interface PosAccountInfo {
  userId: string | null;
  email: string | null;
  name: string | null;
  businessName: string;
  planName: string;
  isEnterprise: boolean;
  totalBranches: number;
}

export interface PosLiveMonitorResponse {
  success: boolean;
  accountInfo?: PosAccountInfo | null;
  selectedBranch: string;
  date: string;
  serverTime: string;
  branches: PosBranchItem[];
  kpis: PosLiveKPIs;
  activeShifts: PosActiveShiftItem[];
  recentSales: PosRecentSaleItem[];
  branchComparison: PosBranchComparisonItem[];
}

export async function getPosLiveMonitor(branchCode: string = "all"): Promise<PosLiveMonitorResponse> {
  const query = branchCode && branchCode !== "all" ? `?branchCode=${encodeURIComponent(branchCode)}` : "";
  const res = await apiFetch(`/api/pos/monitor/live${query}`, { cache: "no-store" });
  return jsonOrThrow(res);
}

export async function getPosBranches(): Promise<{ success: boolean; branches: PosBranchItem[] }> {
  const res = await apiFetch(`/api/pos/branches`, { cache: "no-store" });
  return jsonOrThrow(res);
}

export async function createPosBranch(input: {
  branchCode: string;
  name: string;
  city?: string;
  phone?: string;
  address?: string;
}): Promise<{ success: boolean; branch: PosBranchItem }> {
  const res = await apiFetch(`/api/pos/branches`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

export interface PosSyncInvoicePayload {
  id: string;
  invoiceNumber: string;
  customerName?: string | null;
  customerPhone?: string | null;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentMethod: "cash" | "card" | "credit" | "split" | string;
  cashierName?: string | null;
  itemsCount: number;
  rawItems?: any;
  created_at?: string;
  status?: string;
}

export interface PosSyncShiftPayload {
  id: string;
  cashierName: string;
  status: "open" | "closed" | string;
  openedAt?: string;
  closedAt?: string | null;
  startingCash: number;
  expectedCash?: number;
  actualCash?: number;
  difference?: number;
  totalSales: number;
  invoicesCount: number;
  rawZReport?: any;
}

export interface PosPushSyncInput {
  branchCode: string;
  hardwareId?: string;
  licenseKey?: string;
  invoices?: PosSyncInvoicePayload[];
  shifts?: PosSyncShiftPayload[];
  tenantId?: string;
}

export async function pushPosSync(input: PosPushSyncInput): Promise<{
  success: boolean;
  message?: string;
  pushedInvoices?: number;
  pushedShifts?: number;
  branchCode?: string;
  serverTimestamp?: string;
}> {
  const res = await apiFetch(`/api/pos/sync/push`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

// --- Customer Inquiries & Contact Messages ---

export interface ContactMessageInput {
  name: string;
  email: string;
  phone?: string;
  category: string;
  subject: string;
  message: string;
  userId?: string;
}

export interface IpIntelItem {
  ip: string;
  country: string;
  city: string;
  countryCode: string;
  flag: string;
  isp: string | null;
  org: string | null;
  isProxy: boolean;
  isHosting: boolean;
  isTor: boolean;
  isTorOrProxy: boolean;
  networkLabel: string | null;
}

export interface MatchedPosTerminalIntel {
  id: string;
  hardwareId: string;
  mentionedHardwareId: string | null;
  hwidChanged: boolean;
  businessName: string | null;
  hostname: string | null;
  username: string | null;
  appVersion: string | null;
  licenseType: string | null;
  launchCount: number;
  ipAddress: string | null;
  country: string | null;
  city: string | null;
  countryCode: string | null;
  flag: string;
  isp: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  matchReason: "hwid_exact" | "hwid_trial_key" | "same_ip";
}

export interface MatchedRunnerDeviceIntel {
  id: string;
  name: string;
  status: string;
  platform: string;
  appVersion: string | null;
  ipAddress: string | null;
  country: string | null;
  city: string | null;
  countryCode: string | null;
  flag: string;
  isp: string | null;
  lastHeartbeat: string | null;
}

export interface ContactAdminIntel {
  webNetwork: IpIntelItem | null;
  mentionedHwids: string[];
  matchedPosTerminals: MatchedPosTerminalIntel[];
  matchedRunnerDevices: MatchedRunnerDeviceIntel[];
  accountInfo: {
    userId: string;
    accountEmail: string;
    emailMismatch: boolean;
    lastLoginIp: string | null;
    lastLoginNetwork: IpIntelItem | null;
    createdAt: string;
    totalTickets: number;
  } | null;
  realIpSummary: {
    ip: string;
    country: string;
    city: string;
    flag: string;
    isp: string | null;
    source: "pos_app" | "desktop_runner" | "account_login" | "web_direct";
    deviceLabel: string | null;
  } | null;
}

export interface ContactMessageItem {
  id: string;
  userId?: string | null;
  name: string;
  email: string;
  phone: string | null;
  category: string;
  subject: string;
  message: string;
  status: "pending" | "in_progress" | "contacted" | "resolved" | "spam" | string;
  adminNotes: string | null;
  adminReply?: string | null;
  repliedAt?: string | null;
  repliedBy?: string | null;
  replyStatus?: "none" | "sent" | "delivered" | "read";
  replyDeliveredAt?: string | null;
  replyReadAt?: string | null;
  ipAddress: string | null;
  country: string | null;
  city: string | null;
  countryCode: string | null;
  flag?: string;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    name: string | null;
    email: string;
    phone?: string | null;
    createdAt: string;
  } | null;
  adminIntel?: ContactAdminIntel | null;
}

export interface AdminContactsResponse {
  items: ContactMessageItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  counts: {
    pending: number;
    inProgress: number;
    resolved: number;
    all: number;
  };
}

export async function submitContactMessage(input: ContactMessageInput): Promise<{ success: boolean; messageId: string }> {
  const res = await apiFetch("/api/contacts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

export async function getAdminContactMessages(params?: {
  status?: string;
  category?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<AdminContactsResponse> {
  const query = new URLSearchParams();
  if (params?.status) query.set("status", params.status);
  if (params?.category) query.set("category", params.category);
  if (params?.search) query.set("search", params.search);
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  const res = await apiFetch(`/api/contacts/admin/list${qs ? `?${qs}` : ""}`, { cache: "no-store" });
  return jsonOrThrow(res);
}

export async function updateAdminContactMessage(
  id: string,
  input: { status?: string; adminNotes?: string }
): Promise<{ success: boolean; item: ContactMessageItem }> {
  const res = await apiFetch(`/api/contacts/admin/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

export async function deleteAdminContactMessage(id: string): Promise<{ success: boolean }> {
  const res = await apiFetch(`/api/contacts/admin/${id}`, {
    method: "DELETE",
  });
  return jsonOrThrow(res);
}

export async function replyAdminContactMessage(
  id: string,
  reply: string
): Promise<{ success: boolean; item: ContactMessageItem }> {
  const res = await apiFetch(`/api/contacts/admin/${id}/reply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reply }),
  });
  return jsonOrThrow(res);
}

export async function getMyContactMessages(): Promise<{ items: ContactMessageItem[] }> {
  const res = await apiFetch("/api/contacts/my", { cache: "no-store" });
  return jsonOrThrow(res);
}

// --- Platform Notifications (Admins & Customers) ---

export interface PlatformNotification {
  id: string;
  userId: string | null;
  role: string | null;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

export async function getNotifications(): Promise<{ items: PlatformNotification[]; unreadCount: number }> {
  const res = await apiFetch("/api/notifications", { cache: "no-store" });
  return jsonOrThrow(res);
}

export async function markNotificationRead(id: string): Promise<{ success: boolean }> {
  const res = await apiFetch(`/api/notifications/${id}/read`, {
    method: "PATCH",
  });
  return jsonOrThrow(res);
}

export async function markAllNotificationsRead(): Promise<{ success: boolean }> {
  const res = await apiFetch("/api/notifications/mark-all-read", {
    method: "POST",
  });
  return jsonOrThrow(res);
}

// --- Contact Delivery Receipts & ACK ---

export async function ackContactReply(
  id: string,
  status: "delivered" | "read"
): Promise<{ success: boolean; contactId: string; status: string }> {
  const res = await apiFetch(`/api/contacts/${id}/ack`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  return jsonOrThrow(res);
}

// --- Telegram Bot Integration (Admin) ---

export interface TelegramSettingsData {
  id: string;
  botToken: string;
  isTokenConfigured: boolean;
  chatId: string;
  isEnabled: boolean;
  notifyOnNew: boolean;
  lastTestedAt: string | null;
  lastTestStatus: string | null;
  webhookUrl: string;
}

export interface UpdateTelegramSettingsInput {
  botToken?: string;
  chatId?: string;
  isEnabled?: boolean;
  notifyOnNew?: boolean;
  setupWebhook?: boolean;
}

export async function getTelegramSettings(): Promise<{ success: boolean; settings: TelegramSettingsData }> {
  const res = await apiFetch("/api/telegram/settings", { cache: "no-store" });
  return jsonOrThrow(res);
}

export async function updateTelegramSettings(
  input: UpdateTelegramSettingsInput
): Promise<{ success: boolean; settings: Partial<TelegramSettingsData> }> {
  const res = await apiFetch("/api/telegram/settings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

export async function testTelegramSettings(input?: {
  botToken?: string;
  chatId?: string;
}): Promise<{ success: boolean; message: string }> {
  const res = await apiFetch("/api/telegram/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input || {}),
  });
  return jsonOrThrow(res);
}

// ── Automated Workflows ──────────────────────────────────────────────
export interface WorkflowProductPreview {
  title?: string;
  price?: number | string | null;
  currency?: string;
  imageUrl?: string | null;
  postId?: string;
  excerpt?: string | null;
  mode?: "rotate" | "random";
  index?: number;
  totalProducts?: number;
  remainingInCycle?: number;
  isNewArrival?: boolean;
  newArrivalsQueued?: number;
}

export interface WorkflowItem {
  id: string;
  name: string;
  description: string | null;
  catalogId: string;
  socialAccountIds: string[];
  targetDestinations?: Record<string, string> | null;
  presetKey: string;
  copyOptions: AdCopyOptions | null;
  selectionMode: "rotate" | "random" | string;
  scheduleType: "daily" | "random_daily" | "interval" | "manual" | string;
  scheduleTime: string;
  resolvedSchedule?: {
    targetYmd: string;
    targetMinutes: number;
    targetTime: string;
    isToday: boolean;
    isDueNow: boolean;
    windowStart: string;
    windowEnd: string;
  } | null;
  intervalMinutes: number;
  active: boolean;
  isRunning?: boolean;
  lastProductIndex: number;
  currentCycle?: number;
  publishedCountInCycle?: number;
  newArrivalsCount?: number;
  totalCatalogProducts?: number;
  lastProductSnapshot?: WorkflowProductPreview | null;
  nextProduct?: WorkflowProductPreview | null;
  lastRunAt: string | null;
  lastScheduledRunAt?: string | null;
  lastStatus: string | null;
  lastError: string | null;
  runCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertWorkflowInput {
  name: string;
  description?: string;
  catalogId: string;
  socialAccountIds: string[];
  targetDestinations?: Record<string, string>;
  presetKey?: string;
  copyOptions?: AdCopyOptions;
  selectionMode?: "rotate" | "random";
  scheduleType?: "daily" | "random_daily" | "interval" | "manual";
  scheduleTime?: string;
  intervalMinutes?: number;
  active?: boolean;
}

export async function getWorkflows(fresh = false): Promise<WorkflowItem[]> {
  const res = await apiFetch(`/api/workflows${fresh ? "?fresh=1" : ""}`, { cache: "no-store" });
  return jsonOrThrow(res);
}

export async function createWorkflow(input: UpsertWorkflowInput): Promise<WorkflowItem> {
  const res = await apiFetch("/api/workflows", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

export async function updateWorkflow(
  id: string,
  input: Partial<UpsertWorkflowInput>
): Promise<WorkflowItem> {
  const res = await apiFetch(`/api/workflows/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return jsonOrThrow(res);
}

export async function deleteWorkflow(id: string): Promise<{ success: boolean }> {
  const res = await apiFetch(`/api/workflows/${id}`, { method: "DELETE" });
  return jsonOrThrow(res);
}

export async function resetWorkflowHistory(id: string): Promise<{ success: boolean; currentCycle: number }> {
  const res = await apiFetch(`/api/workflows/${id}/reset-history`, { method: "POST" });
  return jsonOrThrow(res);
}

export async function runWorkflowNow(id: string): Promise<{
  success: boolean;
  workflowId: string;
  productTitle: string;
  copySource: string;
  postId: string;
  jobs: Array<{ id: string; platform: string; dispatched: boolean }>;
}> {
  const res = await apiFetch(`/api/workflows/${id}/run`, { method: "POST" });
  return jsonOrThrow(res);
}





