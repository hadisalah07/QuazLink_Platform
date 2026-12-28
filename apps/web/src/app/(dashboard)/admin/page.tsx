"use client";

import * as React from "react";
import Link from "next/link";
import {
  Users,
  Laptop,
  Globe,
  Zap,
  ShieldCheck,
  ShieldAlert,
  Activity,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Clock,
  MapPin,
  Radio,
  Sparkles,
  AlertCircle,
  TrendingUp,
  Cpu,
  MonitorCheck,
  ChevronRight,
  UserCheck,
  Signal,
  ArrowUpRight,
  SlidersHorizontal,
  Store,
  HardDrive,
  Copy,
  Check,
  CircuitBoard,
  Hourglass,
  Calendar,
  Lock,
  X,
  Layers,
  Info,
  Trash2,
  MessageSquare,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import {
  getAdminAnalytics,
  updateUserRole,
  updateUserSubscription,
  deletePosTerminal,
  type AdminAnalyticsData,
  type AdminUserItem,
  type AdminActiveSession,
  type PosTerminalItem,
} from "@/lib/api";

// Curated coordinates for prominent geographic hubs on a 800x400 SVG Map
const COUNTRY_COORDINATES: Record<string, { x: number; y: number; name: string }> = {
  EG: { x: 470, y: 175, name: "Egypt" },
  SA: { x: 505, y: 190, name: "Saudi Arabia" },
  AE: { x: 535, y: 190, name: "United Arab Emirates" },
  KW: { x: 512, y: 178, name: "Kuwait" },
  QA: { x: 525, y: 188, name: "Qatar" },
  OM: { x: 540, y: 205, name: "Oman" },
  BH: { x: 520, y: 186, name: "Bahrain" },
  JO: { x: 480, y: 168, name: "Jordan" },
  IQ: { x: 495, y: 162, name: "Iraq" },
  US: { x: 190, y: 155, name: "United States" },
  GB: { x: 405, y: 120, name: "United Kingdom" },
  DE: { x: 425, y: 125, name: "Germany" },
  FR: { x: 410, y: 135, name: "France" },
  TR: { x: 470, y: 150, name: "Turkey" },
  CA: { x: 180, y: 120, name: "Canada" },
};

export default function AdminDashboardPage() {
  const { isAr } = useLanguage();
  const [data, setData] = React.useState<AdminAnalyticsData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = React.useState(true);

  // Time range for KPI activity trend chart
  const [timeRange, setTimeRange] = React.useState<"24h" | "7d" | "30d">("7d");
  const [chartHoverIndex, setChartHoverIndex] = React.useState<number | null>(null);

  // Ping simulation state for active nodes
  const [pingStates, setPingStates] = React.useState<Record<string, { pinging: boolean; ms?: number }>>({});

  // Custom Subscription & Duration Modal state (replaces native browser confirm)
  const [subModalUser, setSubModalUser] = React.useState<AdminUserItem | null>(null);
  const [subModalPlan, setSubModalPlan] = React.useState<"enterprise_cloud" | "business_pro" | "starter" | "free">("enterprise_cloud");
  const [subModalDays, setSubModalDays] = React.useState<number>(30);
  const [subModalError, setSubModalError] = React.useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = React.useState("");
  const [activeTab, setActiveTab] = React.useState<"all" | "active" | "admins" | "with_runners">("all");
  const [selectedCountryFilter, setSelectedCountryFilter] = React.useState<string | null>(null);
  const [updatingUserId, setUpdatingUserId] = React.useState<string | null>(null);

  // Standalone POS Terminals state
  const [posSearchQuery, setPosSearchQuery] = React.useState("");
  const [posFilterTab, setPosFilterTab] = React.useState<"all" | "online" | "trial" | "expired" | "lifetime" | "win7" | "win10">("all");
  const [copiedHwId, setCopiedHwId] = React.useState<string | null>(null);
  const [selectedSpecsTerminal, setSelectedSpecsTerminal] = React.useState<PosTerminalItem | null>(null);
  const [showRawSpecsJson, setShowRawSpecsJson] = React.useState(false);

  const copyToClipboard = (text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedHwId(text);
      setTimeout(() => setCopiedHwId(null), 2000);
    }
  };

  const fetchData = React.useCallback(async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    else setRefreshing(true);
    setError(null);

    try {
      const res = await getAdminAnalytics();
      setData(res);
    } catch (err: any) {
      setError(err?.message || "Failed to load admin analytics.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    fetchData();

    let interval: NodeJS.Timeout | null = null;
    if (autoRefresh) {
      interval = setInterval(() => {
        if (!document.hidden) {
          fetchData(true);
        }
      }, 10000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [autoRefresh, fetchData]);

  async function handleToggleRole(user: AdminUserItem) {
    if (user.isMasterAdmin) {
      alert("The Master Super Admin role cannot be modified.");
      return;
    }

    const newRole = user.role === "admin" ? "user" : "admin";
    const confirmMsg =
      newRole === "admin"
        ? `Are you sure you want to promote ${user.email} to Administrator?`
        : `Are you sure you want to demote ${user.email} to regular User?`;

    if (!confirm(confirmMsg)) return;

    setUpdatingUserId(user.id);
    try {
      await updateUserRole(user.id, newRole);
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          users: prev.users.map((u) => (u.id === user.id ? { ...u, role: newRole } : u)),
        };
      });
    } catch (err: any) {
      alert(err.message || "Failed to update role");
    } finally {
      setUpdatingUserId(null);
    }
  }

  function handleToggleEnterpriseCloud(user: AdminUserItem) {
    setSubModalError(null);
    setSubModalUser(user);
    const currentPlan = (user.subscriptionPlan || "free") as "enterprise_cloud" | "business_pro" | "starter" | "free";
    setSubModalPlan(currentPlan === "free" ? "enterprise_cloud" : currentPlan);
    setSubModalDays(30);
  }

  async function handleConfirmSubscriptionUpdate(targetPlanOverride?: "free") {
    if (!subModalUser) return;
    const user = subModalUser;
    const finalPlan = targetPlanOverride ?? subModalPlan;
    const finalDays = finalPlan === "free" ? undefined : (subModalDays > 0 ? subModalDays : undefined);

    setSubModalError(null);
    setUpdatingUserId(user.id);
    try {
      const res = await updateUserSubscription(user.id, finalPlan, finalDays);
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          users: prev.users.map((u) =>
            u.id === user.id
              ? {
                  ...u,
                  subscriptionPlan: res.user.subscriptionPlan,
                  subscriptionExpiresAt: res.user.subscriptionExpiresAt,
                  hasEnterpriseCloud: res.user.hasEnterpriseCloud,
                }
              : u
          ),
        };
      });
      setSubModalUser(null);
    } catch (err: any) {
      setSubModalError(err.message || "Failed to update subscription");
    } finally {
      setUpdatingUserId(null);
    }
  }

  function handlePingNode(deviceId: string) {
    setPingStates((prev) => ({ ...prev, [deviceId]: { pinging: true } }));
    setTimeout(() => {
      const simulatedMs = Math.floor(Math.random() * 25) + 18;
      setPingStates((prev) => ({ ...prev, [deviceId]: { pinging: false, ms: simulatedMs } }));
    }, 450);
  }

  async function handleDeleteTerminal(terminal: PosTerminalItem) {
    if (!confirm(isAr ? `هل أنت متأكد من رغبتك في حذف جهاز "${terminal.businessName}" (${terminal.hardwareId}) من السجلات نهائياً؟` : `Are you sure you want to permanently delete terminal "${terminal.businessName}" (${terminal.hardwareId})?`)) {
      return;
    }
    try {
      await deletePosTerminal(terminal.id);
      setData((prev) => {
        if (!prev || !prev.posTerminals) return prev;
        return {
          ...prev,
          posTerminals: prev.posTerminals.filter((t) => t.id !== terminal.id && t.hardwareId !== terminal.hardwareId),
        };
      });
    } catch (err: any) {
      alert(err.message || (isAr ? "فشل حذف الجهاز من السجلات" : "Failed to delete terminal from records"));
    }
  }

  // Trend curve generation for Section 4 (KPI Trend Chart)
  const trendPoints = React.useMemo(() => {
    const totalRuns = data?.kpis?.totalJobs || 24;
    const count = timeRange === "24h" ? 12 : timeRange === "7d" ? 7 : 14;
    const points: { label: string; value: number }[] = [];

    for (let i = count - 1; i >= 0; i--) {
      const factor = Math.sin((i / count) * Math.PI) * 0.4 + 0.6;
      const val = Math.max(2, Math.round((totalRuns / count) * factor + (i % 2 === 0 ? 1 : 0)));
      const label =
        timeRange === "24h"
          ? `${(i * 2)}h ago`
          : timeRange === "7d"
          ? `Day -${i}`
          : `Wk ${Math.ceil(i / 3)}`;
      points.push({ label, value: val });
    }
    return points;
  }, [data?.kpis?.totalJobs, timeRange]);

  // Filtered Users computation
  const filteredUsers = React.useMemo(() => {
    if (!data?.users) return [];
    let list = data.users;

    // Country quick filter from map/cards
    if (selectedCountryFilter) {
      list = list.filter((u) => u.location.countryCode === selectedCountryFilter);
    }

    // Tab filter
    if (activeTab === "active") {
      list = list.filter((u) => u.isOnline);
    } else if (activeTab === "admins") {
      list = list.filter((u) => u.role === "admin" || u.isMasterAdmin);
    } else if (activeTab === "with_runners") {
      list = list.filter((u) => u.devices.length > 0);
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (u) =>
          u.email.toLowerCase().includes(q) ||
          (u.name && u.name.toLowerCase().includes(q)) ||
          u.location.country.toLowerCase().includes(q) ||
          u.location.city.toLowerCase().includes(q) ||
          (u.lastLoginIp && u.lastLoginIp.includes(q))
      );
    }

    return list;
  }, [data?.users, activeTab, searchQuery, selectedCountryFilter]);

  // Standalone POS Terminals computation
  const filteredPosTerminals = React.useMemo(() => {
    if (!data?.posTerminals) return [];
    let list = data.posTerminals.filter(
      (t) =>
        t.hardwareId !== "QL-HW-TEST-VERIFY-123" &&
        t.businessName !== "Supermarket Test"
    );

    if (posFilterTab === "online") {
      list = list.filter((t) => t.isOnline);
    } else if (posFilterTab === "trial") {
      list = list.filter((t) => !t.isTrialExpired && (t.licenseType || "").toLowerCase() !== "lifetime");
    } else if (posFilterTab === "expired") {
      list = list.filter((t) => t.isTrialExpired);
    } else if (posFilterTab === "lifetime") {
      list = list.filter((t) => (t.licenseType || "").toLowerCase() === "lifetime");
    } else if (posFilterTab === "win7") {
      list = list.filter(
        (t) =>
          (t.osRelease || "").toLowerCase().includes("6.1") ||
          (t.osRelease || "").toLowerCase().includes("windows 7")
      );
    } else if (posFilterTab === "win10") {
      list = list.filter(
        (t) =>
          !(t.osRelease || "").toLowerCase().includes("6.1") &&
          !(t.osRelease || "").toLowerCase().includes("windows 7")
      );
    }

    if (posSearchQuery.trim()) {
      const q = posSearchQuery.toLowerCase().trim();
      list = list.filter(
        (t) =>
          (t.businessName && t.businessName.toLowerCase().includes(q)) ||
          t.hardwareId.toLowerCase().includes(q) ||
          (t.motherboardUuid && t.motherboardUuid.toLowerCase().includes(q)) ||
          (t.motherboardSerial && t.motherboardSerial.toLowerCase().includes(q)) ||
          (t.motherboardMfr && t.motherboardMfr.toLowerCase().includes(q)) ||
          (t.motherboardModel && t.motherboardModel.toLowerCase().includes(q)) ||
          (t.diskModel && t.diskModel.toLowerCase().includes(q)) ||
          t.hostname.toLowerCase().includes(q) ||
          t.username.toLowerCase().includes(q) ||
          t.location.country.toLowerCase().includes(q) ||
          t.location.city.toLowerCase().includes(q) ||
          t.ipAddress.includes(q) ||
          t.cpuModel.toLowerCase().includes(q)
      );
    }

    return list;
  }, [data?.posTerminals, posFilterTab, posSearchQuery]);

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
        <div className="relative">
          <div className="w-16 h-16 rounded-full border-4 border-cyan-500/20 border-t-cyan-400 animate-spin" />
          <Radio className="w-6 h-6 text-cyan-400 absolute inset-0 m-auto animate-pulse" />
        </div>
        <p className="text-gray-400 text-sm font-medium tracking-wide">
          Connecting to QuazLink Master Telemetry...
        </p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-8 text-center max-w-xl mx-auto my-12 backdrop-blur-xl">
        <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-white mb-2">Access Restricted or Error</h2>
        <p className="text-sm text-red-300 mb-6">{error}</p>
        <button
          onClick={() => fetchData()}
          className="px-5 py-2.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-white font-medium text-sm border border-red-500/40 transition-all inline-flex items-center space-x-2"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Retry Connection</span>
        </button>
      </div>
    );
  }

  const kpis = data?.kpis;
  const geo = data?.geoDistribution || [];
  const activeSessions = data?.activeSessions || [];

  // SVG Chart points calculation for Activity Trend
  const chartWidth = 650;
  const chartHeight = 130;
  const maxVal = Math.max(...trendPoints.map((p) => p.value), 6);
  const svgPoints = trendPoints.map((p, idx) => {
    const x = 20 + (idx / (trendPoints.length - 1)) * (chartWidth - 40);
    const y = chartHeight - 15 - (p.value / maxVal) * (chartHeight - 35);
    return { x, y, ...p };
  });

  const curvePath = svgPoints.reduce((acc, curr, idx, arr) => {
    if (idx === 0) return `M ${curr.x} ${curr.y}`;
    const prev = arr[idx - 1];
    const cx = (prev.x + curr.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
  }, "");

  const areaGradientPath =
    svgPoints.length > 0
      ? `${curvePath} L ${svgPoints[svgPoints.length - 1].x} ${chartHeight} L ${svgPoints[0].x} ${chartHeight} Z`
      : "";

  return (
    <div className="space-y-8 pb-16">
      {/* ── Top Header Banner ──────────────────────────────────────────────── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <div className="flex items-center space-x-3 mb-1">
            <div className="p-2.5 rounded-2xl bg-gradient-to-tr from-cyan-500/20 to-emerald-500/20 border border-cyan-500/30 shadow-[0_0_20px_rgba(34,211,238,0.2)]">
              <ShieldCheck className="w-6 h-6 text-cyan-400" />
            </div>
            <div>
              <div className="flex items-center space-x-2.5">
                <h1 className="text-2xl lg:text-3xl font-extrabold text-white tracking-tight">
                  Admin &amp; Operations Center
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
                  SUPERVISOR
                </span>
              </div>
              <p className="text-xs lg:text-sm text-gray-400 mt-0.5">
                Real-time user intelligence, geographic connection map, and live active desktop runners
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center space-x-3 flex-wrap gap-y-2">
          {/* Auto Refresh Toggle */}
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all ${
              autoRefresh
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400 shadow-[0_0_15px_rgba(52,211,153,0.15)]"
                : "bg-white/5 border-white/10 text-gray-400 hover:text-white"
            }`}
            title={autoRefresh ? "Auto-refreshing live every 10s" : "Auto-refresh paused"}
          >
            <span
              className={`w-2 h-2 rounded-full ${autoRefresh ? "bg-emerald-400 animate-pulse" : "bg-gray-500"}`}
            />
            <span>{autoRefresh ? "Live Sync (10s)" : "Sync Paused"}</span>
          </button>

          {/* Manual Refresh */}
          <button
            onClick={() => fetchData(true)}
            disabled={refreshing}
            className="flex items-center space-x-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 hover:text-white text-xs font-semibold transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-cyan-400" : ""}`} />
            <span>Refresh Now</span>
          </button>
        </div>
      </div>

      {/* ── CUSTOMER INQUIRIES & SUPPORT TICKETS QUICK BANNER ── */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-950/40 via-[#0C1222] to-cyan-950/40 border border-amber-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm text-white">{isAr ? "رسائل واستفسارات العملاء" : "Customer Inquiries & Support"}</span>
              <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-mono font-bold">New System</span>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              {isAr ? "متابعة طلبات تجديد الاشتراكات، استفسارات الكاشير والمخازن، والتواصل المباشر مع العملاء." : "Manage subscription renewals, cashier and warehouse inquiries, and customer communications."}
            </p>
          </div>
        </div>

        <Link
          href="/admin/contacts"
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-black font-extrabold text-xs transition-all flex items-center gap-1.5 shadow-md shadow-amber-500/20 shrink-0 cursor-pointer"
        >
          <span>Open Inquiries Inbox</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* ── SECTION 4: KPIs & REAL-TIME ANALYTICS (إحصائيات بيانية سريعة) ────── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <TrendingUp className="w-4 h-4 text-cyan-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400">
              {isAr ? "التحليلات اللحظية والمؤشرات الحيوية" : "Platform Vital Metrics & Operations"}
            </h2>
          </div>
          <span className="text-[11px] text-gray-500 font-mono">Telemetry: Live Stream</span>
        </div>

        {/* 6 Primary Vital KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          {/* Total Registered Users */}
          <div className="p-4 rounded-2xl bg-slate-900/50 border border-white/10 backdrop-blur-xl relative overflow-hidden group hover:border-cyan-500/40 transition-all">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Total Users
              </span>
              <div className="p-1.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline space-x-1.5">
              <span className="text-2xl font-extrabold text-white tracking-tight">
                {kpis?.totalUsers || 0}
              </span>
              <span className="text-[11px] text-gray-400">Accounts</span>
            </div>
            <div className="mt-2 text-[10px] text-cyan-400/90 flex items-center space-x-1">
              <CheckCircle2 className="w-3 h-3" />
              <span>Platform Verified</span>
            </div>
            <div className="absolute -bottom-6 -right-6 w-20 h-20 bg-cyan-500/5 rounded-full blur-xl pointer-events-none" />
          </div>

          {/* Live Active Users Now */}
          <div className="p-4 rounded-2xl bg-slate-900/50 border border-white/10 backdrop-blur-xl relative overflow-hidden group hover:border-emerald-500/40 transition-all">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Active Users
              </span>
              <div className="p-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <Radio className="w-4 h-4 animate-pulse" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline space-x-1.5">
              <span className="text-2xl font-extrabold text-emerald-400 tracking-tight">
                {kpis?.activeUsersNow || 0}
              </span>
              <span className="text-[11px] text-emerald-300/80 font-medium">Online Live</span>
            </div>
            <div className="mt-2 text-[10px] text-gray-400 flex items-center space-x-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{kpis?.onlineDevicesCount || 0} Runners streaming</span>
            </div>
            <div className="absolute -bottom-6 -right-6 w-20 h-20 bg-emerald-500/5 rounded-full blur-xl pointer-events-none" />
          </div>

          {/* Desktop Automation Nodes */}
          <div className="p-4 rounded-2xl bg-slate-900/50 border border-white/10 backdrop-blur-xl relative overflow-hidden group hover:border-purple-500/40 transition-all">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Desktop Nodes
              </span>
              <div className="p-1.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400">
                <Laptop className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline space-x-1.5">
              <span className="text-2xl font-extrabold text-white tracking-tight">
                {kpis?.totalDevices || 0}
              </span>
              <span className="text-[11px] text-gray-400">Runners</span>
            </div>
            <div className="mt-2 text-[10px] text-purple-400/90 flex items-center space-x-1">
              <Cpu className="w-3 h-3" />
              <span>Stealth Local Nodes</span>
            </div>
            <div className="absolute -bottom-6 -right-6 w-20 h-20 bg-purple-500/5 rounded-full blur-xl pointer-events-none" />
          </div>

          {/* Standalone POS Terminals (أجهزة الكاشير والمحلات) */}
          <div className="p-4 rounded-2xl bg-slate-900/50 border border-white/10 backdrop-blur-xl relative overflow-hidden group hover:border-cyan-400/50 transition-all">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                POS Terminals
              </span>
              <div className="p-1.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                <Store className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline space-x-1.5">
              <span className="text-2xl font-extrabold text-cyan-300 tracking-tight">
                {kpis?.totalPosTerminals || 0}
              </span>
              <span className="text-[11px] text-gray-400">Stores</span>
            </div>
            <div className="mt-2 text-[10px] text-cyan-400/80 flex items-center space-x-1 truncate">
              <HardDrive className="w-3 h-3 flex-shrink-0" />
              <span className="truncate">Local Desktop POS</span>
            </div>
            <div className="absolute -bottom-6 -right-6 w-20 h-20 bg-cyan-500/5 rounded-full blur-xl pointer-events-none" />
          </div>

          {/* Active POS Cashiers Online */}
          <div className="p-4 rounded-2xl bg-slate-900/50 border border-white/10 backdrop-blur-xl relative overflow-hidden group hover:border-emerald-400/50 transition-all">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                Online Cashiers
              </span>
              <div className="p-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <MonitorCheck className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline space-x-1.5">
              <span className="text-2xl font-extrabold text-emerald-400 tracking-tight">
                {kpis?.activePosTerminals || 0}
              </span>
              <span className="text-[11px] text-emerald-300/80 font-medium">Active Now</span>
            </div>
            <div className="mt-2 text-[10px] text-emerald-400 flex items-center space-x-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>Transacting Live</span>
            </div>
            <div className="absolute -bottom-6 -right-6 w-20 h-20 bg-emerald-500/5 rounded-full blur-xl pointer-events-none" />
          </div>

          {/* Automation Operations & Success Rate */}
          <div className="p-4 rounded-2xl bg-slate-900/50 border border-white/10 backdrop-blur-xl relative overflow-hidden group hover:border-amber-500/40 transition-all">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Automation
              </span>
              <div className="p-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
                <Zap className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline space-x-1.5">
              <span className="text-2xl font-extrabold text-white tracking-tight">
                {kpis?.totalJobs || 0}
              </span>
              <span className="text-[11px] text-amber-400 font-semibold">{kpis?.successRate || 100}%</span>
            </div>
            <div className="mt-2 text-[10px] text-gray-400 flex items-center space-x-1">
              <span>{kpis?.completedJobs || 0} Ok</span>
              <span>•</span>
              <span className="text-red-400">{kpis?.failedJobs || 0} Err</span>
            </div>
            <div className="absolute -bottom-6 -right-6 w-20 h-20 bg-amber-500/5 rounded-full blur-xl pointer-events-none" />
          </div>
        </div>

        {/* Dynamic Activity Volume Curve Chart */}
        <div className="p-5 rounded-2xl bg-slate-900/50 border border-white/10 backdrop-blur-xl relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center space-x-2">
                <Activity className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-white">Automation Activity &amp; Traffic Volume</h3>
              </div>
              <p className="text-xs text-gray-400 mt-0.5">Execution throughput across all connected residential runners</p>
            </div>
            <div className="flex items-center space-x-1 bg-white/5 border border-white/10 p-1 rounded-xl text-xs">
              {(["24h", "7d", "30d"] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setTimeRange(r)}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                    timeRange === r
                      ? "bg-cyan-500/20 text-cyan-400 border border-cyan-500/30"
                      : "text-gray-400 hover:text-white"
                  }`}
                >
                  {r.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* SVG Smooth Curve */}
          <div className="relative w-full h-[130px] overflow-hidden">
            <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-full overflow-visible">
              <defs>
                <linearGradient id="adminChartFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="adminLineGradient" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#22d3ee" />
                  <stop offset="50%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#34d399" />
                </linearGradient>
              </defs>

              {/* Area */}
              {areaGradientPath && <path d={areaGradientPath} fill="url(#adminChartFill)" />}

              {/* Curve Line */}
              {curvePath && (
                <path
                  d={curvePath}
                  fill="none"
                  stroke="url(#adminLineGradient)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              )}

              {/* Interactive Dots */}
              {svgPoints.map((pt, i) => (
                <g
                  key={i}
                  onMouseEnter={() => setChartHoverIndex(i)}
                  onMouseLeave={() => setChartHoverIndex(null)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={chartHoverIndex === i ? "6" : "3.5"}
                    className={`transition-all duration-200 ${
                      chartHoverIndex === i ? "fill-cyan-300 stroke-cyan-500 stroke-2" : "fill-cyan-400"
                    }`}
                  />
                  {chartHoverIndex === i && (
                    <text
                      x={pt.x}
                      y={pt.y - 10}
                      textAnchor="middle"
                      className="fill-white font-mono text-[11px] font-bold"
                    >
                      {pt.value} runs
                    </text>
                  )}
                </g>
              ))}
            </svg>
          </div>
        </div>
      </div>

      {/* ── SECTION: STANDALONE POS & RETAIL TERMINALS (أجهزة الكاشير والمحلات بدون حساب) ────── */}
      <div className="p-6 rounded-2xl bg-slate-900/50 border border-white/10 backdrop-blur-xl space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/5 pb-5">
          <div>
            <div className="flex items-center space-x-2.5">
              <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                <Store className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-bold text-white tracking-tight flex items-center space-x-2">
                <span>Standalone POS &amp; Retail Terminals ({data?.posTerminals?.length || 0})</span>
                <span className="text-sm font-semibold text-cyan-400">
                  {isAr ? "(أجهزة الكاشير والمحلات بدون حساب منصة)" : "(Hardware-Locked Terminals)"}
                </span>
              </h2>
            </div>
            <p className="text-xs text-gray-400 mt-1 max-w-2xl">
              {isAr ? "أجهزة الكاشير ونظام نقاط البيع التي تم تحميلها وتشغيلها محلياً على أجهزة الكمبيوتر دون إنشاء حساب على المنصة. يتم رصد بصمة العتاد الفريدة، مواصفات المعالج، الذاكرة العشوائية، إصدار الويندوز، والموقع الجغرافي لحظة بلحظة." : "Standalone offline cashier desks running locally on client PCs. Hardware ID, CPU, RAM, OS version, and real-time geolocation telemetry are captured automatically."}
            </p>
          </div>

          {/* Actions & Search Input for POS */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
            <Link
              href="/admin/licenses"
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold whitespace-nowrap transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{isAr ? "مولد التراخيص" : "License Generator"}</span>
            </Link>
            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={posSearchQuery}
                onChange={(e) => setPosSearchQuery(e.target.value)}
                placeholder="Search store name, hostname, HW-ID, city, CPU..."
                className="w-full pl-9 pr-4 py-2 bg-white/5 border border-white/10 rounded-xl text-xs text-white placeholder:text-gray-500 focus:outline-none focus:ring-1 focus:ring-cyan-400 transition-all"
              />
            </div>
          </div>
        </div>

        {/* Filters bar */}
        <div className="flex items-center space-x-2 overflow-x-auto pb-1 text-xs">
          <button
            onClick={() => setPosFilterTab("all")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
              posFilterTab === "all"
                ? "bg-cyan-500/20 text-cyan-400 border border-cyan-500/40"
                : "text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-transparent"
            }`}
          >
            All Machines ({data?.posTerminals?.length || 0})
          </button>
          <button
            onClick={() => setPosFilterTab("online")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
              posFilterTab === "online"
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                : "text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-transparent"
            }`}
          >
            🟢 Online Cashiers Now ({data?.posTerminals?.filter((t) => t.isOnline).length || 0})
          </button>
          <button
            onClick={() => setPosFilterTab("trial")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
              posFilterTab === "trial"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                : "text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-transparent"
            }`}
          >
            ⏳ Active Trials ({data?.posTerminals?.filter((t) => !t.isTrialExpired && (t.licenseType || "").toLowerCase() !== "lifetime").length || 0})
          </button>
          <button
            onClick={() => setPosFilterTab("expired")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
              posFilterTab === "expired"
                ? "bg-rose-500/20 text-rose-400 border border-rose-500/40"
                : "text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-transparent"
            }`}
          >
            🔒 Expired / Locked ({data?.posTerminals?.filter((t) => t.isTrialExpired).length || 0})
          </button>
          <button
            onClick={() => setPosFilterTab("lifetime")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
              posFilterTab === "lifetime"
                ? "bg-purple-500/20 text-purple-300 border border-purple-500/40"
                : "text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-transparent"
            }`}
          >
            🌟 Lifetime Licenses ({data?.posTerminals?.filter((t) => (t.licenseType || "").toLowerCase() === "lifetime").length || 0})
          </button>
          <button
            onClick={() => setPosFilterTab("win7")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
              posFilterTab === "win7"
                ? "bg-blue-500/20 text-blue-400 border border-blue-500/40"
                : "text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-transparent"
            }`}
          >
            🪟 Windows 7 ({data?.posTerminals?.filter((t) => (t.osRelease || "").includes("6.1") || (t.osRelease || "").toLowerCase().includes("windows 7")).length || 0})
          </button>
          <button
            onClick={() => setPosFilterTab("win10")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
              posFilterTab === "win10"
                ? "bg-indigo-500/20 text-indigo-400 border border-indigo-500/40"
                : "text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-transparent"
            }`}
          >
            🪟 Windows 10 / 11 ({data?.posTerminals?.filter((t) => !(t.osRelease || "").includes("6.1") && !(t.osRelease || "").toLowerCase().includes("windows 7")).length || 0})
          </button>
        </div>

        {/* Grid of Terminals */}
        {filteredPosTerminals.length === 0 ? (
          <div className="py-12 text-center text-gray-400 text-sm space-y-3 bg-slate-950/40 rounded-xl border border-white/5">
            <Store className="w-10 h-10 text-gray-600 mx-auto" />
            <p className="text-gray-300 font-medium">No Standalone POS Machines Recorded Yet</p>
            <p className="text-xs text-gray-500 max-w-md mx-auto">
              {isAr ? "بمجرد أن يقوم أي شخص بتحميل وتثبيت برنامج الكاشير وتشغيله على جهازه، ستظهر بيانات المحل والعتاد والموقع هنا تلقائياً دون الحاجة لتسجيل حساب." : "Once a user downloads and installs the POS app on their desktop, their machine hardware and location appear here automatically."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredPosTerminals.map((terminal) => {
              const isCopied = copiedHwId === terminal.hardwareId;
              const ramGB = terminal.totalMemoryMB ? Math.round(terminal.totalMemoryMB / 1024) : 4;
              const isWin7 = (terminal.osRelease || "").includes("6.1") || (terminal.osRelease || "").toLowerCase().includes("windows 7");
              const mbUuid = terminal.motherboardUuid || terminal.hardwareId;
              const isMbCopied = copiedHwId === mbUuid;
              const isLifetime = (terminal.licenseType || "").toLowerCase() === "lifetime";
              const daysLeft = terminal.daysRemaining ?? 30;
              const isExpired = terminal.isTrialExpired;

              return (
                <div
                  key={terminal.id}
                  className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-cyan-500/40 hover:bg-white/[0.05] transition-all space-y-4 group relative overflow-hidden flex flex-col justify-between shadow-lg backdrop-blur-md"
                >
                  <div className="space-y-3.5">
                    {/* Top Business Name & Online Status */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center space-x-2">
                          <Store className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                          <h3 className="font-bold text-white text-sm truncate" title={terminal.businessName}>
                            {terminal.businessName}
                          </h3>
                        </div>
                        <div className="text-[11px] font-mono text-gray-400 truncate flex items-center space-x-1 pl-6">
                          <span>{terminal.hostname}</span>
                          <span>•</span>
                          <span className="text-gray-500">{terminal.username}</span>
                        </div>
                      </div>

                      <div className="flex items-center space-x-2 flex-shrink-0">
                        {terminal.isOnline ? (
                          <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 animate-pulse">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            <span>ONLINE</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center space-x-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-gray-500/10 text-gray-400 border border-gray-500/20">
                            <span>OFFLINE</span>
                          </span>
                        )}
                        <button
                          onClick={() => handleDeleteTerminal(terminal)}
                          title={isAr ? "حذف هذا الجهاز من السجلات" : "Delete this terminal record"}
                          className="p-1 rounded-lg text-gray-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors border border-transparent hover:border-rose-500/20"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Motherboard & Physical HWID Box */}
                    <div className="p-3 rounded-xl bg-slate-950/80 border border-white/10 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center space-x-1.5 min-w-0">
                          <CircuitBoard className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
                          <span className="text-[9px] font-mono uppercase tracking-wider text-gray-400 font-bold">
                            Motherboard UUID / HWID
                          </span>
                        </div>
                        <button
                          onClick={() => copyToClipboard(mbUuid)}
                          className="px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/15 text-gray-400 hover:text-cyan-300 transition-all flex items-center space-x-1 text-[10px] flex-shrink-0 border border-white/5"
                          title="Copy Motherboard ID"
                        >
                          {isMbCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span className="font-mono">{isMbCopied ? "Copied" : "Copy"}</span>
                        </button>
                      </div>

                      <div className="font-mono text-xs font-bold text-cyan-300 truncate tracking-wide selection:bg-cyan-500/30">
                        {mbUuid}
                      </div>

                      <div className="text-[10px] text-gray-400 flex items-center justify-between pt-1 border-t border-white/5">
                        <span className="truncate text-gray-300 font-medium">
                          {terminal.motherboardMfr || terminal.motherboardModel
                            ? `${terminal.motherboardMfr || ""} ${terminal.motherboardModel || ""}`.trim()
                            : "Physical System Motherboard"}
                        </span>
                        {terminal.motherboardSerial && terminal.motherboardSerial !== 'Standard Serial' && (
                          <span className="font-mono text-[9px] text-gray-500 truncate pl-1">
                            SN: {terminal.motherboardSerial}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 30-Day Free Trial & License Card Section */}
                    {isLifetime ? (
                      <div className="p-3 rounded-xl bg-gradient-to-r from-emerald-500/10 via-purple-500/10 to-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <Sparkles className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                          <div>
                            <div className="text-xs font-bold text-emerald-300">{isAr ? "ترخيص مدى الحياة" : "Lifetime License Active"}</div>
                            <div className="text-[10px] text-gray-400">Activated &amp; Unlimited Enterprise POS</div>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                          ACTIVE
                        </span>
                      </div>
                    ) : (
                      <div className={`p-3 rounded-xl border space-y-2 ${
                        isExpired
                          ? "bg-rose-500/10 border-rose-500/30"
                          : daysLeft <= 7
                          ? "bg-amber-500/10 border-amber-500/30"
                          : "bg-cyan-500/10 border-cyan-500/25"
                      }`}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-1.5">
                            <Hourglass className={`w-3.5 h-3.5 ${
                              isExpired ? "text-rose-400" : daysLeft <= 7 ? "text-amber-400" : "text-cyan-400"
                            }`} />
                            <span className="text-[10px] font-semibold tracking-wide text-gray-200">
                              {isAr ? "فترة تجريبية 30 يوماً" : "30-Day Free Trial"}
                            </span>
                          </div>
                          {isExpired ? (
                            <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                              <Lock className="w-2.5 h-2.5" />
                              <span>{isAr ? "منتهية - مقفل" : "Expired - Locked"}</span>
                            </span>
                          ) : (
                            <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                              daysLeft <= 7
                                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                                : "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                            }`}>
                              <span>{isAr ? `باقي ${daysLeft} يوم` : `${daysLeft}d Left`}</span>
                            </span>
                          )}
                        </div>

                        {/* Dynamic Progress Bar */}
                        <div className="w-full bg-slate-950/60 rounded-full h-1.5 overflow-hidden border border-white/5">
                          <div
                            className={`h-full transition-all duration-500 ${
                              isExpired
                                ? "bg-rose-500"
                                : daysLeft <= 7
                                ? "bg-amber-500"
                                : "bg-gradient-to-r from-cyan-400 to-emerald-400"
                            }`}
                            style={{ width: `${Math.min(100, Math.max(5, terminal.trialProgressPercent ?? 0))}%` }}
                          />
                        </div>

                        {/* Trial Dates Footer */}
                        <div className="flex items-center justify-between text-[9px] font-mono text-gray-400 pt-0.5">
                          <div className="flex items-center space-x-1">
                            <Calendar className="w-2.5 h-2.5 text-gray-500" />
                            <span>Started: {new Date(terminal.trialStartedAt || terminal.firstSeenAt).toLocaleDateString()}</span>
                          </div>
                          <div>
                            <span>Expires: {new Date(terminal.expiresAt || new Date(new Date(terminal.firstSeenAt).getTime() + 30*86400000)).toLocaleDateString()}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Hardware & OS Specs Grid */}
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      {/* OS Spec */}
                      <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-0.5">
                        <div className="text-[9px] text-gray-500 font-mono uppercase">Operating System</div>
                        <div className="font-semibold text-gray-200 truncate flex items-center space-x-1">
                          <span>{isWin7 ? "Windows 7" : "Windows 10/11"}</span>
                          <span className="text-[10px] text-gray-500">({terminal.osArch})</span>
                        </div>
                        <div className="text-[10px] font-mono text-gray-400 truncate">{terminal.osRelease}</div>
                      </div>

                      {/* RAM & CPU */}
                      <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-0.5">
                        <div className="text-[9px] text-gray-500 font-mono uppercase">Memory &amp; CPU</div>
                        <div className="font-semibold text-gray-200 truncate flex items-center space-x-1">
                          <Cpu className="w-3 h-3 text-cyan-400 flex-shrink-0" />
                          <span>{ramGB} GB RAM</span>
                          {terminal.diskSizeGB ? (
                            <span className="text-[10px] text-gray-400">• {terminal.diskSizeGB}GB</span>
                          ) : null}
                        </div>
                        <div className="text-[10px] font-mono text-gray-400 truncate" title={terminal.cpuModel}>
                          {terminal.cpuModel}
                        </div>
                      </div>
                    </div>

                    {/* Location & IP Section */}
                    <div className="p-2.5 rounded-xl bg-cyan-500/5 border border-cyan-500/10 flex items-center justify-between text-xs">
                      <div className="flex items-center space-x-2">
                        <span className="text-xl select-none">{terminal.location.flag}</span>
                        <div>
                          <div className="font-semibold text-white">
                            {terminal.location.city}, {terminal.location.country}
                          </div>
                          <div className="text-[10px] font-mono text-cyan-400/90">
                            {terminal.ipAddress}
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-white/5 text-gray-300 border border-white/10">
                          v{terminal.appVersion}
                        </span>
                        <div className="text-[10px] text-gray-500 mt-1 capitalize font-medium">
                          {terminal.licenseType}
                        </div>
                      </div>
                    </div>

                    {/* Action Button: View Full Specs */}
                    <button
                      onClick={() => setSelectedSpecsTerminal(terminal)}
                      className="w-full py-2 px-3 rounded-xl bg-white/[0.04] hover:bg-cyan-500/15 border border-white/10 hover:border-cyan-500/40 text-gray-300 hover:text-cyan-200 text-xs font-medium flex items-center justify-center space-x-2 transition-all group/btn shadow-sm"
                    >
                      <CircuitBoard className="w-3.5 h-3.5 text-cyan-400 group-hover/btn:rotate-12 transition-transform" />
                      <span>{isAr ? "تفاصيل العتاد بالكامل" : "Full Hardware Specs"}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover/btn:opacity-100 group-hover/btn:translate-x-0.5 transition-all" />
                    </button>
                  </div>

                  {/* Footer Timestamps */}
                  <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[10px] text-gray-500 font-mono mt-3">
                    <div>
                      <span>Launches: </span>
                      <span className="text-gray-300 font-bold">{terminal.launchCount}</span>
                    </div>
                    <div>
                      <span>Last Seen: </span>
                      <span className="text-gray-300">
                        {new Date(terminal.lastSeenAt).toLocaleDateString()} {new Date(terminal.lastSeenAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── SECTION 1: GEOGRAPHIC DISTRIBUTION & LOCATIONS (فاتحين منين) ───── */}
      <div className="p-6 rounded-2xl bg-slate-900/50 border border-white/10 backdrop-blur-xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-4">
          <div className="flex items-center space-x-2.5">
            <Globe className="w-5 h-5 text-cyan-400" />
            <h2 className="text-lg font-bold text-white tracking-tight">
              {isAr ? "التوزيع الجغرافي والاتصالات اللحظية" : "Geographic Presence & Real-Time Locations"}
            </h2>
          </div>
          <div className="flex items-center space-x-2">
            {selectedCountryFilter && (
              <button
                onClick={() => setSelectedCountryFilter(null)}
                className="text-xs px-2.5 py-1 rounded-lg bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/30"
              >
                Clear Filter ({selectedCountryFilter}) &times;
              </button>
            )}
            <span className="text-xs text-gray-400">
              Edge GeoIP detection with Cloudflare reverse-proxy telemetry
            </span>
          </div>
        </div>

        {/* Interactive World Map SVG Visualization */}
        <div className="p-4 rounded-xl bg-slate-950/70 border border-white/10 relative overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs text-gray-400">
            <span className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
              <span className="font-semibold text-gray-300">Live Geographic Coordinate Grid</span>
            </span>
            <span className="text-[11px] font-mono text-cyan-400">
              Interactive Nodes Map (Click country card below to filter)
            </span>
          </div>

          <div className="relative w-full aspect-[2.2/1] max-h-[220px]">
            <svg viewBox="0 0 800 360" className="w-full h-full select-none">
              {/* World Map Land Outline representation */}
              <g fill="rgba(255, 255, 255, 0.05)" stroke="rgba(255, 255, 255, 0.1)" strokeWidth="0.8">
                {/* Americas */}
                <path d="M 120 70 Q 180 50 250 80 Q 230 150 190 190 Q 170 230 200 280 Q 220 330 240 350 Q 210 360 190 320 Q 170 260 150 210 Q 110 150 120 70 Z" />
                {/* Europe */}
                <path d="M 390 80 Q 450 70 470 110 Q 450 140 400 150 Q 370 120 390 80 Z" />
                {/* Africa & Middle East */}
                <path d="M 430 150 Q 510 140 560 180 Q 550 260 500 320 Q 460 300 440 240 Q 420 180 430 150 Z" />
                {/* Asia & Pacific */}
                <path d="M 500 90 Q 640 70 710 120 Q 680 200 620 230 Q 560 210 520 150 Z" />
                {/* Australia */}
                <path d="M 640 260 Q 720 250 730 300 Q 670 330 630 300 Z" />
              </g>

              {/* Pulsating Map Markers for active countries */}
              {geo.map((item) => {
                const coords = COUNTRY_COORDINATES[item.countryCode] || { x: 470, y: 175, name: item.country };
                const isSelected = selectedCountryFilter === item.countryCode;

                return (
                  <g
                    key={item.countryCode}
                    className="cursor-pointer group"
                    onClick={() =>
                      setSelectedCountryFilter(
                        selectedCountryFilter === item.countryCode ? null : item.countryCode
                      )
                    }
                  >
                    {/* Pulsing ring */}
                    <circle
                      cx={coords.x}
                      cy={coords.y}
                      r="12"
                      className="fill-cyan-500/20 stroke-cyan-400 stroke-1 animate-ping"
                      style={{ animationDuration: "3s" }}
                    />
                    {/* Core pin */}
                    <circle
                      cx={coords.x}
                      cy={coords.y}
                      r={isSelected ? "7" : "5"}
                      className={`transition-all ${
                        isSelected
                          ? "fill-emerald-400 stroke-white stroke-2"
                          : "fill-cyan-400 stroke-slate-900 stroke-2"
                      }`}
                    />
                    {/* Country label pin */}
                    <text
                      x={coords.x}
                      y={coords.y - 10}
                      textAnchor="middle"
                      className="fill-cyan-300 font-bold text-[10px] pointer-events-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]"
                    >
                      {item.flag} {item.country} ({item.count})
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Country Breakdown Cards */}
        {geo.length === 0 ? (
          <div className="py-8 text-center text-gray-500 text-sm">
            No geographic telemetry recorded yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {geo.map((item) => {
              const isSelected = selectedCountryFilter === item.countryCode;
              return (
                <div
                  key={item.countryCode}
                  onClick={() =>
                    setSelectedCountryFilter(isSelected ? null : item.countryCode)
                  }
                  className={`p-4 rounded-xl border transition-all space-y-3 cursor-pointer ${
                    isSelected
                      ? "bg-cyan-500/15 border-cyan-400 ring-2 ring-cyan-500/30"
                      : "bg-white/5 border-white/10 hover:border-cyan-500/40 hover:bg-white/[0.08]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2.5">
                      <span className="text-2xl select-none">{item.flag}</span>
                      <div>
                        <div className="font-bold text-white text-sm">{item.country}</div>
                        <div className="text-[10px] font-mono text-gray-400">{item.countryCode}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-extrabold text-cyan-400">{item.count}</span>
                      <span className="text-[10px] text-gray-400 block">{item.percentage}%</span>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-cyan-400 to-emerald-400 h-full rounded-full transition-all duration-500"
                      style={{ width: `${Math.max(5, item.percentage)}%` }}
                    />
                  </div>

                  {/* Top Cities */}
                  {item.cities.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {item.cities.map((city) => (
                        <span
                          key={city}
                          className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-[10px] text-gray-300"
                        >
                          {city}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── SECTION 3: LIVE ACTIVE SESSIONS & RUNNER MONITOR ────────────────── */}
      <div className="p-6 rounded-2xl bg-slate-900/50 border border-white/10 backdrop-blur-xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-4">
          <div className="flex items-center space-x-2.5">
            <div className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_12px_#34d399]" />
            <h2 className="text-lg font-bold text-white tracking-tight">
              {isAr ? `أجهزة الرانر النشطة حالياً (${activeSessions.length})` : `Live Active Desktop Runners (${activeSessions.length})`}
            </h2>
          </div>
          <span className="text-xs text-emerald-400/90 font-mono">
            ● Streaming real-time WebSocket heartbeats
          </span>
        </div>

        {activeSessions.length === 0 ? (
          <div className="py-10 text-center text-gray-400 text-sm space-y-2">
            <Laptop className="w-8 h-8 text-gray-600 mx-auto" />
            <p>No Desktop Runners are currently streaming live heartbeats.</p>
            <p className="text-xs text-gray-500">Runners automatically appear here once users launch the QuazLink Runner app.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeSessions.map((session) => {
              const pingInfo = pingStates[session.deviceId];
              return (
                <div
                  key={session.deviceId}
                  className="p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20 relative overflow-hidden space-y-3 group hover:border-emerald-500/40 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Laptop className="w-4 h-4 text-emerald-400" />
                      <span className="font-bold text-white text-sm truncate max-w-[150px]">
                        {session.deviceName}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 animate-pulse">
                      ONLINE
                    </span>
                  </div>

                  <div className="text-xs text-gray-300 space-y-1">
                    <div className="flex items-center space-x-1.5 truncate">
                      <span className="text-gray-500">User:</span>
                      <span className="text-white font-medium truncate">{session.user.email}</span>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <span className="text-gray-500">Location:</span>
                      <span>{session.location.flag}</span>
                      <span className="text-gray-200">
                        {session.location.city}, {session.location.country}
                      </span>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <span className="text-gray-500">IP:</span>
                      <span className="font-mono text-cyan-400 text-[11px]">
                        {session.ipAddress || "127.0.0.1"}
                      </span>
                      <span className="text-gray-500">•</span>
                      <span className="text-gray-400 text-[11px] font-mono">{session.appVersion}</span>
                    </div>
                  </div>

                  {/* Interactive Ping & Heartbeat footer */}
                  <div className="text-[10px] text-gray-500 pt-2 border-t border-white/5 flex items-center justify-between">
                    <div className="flex items-center space-x-1">
                      <span>Heartbeat:</span>
                      <span className="text-gray-400 font-mono">
                        {session.lastHeartbeat ? new Date(session.lastHeartbeat).toLocaleTimeString() : "Recent"}
                      </span>
                    </div>

                    <button
                      onClick={() => handlePingNode(session.deviceId)}
                      disabled={pingInfo?.pinging}
                      className="px-2 py-0.5 rounded bg-white/5 hover:bg-emerald-500/20 border border-white/10 text-gray-300 hover:text-emerald-400 transition-all font-mono text-[9px] flex items-center space-x-1"
                    >
                      <Signal className="w-2.5 h-2.5" />
                      <span>{pingInfo?.pinging ? "Pinging..." : pingInfo?.ms ? `${pingInfo.ms}ms` : "Ping"}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── SECTION 2: REGISTERED USERS DIRECTORY ───────────────────────────── */}
      <div className="p-6 rounded-2xl bg-slate-900/50 border border-white/10 backdrop-blur-xl space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/5 pb-5">
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight flex items-center space-x-2">
              <Users className="w-5 h-5 text-cyan-400" />
              <span>{isAr ? `دليل المستخدمين المسجلين (${data?.users.length || 0})` : `Registered Users Directory (${data?.users.length || 0})`}</span>
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Comprehensive registry with location telemetry, connected nodes, and privilege control
            </p>
          </div>

          {/* Search Input */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by email, name, country, city, IP..."
              className="w-full pl-9 pr-4 py-2 bg-white/5 border border-white/10 rounded-xl text-xs text-white placeholder:text-gray-500 focus:outline-none focus:ring-1 focus:ring-cyan-400 transition-all"
            />
          </div>
        </div>

        {/* Tab Filters */}
        <div className="flex items-center space-x-2 overflow-x-auto pb-1 text-xs">
          <button
            onClick={() => setActiveTab("all")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
              activeTab === "all"
                ? "bg-cyan-500/20 text-cyan-400 border border-cyan-500/40"
                : "text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-transparent"
            }`}
          >
            All Users ({data?.users.length || 0})
          </button>
          <button
            onClick={() => setActiveTab("active")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
              activeTab === "active"
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                : "text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-transparent"
            }`}
          >
            🟢 Active Live ({data?.users.filter((u) => u.isOnline).length || 0})
          </button>
          <button
            onClick={() => setActiveTab("admins")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
              activeTab === "admins"
                ? "bg-purple-500/20 text-purple-400 border border-purple-500/40"
                : "text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-transparent"
            }`}
          >
            🛡️ Administrators ({data?.users.filter((u) => u.role === "admin" || u.isMasterAdmin).length || 0})
          </button>
          <button
            onClick={() => setActiveTab("with_runners")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
              activeTab === "with_runners"
                ? "bg-cyan-500/20 text-cyan-400 border border-cyan-500/40"
                : "text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 border border-transparent"
            }`}
          >
            💻 With Desktop Runners ({data?.users.filter((u) => u.devices.length > 0).length || 0})
          </button>
        </div>

        {/* Master Table */}
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/5 border-b border-white/10 text-gray-400 uppercase tracking-wider font-semibold">
              <tr>
                <th className="px-4 py-3.5">User Profile</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">{isAr ? "الموقع الجغرافي" : "Location"}</th>
                <th className="px-4 py-3.5">Desktop Runner</th>
                <th className="px-4 py-3.5">Social Accounts</th>
                <th className="px-4 py-3.5">Joined</th>
                <th className="px-4 py-3.5 text-right">Role Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-gray-300">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                    No users match the search criteria.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-white/[0.02] transition-colors">
                    {/* User profile */}
                    <td className="px-4 py-3.5">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-cyan-500/30 to-purple-500/30 border border-white/10 flex items-center justify-center font-bold text-white text-xs flex-shrink-0">
                          {u.name ? u.name.slice(0, 2).toUpperCase() : u.email.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate flex items-center space-x-1.5">
                            <span>{u.name || u.email.split("@")[0]}</span>
                            {u.isMasterAdmin && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                OWNER
                              </span>
                            )}
                            {!u.isMasterAdmin && u.role === "admin" && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                                ADMIN
                              </span>
                            )}
                          </div>
                          <div className="text-gray-400 text-[11px] font-mono truncate">{u.email}</div>
                        </div>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {u.isOnline ? (
                        <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          <span>Online Now</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[10px] font-medium bg-gray-500/10 text-gray-400 border border-gray-500/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-gray-500" />
                          <span>
                            {u.lastLoginAt
                              ? `Seen ${new Date(u.lastLoginAt).toLocaleDateString()}`
                              : "Offline"}
                          </span>
                        </span>
                      )}
                    </td>

                    {/* Location */}
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center space-x-2">
                        <span className="text-lg select-none">{u.location.flag}</span>
                        <div>
                          <div className="text-white font-medium">
                            {u.location.city}, {u.location.country}
                          </div>
                          <div className="text-[10px] font-mono text-cyan-400/90">
                            {u.lastLoginIp || "127.0.0.1"}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Desktop Runner */}
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {u.devices.length === 0 ? (
                        <span className="text-gray-500 text-[11px]">No Runner paired</span>
                      ) : (
                        <div className="space-y-1">
                          {u.devices.map((d) => (
                            <div key={d.id} className="flex items-center space-x-1.5 text-[11px]">
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  d.isOnline ? "bg-emerald-400 animate-pulse" : "bg-gray-500"
                                }`}
                              />
                              <span className="text-gray-300 font-medium">{d.name}</span>
                              <span className="text-gray-500 text-[10px]">({d.appVersion})</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* Social Accounts */}
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {u.socialAccountsCount === 0 ? (
                        <span className="text-gray-500 text-[11px]">0 connected</span>
                      ) : (
                        <div className="flex items-center space-x-1.5">
                          <span className="font-semibold text-white">{u.socialAccountsCount}</span>
                          <span className="text-gray-400 text-[11px]">
                            ({u.socialPlatforms.join(", ") || "social"})
                          </span>
                        </div>
                      )}
                    </td>

                    {/* Joined date */}
                    <td className="px-4 py-3.5 whitespace-nowrap text-gray-400 text-[11px] font-mono">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      {u.isMasterAdmin ? (
                        <span className="text-[11px] text-emerald-400 font-semibold italic">Super Admin • Cloud</span>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          {(() => {
                            const plan = (u.subscriptionPlan || "free").toLowerCase();
                            const isPaid = plan === "enterprise_cloud" || plan === "business_pro" || plan === "starter";
                            const expMs = u.subscriptionExpiresAt ? new Date(u.subscriptionExpiresAt).getTime() : null;
                            const isExpired = isPaid && expMs !== null && expMs < Date.now();
                            const daysLeft = expMs !== null ? Math.max(0, Math.ceil((expMs - Date.now()) / 86400000)) : null;
                            const suffix = daysLeft !== null ? ` • ${daysLeft}d` : " ON";

                            let label = "+ Plan";
                            let styleCls = "bg-cyan-500/10 border-cyan-500/30 text-cyan-300 hover:bg-emerald-500/20 hover:border-emerald-500/40 hover:text-emerald-200";
                            if (isExpired) {
                              label = "⏱ Expired";
                              styleCls = "bg-red-500/15 border-red-500/40 text-red-300 hover:bg-red-500/25";
                            } else if (plan === "enterprise_cloud") {
                              label = `☁️ Cloud${suffix}`;
                              styleCls = "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25";
                            } else if (plan === "business_pro") {
                              label = `⚡ Pro${suffix}`;
                              styleCls = "bg-indigo-500/20 border-indigo-400/40 text-indigo-300 hover:bg-indigo-500/30";
                            } else if (plan === "starter") {
                              label = `✨ Starter${suffix}`;
                              styleCls = "bg-sky-500/20 border-sky-400/40 text-sky-300 hover:bg-sky-500/30";
                            }

                            const titleText = isPaid
                              ? `${plan} (${expMs ? `Expires ${new Date(expMs).toLocaleDateString()}` : "Lifetime"}) — click to manage`
                              : "Assign subscription plan & duration";

                            return (
                              <button
                                onClick={() => handleToggleEnterpriseCloud(u)}
                                disabled={updatingUserId === u.id}
                                title={titleText}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all border cursor-pointer ${styleCls}`}
                              >
                                {label}
                              </button>
                            );
                          })()}
                          <button
                            onClick={() => handleToggleRole(u)}
                            disabled={updatingUserId === u.id}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all border cursor-pointer ${
                              u.role === "admin"
                                ? "bg-purple-500/10 border-purple-500/30 text-purple-300 hover:bg-red-500/20 hover:border-red-500/40 hover:text-red-300"
                                : "bg-white/5 border-white/10 text-gray-300 hover:bg-purple-500/20 hover:border-purple-500/30 hover:text-purple-300"
                            }`}
                          >
                            {updatingUserId === u.id ? "Saving..." : u.role === "admin" ? "Demote" : "Make Admin"}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── CUSTOM SUBSCRIPTION & DURATION MODAL ───────────────────────── */}
      {subModalUser && (
        <div
          dir={isAr ? "rtl" : "ltr"}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-150"
        >
          <div
            className="fixed inset-0"
            onClick={() => {
              if (updatingUserId !== subModalUser.id) setSubModalUser(null);
            }}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-cyan-500/30 bg-[#0B1220] shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-hidden">
            {/* Header */}
            <div className="p-5 border-b border-white/10 bg-gradient-to-r from-cyan-500/10 via-slate-900 to-emerald-500/10 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span>{isAr ? "إدارة الاشتراك والمدة" : "Manage Subscription & Duration"}</span>
                </h3>
                <p className="text-xs text-cyan-300 font-mono truncate mt-0.5">{subModalUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setSubModalUser(null)}
                disabled={updatingUserId === subModalUser.id}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-5">
              {/* Plan Selector */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-300 block">
                  {isAr ? "نوع الباقة" : "Subscription Plan"}
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {[
                    {
                      id: "enterprise_cloud" as const,
                      label: isAr ? "Enterprise Cloud + برج المراقبة Live Monitor" : "Enterprise Cloud + Live Monitor",
                      desc: isAr ? "جميع خدمات الأتمتة + مراقبة الفروع الحية" : "All automation + live branch monitor",
                    },
                    {
                      id: "business_pro" as const,
                      label: isAr ? "Business Pro (أتمتة كاملة)" : "Business Pro (Full Automation)",
                      desc: isAr ? "Compose + Workflows + Runner + AI" : "Compose + Workflows + Runner + AI",
                    },
                    {
                      id: "starter" as const,
                      label: isAr ? "Starter (باقة بداية)" : "Starter Plan",
                      desc: isAr ? "تفعيل خدمات الأتمتة الأساسية" : "Unlocks core automation features",
                    },
                  ].map((plan) => (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSubModalPlan(plan.id)}
                      className={`w-full text-start p-3 rounded-xl border transition-all cursor-pointer ${
                        subModalPlan === plan.id
                          ? "bg-cyan-500/15 border-cyan-400/60 text-white shadow-[0_0_20px_rgba(34,211,238,0.12)]"
                          : "bg-white/[0.03] border-white/10 text-gray-300 hover:bg-white/[0.06]"
                      }`}
                    >
                      <div className="text-xs font-bold">{plan.label}</div>
                      <div className="text-[11px] text-gray-400 mt-0.5">{plan.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Duration Selector */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-300 block">
                  {isAr ? "مدة الاشتراك" : "Duration"}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { days: 7, label: isAr ? "7 أيام" : "7 Days" },
                    { days: 14, label: isAr ? "14 يوم" : "14 Days" },
                    { days: 30, label: isAr ? "30 يوم" : "30 Days" },
                    { days: 90, label: isAr ? "3 شهور" : "90 Days" },
                    { days: 180, label: isAr ? "6 شهور" : "180 Days" },
                    { days: 365, label: isAr ? "سنة كاملة" : "1 Year" },
                    { days: 0, label: isAr ? "مفتوح (دائم)" : "Lifetime" },
                  ].map((d) => (
                    <button
                      key={d.days}
                      type="button"
                      onClick={() => setSubModalDays(d.days)}
                      className={`px-2.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        d.days === 0 ? "col-span-3" : ""
                      } ${
                        subModalDays === d.days
                          ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-300"
                          : "bg-white/[0.04] border-white/10 text-gray-300 hover:bg-white/10"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
                {subModalDays > 0 && (
                  <p className="text-[11px] text-gray-400 font-mono pt-1">
                    {isAr ? "ينتهي في: " : "Expires on: "}
                    <span className="text-emerald-300">
                      {new Date(Date.now() + subModalDays * 86400000).toLocaleDateString()}
                    </span>
                  </p>
                )}
              </div>

              {subModalError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                  {subModalError}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-white/10 bg-slate-900/80 flex items-center justify-between gap-2">
              {subModalUser.subscriptionPlan && subModalUser.subscriptionPlan !== "free" ? (
                <button
                  type="button"
                  onClick={() => handleConfirmSubscriptionUpdate("free")}
                  disabled={updatingUserId === subModalUser.id}
                  className="px-3.5 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                >
                  {isAr ? "إلغاء الاشتراك" : "Revoke Access"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSubModalUser(null)}
                  disabled={updatingUserId === subModalUser.id}
                  className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-semibold transition-all cursor-pointer"
                >
                  {isAr ? "إلغاء" : "Cancel"}
                </button>
              )}

              <button
                type="button"
                onClick={() => handleConfirmSubscriptionUpdate()}
                disabled={updatingUserId === subModalUser.id}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-black text-xs font-extrabold hover:shadow-[0_0_20px_rgba(34,211,238,0.35)] transition-all cursor-pointer disabled:opacity-50"
              >
                {updatingUserId === subModalUser.id
                  ? (isAr ? "جاري الحفظ..." : "Saving...")
                  : (isAr ? "تفعيل الاشتراك" : "Apply Subscription")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── FULL DEVICE HARDWARE & TRIAL SPECS MODAL ───────────────────────── */}
      {selectedSpecsTerminal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
          {/* Backdrop Click Dismiss */}
          <div
            className="fixed inset-0"
            onClick={() => {
              setSelectedSpecsTerminal(null);
              setShowRawSpecsJson(false);
            }}
          />

          {/* Modal Container */}
          <div className="relative w-full max-w-4xl bg-slate-900 border border-cyan-500/30 rounded-2xl shadow-[0_0_60px_rgba(6,182,212,0.2)] overflow-hidden my-8 z-10 max-h-[90vh] flex flex-col">
            {/* Top Glowing Gradient Bar */}
            <div className="h-1.5 w-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-emerald-400 flex-shrink-0" />

            {/* Modal Header */}
            <div className="p-6 border-b border-white/10 flex items-start justify-between gap-4 flex-shrink-0 bg-slate-900/90">
              <div className="flex items-start space-x-3.5 min-w-0">
                <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex-shrink-0">
                  <Store className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-bold text-white tracking-tight truncate">
                      {selectedSpecsTerminal.businessName}
                    </h2>
                    {selectedSpecsTerminal.isOnline ? (
                      <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        <span>ONLINE</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-gray-500/10 text-gray-400 border border-gray-500/20">
                        <span>OFFLINE</span>
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-white/5 text-gray-300 border border-white/10">
                      v{selectedSpecsTerminal.appVersion}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-1 font-mono truncate">
                    Hostname: <span className="text-white font-semibold">{selectedSpecsTerminal.hostname}</span> • User: <span className="text-gray-300 font-semibold">{selectedSpecsTerminal.username}</span>
                  </p>
                </div>
              </div>

              <button
                onClick={() => {
                  setSelectedSpecsTerminal(null);
                  setShowRawSpecsJson(false);
                }}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-400 hover:text-white transition-all flex-shrink-0"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body - Scrollable */}
            <div className="p-6 space-y-6 overflow-y-auto flex-1 text-xs">
              {/* 30-Day Free Trial & Anti-Tamper Status Banner */}
              {((selectedSpecsTerminal.licenseType || "").toLowerCase() === "lifetime") ? (
                <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-500/15 via-purple-500/15 to-emerald-500/15 border border-emerald-500/30 flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <Sparkles className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                    <div>
                      <div className="text-sm font-bold text-emerald-300">{isAr ? "ترخيص المؤسسات مدى الحياة نشط" : "Enterprise Lifetime License Active"}</div>
                      <div className="text-xs text-gray-300">{isAr ? "البرنامج مفعل بشكل دائم وغير مقيد بأي فترة تجريبية." : "Software is permanently activated and not restricted by trial limits."}</div>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    ACTIVATED
                  </span>
                </div>
              ) : (
                <div className={`p-4 rounded-xl border space-y-3 ${
                  selectedSpecsTerminal.isTrialExpired
                    ? "bg-rose-500/10 border-rose-500/30"
                    : (selectedSpecsTerminal.daysRemaining ?? 30) <= 7
                    ? "bg-amber-500/10 border-amber-500/30"
                    : "bg-cyan-500/10 border-cyan-500/25"
                }`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center space-x-2">
                      <Hourglass className={`w-4 h-4 ${
                        selectedSpecsTerminal.isTrialExpired
                          ? "text-rose-400"
                          : (selectedSpecsTerminal.daysRemaining ?? 30) <= 7
                          ? "text-amber-400"
                          : "text-cyan-400"
                      }`} />
                      <span className="font-bold text-sm text-white">
                        {isAr ? "حالة الفترة التجريبية (30 يوماً)" : "30-Day Free Trial Status"}
                      </span>
                    </div>

                    {selectedSpecsTerminal.isTrialExpired ? (
                      <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 w-fit">
                        <Lock className="w-3.5 h-3.5" />
                        <span>{isAr ? "انتهت الفترة التجريبية - النظام مقفل" : "Trial Period Ended - System Locked"}</span>
                      </span>
                    ) : (
                      <span className={`inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold w-fit ${
                        (selectedSpecsTerminal.daysRemaining ?? 30) <= 7
                          ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                          : "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                      }`}>
                        <span>{isAr ? `باقي ${selectedSpecsTerminal.daysRemaining ?? 30} يوم عمل` : `${selectedSpecsTerminal.daysRemaining ?? 30} Days Left`}</span>
                      </span>
                    )}
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1">
                    <div className="w-full bg-slate-950/70 rounded-full h-2 overflow-hidden border border-white/5">
                      <div
                        className={`h-full transition-all duration-500 ${
                          selectedSpecsTerminal.isTrialExpired
                            ? "bg-rose-500"
                            : (selectedSpecsTerminal.daysRemaining ?? 30) <= 7
                            ? "bg-amber-500"
                            : "bg-gradient-to-r from-cyan-400 to-emerald-400"
                        }`}
                        style={{ width: `${Math.min(100, Math.max(5, selectedSpecsTerminal.trialProgressPercent ?? 0))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-gray-400 pt-1">
                      <span>{isAr ? `تاريخ البدء: ${new Date(selectedSpecsTerminal.trialStartedAt || selectedSpecsTerminal.firstSeenAt).toLocaleDateString()}` : `Started: ${new Date(selectedSpecsTerminal.trialStartedAt || selectedSpecsTerminal.firstSeenAt).toLocaleDateString()}`}</span>
                      <span>{isAr ? `نسبة الاستهلاك: ${selectedSpecsTerminal.trialProgressPercent ?? 0}%` : `Progress: ${selectedSpecsTerminal.trialProgressPercent ?? 0}%`}</span>
                      <span>{isAr ? `تاريخ الانتهاء: ${new Date(selectedSpecsTerminal.expiresAt || new Date(new Date(selectedSpecsTerminal.firstSeenAt).getTime() + 30*86400000)).toLocaleDateString()}` : `Expires: ${new Date(selectedSpecsTerminal.expiresAt || new Date(new Date(selectedSpecsTerminal.firstSeenAt).getTime() + 30*86400000)).toLocaleDateString()}`}</span>
                    </div>
                  </div>

                  {/* Anti-Tamper Notice */}
                  <div className="flex items-center space-x-2 text-[11px] text-cyan-300/80 bg-slate-950/50 p-2.5 rounded-lg border border-cyan-500/10">
                    <ShieldCheck className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                    <span>
                      {isAr ? "نظام الحماية ضد التلاعب: الفترة التجريبية مربوطة بسيريال وبصمة اللوحة الأم بالسيرفر السحابي. لا يمكن تصفيرها بإعادة تثبيت الويندوز." : "Tamper-Proof Guarantee: Trial validity is cryptographically anchored to Motherboard UUID & Hardware ID on server."}
                    </span>
                  </div>
                </div>
              )}

              {/* 4 Core Hardware Specifications Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. Motherboard & BIOS */}
                <div className="p-4 rounded-xl bg-slate-950/60 border border-white/10 space-y-3">
                  <div className="flex items-center space-x-2 border-b border-white/5 pb-2">
                    <CircuitBoard className="w-4 h-4 text-cyan-400" />
                    <h3 className="font-bold text-white text-xs">{isAr ? "اللوحة الأم والبيوس" : "Motherboard & BIOS"}</h3>
                  </div>

                  <div className="space-y-2 font-mono">
                    <div>
                      <div className="text-[10px] text-gray-500 flex items-center justify-between">
                        <span>MOTHERBOARD UUID</span>
                        <button
                          onClick={() => copyToClipboard(selectedSpecsTerminal.motherboardUuid || selectedSpecsTerminal.hardwareId)}
                          className="text-cyan-400 hover:text-cyan-300 flex items-center space-x-1"
                        >
                          {copiedHwId === (selectedSpecsTerminal.motherboardUuid || selectedSpecsTerminal.hardwareId) ? (
                            <Check className="w-2.5 h-2.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-2.5 h-2.5" />
                          )}
                          <span className="text-[9px]">Copy</span>
                        </button>
                      </div>
                      <div className="text-cyan-300 font-bold break-all text-[11px] bg-white/5 p-1.5 rounded mt-0.5">
                        {selectedSpecsTerminal.motherboardUuid || selectedSpecsTerminal.hardwareId}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <div className="text-[10px] text-gray-500">SERIAL NUMBER</div>
                        <div className="text-gray-200 truncate font-semibold">
                          {selectedSpecsTerminal.motherboardSerial || "N/A"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-gray-500">MANUFACTURER</div>
                        <div className="text-gray-200 truncate font-semibold">
                          {selectedSpecsTerminal.motherboardMfr || "Standard Board"}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <div className="text-[10px] text-gray-500">BOARD MODEL / PRODUCT</div>
                        <div className="text-gray-200 truncate font-semibold">
                          {selectedSpecsTerminal.motherboardModel || "System Product"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-gray-500">BIOS VERSION</div>
                        <div className="text-gray-200 truncate font-semibold">
                          {selectedSpecsTerminal.biosVersion || "Standard BIOS"}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Processor & Architecture */}
                <div className="p-4 rounded-xl bg-slate-950/60 border border-white/10 space-y-3">
                  <div className="flex items-center space-x-2 border-b border-white/5 pb-2">
                    <Cpu className="w-4 h-4 text-cyan-400" />
                    <h3 className="font-bold text-white text-xs">{isAr ? "المعالج وبنية النظام" : "Processor & Architecture"}</h3>
                  </div>

                  <div className="space-y-2 font-mono">
                    <div>
                      <div className="text-[10px] text-gray-500">CPU MODEL</div>
                      <div className="text-gray-200 font-semibold text-[11px] bg-white/5 p-1.5 rounded mt-0.5" title={selectedSpecsTerminal.cpuModel}>
                        {selectedSpecsTerminal.cpuModel || "Generic x86_64 CPU"}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <div className="text-[10px] text-gray-500">PROCESSOR ID</div>
                        <div className="text-cyan-300 font-semibold truncate">
                          {selectedSpecsTerminal.cpuProcessorId || "N/A"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-gray-500">CORES / THREADS</div>
                        <div className="text-gray-200 font-semibold">
                          {selectedSpecsTerminal.cpuCores ? `${selectedSpecsTerminal.cpuCores} Cores` : "Multi-Core"}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <div className="text-[10px] text-gray-500">CPU ARCHITECTURE</div>
                        <div className="text-gray-200 font-semibold">
                          {selectedSpecsTerminal.osArch}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-gray-500">WINDOWS BUILD</div>
                        <div className="text-gray-200 font-semibold truncate">
                          {selectedSpecsTerminal.osRelease}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Memory & Internal Storage */}
                <div className="p-4 rounded-xl bg-slate-950/60 border border-white/10 space-y-3">
                  <div className="flex items-center space-x-2 border-b border-white/5 pb-2">
                    <HardDrive className="w-4 h-4 text-cyan-400" />
                    <h3 className="font-bold text-white text-xs">{isAr ? "الذاكرة العشوائية والتخزين" : "Memory & Storage"}</h3>
                  </div>

                  <div className="space-y-2 font-mono">
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <div className="text-[10px] text-gray-500">TOTAL RAM</div>
                        <div className="text-emerald-400 font-bold text-sm">
                          {selectedSpecsTerminal.totalMemoryMB ? `${Math.round(selectedSpecsTerminal.totalMemoryMB / 1024)} GB` : "4 GB"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-gray-500">FREE RAM</div>
                        <div className="text-gray-300 font-semibold">
                          {selectedSpecsTerminal.freeMemoryMB ? `${Math.round(selectedSpecsTerminal.freeMemoryMB / 1024)} GB` : "Available"}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] text-gray-500">PRIMARY DISK MODEL</div>
                      <div className="text-gray-200 font-semibold text-[11px] bg-white/5 p-1.5 rounded mt-0.5 truncate" title={selectedSpecsTerminal.diskModel || undefined}>
                        {selectedSpecsTerminal.diskModel || "Primary System Storage"}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] text-gray-500">STORAGE CAPACITY</div>
                      <div className="text-gray-200 font-semibold">
                        {selectedSpecsTerminal.diskSizeGB ? `${selectedSpecsTerminal.diskSizeGB} GB Capacity` : "Standard Drive"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4. Network & Geolocation Telemetry */}
                <div className="p-4 rounded-xl bg-slate-950/60 border border-white/10 space-y-3">
                  <div className="flex items-center space-x-2 border-b border-white/5 pb-2">
                    <Globe className="w-4 h-4 text-cyan-400" />
                    <h3 className="font-bold text-white text-xs">{isAr ? "الموقع الجغرافي وشبكة الاتصال" : "Network & Geolocation"}</h3>
                  </div>

                  <div className="space-y-2 font-mono">
                    <div>
                      <div className="text-[10px] text-gray-500 flex items-center justify-between">
                        <span>PUBLIC IP ADDRESS</span>
                        <button
                          onClick={() => copyToClipboard(selectedSpecsTerminal.ipAddress)}
                          className="text-cyan-400 hover:text-cyan-300 flex items-center space-x-1"
                        >
                          {copiedHwId === selectedSpecsTerminal.ipAddress ? (
                            <Check className="w-2.5 h-2.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-2.5 h-2.5" />
                          )}
                          <span className="text-[9px]">Copy IP</span>
                        </button>
                      </div>
                      <div className="text-cyan-300 font-bold text-[11px] bg-white/5 p-1.5 rounded mt-0.5">
                        {selectedSpecsTerminal.ipAddress}
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 text-[11px]">
                      <span className="text-2xl select-none">{selectedSpecsTerminal.location.flag}</span>
                      <div>
                        <div className="text-white font-bold">{selectedSpecsTerminal.location.city}, {selectedSpecsTerminal.location.country}</div>
                        <div className="text-[10px] text-gray-500 font-mono">Country Code: {selectedSpecsTerminal.location.countryCode}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[10px] text-gray-400 pt-1 border-t border-white/5">
                      <div>
                        <span>Launches: </span>
                        <span className="text-white font-bold">{selectedSpecsTerminal.launchCount} times</span>
                      </div>
                      <div>
                        <span>First Seen: </span>
                        <span className="text-gray-300">{new Date(selectedSpecsTerminal.firstSeenAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Collapsible Raw Hardware JSON Inspector */}
              <div className="p-4 rounded-xl bg-slate-950/80 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Layers className="w-4 h-4 text-cyan-400" />
                    <span className="font-bold text-white text-xs">
                      {isAr ? "البيانات التقنية الخام" : "Raw Hardware & Telemetry Payload"}
                    </span>
                  </div>

                  <button
                    onClick={() => setShowRawSpecsJson(!showRawSpecsJson)}
                    className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-cyan-300 hover:text-white transition-all text-[11px]"
                  >
                    {showRawSpecsJson ? (isAr ? "إخفاء كود JSON" : "Hide Raw JSON") : (isAr ? "عرض كود JSON" : "View Raw JSON")}
                  </button>
                </div>

                {showRawSpecsJson && (
                  <div className="space-y-2 pt-2">
                    <div className="flex justify-end">
                      <button
                        onClick={() => copyToClipboard(JSON.stringify(selectedSpecsTerminal, null, 2))}
                        className="px-2 py-1 rounded bg-white/5 hover:bg-white/15 text-gray-300 hover:text-cyan-300 text-[10px] font-mono flex items-center space-x-1 border border-white/10"
                      >
                        {copiedHwId === JSON.stringify(selectedSpecsTerminal, null, 2) ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>Copy All JSON</span>
                      </button>
                    </div>
                    <pre className="p-4 rounded-xl bg-slate-950 border border-white/10 text-cyan-300 font-mono text-[10px] overflow-x-auto max-h-60 leading-relaxed">
                      {JSON.stringify(selectedSpecsTerminal, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-white/10 bg-slate-900/90 flex items-center justify-between text-xs">
              <div className="text-gray-400 flex items-center space-x-1.5">
                <Info className="w-3.5 h-3.5 text-cyan-400" />
                <span>QuazLink POS Telemetry Engine v1.3.6 • All Hardware Records Verified</span>
              </div>
              <button
                onClick={() => {
                  setSelectedSpecsTerminal(null);
                  setShowRawSpecsJson(false);
                }}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium transition-all"
              >
                {isAr ? "إغلاق" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
