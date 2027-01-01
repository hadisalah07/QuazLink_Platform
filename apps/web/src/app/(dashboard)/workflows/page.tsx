"use client";

import * as React from "react";
import {
  Plus,
  Play,
  Workflow,
  Clock,
  CheckCircle2,
  Pause,
  ArrowRight,
  Zap,
  RefreshCw,
  Trash2,
  Pencil,
  X,
  AlertCircle,
  Loader2,
  Hash,
  Link2,
  Check,
  Sliders,
  Package,
  Shuffle,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import { useLanguage } from "@/context/LanguageContext";
import { BrandLogoPicker } from "@/components/compose/BrandLogoPicker";
import {
  getMe,
  getWorkflows,
  createWorkflow,
  updateWorkflow,
  deleteWorkflow,
  runWorkflowNow,
  resetWorkflowHistory,
  getCatalogs,
  getAccounts,
  type WorkflowItem,
  type Catalog,
  type Account,
  type AdCopyOptions,
} from "@/lib/api";
import { useLiveHub, type WorkflowLiveEvent } from "@/lib/useLiveHub";

type BooleanCopyOptionKey =
  | "includePrice"
  | "includeHashtags"
  | "includeEmojis"
  | "includeBullets"
  | "includeShippingCod"
  | "includeCta"
  | "includeUrgency"
  | "includeWebsiteLink"
  | "includeWhatsappChannel"
  | "includeCustomLink";

const DEFAULT_VIDEO_OPTIONS = {
  enabled: false,
  videoOnly: false,
  showBadge: true,
  showBrandHeader: true,
  showPrice: true,
  showDiscount: true,
  showFeatures: true,
  showCtaButton: true,
  showWebsite: true,
  showMusic: true,
  musicMood: "auto" as const,
  brandName: "",
  brandLogoUrl: "",
  ctaText: "",
  website: "",
  accentColor: "auto",
};

const DEFAULT_COPY_OPTIONS: Required<AdCopyOptions> = {
  includePrice: true,
  includeHashtags: true,
  includeEmojis: true,
  includeBullets: true,
  includeShippingCod: true,
  includeCta: true,
  includeUrgency: false,
  includeWebsiteLink: false,
  includeWhatsappChannel: false,
  includeCustomLink: false,
  length: "medium",
  fixedHashtags: "",
  websiteUrl: "",
  whatsappChannelUrl: "",
  customLinkLabel: "",
  customLinkUrl: "",
  videoOptions: DEFAULT_VIDEO_OPTIONS,
};

const PRESET_OPTIONS = [
  { key: "fb_ig_feed", labelAr: "Facebook & Instagram Feed (AIDA)", labelEn: "Facebook & Instagram Feed (AIDA)" },
  { key: "flash_sale", labelAr: "عرض خاطف وكمية محدودة (FOMO)", labelEn: "Flash Sale & Limited Stock (FOMO)" },
  { key: "tiktok_reels", labelAr: "سكريبت Reels / TikTok", labelEn: "TikTok & Reels Script" },
  { key: "b2b_wholesale", labelAr: "جملة وتجار (B2B)", labelEn: "B2B Wholesale" },
  { key: "whatsapp_direct", labelAr: "رسالة واتساب مباشرة", labelEn: "WhatsApp Direct Close" },
];

export default function WorkflowsPage() {
  const { isAr } = useLanguage();
  const [workflows, setWorkflows] = React.useState<WorkflowItem[]>([]);
  const [catalogs, setCatalogs] = React.useState<Catalog[]>([]);
  const [accounts, setAccounts] = React.useState<Account[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [filter, setFilter] = React.useState<"all" | "active" | "paused">("all");
  const [runningId, setRunningId] = React.useState<string | null>(null);
  const [liveRunningIds, setLiveRunningIds] = React.useState<Set<string>>(() => new Set());
  const [currentUserId, setCurrentUserId] = React.useState<string | undefined>(undefined);
  const [lastSyncedAt, setLastSyncedAt] = React.useState<Date | null>(null);
  const [nowMs, setNowMs] = React.useState<number>(() => Date.now());
  const [toast, setToast] = React.useState<{ type: "success" | "error"; text: string } | null>(null);
  const workflowsRef = React.useRef<WorkflowItem[]>(workflows);
  workflowsRef.current = workflows;
  const modalOpenRef = React.useRef(false);
  const syncInFlightRef = React.useRef(false);

  React.useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Poll every 2.5s only while a workflow is actively running so live step/frame % stays fresh
  const anyWorkflowRunning = Boolean(
    runningId || liveRunningIds.size > 0 || workflows.some((w) => w.isRunning)
  );
  React.useEffect(() => {
    if (!anyWorkflowRunning) return;
    const pollId = setInterval(() => {
      if (!syncInFlightRef.current) {
        getWorkflows(false)
          .then((wfs) => setWorkflows(wfs))
          .catch(() => {});
      }
    }, 2500);
    return () => clearInterval(pollId);
  }, [anyWorkflowRunning]);

  React.useEffect(() => {
    getMe()
      .then((u) => {
        if (u?.id) setCurrentUserId(u.id);
      })
      .catch(() => {});
  }, []);

  // Modal state
  const [modalOpen, setModalOpen] = React.useState(false);
  modalOpenRef.current = modalOpen;
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [formName, setFormName] = React.useState("");
  const [formDesc, setFormDesc] = React.useState("");
  const [formCatalogId, setFormCatalogId] = React.useState("");
  const [formAccountIds, setFormAccountIds] = React.useState<string[]>([]);
  const [formTargetDestinations, setFormTargetDestinations] = React.useState<Record<string, string>>({});
  const [formPresetKey, setFormPresetKey] = React.useState("fb_ig_feed");
  const [formSelectionMode, setFormSelectionMode] = React.useState<"rotate" | "random">("rotate");
  const [formScheduleType, setFormScheduleType] = React.useState<
    "daily" | "random_daily" | "interval" | "manual"
  >("daily");
  const [formScheduleTime, setFormScheduleTime] = React.useState("12:00");
  const [formRandomStart, setFormRandomStart] = React.useState("10:00");
  const [formRandomEnd, setFormRandomEnd] = React.useState("22:00");
  const [timeFormat, setTimeFormat] = React.useState<"12h" | "24h">("12h");
  const [formIntervalHours, setFormIntervalHours] = React.useState(6);

  React.useEffect(() => {
    try {
      const saved = localStorage.getItem("quazlink_wf_time_format_v1");
      if (saved === "12h" || saved === "24h") setTimeFormat(saved);
    } catch {}
  }, []);

  const updateTimeFormat = (fmt: "12h" | "24h") => {
    setTimeFormat(fmt);
    try {
      localStorage.setItem("quazlink_wf_time_format_v1", fmt);
    } catch {}
  };
  const [formCopyOptions, setFormCopyOptions] = React.useState<Required<AdCopyOptions>>(DEFAULT_COPY_OPTIONS);

  const showToast = React.useCallback((type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  }, []);

  const loadAll = React.useCallback(
    async (opts?: { silent?: boolean; freshCatalog?: boolean }) => {
      const silent = opts?.silent === true;
      const freshCatalog = opts?.freshCatalog === true;
      if (syncInFlightRef.current && silent) return;
      syncInFlightRef.current = true;
      if (!silent) {
        setRefreshing(true);
        if (workflowsRef.current.length === 0) setLoading(true);
      }
      try {
        const [wfs, cats, accs] = await Promise.all([
          getWorkflows(freshCatalog),
          silent ? Promise.resolve(null) : getCatalogs().catch(() => []),
          silent ? Promise.resolve(null) : getAccounts().catch(() => []),
        ]);
        setWorkflows(wfs);
        if (cats !== null) setCatalogs(cats);
        if (accs !== null) setAccounts(accs);
        setLiveRunningIds((prev) => {
          const next = new Set<string>();
          for (const w of wfs) {
            if (w.isRunning) next.add(w.id);
          }
          if (prev.size === next.size && Array.from(prev).every((id) => next.has(id))) {
            return prev;
          }
          return next;
        });
        setLastSyncedAt(new Date());
      } catch (e: any) {
        if (!silent) showToast("error", e.message || "Failed to load workflows");
      } finally {
        syncInFlightRef.current = false;
        setLoading(false);
        if (!silent) setRefreshing(false);
      }
    },
    [showToast]
  );

  React.useEffect(() => {
    void loadAll({ silent: false, freshCatalog: false });
  }, [loadAll]);

  const handleWorkflowLiveEvent = React.useCallback(
    (ev: WorkflowLiveEvent) => {
      if (ev.event === "started") {
        setLiveRunningIds((prev) => {
          const next = new Set(prev);
          next.add(ev.workflowId);
          return next;
        });
        return;
      }

      if (ev.event === "completed") {
        setLiveRunningIds((prev) => {
          const next = new Set(prev);
          next.delete(ev.workflowId);
          return next;
        });
        if (ev.trigger === "schedule") {
          showToast(
            "success",
            isAr
              ? `⚡ تم التشغيل التلقائي لـ "${ev.workflowName || "Workflow"}" — المنتج: ${ev.productTitle || ""}`
              : `⚡ Auto-published "${ev.workflowName || "Workflow"}" — Product: ${ev.productTitle || ""}`
          );
        }
        void loadAll({ silent: true, freshCatalog: false });
        return;
      }

      if (ev.event === "failed") {
        setLiveRunningIds((prev) => {
          const next = new Set(prev);
          next.delete(ev.workflowId);
          return next;
        });
        if (ev.trigger === "schedule") {
          showToast(
            "error",
            isAr
              ? `❌ فشل التشغيل التلقائي لـ "${ev.workflowName || "Workflow"}": ${ev.error || ""}`
              : `❌ Scheduled run failed for "${ev.workflowName || "Workflow"}": ${ev.error || ""}`
          );
        }
        void loadAll({ silent: true, freshCatalog: false });
        return;
      }

      void loadAll({ silent: true, freshCatalog: false });
    },
    [isAr, loadAll, showToast]
  );

  const { isConnected: isLiveConnected } = useLiveHub({
    userId: currentUserId,
    onWorkflowUpdate: handleWorkflowLiveEvent,
  });

  // Adaptive silent background sync (4s when a run is due/active, 15s steady) + instant sync on tab focus
  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const hasImminentOrRunning = () => {
      const now = Date.now();
      return workflowsRef.current.some((wf) => {
        if (!wf.active) return false;
        if (wf.isRunning) return true;
        if (wf.scheduleType === "manual") return false;
        if (wf.scheduleType === "interval") {
          const intervalSec = Math.max(15, wf.intervalMinutes || 60) * 60;
          const lastSec = wf.lastRunAt ? Math.floor(new Date(wf.lastRunAt).getTime() / 1000) : 0;
          const remaining = lastSec > 0 ? lastSec + intervalSec - Math.floor(now / 1000) : 0;
          return remaining <= 90;
        }
        if (wf.scheduleType === "random_daily") {
          const sched = wf.resolvedSchedule;
          if (!sched) return false;
          if (sched.isDueNow) return true;
          if (!sched.isToday) return false;
          const parts = new Intl.DateTimeFormat("en-GB", {
            timeZone: "Africa/Cairo",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          }).formatToParts(new Date(now));
          const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
          const minNow = (parseInt(get("hour"), 10) % 24) * 60 + parseInt(get("minute"), 10);
          const diff = minNow - sched.targetMinutes;
          return diff >= -2 && diff <= 6;
        }
        const parts = new Intl.DateTimeFormat("en-GB", {
          timeZone: "Africa/Cairo",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).formatToParts(new Date(now));
        const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
        const ymd = `${get("year")}-${get("month")}-${get("day")}`;
        const minNow = (parseInt(get("hour"), 10) % 24) * 60 + parseInt(get("minute"), 10);
        const [hhStr, mmStr] = String(wf.scheduleTime || "12:00").split(":");
        const targetMin = (parseInt(hhStr, 10) || 0) * 60 + (parseInt(mmStr, 10) || 0);
        const diff = minNow - targetMin;
        if (diff >= -2 && diff <= 6) {
          if (!wf.lastScheduledRunAt) return true;
          const lParts = new Intl.DateTimeFormat("en-GB", {
            timeZone: "Africa/Cairo",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          }).formatToParts(new Date(wf.lastScheduledRunAt));
          const lGet = (t: string) => lParts.find((p) => p.type === t)?.value || "00";
          const lYmd = `${lGet("year")}-${lGet("month")}-${lGet("day")}`;
          const lMin = (parseInt(lGet("hour"), 10) % 24) * 60 + parseInt(lGet("minute"), 10);
          return !(lYmd === ymd && lMin >= targetMin);
        }
        return false;
      });
    };

    const scheduleNext = () => {
      if (cancelled) return;
      const delay = hasImminentOrRunning() ? 4000 : 15000;
      timer = setTimeout(async () => {
        if (cancelled) return;
        if (typeof document !== "undefined" && !document.hidden && !modalOpenRef.current) {
          await loadAll({ silent: true, freshCatalog: false });
        }
        scheduleNext();
      }, delay);
    };

    scheduleNext();

    const onVisibilityChange = () => {
      if (typeof document !== "undefined" && !document.hidden && !modalOpenRef.current) {
        void loadAll({ silent: true, freshCatalog: false });
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [loadAll]);

  const openCreateModal = (template?: {
    name: string;
    desc: string;
    scheduleType: "daily" | "random_daily" | "interval" | "manual";
    scheduleTime?: string;
    intervalHours?: number;
    presetKey?: string;
  }) => {
    setEditingId(null);
    setFormName(template?.name || "");
    setFormDesc(template?.desc || "");
    setFormCatalogId(catalogs[0]?.id || "");
    const defaultAccs = accounts.filter((a) => a.status === "active").slice(0, 1);
    setFormAccountIds(defaultAccs.map((a) => a.id));
    const initDest: Record<string, string> = {};
    for (const acc of defaultAccs) {
      if (acc.destinations && acc.destinations.length > 0) {
        initDest[acc.id] = acc.destinations[0].url;
      }
    }
    setFormTargetDestinations(initDest);
    setFormPresetKey(template?.presetKey || "fb_ig_feed");
    setFormSelectionMode("rotate");
    setFormScheduleType(template?.scheduleType || "daily");
    setFormScheduleTime(template?.scheduleTime || "12:00");
    setFormRandomStart("10:00");
    setFormRandomEnd("22:00");
    setFormIntervalHours(template?.intervalHours || 6);
    setFormCopyOptions(DEFAULT_COPY_OPTIONS);
    setModalOpen(true);
  };

  const openEditModal = (wf: WorkflowItem) => {
    setEditingId(wf.id);
    setFormName(wf.name);
    setFormDesc(wf.description || "");
    setFormCatalogId(wf.catalogId);
    setFormAccountIds(wf.socialAccountIds || []);
    setFormTargetDestinations(wf.targetDestinations || {});
    setFormPresetKey(wf.presetKey || "fb_ig_feed");
    setFormSelectionMode(wf.selectionMode === "random" ? "random" : "rotate");
    setFormScheduleType(
      wf.scheduleType === "random_daily" ||
        wf.scheduleType === "interval" ||
        wf.scheduleType === "manual"
        ? wf.scheduleType
        : "daily"
    );
    if (wf.scheduleType === "random_daily" && /^\d{2}:\d{2}-\d{2}:\d{2}$/.test(wf.scheduleTime || "")) {
      const [s, e] = wf.scheduleTime.split("-");
      setFormRandomStart(s);
      setFormRandomEnd(e);
      setFormScheduleTime("12:00");
    } else {
      setFormScheduleTime(/^\d{2}:\d{2}$/.test(wf.scheduleTime || "") ? wf.scheduleTime : "12:00");
      setFormRandomStart("10:00");
      setFormRandomEnd("22:00");
    }
    setFormIntervalHours(Math.max(1, Math.round((wf.intervalMinutes || 360) / 60)));
    setFormCopyOptions({
      ...DEFAULT_COPY_OPTIONS,
      ...(wf.copyOptions || {}),
      videoOptions: {
        ...DEFAULT_VIDEO_OPTIONS,
        ...(wf.copyOptions?.videoOptions || {}),
      },
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      showToast("error", isAr ? "اكتب اسم الـ Workflow" : "Please enter a workflow name");
      return;
    }
    if (!formCatalogId) {
      showToast("error", isAr ? "اختر الكتالوج" : "Please select a catalog");
      return;
    }
    if (formAccountIds.length === 0) {
      showToast("error", isAr ? "اختر حساب واحد على الأقل للنشر" : "Select at least one social account");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: formName.trim(),
        description: formDesc.trim(),
        catalogId: formCatalogId,
        socialAccountIds: formAccountIds,
        targetDestinations: formTargetDestinations,
        presetKey: formPresetKey,
        selectionMode: formSelectionMode,
        scheduleType: formScheduleType,
        scheduleTime:
          formScheduleType === "random_daily"
            ? `${formRandomStart}-${formRandomEnd}`
            : formScheduleTime,
        intervalMinutes: Math.max(15, formIntervalHours * 60),
        copyOptions: formCopyOptions,
      };
      if (editingId) {
        const updated = await updateWorkflow(editingId, payload);
        setWorkflows((prev) => prev.map((w) => (w.id === editingId ? updated : w)));
        showToast("success", isAr ? "تم تحديث الـ Workflow بنجاح!" : "Workflow updated!");
      } else {
        const created = await createWorkflow({ ...payload, active: true });
        setWorkflows((prev) => [created, ...prev]);
        showToast("success", isAr ? "تم إنشاء الـ Workflow وتفعيله بنجاح!" : "Workflow created & activated!");
      }
      setModalOpen(false);
    } catch (err: any) {
      showToast("error", err.message || "Failed to save workflow");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (wf: WorkflowItem) => {
    try {
      const updated = await updateWorkflow(wf.id, { active: !wf.active });
      setWorkflows((prev) => prev.map((w) => (w.id === wf.id ? updated : w)));
      showToast(
        "success",
        updated.active
          ? isAr
            ? `تم تفعيل "${wf.name}"`
            : `Activated "${wf.name}"`
          : isAr
          ? `تم إيقاف "${wf.name}" مؤقتاً`
          : `Paused "${wf.name}"`
      );
    } catch (err: any) {
      showToast("error", err.message || "Failed to update status");
    }
  };

  const handleResetHistory = async (wf: WorkflowItem) => {
    try {
      const res = await resetWorkflowHistory(wf.id);
      showToast(
        "success",
        isAr
          ? `🔄 تم بدء دورة نشر جديدة (#${res.currentCycle}) لـ "${wf.name}" بدون تكرار`
          : `🔄 Started fresh cycle #${res.currentCycle} for "${wf.name}"`
      );
      await loadAll();
    } catch (err: any) {
      showToast("error", err.message || "Failed to reset cycle");
    }
  };

  const handleDelete = async (wf: WorkflowItem) => {
    if (!confirm(isAr ? `هل أنت متأكد من حذف "${wf.name}"؟` : `Delete "${wf.name}"?`)) return;
    try {
      await deleteWorkflow(wf.id);
      setWorkflows((prev) => prev.filter((w) => w.id !== wf.id));
      showToast("success", isAr ? "تم حذف الـ Workflow" : "Workflow deleted");
    } catch (err: any) {
      showToast("error", err.message || "Failed to delete");
    }
  };

  const handleRunNow = async (wf: WorkflowItem) => {
    setRunningId(wf.id);
    try {
      const res = await runWorkflowNow(wf.id);
      const dispatchedCount = res.jobs.filter((j) => j.dispatched).length;
      showToast(
        "success",
        isAr
          ? `✅ تم تشغيل "${wf.name}" — المنتج: ${res.productTitle} | أُرسل ${dispatchedCount}/${res.jobs.length} مهمة للرانر (${res.copySource})`
          : `✅ Triggered "${wf.name}" — Product: ${res.productTitle} | Dispatched ${dispatchedCount}/${res.jobs.length} job(s) (${res.copySource})`
      );
      await loadAll();
    } catch (err: any) {
      showToast("error", err.message || "Execution failed");
      await loadAll();
    } finally {
      setRunningId(null);
    }
  };

  const toggleAccount = (id: string) => {
    setFormAccountIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      const acc = accounts.find((a) => a.id === id);
      if (acc?.destinations && acc.destinations.length > 0 && !formTargetDestinations[id]) {
        setFormTargetDestinations((d) => ({ ...d, [id]: acc.destinations![0].url }));
      }
      return [...prev, id];
    });
  };

  const toggleCopyOption = (key: BooleanCopyOptionKey) => {
    setFormCopyOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const updateFixedLinkField = (
    field: "websiteUrl" | "whatsappChannelUrl" | "customLinkUrl",
    toggleKey: "includeWebsiteLink" | "includeWhatsappChannel" | "includeCustomLink",
    value: string
  ) => {
    setFormCopyOptions((prev) => ({
      ...prev,
      [field]: value,
      [toggleKey]: !prev[field].trim() && value.trim().length > 0 ? true : prev[toggleKey],
    }));
  };

  const filteredWorkflows = workflows.filter((w) => {
    if (filter === "active") return w.active;
    if (filter === "paused") return !w.active;
    return true;
  });

  const formatTimeForDisplay = (hhmm: string) => {
    const [hRaw, mRaw] = String(hhmm || "12:00").split(":");
    const h24 = Math.min(23, Math.max(0, parseInt(hRaw, 10) || 0));
    const min = Math.min(59, Math.max(0, parseInt(mRaw, 10) || 0));
    const pad = (n: number) => String(n).padStart(2, "0");
    if (timeFormat === "24h") {
      return `${pad(h24)}:${pad(min)}`;
    }
    const period = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${pad(h12)}:${pad(min)} ${period}`;
  };

  const formatSchedule = (wf: WorkflowItem) => {
    if (wf.scheduleType === "manual") return isAr ? "يدوي (عند الطلب)" : "Manual (On demand)";
    if (wf.scheduleType === "interval") {
      const hrs = Math.round((wf.intervalMinutes || 60) / 60);
      return isAr ? `كل ${hrs} ساعة تلقائياً` : `Every ${hrs} hour(s)`;
    }
    if (wf.scheduleType === "random_daily") {
      const parts = (wf.scheduleTime || "10:00-22:00").split("-");
      const winStart = formatTimeForDisplay(parts[0] || "10:00");
      const winEnd = formatTimeForDisplay(parts[1] || "22:00");
      const targetStr = wf.resolvedSchedule?.targetTime
        ? formatTimeForDisplay(wf.resolvedSchedule.targetTime)
        : null;
      const dayLabel = wf.resolvedSchedule?.isToday
        ? isAr ? "اليوم" : "Today"
        : isAr ? "غداً" : "Tomorrow";
      if (targetStr) {
        return isAr
          ? `🎲 عشوائي (${winStart}–${winEnd}) • ${dayLabel} ${targetStr}`
          : `🎲 Random (${winStart}–${winEnd}) • ${dayLabel} ${targetStr}`;
      }
      return isAr
        ? `🎲 عشوائي يومياً (${winStart}–${winEnd})`
        : `🎲 Random daily (${winStart}–${winEnd})`;
    }
    const displayTime = formatTimeForDisplay(wf.scheduleTime);
    return isAr ? `يومياً الساعة ${displayTime} (بتوقيت القاهرة)` : `Daily at ${displayTime} (Cairo)`;
  };

  const getCairoClockParts = (ms: number) => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(new Date(ms));
    const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
    const ymd = `${get("year")}-${get("month")}-${get("day")}`;
    const hour = parseInt(get("hour"), 10) % 24;
    const minute = parseInt(get("minute"), 10);
    const second = parseInt(get("second"), 10);
    return { ymd, minutesOfDay: hour * 60 + minute, second };
  };

  const getRemainingLabel = (wf: WorkflowItem): { text: string; isDueSoon: boolean } | null => {
    if (!wf.active || wf.scheduleType === "manual") return null;

    let remainingSec = 0;

    if (wf.scheduleType === "interval") {
      const intervalSec = Math.max(15, wf.intervalMinutes || 60) * 60;
      const lastSec = wf.lastRunAt ? Math.floor(new Date(wf.lastRunAt).getTime() / 1000) : 0;
      const nowSec = Math.floor(nowMs / 1000);
      remainingSec = lastSec > 0 ? Math.max(0, lastSec + intervalSec - nowSec) : 0;
    } else if (wf.scheduleType === "random_daily") {
      const sched = wf.resolvedSchedule;
      if (!sched) {
        return {
          text: isAr ? "🎲 وقت عشوائي يومي" : "🎲 Daily random time",
          isDueSoon: false,
        };
      }
      const cairo = getCairoClockParts(nowMs);
      const diffMin = cairo.minutesOfDay - sched.targetMinutes;
      if (sched.isToday && (sched.isDueNow || (diffMin >= 0 && diffMin <= 5))) {
        return {
          text: isAr ? "⚡ جاري التنفيذ خلال لحظات..." : "⚡ Firing within 60s...",
          isDueSoon: true,
        };
      }
      if (sched.isToday && cairo.minutesOfDay < sched.targetMinutes) {
        remainingSec = (sched.targetMinutes - cairo.minutesOfDay) * 60 - cairo.second;
      } else {
        remainingSec = (24 * 60 - cairo.minutesOfDay + sched.targetMinutes) * 60 - cairo.second;
      }
      remainingSec = Math.max(0, remainingSec);
    } else {
      const cairo = getCairoClockParts(nowMs);
      const [hhStr, mmStr] = String(wf.scheduleTime || "12:00").split(":");
      const targetMinutes = (parseInt(hhStr, 10) || 0) * 60 + (parseInt(mmStr, 10) || 0);
      const lastSched = wf.lastScheduledRunAt ? getCairoClockParts(new Date(wf.lastScheduledRunAt).getTime()) : null;
      const alreadyRanThisSlotToday =
        lastSched !== null &&
        lastSched.ymd === cairo.ymd &&
        lastSched.minutesOfDay >= targetMinutes;

      const diffMin = cairo.minutesOfDay - targetMinutes;
      if (!alreadyRanThisSlotToday && diffMin >= 0 && diffMin <= 5) {
        return {
          text: isAr ? "⚡ جاري التنفيذ خلال لحظات..." : "⚡ Firing within 60s...",
          isDueSoon: true,
        };
      }

      if (!alreadyRanThisSlotToday && cairo.minutesOfDay < targetMinutes) {
        remainingSec = (targetMinutes - cairo.minutesOfDay) * 60 - cairo.second;
      } else {
        remainingSec = (24 * 60 - cairo.minutesOfDay + targetMinutes) * 60 - cairo.second;
      }
      remainingSec = Math.max(0, remainingSec);
    }

    const hrs = Math.floor(remainingSec / 3600);
    const mins = Math.floor((remainingSec % 3600) / 60);
    const secs = remainingSec % 60;
    const pad = (n: number) => String(n).padStart(2, "0");
    const clock = `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;

    return {
      text: isAr ? `⏳ باقي للتشغيل: ${clock}` : `⏳ Next run in ${clock}`,
      isDueSoon: remainingSec <= 120,
    };
  };

  return (
    <div className="flex flex-col space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <Workflow className="w-8 h-8 text-[var(--color-quaz-cyan)]" />
            {isAr ? "الأتمتة التلقائية (Workflows)" : "Automated Workflows"}
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            {isAr
              ? "جدولة حقيقية للنشر التلقائي من الكتالوج باستخدام Gemini 3.8 Flash وإرساله مباشرةً للرانر."
              : "Real scheduled auto-publishing from your catalogs using Gemini 3.8 Flash & your Desktop Runner."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreateModal()}
          className="px-5 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-black font-bold rounded-xl hover:shadow-[0_0_25px_rgba(34,211,238,0.4)] transition-all flex items-center gap-2 cursor-pointer self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{isAr ? "إنشاء Workflow جديد" : "Create Workflow"}</span>
        </button>
      </div>

      {/* Toast */}
      {toast && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`p-4 rounded-xl border flex items-center gap-3 shadow-lg ${
            toast.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-rose-500/10 border-rose-500/30 text-rose-300"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          )}
          <span className="text-sm font-medium">{toast.text}</span>
        </motion.div>
      )}

      {/* Quick Templates */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() =>
            openCreateModal({
              name: isAr ? "نشر يومي تلقائي من الكتالوج" : "Daily Auto-Post from Catalog",
              desc: isAr
                ? "يسحب منتجاً يومياً بالترتيب، يكتب كابشن بالذكاء الاصطناعي، وينشره تلقائياً."
                : "Picks 1 product daily in order, writes AI copy, and publishes automatically.",
              scheduleType: "daily",
              scheduleTime: "12:00",
              presetKey: "fb_ig_feed",
            })
          }
          className="text-start p-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 hover:border-cyan-500/40 transition-all flex flex-col justify-between group cursor-pointer"
        >
          <div className="flex justify-between items-start mb-2 w-full">
            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              {isAr ? "الأكثر استخداماً" : "Popular"}
            </span>
            <ArrowRight className="w-4 h-4 text-gray-500 group-hover:text-cyan-400 transition-all" />
          </div>
          <h4 className="font-semibold text-sm text-white mb-1">
            {isAr ? "نشر يومي تلقائي من الكتالوج" : "Daily Auto-Post from Catalog"}
          </h4>
          <p className="text-xs text-gray-400">
            {isAr ? "منتج جديد كل يوم الساعة 12:00 مع الهاشتاجات الثابتة." : "1 product every day at 12:00 PM with your fixed hashtags."}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            openCreateModal({
              name: isAr ? "حملة عروض خاطفة كل 6 ساعات" : "Flash Offer Every 6 Hours",
              desc: isAr
                ? "ينشر عرضاً ترويجياً بأسلوب الاستعجال (FOMO) كل 6 ساعات."
                : "Publishes an urgent FOMO promo campaign every 6 hours.",
              scheduleType: "interval",
              intervalHours: 6,
              presetKey: "flash_sale",
            })
          }
          className="text-start p-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 hover:border-cyan-500/40 transition-all flex flex-col justify-between group cursor-pointer"
        >
          <div className="flex justify-between items-start mb-2 w-full">
            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
              {isAr ? "مجدول" : "Scheduled"}
            </span>
            <ArrowRight className="w-4 h-4 text-gray-500 group-hover:text-cyan-400 transition-all" />
          </div>
          <h4 className="font-semibold text-sm text-white mb-1">
            {isAr ? "حملة عروض خاطفة (كل 6 ساعات)" : "Flash Offer Campaign (6h)"}
          </h4>
          <p className="text-xs text-gray-400">
            {isAr ? "تدوير المنتجات تلقائياً لزيادة التفاعل والمبيعات." : "Auto-rotates catalog products for continuous engagement."}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            openCreateModal({
              name: isAr ? "نشر يدوي فوري (بضغطة زر)" : "1-Click On-Demand Publisher",
              desc: isAr
                ? "يختار منتجاً عشوائياً وينشره فقط عند الضغط على Run Now."
                : "Picks a random product and publishes whenever you click Run Now.",
              scheduleType: "manual",
              presetKey: "fb_ig_feed",
            })
          }
          className="text-start p-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 hover:border-cyan-500/40 transition-all flex flex-col justify-between group cursor-pointer"
        >
          <div className="flex justify-between items-start mb-2 w-full">
            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20">
              {isAr ? "عند الطلب" : "On Demand"}
            </span>
            <ArrowRight className="w-4 h-4 text-gray-500 group-hover:text-cyan-400 transition-all" />
          </div>
          <h4 className="font-semibold text-sm text-white mb-1">
            {isAr ? "نشر فوري عند الطلب" : "1-Click On-Demand Publisher"}
          </h4>
          <p className="text-xs text-gray-400">
            {isAr ? "بضغطة Run Now يولّد الكابشن والصور ويبعت للرانر فوراً." : "Instant AI copy + image + dispatch to your Runner."}
          </p>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <div className="flex items-center gap-2">
          {(["all", "active", "paused"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setFilter(t)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                filter === t
                  ? "bg-white/10 text-white border border-white/10 shadow-sm"
                  : "text-gray-400 hover:text-white hover:bg-white/5"
              }`}
            >
              {t === "all"
                ? `${isAr ? "الكل" : "All Workflows"} (${workflows.length})`
                : t === "active"
                ? isAr ? "النشطة" : "Active"
                : isAr ? "المتوقفة" : "Paused"}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
              isLiveConnected
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-cyan-500/10 border-cyan-500/30 text-cyan-300"
            }`}
            title={
              lastSyncedAt
                ? `${isAr ? "آخر تحديث:" : "Last synced:"} ${lastSyncedAt.toLocaleTimeString()}`
                : undefined
            }
          >
            <span className="relative flex h-2 w-2">
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  isLiveConnected ? "bg-emerald-400" : "bg-cyan-400"
                }`}
              />
              <span
                className={`relative inline-flex rounded-full h-2 w-2 ${
                  isLiveConnected ? "bg-emerald-400" : "bg-cyan-400"
                }`}
              />
            </span>
            <span>
              {isLiveConnected
                ? isAr ? "تحديث مباشر (Live)" : "Live Auto-Sync"
                : isAr ? "مزامنة تلقائية" : "Auto-Sync"}
            </span>
            {lastSyncedAt && (
              <span className="text-[10px] font-mono opacity-75 hidden sm:inline">
                • {lastSyncedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => void loadAll({ silent: false, freshCatalog: true })}
            className="text-xs text-gray-400 hover:text-white flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading || refreshing ? "animate-spin" : ""}`} />
            <span>{isAr ? "تحديث" : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* Workflows Grid */}
      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-gray-400 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
          <span>{isAr ? "جاري تحميل الـ Workflows..." : "Loading workflows..."}</span>
        </div>
      ) : filteredWorkflows.length === 0 ? (
        <div className="p-12 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-center space-y-3">
          <Workflow className="w-10 h-10 text-cyan-500/40 mx-auto" />
          <h3 className="text-base font-bold text-gray-200">
            {isAr ? "لا توجد Workflows بعد" : "No workflows yet"}
          </h3>
          <p className="text-xs text-gray-500 max-w-md mx-auto">
            {isAr
              ? "اضغط على «إنشاء Workflow جديد» أو اختر أحد القوالب بالأعلى لتفعيل النشر التلقائي الحقيقي."
              : "Click Create Workflow or pick one of the templates above to start real automated publishing."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredWorkflows.map((wf) => {
            const catName = catalogs.find((c) => c.id === wf.catalogId)?.name || wf.catalogId.slice(0, 8);
            const accNames = (wf.socialAccountIds || [])
              .map((id) => {
                const acc = accounts.find((a) => a.id === id);
                if (!acc) return null;
                const destUrl = wf.targetDestinations?.[id];
                const destMatch = destUrl && acc.destinations?.find((d) => d.url === destUrl);
                return destMatch ? `${acc.platform} (${destMatch.name})` : acc.platform;
              })
              .filter(Boolean);
            return (
              <SpotlightCard
                key={wf.id}
                className="p-6 rounded-2xl border border-white/10 bg-[var(--color-quaz-bg)] hover:border-cyan-500/30 transition-all flex flex-col justify-between space-y-5 group"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shrink-0">
                        <Zap className="w-5 h-5 text-cyan-400" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold text-cyan-400 uppercase tracking-wider block truncate">
                          {catName} • {accNames.join(" + ") || "No accounts"}
                        </span>
                        <h3 className="font-bold text-lg text-white truncate">{wf.name}</h3>
                      </div>
                    </div>

                    <button
                      onClick={() => handleToggleActive(wf)}
                      className={`px-3 py-1 text-xs font-semibold rounded-full border transition-colors flex items-center gap-1 cursor-pointer shrink-0 ${
                        wf.active
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                          : "bg-gray-500/10 border-gray-500/30 text-gray-400"
                      }`}
                    >
                      {wf.active ? <CheckCircle2 className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                      {wf.active ? (isAr ? "نشط" : "Active") : (isAr ? "متوقف" : "Paused")}
                    </button>
                  </div>

                  {wf.description && (
                    <p className="text-sm text-gray-400 leading-relaxed">{wf.description}</p>
                  )}

                  {(() => {
                    const isExecutingNow =
                      Boolean(wf.isRunning) || liveRunningIds.has(wf.id) || runningId === wf.id;
                    const liveStatus = (wf as any).liveStatus as
                      | { stage: string; percent?: number; updatedAt: number; logs?: string[] }
                      | null
                      | undefined;
                    const cd = isExecutingNow
                      ? {
                          text: liveStatus?.stage
                            ? `⚡ ${liveStatus.stage}${typeof liveStatus.percent === "number" ? ` (${liveStatus.percent}%)` : ""}`
                            : isAr
                            ? "⚡ جاري التنفيذ والنشر الآن..."
                            : "⚡ Executing & publishing now...",
                          isDueSoon: true,
                          percent: liveStatus?.percent,
                          logs: liveStatus?.logs || [],
                        }
                      : getRemainingLabel(wf);
                    const hasCycle = (wf.totalCatalogProducts || 0) > 0;
                    if (!cd && !hasCycle) return null;
                    return (
                      <div className="pt-1 flex flex-wrap items-center gap-2">
                        {cd && (
                          <div className="flex flex-col gap-1.5 w-full sm:w-auto sm:min-w-[290px]">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border ${
                                cd.isDueSoon
                                  ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                                  : "bg-cyan-500/10 border-cyan-500/30 text-cyan-300"
                              }`}
                            >
                              {cd.text}
                            </span>
                            {isExecutingNow && typeof (cd as any).percent === "number" && (
                              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                                <div
                                  className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
                                  style={{ width: `${Math.min(100, Math.max(5, (cd as any).percent))}%` }}
                                />
                              </div>
                            )}
                            {isExecutingNow && Array.isArray((cd as any).logs) && (cd as any).logs.length > 0 && (
                              <div className="rounded-lg bg-black/50 border border-white/10 px-2.5 py-1.5 font-mono text-[10px] text-gray-300 space-y-0.5 max-h-[96px] overflow-y-auto">
                                {(cd as any).logs.slice(-5).map((line: string, i: number) => (
                                  <div key={i} className="truncate opacity-90">
                                    {line}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                        {hasCycle && (
                          <span
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono border bg-purple-500/10 border-purple-500/30 text-purple-200"
                            title={
                              isAr
                                ? "تتبع ذكي بالصورة/الشكل: يمنع تكرار نفس الصورة بدون تجاهل الأشكال والألوان المختلفة حتى لو لها نفس الاسم أو الـ ID"
                                : "Visual/image-aware deduplication: prevents repeating the same product photo while keeping all distinct shapes/colors even with identical ID or title"
                            }
                          >
                            <span>
                              {isAr
                                ? `🛡️ منشور: ${wf.publishedCountInCycle || 0}/${wf.totalCatalogProducts} (دورة #${wf.currentCycle || 1})`
                                : `🛡️ Deduped: ${wf.publishedCountInCycle || 0}/${wf.totalCatalogProducts} (Cycle #${wf.currentCycle || 1})`}
                            </span>
                            {(wf.publishedCountInCycle || 0) > 0 && (
                              <button
                                type="button"
                                onClick={() => void handleResetHistory(wf)}
                                className="text-purple-300 hover:text-white underline text-[10px] cursor-pointer ml-1"
                                title={isAr ? "بدء دورة جديدة من الأول" : "Start new cycle"}
                              >
                                {isAr ? "تصفير" : "Reset"}
                              </button>
                            )}
                          </span>
                        )}
                      </div>
                    );
                  })()}

                  {/* Last Run Post Image & Next Run Queued Product */}
                  {(wf.lastProductSnapshot || wf.nextProduct) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      {wf.lastProductSnapshot && (
                        <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center gap-2.5 min-w-0">
                          {wf.lastProductSnapshot.imageUrl ? (
                            /\.mp4($|\?)/i.test(wf.lastProductSnapshot.imageUrl) ? (
                              <div className="relative w-11 h-11 rounded-lg overflow-hidden bg-black border border-amber-400/40 shrink-0">
                                <video
                                  src={`${wf.lastProductSnapshot.imageUrl}#t=0.5`}
                                  muted
                                  playsInline
                                  preload="metadata"
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute bottom-0 inset-x-0 bg-black/70 text-[8px] font-bold text-amber-300 text-center leading-tight">
                                  REEL
                                </span>
                              </div>
                            ) : (
                              <img
                                src={wf.lastProductSnapshot.imageUrl}
                                alt={wf.lastProductSnapshot.title || "Last post"}
                                className="w-11 h-11 rounded-lg object-cover bg-black/50 border border-white/10 shrink-0"
                              />
                            )
                          ) : (
                            <div className="w-11 h-11 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                              <Package className="w-4 h-4 text-gray-500" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
                              {isAr ? "آخر منشور" : "Last Run"}
                            </span>
                            <p className="text-xs font-semibold text-white truncate">
                              {wf.lastProductSnapshot.title || (isAr ? "منشور من الكتالوج" : "Catalog Post")}
                            </p>
                            {wf.lastProductSnapshot.price !== null && wf.lastProductSnapshot.price !== undefined && (
                              <span className="text-[10px] font-mono text-gray-400">
                                {wf.lastProductSnapshot.price} {wf.lastProductSnapshot.currency || "EGP"}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {wf.nextProduct && (
                        <div
                          className={`p-2.5 rounded-xl flex items-center gap-2.5 min-w-0 border ${
                            wf.nextProduct.isNewArrival
                              ? "bg-amber-500/[0.08] border-amber-400/40 shadow-[0_0_15px_rgba(251,191,36,0.12)]"
                              : "bg-cyan-500/[0.04] border-cyan-500/20"
                          }`}
                        >
                          {wf.nextProduct.mode === "random" && !wf.nextProduct.isNewArrival ? (
                            <>
                              <div className="w-11 h-11 rounded-lg bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center shrink-0">
                                <Shuffle className="w-4 h-4 text-cyan-400" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 block">
                                  {isAr ? "القادم (Next Run)" : "Up Next"}
                                </span>
                                <p className="text-xs font-semibold text-white truncate">
                                  {isAr
                                    ? `اختيار عشوائي (${wf.nextProduct.totalProducts} منتج)`
                                    : `Random (${wf.nextProduct.totalProducts} items)`}
                                </p>
                              </div>
                            </>
                          ) : (
                            <>
                              {wf.nextProduct.imageUrl ? (
                                <img
                                  src={wf.nextProduct.imageUrl}
                                  alt={wf.nextProduct.title || "Next product"}
                                  className={`w-11 h-11 rounded-lg object-cover bg-black/50 border shrink-0 ${
                                    wf.nextProduct.isNewArrival ? "border-amber-400/50" : "border-cyan-500/25"
                                  }`}
                                />
                              ) : (
                                <div className="w-11 h-11 rounded-lg bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center shrink-0">
                                  <Package className="w-4 h-4 text-cyan-400" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className={`text-[10px] font-bold uppercase tracking-wider ${
                                        wf.nextProduct.isNewArrival ? "text-amber-300" : "text-cyan-400"
                                      }`}
                                    >
                                      {wf.nextProduct.isNewArrival
                                        ? isAr ? "🆕 منتج جديد" : "🆕 New Up Next"
                                        : isAr ? "المنتج القادم" : "Up Next"}
                                    </span>
                                    {wf.nextProduct.isNewArrival && (wf.nextProduct.newArrivalsQueued || 0) > 1 && (
                                      <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-200 text-[9px] font-mono">
                                        +{((wf.nextProduct.newArrivalsQueued || 1) - 1)}
                                      </span>
                                    )}
                                  </div>
                                  {wf.nextProduct.index && wf.nextProduct.totalProducts && (
                                    <span className="text-[9px] font-mono text-gray-400">
                                      #{wf.nextProduct.index}/{wf.nextProduct.totalProducts}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs font-semibold text-white truncate">
                                  {wf.nextProduct.title}
                                </p>
                                {wf.nextProduct.price !== null && wf.nextProduct.price !== undefined && (
                                  <span className="text-[10px] font-mono text-cyan-300/80">
                                    {wf.nextProduct.price} {wf.nextProduct.currency || "EGP"}
                                  </span>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {wf.lastError && (
                    <div className="text-[11px] px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-300">
                      {wf.lastError}
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-gray-400">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-cyan-400/80" />
                      {formatSchedule(wf)}
                    </span>
                    <span className="text-gray-500">
                      {isAr ? `التشغيلات: ${wf.runCount}` : `Runs: ${wf.runCount}`}
                    </span>
                    {wf.lastRunAt && (
                      <span className="text-gray-500">
                        {isAr ? "آخر تشغيل: " : "Last: "}
                        {new Date(wf.lastRunAt).toLocaleString(isAr ? "ar-EG" : "en-US", {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => openEditModal(wf)}
                      className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 cursor-pointer"
                      title={isAr ? "تعديل" : "Edit"}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(wf)}
                      className="p-2 rounded-lg bg-white/5 hover:bg-rose-500/20 border border-white/10 text-gray-400 hover:text-rose-300 cursor-pointer"
                      title={isAr ? "حذف" : "Delete"}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleRunNow(wf)}
                      disabled={runningId === wf.id}
                      className="px-3.5 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-200 hover:bg-cyan-500/25 transition-all flex items-center gap-1.5 font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {runningId === wf.id ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                      <span>{runningId === wf.id ? (isAr ? "جاري..." : "Running...") : (isAr ? "تشغيل الآن" : "Run Now")}</span>
                    </button>
                  </div>
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
            <motion.form
              onSubmit={handleSave}
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="w-full max-w-2xl bg-[#090d16] border border-cyan-500/25 rounded-2xl shadow-2xl overflow-hidden my-auto"
            >
              <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Workflow className="w-4 h-4 text-cyan-400" />
                  <span>
                    {editingId
                      ? isAr ? "تعديل الـ Workflow" : "Edit Workflow"
                      : isAr ? "إنشاء Workflow تلقائي جديد" : "Create Automated Workflow"}
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-300">
                      {isAr ? "اسم الـ Workflow *" : "Workflow Name *"}
                    </label>
                    <input
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      required
                      placeholder={isAr ? "مثال: نشر يومي انستجرام" : "e.g. Daily Instagram Auto-Post"}
                      className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-sm text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-300">
                      {isAr ? "الكتالوج *" : "Catalog *"}
                    </label>
                    <select
                      value={formCatalogId}
                      onChange={(e) => setFormCatalogId(e.target.value)}
                      required
                      className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-sm text-white focus:outline-none focus:border-cyan-400"
                    >
                      {catalogs.length === 0 && (
                        <option value="">{isAr ? "لا توجد كتالوجات" : "No catalogs found"}</option>
                      )}
                      {catalogs.map((c) => (
                        <option key={c.id} value={c.id} className="bg-[#090d16]">
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-300">
                    {isAr ? "وصف مختصر (اختياري)" : "Description (optional)"}
                  </label>
                  <input
                    value={formDesc}
                    onChange={(e) => setFormDesc(e.target.value)}
                    placeholder={isAr ? "مثال: يسحب منتجاً كل يوم وينشره مع هاشتاجات البراند" : "Brief description..."}
                    className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>

                {/* Target Accounts */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-gray-300">
                    {isAr ? "حسابات النشر المستهدفة *" : "Target Social Accounts *"}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {accounts.length === 0 && (
                      <span className="text-xs text-gray-500">
                        {isAr ? "لا توجد حسابات مرتبطة بعد." : "No connected accounts yet."}
                      </span>
                    )}
                    {accounts.map((acc) => {
                      const selected = formAccountIds.includes(acc.id);
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => toggleAccount(acc.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                            selected
                              ? "bg-cyan-500/20 border-cyan-500/50 text-cyan-200"
                              : "bg-white/[0.03] border-white/10 text-gray-400 hover:text-gray-200"
                          }`}
                        >
                          <span className="capitalize">{acc.platform}</span>
                          {selected && <Check className="w-3 h-3 text-cyan-400" />}
                        </button>
                      );
                    })}
                  </div>

                  {/* Per-Account Destination (Profile vs Page / Group / Status) */}
                  {formAccountIds.map((accId) => {
                    const acc = accounts.find((a) => a.id === accId);
                    if (!acc || !acc.destinations || acc.destinations.length === 0) return null;
                    const currentDestUrl = formTargetDestinations[accId] || acc.destinations[0]?.url || "";
                    return (
                      <div key={accId} className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                        <label className="text-[11px] font-semibold text-cyan-300 flex items-center justify-between">
                          <span className="capitalize">
                            {acc.platform} — {isAr ? "وجهة النشر (بروفايل أو صفحة)" : "Post Destination (Profile vs Page)"}
                          </span>
                        </label>
                        <select
                          value={currentDestUrl}
                          onChange={(e) =>
                            setFormTargetDestinations((prev) => ({ ...prev, [accId]: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-400"
                        >
                          {acc.destinations.map((d, idx) => {
                            const isPage =
                              d.url.includes("facebook.com") &&
                              !d.url.endsWith("facebook.com/") &&
                              !d.url.endsWith("facebook.com");
                            const prefix =
                              acc.platform === "whatsapp"
                                ? d.url.includes("status")
                                  ? "[STATUS] "
                                  : "[CHAT] "
                                : acc.platform === "instagram"
                                ? "[FEED] "
                                : isPage
                                ? "[PAGE] "
                                : "[PROFILE] ";
                            return (
                              <option key={idx} value={d.url} className="bg-[#090d16]">
                                {`${prefix}${d.name}`}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    );
                  })}
                </div>

                {/* Schedule & Selection */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/10">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-300">
                      {isAr ? "الجدول الزمني" : "Schedule Type"}
                    </label>
                    <select
                      value={formScheduleType}
                      onChange={(e) => setFormScheduleType(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-400"
                    >
                      <option value="daily" className="bg-[#090d16]">{isAr ? "يومياً في ساعة محددة" : "Daily at time"}</option>
                      <option value="random_daily" className="bg-[#090d16]">{isAr ? "🎲 يومياً في وقت عشوائي" : "🎲 Daily Random Time"}</option>
                      <option value="interval" className="bg-[#090d16]">{isAr ? "كل عدد ساعات" : "Every X hours"}</option>
                      <option value="manual" className="bg-[#090d16]">{isAr ? "يدوي (Run Now فقط)" : "Manual only"}</option>
                    </select>
                  </div>

                  {formScheduleType === "random_daily" && (() => {
                    const renderCompactPicker = (
                      val: string,
                      onChange: (next: string) => void,
                      ariaPrefix: string
                    ) => {
                      const [hRaw, mRaw] = String(val || "10:00").split(":");
                      const h24 = Math.min(23, Math.max(0, parseInt(hRaw, 10) || 0));
                      const min = Math.min(59, Math.max(0, parseInt(mRaw, 10) || 0));
                      const pad = (n: number) => String(n).padStart(2, "0");
                      const period: "AM" | "PM" = h24 >= 12 ? "PM" : "AM";
                      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;

                      const set24 = (nh: number, nm: number) => onChange(`${pad(nh)}:${pad(nm)}`);
                      const set12 = (nh12: number, np: "AM" | "PM") => {
                        const base = nh12 % 12;
                        set24(np === "PM" ? base + 12 : base, min);
                      };

                      return (
                        <div
                          dir="ltr"
                          className="flex-1 px-2 py-1.5 rounded-lg bg-black/50 border border-white/10 focus-within:border-cyan-400 text-xs text-white flex items-center justify-center gap-0.5"
                        >
                          {timeFormat === "24h" ? (
                            <select
                              aria-label={`${ariaPrefix} Hour (24h)`}
                              value={h24}
                              onChange={(e) => set24(parseInt(e.target.value, 10) || 0, min)}
                              className="bg-transparent text-white font-mono text-[11px] focus:outline-none cursor-pointer"
                            >
                              {Array.from({ length: 24 }, (_, i) => (
                                <option key={i} value={i} className="bg-[#090d16]">
                                  {pad(i)}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <select
                              aria-label={`${ariaPrefix} Hour (12h)`}
                              value={h12}
                              onChange={(e) => set12(parseInt(e.target.value, 10) || 12, period)}
                              className="bg-transparent text-white font-mono text-[11px] focus:outline-none cursor-pointer"
                            >
                              {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                                <option key={h} value={h} className="bg-[#090d16]">
                                  {pad(h)}
                                </option>
                              ))}
                            </select>
                          )}
                          <span className="text-gray-400 font-mono">:</span>
                          <select
                            aria-label={`${ariaPrefix} Minute`}
                            value={min}
                            onChange={(e) => set24(h24, parseInt(e.target.value, 10) || 0)}
                            className="bg-transparent text-white font-mono text-[11px] focus:outline-none cursor-pointer"
                          >
                            {Array.from({ length: 60 }, (_, i) => (
                              <option key={i} value={i} className="bg-[#090d16]">
                                {pad(i)}
                              </option>
                            ))}
                          </select>
                          {timeFormat === "12h" && (
                            <button
                              type="button"
                              onClick={() => set12(h12, period === "AM" ? "PM" : "AM")}
                              className="ml-0.5 px-1 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-mono text-[9px] font-bold cursor-pointer"
                            >
                              {period}
                            </button>
                          )}
                        </div>
                      );
                    };

                    return (
                      <div className="space-y-1 sm:col-span-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-semibold text-gray-300">
                            {isAr ? "نطاق الوقت العشوائي (من — إلى)" : "Random Window (Cairo)"}
                          </label>
                          <div className="inline-flex items-center rounded-md bg-black/60 border border-white/10 p-0.5 text-[10px] font-bold">
                            <button
                              type="button"
                              onClick={() => updateTimeFormat("12h")}
                              className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer leading-none ${
                                timeFormat === "12h"
                                  ? "bg-cyan-500/25 text-cyan-300"
                                  : "text-gray-500 hover:text-gray-300"
                              }`}
                            >
                              12h
                            </button>
                            <button
                              type="button"
                              onClick={() => updateTimeFormat("24h")}
                              className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer leading-none ${
                                timeFormat === "24h"
                                  ? "bg-cyan-500/25 text-cyan-300"
                                  : "text-gray-500 hover:text-gray-300"
                              }`}
                            >
                              24h
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {renderCompactPicker(formRandomStart, setFormRandomStart, "Start")}
                          <span className="text-[11px] text-gray-400 font-semibold shrink-0">→</span>
                          {renderCompactPicker(formRandomEnd, setFormRandomEnd, "End")}
                        </div>
                        <p className="text-[10px] text-cyan-300/80">
                          {isAr
                            ? "🎲 هيختار كل يوم وقت عشوائي مختلف جوه الفترة دي تلقائياً."
                            : "🎲 Picks a fresh random time every day inside this window automatically."}
                        </p>
                      </div>
                    );
                  })()}

                  {formScheduleType === "daily" && (() => {
                    const [hRaw, mRaw] = String(formScheduleTime || "12:00").split(":");
                    const h24 = Math.min(23, Math.max(0, parseInt(hRaw, 10) || 0));
                    const min = Math.min(59, Math.max(0, parseInt(mRaw, 10) || 0));
                    const pad = (n: number) => String(n).padStart(2, "0");
                    const period: "AM" | "PM" = h24 >= 12 ? "PM" : "AM";
                    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;

                    const setTime24 = (newH24: number, newMin: number) => {
                      setFormScheduleTime(`${pad(newH24)}:${pad(newMin)}`);
                    };

                    const setHour12 = (newH12: number, newPeriod: "AM" | "PM") => {
                      const base = newH12 % 12;
                      const converted = newPeriod === "PM" ? base + 12 : base;
                      setTime24(converted, min);
                    };

                    return (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-semibold text-gray-300">
                            {isAr ? "الساعة (توقيت القاهرة)" : "Time (Cairo)"}
                          </label>
                          <div
                            className="inline-flex items-center rounded-md bg-black/60 border border-white/10 p-0.5 text-[10px] font-bold"
                            title={isAr ? "تبديل نظام الوقت (12 / 24 ساعة)" : "Toggle 12h / 24h time format"}
                          >
                            <button
                              type="button"
                              onClick={() => updateTimeFormat("12h")}
                              className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer leading-none ${
                                timeFormat === "12h"
                                  ? "bg-cyan-500/25 text-cyan-300"
                                  : "text-gray-500 hover:text-gray-300"
                              }`}
                            >
                              12h
                            </button>
                            <button
                              type="button"
                              onClick={() => updateTimeFormat("24h")}
                              className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer leading-none ${
                                timeFormat === "24h"
                                  ? "bg-cyan-500/25 text-cyan-300"
                                  : "text-gray-500 hover:text-gray-300"
                              }`}
                            >
                              24h
                            </button>
                          </div>
                        </div>

                        <div
                          dir="ltr"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 focus-within:border-cyan-400 text-xs text-white flex items-center justify-between gap-1"
                        >
                          <div className="flex items-center gap-1">
                            {timeFormat === "24h" ? (
                              <select
                                aria-label="Hour (24h)"
                                value={h24}
                                onChange={(e) => setTime24(parseInt(e.target.value, 10) || 0, min)}
                                className="bg-transparent text-white font-mono text-xs focus:outline-none cursor-pointer py-0.5"
                              >
                                {Array.from({ length: 24 }, (_, i) => (
                                  <option key={i} value={i} className="bg-[#090d16]">
                                    {pad(i)}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <select
                                aria-label="Hour (12h)"
                                value={h12}
                                onChange={(e) => setHour12(parseInt(e.target.value, 10) || 12, period)}
                                className="bg-transparent text-white font-mono text-xs focus:outline-none cursor-pointer py-0.5"
                              >
                                {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                                  <option key={h} value={h} className="bg-[#090d16]">
                                    {pad(h)}
                                  </option>
                                ))}
                              </select>
                            )}
                            <span className="text-gray-400 font-mono font-bold">:</span>
                            <select
                              aria-label="Minute"
                              value={min}
                              onChange={(e) => setTime24(h24, parseInt(e.target.value, 10) || 0)}
                              className="bg-transparent text-white font-mono text-xs focus:outline-none cursor-pointer py-0.5"
                            >
                              {Array.from({ length: 60 }, (_, i) => (
                                <option key={i} value={i} className="bg-[#090d16]">
                                  {pad(i)}
                                </option>
                              ))}
                            </select>

                            {timeFormat === "12h" && (
                              <button
                                type="button"
                                onClick={() => setHour12(h12, period === "AM" ? "PM" : "AM")}
                                className="ml-1 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-mono text-[10px] font-bold hover:bg-cyan-500/25 cursor-pointer"
                              >
                                {period}
                              </button>
                            )}
                          </div>
                          <Clock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        </div>
                      </div>
                    );
                  })()}

                  {formScheduleType === "interval" && (
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-gray-300">
                        {isAr ? "كل (ساعات)" : "Every (hours)"}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={168}
                        value={formIntervalHours}
                        onChange={(e) => setFormIntervalHours(Math.max(1, parseInt(e.target.value, 10) || 1))}
                        className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-gray-300">
                      {isAr ? "اختيار المنتج" : "Product Selection"}
                    </label>
                    <select
                      value={formSelectionMode}
                      onChange={(e) => setFormSelectionMode(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-400"
                    >
                      <option value="rotate" className="bg-[#090d16]">{isAr ? "بالدور (واحد ورا التاني)" : "Rotate in order"}</option>
                      <option value="random" className="bg-[#090d16]">{isAr ? "عشوائي" : "Random"}</option>
                    </select>
                  </div>
                </div>

                {/* Preset + Copy Options */}
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                      {isAr ? "إعدادات محتوى الإعلان (Gemini 3.8 Flash)" : "AI Ad Copy Settings (Gemini 3.8 Flash)"}
                    </span>
                    <select
                      value={formPresetKey}
                      onChange={(e) => setFormPresetKey(e.target.value)}
                      className="px-2.5 py-1 rounded-md bg-black/50 border border-white/10 text-[11px] text-cyan-300 focus:outline-none"
                    >
                      {PRESET_OPTIONS.map((p) => (
                        <option key={p.key} value={p.key} className="bg-[#090d16]">
                          {isAr ? p.labelAr : p.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {([
                      { key: "includePrice", icon: "💰", ar: "السعر", en: "Price" },
                      { key: "includeHashtags", icon: "#", ar: "هاشتاجات", en: "Hashtags" },
                      { key: "includeEmojis", icon: "✨", ar: "إيموجيز", en: "Emojis" },
                      { key: "includeBullets", icon: "•", ar: "نقاط", en: "Bullets" },
                      { key: "includeShippingCod", icon: "🚚", ar: "شحن ومعاينة", en: "Shipping" },
                      { key: "includeCta", icon: "📩", ar: "دعوة للطلب", en: "CTA" },
                      { key: "includeUrgency", icon: "🔥", ar: "عرض محدود", en: "Urgency" },
                      { key: "includeWebsiteLink", icon: "🌐", ar: "رابط الموقع", en: "Website Link" },
                      { key: "includeWhatsappChannel", icon: "📢", ar: "قناة واتساب", en: "WhatsApp Channel" },
                      { key: "includeCustomLink", icon: "🔗", ar: "رابط إضافي", en: "Extra Link" },
                    ] as const).map((item) => {
                      const active = formCopyOptions[item.key];
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => toggleCopyOption(item.key)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all flex items-center gap-1 cursor-pointer ${
                            active
                              ? "bg-cyan-500/15 border-cyan-500/50 text-cyan-200"
                              : "bg-white/[0.03] border-white/10 text-gray-400"
                          }`}
                        >
                          <span>{item.icon}</span>
                          <span>{isAr ? item.ar : item.en}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* 🎬 AI 10s Reel Video Options */}
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                          <span>🎬</span>
                          <span>{isAr ? "توليد فيديو إعلان Reel (10 ثواني بالذكاء الاصطناعي)" : "Generate 10s AI Reel Video"}</span>
                        </div>
                        <p className="text-[10px] text-amber-200/70 mt-0.5">
                          {isAr
                            ? "Gemini يكتب الهوك والمميزات ويختار اللون، وRemotion ينتج فيديو 1080×1920 عمودي تلقائياً"
                            : "Gemini writes hook, features & color; Remotion renders 1080×1920 MP4"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFormCopyOptions((prev) => ({
                            ...prev,
                            videoOptions: {
                              ...DEFAULT_VIDEO_OPTIONS,
                              ...(prev.videoOptions || {}),
                              enabled: !prev.videoOptions?.enabled,
                            },
                          }))
                        }
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer shrink-0 ${
                          formCopyOptions.videoOptions?.enabled
                            ? "bg-amber-500 text-black border-amber-400"
                            : "bg-white/[0.04] text-gray-300 border-white/15"
                        }`}
                      >
                        {formCopyOptions.videoOptions?.enabled
                          ? isAr ? "مفعّل ✓" : "ON ✓"
                          : isAr ? "تفعيل" : "Enable"}
                      </button>
                    </div>

                    {formCopyOptions.videoOptions?.enabled && (
                      <div className="space-y-2.5 pt-2 border-t border-amber-500/20">
                        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-black/30 border border-amber-500/25">
                          <div>
                            <div className="text-[11px] font-bold text-amber-100">
                              {isAr ? "🎯 وضع الريلز / الفيديو فقط (بدون صور عادية)" : "🎯 Reels / Video Only Mode (no regular photos)"}
                            </div>
                            <div className="text-[10px] text-amber-200/70">
                              {isAr
                                ? "عند التفعيل: ينشر الفيديو الـ MP4 فقط ولا يرفق صور المنتج العادية"
                                : "When enabled: publishes only the rendered MP4 Reel without regular product images"}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setFormCopyOptions((prev) => ({
                                ...prev,
                                videoOptions: {
                                  ...DEFAULT_VIDEO_OPTIONS,
                                  ...(prev.videoOptions || {}),
                                  videoOnly: !prev.videoOptions?.videoOnly,
                                },
                              }))
                            }
                            className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer shrink-0 ${
                              formCopyOptions.videoOptions?.videoOnly
                                ? "bg-emerald-500 text-black border-emerald-400"
                                : "bg-white/[0.04] text-gray-300 border-white/15"
                            }`}
                          >
                            {formCopyOptions.videoOptions?.videoOnly
                              ? isAr ? "فيديو فقط ✓" : "Video Only ✓"
                              : isAr ? "فيديو + صور" : "Video + Photos"}
                          </button>
                        </div>

                        <div className="text-[10px] font-semibold text-amber-200/90">
                          {isAr ? "تحكم في العناصر التي تظهر داخل الفيديو:" : "Toggle elements inside the video:"}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {([
                            { key: "showPrice", icon: "💰", ar: "إظهار السعر", en: "Show Price" },
                            { key: "showDiscount", icon: "🏷️", ar: "الخصم والسعر القديم", en: "Discount & Old Price" },
                            { key: "showFeatures", icon: "✨", ar: "شرائح المميزات", en: "Feature Chips" },
                            { key: "showBadge", icon: "🔥", ar: "الشارة العلوية", en: "Top Badge" },
                            { key: "showBrandHeader", icon: "🏬", ar: "اللوجو واسم المتجر", en: "Brand Header" },
                            { key: "showCtaButton", icon: "📩", ar: "زر الطلب (CTA)", en: "CTA Button" },
                            { key: "showWebsite", icon: "🌐", ar: "رابط الموقع", en: "Website URL" },
                          ] as const).map((opt) => {
                            const isOn = formCopyOptions.videoOptions?.[opt.key] !== false;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() =>
                                  setFormCopyOptions((prev) => ({
                                    ...prev,
                                    videoOptions: {
                                      ...DEFAULT_VIDEO_OPTIONS,
                                      ...(prev.videoOptions || {}),
                                      [opt.key]: !isOn,
                                    },
                                  }))
                                }
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all flex items-center gap-1 cursor-pointer ${
                                  isOn
                                    ? "bg-amber-500/20 border-amber-400/60 text-amber-100"
                                    : "bg-white/[0.03] border-white/10 text-gray-400"
                                }`}
                              >
                                <span>{opt.icon}</span>
                                <span>{isAr ? opt.ar : opt.en}</span>
                              </button>
                            );
                          })}
                        </div>

                        <BrandLogoPicker
                          enabled={Boolean(formCopyOptions.videoOptions?.brandLogoUrl)}
                          selectedLogoUrl={formCopyOptions.videoOptions?.brandLogoUrl || ""}
                          onToggleEnabled={(on) =>
                            setFormCopyOptions((prev) => ({
                              ...prev,
                              videoOptions: {
                                ...DEFAULT_VIDEO_OPTIONS,
                                ...(prev.videoOptions || {}),
                                brandLogoUrl: on ? (prev.videoOptions?.brandLogoUrl || "") : "",
                              },
                            }))
                          }
                          onSelectLogo={(dataUri) =>
                            setFormCopyOptions((prev) => ({
                              ...prev,
                              videoOptions: {
                                ...DEFAULT_VIDEO_OPTIONS,
                                ...(prev.videoOptions || {}),
                                brandLogoUrl: dataUri,
                              },
                            }))
                          }
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            value={formCopyOptions.videoOptions?.brandName || ""}
                            onChange={(e) =>
                              setFormCopyOptions((prev) => ({
                                ...prev,
                                videoOptions: {
                                  ...DEFAULT_VIDEO_OPTIONS,
                                  ...(prev.videoOptions || {}),
                                  brandName: e.target.value,
                                },
                              }))
                            }
                            placeholder={isAr ? "اسم المتجر (اختياري)" : "Brand name (optional)"}
                            className="bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-white placeholder-gray-500"
                          />
                          <input
                            value={formCopyOptions.videoOptions?.ctaText || ""}
                            onChange={(e) =>
                              setFormCopyOptions((prev) => ({
                                ...prev,
                                videoOptions: {
                                  ...DEFAULT_VIDEO_OPTIONS,
                                  ...(prev.videoOptions || {}),
                                  ctaText: e.target.value,
                                },
                              }))
                            }
                            placeholder={isAr ? "نص زر الطلب (اختياري)" : "CTA button text (optional)"}
                            className="bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-white placeholder-gray-500"
                          />
                          <select
                            value={formCopyOptions.videoOptions?.accentColor || "auto"}
                            onChange={(e) =>
                              setFormCopyOptions((prev) => ({
                                ...prev,
                                videoOptions: {
                                  ...DEFAULT_VIDEO_OPTIONS,
                                  ...(prev.videoOptions || {}),
                                  accentColor: e.target.value,
                                },
                              }))
                            }
                            className="bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-white"
                          >
                            <option value="auto">{isAr ? "لون تلقائي بالذكاء الاصطناعي" : "AI Auto Accent Color"}</option>
                            <option value="#f59e0b">{isAr ? "ذهبي دافئ (#f59e0b)" : "Warm Gold"}</option>
                            <option value="#10b981">{isAr ? "أخضر زمردي (#10b981)" : "Emerald"}</option>
                            <option value="#06b6d4">{isAr ? "أزرق سماوي (#06b6d4)" : "Cyan"}</option>
                            <option value="#ef4444">{isAr ? "أحمر عروض (#ef4444)" : "Sale Red"}</option>
                            <option value="#a855f7">{isAr ? "بنفسجي فاخر (#a855f7)" : "Luxury Purple"}</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-cyan-300 flex items-center gap-1">
                      <Hash className="w-3 h-3 text-cyan-400" />
                      {isAr ? "هاشتاجات ثابتة (أساسية في كل بوست)" : "Fixed Brand Hashtags (Always included)"}
                    </label>
                    <input
                      value={formCopyOptions.fixedHashtags}
                      onChange={(e) =>
                        setFormCopyOptions((prev) => ({ ...prev, fixedHashtags: e.target.value }))
                      }
                      placeholder="#HouseOfGlass #آل_عاشور #Hyalos"
                      className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>

                  {/* Fixed Links (Website, WhatsApp Channel, Extra Link) */}
                  <div className="space-y-2 pt-1.5 border-t border-white/5">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-semibold text-cyan-300 flex items-center gap-1">
                        <Link2 className="w-3 h-3 text-cyan-400" />
                        {isAr
                          ? "روابط ثابتة في البوست (تُنشر حسب تفعيل الزر بالأعلى)"
                          : "Fixed Post Links (Included when toggled ON above)"}
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-gray-400">
                            🌐 {isAr ? "رابط الموقع" : "Website URL"}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleCopyOption("includeWebsiteLink")}
                            className={`text-[9px] px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                              formCopyOptions.includeWebsiteLink
                                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                                : "bg-white/5 text-gray-500 border border-white/10"
                            }`}
                          >
                            {formCopyOptions.includeWebsiteLink
                              ? isAr ? "مفعّل" : "ON"
                              : isAr ? "متوقف" : "OFF"}
                          </button>
                        </div>
                        <input
                          type="text"
                          dir="ltr"
                          value={formCopyOptions.websiteUrl}
                          onChange={(e) =>
                            updateFixedLinkField("websiteUrl", "includeWebsiteLink", e.target.value)
                          }
                          placeholder="https://www.hg-alshour.online"
                          className={`w-full px-3 py-1.5 rounded-lg bg-black/50 border text-xs focus:outline-none focus:border-cyan-400 transition-opacity ${
                            formCopyOptions.includeWebsiteLink
                              ? "border-cyan-500/40 text-white"
                              : "border-white/10 text-gray-400 opacity-75"
                          }`}
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-gray-400">
                            📢 {isAr ? "رابط قناة الواتساب" : "WhatsApp Channel URL"}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleCopyOption("includeWhatsappChannel")}
                            className={`text-[9px] px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                              formCopyOptions.includeWhatsappChannel
                                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                                : "bg-white/5 text-gray-500 border border-white/10"
                            }`}
                          >
                            {formCopyOptions.includeWhatsappChannel
                              ? isAr ? "مفعّل" : "ON"
                              : isAr ? "متوقف" : "OFF"}
                          </button>
                        </div>
                        <input
                          type="text"
                          dir="ltr"
                          value={formCopyOptions.whatsappChannelUrl}
                          onChange={(e) =>
                            updateFixedLinkField(
                              "whatsappChannelUrl",
                              "includeWhatsappChannel",
                              e.target.value
                            )
                          }
                          placeholder="https://whatsapp.com/channel/..."
                          className={`w-full px-3 py-1.5 rounded-lg bg-black/50 border text-xs focus:outline-none focus:border-cyan-400 transition-opacity ${
                            formCopyOptions.includeWhatsappChannel
                              ? "border-cyan-500/40 text-white"
                              : "border-white/10 text-gray-400 opacity-75"
                          }`}
                        />
                      </div>
                    </div>

                    {(formCopyOptions.includeCustomLink || formCopyOptions.customLinkUrl.trim()) && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-0.5">
                        <input
                          type="text"
                          value={formCopyOptions.customLinkLabel}
                          onChange={(e) =>
                            setFormCopyOptions((prev) => ({
                              ...prev,
                              customLinkLabel: e.target.value,
                            }))
                          }
                          placeholder={isAr ? "اسم الرابط (مثال: الكتالوج)" : "Label (e.g. Catalog)"}
                          className="px-3 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-400"
                        />
                        <input
                          type="text"
                          dir="ltr"
                          value={formCopyOptions.customLinkUrl}
                          onChange={(e) =>
                            updateFixedLinkField("customLinkUrl", "includeCustomLink", e.target.value)
                          }
                          placeholder="https://..."
                          className={`sm:col-span-2 px-3 py-1.5 rounded-lg bg-black/50 border text-xs focus:outline-none focus:border-cyan-400 ${
                            formCopyOptions.includeCustomLink
                              ? "border-cyan-500/40 text-white"
                              : "border-white/10 text-gray-400 opacity-75"
                          }`}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-white/10 flex items-center justify-end gap-2 bg-black/30">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-medium cursor-pointer"
                >
                  {isAr ? "إلغاء" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-black font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingId ? (isAr ? "حفظ التعديلات" : "Save Changes") : (isAr ? "إنشاء وتفعيل" : "Create & Activate")}</span>
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
