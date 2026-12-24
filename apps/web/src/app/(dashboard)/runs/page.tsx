"use client";

import * as React from "react";
import {
  CheckCircle2,
  XCircle,
  Clock,
  ImageIcon,
  AlertTriangle,
  Zap,
  Search,
  RefreshCw,
  X,
  Copy,
  Check,
  ChevronDown,
  Phone,
  ExternalLink,
  MessageSquare,
  FileText,
  Calendar,
  Layers,
  ArrowUpRight,
  Hash,
  RotateCcw,
  PhoneOff
} from "lucide-react";
import { getJobs, screenshotUrl, retryJob, retryAllFailedJobs, type Job } from "@/lib/api";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/context/LanguageContext";

type UiStatus = "success" | "error" | "warn" | "running";

function toUiStatus(status: string): UiStatus {
  if (status === "prepared" || status === "completed" || status === "success") return "success";
  if (status === "failed" || status === "error") return "error";
  if (status === "posted_unconfirmed") return "warn";
  return "running";
}

function getProofImageSrc(job: Job): string {
  if (!job.screenshotUrl) return screenshotUrl(job.id);
  const src = job.screenshotUrl.trim();
  if (
    src.startsWith("data:") ||
    src.startsWith("http://") ||
    src.startsWith("https://") ||
    src.startsWith("/")
  ) {
    return src;
  }
  if (src.startsWith("/9j/")) {
    return `data:image/jpeg;base64,${src}`;
  }
  if (src.startsWith("iVBORw")) {
    return `data:image/png;base64,${src}`;
  }
  return screenshotUrl(job.id);
}

function extractPhone(targetUrl?: string | null, content?: string | null): string | null {
  if (targetUrl) {
    const match = targetUrl.match(/phone=(\d+)/i);
    if (match && match[1]) return match[1];
  }
  if (content) {
    const match = content.match(/(?:\+?20|0)?1[0125]\d{8}/);
    if (match && match[0]) return match[0];
  }
  return null;
}

function getTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getYesterdayStr(): string {
  const now = new Date();
  now.setDate(now.getDate() - 1);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatJobDate(dateStr: string): string {
  const date = new Date(dateStr);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function RunsPage() {
  const { isAr } = useLanguage();
  const [jobs, setJobs] = React.useState<Job[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<"all" | "completed" | "running" | "failed">("all");

  React.useEffect(() => {
    try {
      const f = new URLSearchParams(window.location.search).get("filter");
      if (f === "failed" || f === "completed" || f === "running" || f === "all") {
        setFilter(f);
      }
    } catch {}
  }, []);
  const [selectedDate, setSelectedDate] = React.useState<string>("");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [previewJob, setPreviewJob] = React.useState<Job | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [expandedJobIds, setExpandedJobIds] = React.useState<Set<string>>(new Set());
  const [retryingId, setRetryingId] = React.useState<string | null>(null);
  const [retrySuccessMsg, setRetrySuccessMsg] = React.useState<string | null>(null);
  const [resentJobIds, setResentJobIds] = React.useState<Set<string>>(new Set());
  const jobsRef = React.useRef(jobs);
  jobsRef.current = jobs;

  const toggleExpand = React.useCallback((id: string) => {
    setExpandedJobIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const refresh = React.useCallback(async (silent = false) => {
    if (!silent) setIsRefreshing(true);
    try {
      const data = await getJobs(200);
      data.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
      setJobs(data);
      setError(null);
    } catch (e: any) {
      if (!silent) setError(e.message);
    } finally {
      setIsLoading(false);
      if (!silent) setIsRefreshing(false);
    }
  }, []);

  const handleRetry = React.useCallback(async (jobId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setRetryingId(jobId);
    setError(null);
    setResentJobIds((prev) => new Set(prev).add(jobId));
    try {
      await retryJob(jobId);
      setRetrySuccessMsg(isAr ? `تمت جدولة إعادة إرسال المهمة #${jobId.slice(0, 8)} فوراً للرانر!` : `Job #${jobId.slice(0, 8)} scheduled for immediate retry!`);
      setTimeout(() => setRetrySuccessMsg(null), 4000);
      await refresh(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRetryingId(null);
    }
  }, [refresh]);

  const handleRetryAll = React.useCallback(async () => {
    setRetryingId("all");
    setError(null);
    try {
      const res = await retryAllFailedJobs();
      setRetrySuccessMsg(isAr ? `تمت إعادة جدولة ${res.count} مهمة فاشلة للإرسال فوراً!` : `${res.count} failed jobs scheduled for immediate retry!`);
      setTimeout(() => setRetrySuccessMsg(null), 4000);
      await refresh(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRetryingId(null);
    }
  }, [refresh]);

  React.useEffect(() => {
    let timer: NodeJS.Timeout;
    let isCancelled = false;

    async function cycle() {
      if (typeof document !== "undefined" && !document.hidden) {
        await refresh(true);
      }
      if (isCancelled) return;

      const now = Date.now();
      const hasActiveJob = jobsRef.current.some((j) => {
        const s = toUiStatus(j.status);
        const isRunning =
          s === "running" ||
          j.status === "connecting" ||
          j.status === "prepared" ||
          j.status === "pending" ||
          j.status === "dispatched";
        const isRecent = now - new Date(j.createdAt).getTime() < 120_000;
        return isRunning || isRecent;
      });

      // Ultra-fast 1.5s real-time pulse when jobs are running or recently started; 5s gentle pulse otherwise
      const delay = hasActiveJob ? 1500 : 5000;
      timer = setTimeout(cycle, delay);
    }

    cycle();

    const onWakeup = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        clearTimeout(timer);
        cycle();
      }
    };

    document.addEventListener("visibilitychange", onWakeup);
    window.addEventListener("focus", onWakeup);
    window.addEventListener("online", onWakeup);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onWakeup);
      window.removeEventListener("focus", onWakeup);
      window.removeEventListener("online", onWakeup);
    };
  }, [refresh]);

  const failedCount = jobs.filter((j) => toUiStatus(j.status) === "error").length;
  const hasActiveJobNow = jobs.some((j) => {
    const s = toUiStatus(j.status);
    return (
      s === "running" ||
      j.status === "connecting" ||
      j.status === "prepared" ||
      j.status === "pending" ||
      j.status === "dispatched"
    );
  });

  const filteredJobs = jobs.filter((j) => {
    const status = toUiStatus(j.status);
    if (filter === "completed" && status !== "success") return false;
    if (filter === "running" && status !== "running") return false;
    if (filter === "failed" && status !== "error" && status !== "warn") return false;

    // Date Filter (Local Date match)
    if (selectedDate) {
      const jobDate = formatJobDate(j.createdAt);
      if (jobDate !== selectedDate) return false;
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      const content = j.post?.content?.toLowerCase() || "";
      const id = j.id.toLowerCase();
      const target = j.targetUrl?.toLowerCase() || "";
      return content.includes(query) || id.includes(query) || target.includes(query);
    }
    return true;
  });

  function handleCopy(text: string, id: string, e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="flex flex-col space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <Zap className="w-8 h-8 text-[var(--color-quaz-cyan)]" />
            Execution Runs &amp; Audit Logs
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            Real-time monitoring of automated browser sessions, post preparing, and screenshot proofs.
          </p>
        </div>
        
        <div className="flex items-center flex-wrap gap-3">
          {/* Live Real-time Status Badge */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs shadow-inner">
            {hasActiveJobNow ? (
              <>
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-500"></span>
                </span>
                <span className="text-cyan-300 font-semibold flex items-center gap-1">
                  {isAr ? "مزامنة لحظية فورية (1.5s)" : "Instant Real-time Sync (1.5s)"}
                </span>
              </>
            ) : (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]"></span>
                <span className="text-gray-400 font-medium">{isAr ? "مراقبة حية نشطة (5s)" : "Active Live Monitor (5s)"}</span>
              </>
            )}
          </div>

          {failedCount > 0 && (
            <button
              onClick={handleRetryAll}
              disabled={retryingId === "all"}
              className="px-4 py-2 bg-amber-500/15 border border-amber-500/30 text-amber-300 rounded-xl hover:bg-amber-500/25 transition-all flex items-center gap-2 text-sm font-semibold cursor-pointer shadow-sm hover:shadow-[0_0_15px_rgba(245,158,11,0.25)] disabled:opacity-50"
            >
              <RotateCcw className={cn("w-4 h-4 text-amber-400", retryingId === "all" && "animate-spin")} />
              <span>{retryingId === "all" ? (isAr ? "جاري إعادة إرسال الكل..." : "Retrying all...") : (isAr ? `إعادة محاولة كل الفاشل (${failedCount})` : `Retry All Failed (${failedCount})`)}</span>
            </button>
          )}

          <button
            onClick={() => refresh(false)}
            disabled={isRefreshing}
            className="px-4 py-2 bg-white/5 border border-white/10 text-white rounded-xl hover:bg-white/10 transition-all flex items-center gap-2 text-sm font-medium cursor-pointer disabled:opacity-60"
            title={isAr ? "تحديث قائمة السجلات فوراً" : "Refresh logs list now"}
          >
            <RefreshCw className={cn("w-4 h-4 text-cyan-400", isRefreshing && "animate-spin")} />
            <span>{isRefreshing ? (isAr ? "جاري التحديث..." : "Refreshing...") : (isAr ? "تحديث السجلات" : "Refresh Logs")}</span>
          </button>
        </div>
      </div>

      {retrySuccessMsg && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-300 flex items-center justify-between">
          <span>{retrySuccessMsg}</span>
          <button onClick={() => setRetrySuccessMsg(null)} className="text-emerald-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-2">
        {/* Left: Status Filter Buttons */}
        <div className="flex items-center flex-wrap gap-2">
          {(["all", "completed", "running", "failed"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setFilter(t)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                filter === t
                  ? "bg-white/10 text-white border border-white/10 shadow-sm"
                  : "text-gray-400 hover:text-white hover:bg-white/5"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Right: Date Filter & Search */}
        <div className="flex items-center flex-wrap gap-2 sm:gap-3">
          {/* Quick Date Presets */}
          <div className="flex items-center bg-white/5 border border-white/10 rounded-xl p-0.5 gap-1">
            <button
              type="button"
              onClick={() => setSelectedDate("")}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                !selectedDate
                  ? "bg-white/10 text-white shadow-sm"
                  : "text-gray-400 hover:text-white hover:bg-white/5"
              }`}
            >
              All Dates
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(getTodayStr())}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                selectedDate === getTodayStr()
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 shadow-sm"
                  : "text-gray-400 hover:text-white hover:bg-white/5"
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(getYesterdayStr())}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                selectedDate === getYesterdayStr()
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 shadow-sm"
                  : "text-gray-400 hover:text-white hover:bg-white/5"
              }`}
            >
              Yesterday
            </button>
          </div>

          {/* Date Picker Input */}
          <div className="relative flex items-center">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:border-cyan-500/50 transition-colors [color-scheme:dark] cursor-pointer"
              title={isAr ? "اختر يوماً محدداً للفلترة" : "Pick a specific day to filter"}
            />
            {selectedDate && (
              <button
                type="button"
                onClick={() => setSelectedDate("")}
                className="ml-1.5 p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 cursor-pointer"
                title={isAr ? "إلغاء فلتر التاريخ (عرض الكل)" : "Clear date filter (View all)"}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by content, phone, or ID..."
              className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-4 py-1.5 text-xs text-white placeholder:text-gray-500 outline-none focus:border-cyan-500/50 transition-colors"
            />
          </div>
        </div>
      </div>

      {/* Table Container */}
      <SpotlightCard className="rounded-2xl border border-white/10 bg-[var(--color-quaz-bg)] overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-gray-400">
            <thead className="bg-white/5 border-b border-white/10 text-xs uppercase text-gray-400">
              <tr>
                <th className="px-6 py-4 font-semibold w-[40%]">Post Content &amp; Details</th>
                <th className="px-6 py-4 font-semibold w-[22%]">Execution Status</th>
                <th className="px-6 py-4 font-semibold w-[16%]">Timestamp</th>
                <th className="px-6 py-4 font-semibold text-right w-[22%]">Actions &amp; Proof</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {isLoading && jobs.length === 0 ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse border-b border-white/5">
                    <td className="px-6 py-5">
                      <div className="flex items-center gap-3">
                        <div className="w-6 h-6 rounded-lg bg-white/10 shrink-0"></div>
                        <div className="space-y-2 flex-1">
                          <div className="h-4 bg-white/10 rounded w-3/4"></div>
                          <div className="h-3 bg-white/5 rounded w-1/3"></div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-5">
                      <div className="h-5 bg-white/10 rounded-full w-24"></div>
                    </td>
                    <td className="px-6 py-5">
                      <div className="h-4 bg-white/5 rounded w-28"></div>
                    </td>
                    <td className="px-6 py-5 text-right">
                      <div className="h-8 bg-white/10 rounded-lg w-24 inline-block"></div>
                    </td>
                  </tr>
                ))
              ) : filteredJobs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center text-gray-500">
                    {selectedDate ? (
                      <div className="flex flex-col items-center justify-center gap-2">
                        <span>{isAr ? `لا توجد سجلات تشغيل في تاريخ (${selectedDate}).` : `No execution logs found on (${selectedDate}).`}</span>
                        <button
                          type="button"
                          onClick={() => setSelectedDate("")}
                          className="px-3 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-semibold hover:bg-cyan-500/20 cursor-pointer transition-colors"
                        >
                          {isAr ? "عرض جميع التواريخ" : "Show All Dates"}
                        </button>
                      </div>
                    ) : (
                      "No execution logs found. Go to Compose to launch your first automation!"
                    )}
                  </td>
                </tr>
              ) : (
                filteredJobs.map((job) => (
                  <RunRow
                    key={job.id}
                    job={job}
                    isExpanded={expandedJobIds.has(job.id)}
                    onToggleExpand={() => toggleExpand(job.id)}
                    onPreviewScreenshot={() => setPreviewJob(job)}
                    onCopy={handleCopy}
                    copiedId={copiedId}
                    onRetry={handleRetry}
                    isRetrying={retryingId === job.id || retryingId === "all"}
                    isResent={resentJobIds.has(job.id) || !!job.result?.includes("[RESENT]")}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </SpotlightCard>

      {/* Screenshot Lightbox Modal */}
      {previewJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-[var(--color-quaz-bg)] border border-white/10 rounded-2xl overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-white/10 flex justify-between items-center bg-white/5">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-cyan-400" />
                <h3 className="font-bold text-white text-sm">Execution Proof — Job #{previewJob.id.slice(0, 8)}</h3>
              </div>
              <button
                onClick={() => setPreviewJob(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex flex-col items-center justify-center bg-black/40">
              <img
                src={getProofImageSrc(previewJob)}
                alt="Execution Proof Screenshot"
                className="max-h-[70vh] rounded-xl border border-white/10 object-contain shadow-2xl"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RunRow({
  job,
  isExpanded,
  onToggleExpand,
  onPreviewScreenshot,
  onCopy,
  copiedId,
  onRetry,
  isRetrying,
  isResent,
}: {
  job: Job;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onPreviewScreenshot: () => void;
  onCopy: (text: string, id: string, e?: React.MouseEvent) => void;
  copiedId: string | null;
  onRetry: (id: string, e?: React.MouseEvent) => void;
  isRetrying: boolean;
  isResent: boolean;
}) {
  const { isAr } = useLanguage();
  const status = toUiStatus(job.status);
  const fullContent = job.post?.content || "";
  const preview = fullContent
    ? fullContent.slice(0, 65) + (fullContent.length > 65 ? "…" : "")
    : "(No text content)";

  const phone = extractPhone(job.targetUrl, fullContent);
  const isWhatsApp = job.socialAccount?.platform === "whatsapp" || !!phone || job.targetUrl?.includes("whatsapp");
  const isWhatsappless = !!job.result?.includes("[WHATSAPPLESS]");

  return (
    <>
      <tr
        onClick={onToggleExpand}
        className={cn(
          "transition-colors group cursor-pointer border-b border-white/5",
          isExpanded ? "bg-white/[0.04]" : "hover:bg-white/[0.02]"
        )}
      >
        {/* Cell 1: Content & Expand Toggle */}
        <td className="px-6 py-4 font-medium text-white" dir="auto">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand();
              }}
              aria-label={isExpanded ? "Collapse row details" : "Expand row details"}
              className="mt-0.5 p-1 rounded-lg bg-white/5 hover:bg-white/10 text-cyan-400 transition-transform duration-300"
            >
              <ChevronDown
                className={cn(
                  "w-4 h-4 transition-transform duration-300",
                  isExpanded && "rotate-180 text-cyan-300"
                )}
              />
            </button>

            <div className="flex flex-col space-y-1.5 min-w-0">
              <span className="truncate text-gray-200 text-sm font-medium hover:text-white transition-colors">
                {preview}
              </span>

              <div className="flex items-center flex-wrap gap-2 text-xs">
                <span className="text-[11px] font-mono text-gray-500">ID: {job.id.slice(0, 8)}...</span>
                
                <button
                  type="button"
                  onClick={(e) => onCopy(job.id, `id-${job.id}`, e)}
                  className="text-[10px] text-cyan-400 hover:text-cyan-300 hover:underline cursor-pointer flex items-center gap-1"
                >
                  {copiedId === `id-${job.id}` ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-400">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy ID</span>
                    </>
                  )}
                </button>

                {phone && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" dir="ltr">
                    <Phone className="w-2.5 h-2.5" />
                    +{phone}
                  </span>
                )}

                <span className="text-[11px] text-gray-500 group-hover:text-cyan-400/80 transition-colors">
                  {isExpanded ? (isAr ? "إخفاء التفاصيل ▲" : "Hide Details ▲") : (isAr ? "عرض التفاصيل الكاملة ▼" : "View Full Details ▼")}
                </span>
              </div>
            </div>
          </div>
        </td>

        {/* Cell 2: Status */}
        <td className="px-6 py-4">
          <div className="flex flex-col">
            <div className="flex items-center space-x-2 flex-wrap gap-1.5">
              {status === "success" && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
              {status === "error" && <XCircle className="w-4 h-4 text-red-400 shrink-0" />}
              {status === "warn" && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
              {status === "running" && <Clock className="w-4 h-4 text-blue-400 animate-pulse shrink-0" />}
              <span className="capitalize font-semibold text-xs text-gray-200">
                {job.status.replace(/_/g, " ")}
              </span>
              {isResent && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shadow-[0_0_8px_rgba(6,182,212,0.25)]">
                  <RotateCcw className="w-2.5 h-2.5 text-cyan-400" />
                  Resent
                </span>
              )}
              {isWhatsappless && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30 shadow-[0_0_8px_rgba(244,63,94,0.25)]"
                  title={isAr ? "هذا الرقم ليس لديه واتساب ومحفوظ في قائمة whatsappless لمدة شهر" : "This number has no WhatsApp account and is cached in whatsappless list for 30 days"}
                >
                  <PhoneOff className="w-2.5 h-2.5 text-rose-400" />
                  Whatsappless 🚫
                </span>
              )}
            </div>
            {status === "error" && job.result && (
              <div className="text-xs text-red-400/80 mt-1 max-w-xs leading-relaxed font-mono" dir="auto">
                {job.result.replace(/\[RESENT\]\s*/g, '')}
              </div>
            )}
            {status === "warn" && job.result && (
              <div className="text-xs text-amber-400/80 mt-1 max-w-xs leading-relaxed font-mono" dir="auto">
                {job.result.replace(/\[RESENT\]\s*/g, '')}
              </div>
            )}
          </div>
        </td>

        {/* Cell 3: Timestamp */}
        <td className="px-6 py-4 text-xs text-gray-400 whitespace-nowrap">
          {new Date(job.createdAt).toLocaleString()}
        </td>

        {/* Cell 4: View Proof & Resend Action Button */}
        <td className="px-6 py-4 text-right">
          <div className="flex items-center justify-end gap-2 flex-wrap">
            {/* Universal Resend Button for ALL operations */}
            <button
              type="button"
              onClick={(e) => onRetry(job.id, e)}
              disabled={isRetrying || status === "running"}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all border shadow-sm disabled:opacity-50 disabled:cursor-not-allowed",
                isResent
                  ? "bg-cyan-500/15 border-cyan-500/35 text-cyan-300 hover:bg-cyan-500/25 hover:shadow-[0_0_12px_rgba(6,182,212,0.25)]"
                  : status === "error"
                  ? "bg-amber-500/10 border-amber-500/20 text-amber-400 hover:bg-amber-500/20 shadow-sm hover:shadow-[0_0_12px_rgba(245,158,11,0.2)]"
                  : "bg-white/5 border-white/10 text-gray-300 hover:text-white hover:bg-white/10 hover:border-white/20"
              )}
              title={isResent ? (isAr ? "تمت إعادة إرسال هذه العملية سابقاً — اضغط للمحاولة مجدداً" : "Already resent — click to retry again") : (isAr ? "إعادة إرسال هذه العملية الآن للرانر" : "Resend this task to runner now")}
            >
              <RotateCcw className={cn("w-3.5 h-3.5", isRetrying ? "animate-spin text-cyan-400" : isResent ? "text-cyan-400" : "text-gray-400")} />
              <span>
                {isRetrying
                  ? (isAr ? "جاري..." : "Retrying...")
                  : isResent
                  ? "Resent 🔄"
                  : "Resend"}
              </span>
            </button>

            {job.screenshotUrl ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPreviewScreenshot();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 hover:bg-cyan-500/20 transition-all text-xs font-semibold cursor-pointer shadow-sm hover:shadow-[0_0_12px_rgba(6,182,212,0.2)]"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>View Proof</span>
              </button>
            ) : status !== "error" ? (
              <span className="text-gray-600 text-xs">—</span>
            ) : null}
          </div>
        </td>
      </tr>

      {/* Expanded Details Drawer */}
      {isExpanded && (
        <tr className="bg-white/[0.015] border-b border-white/10">
          <td colSpan={4} className="p-4 sm:p-6" dir="rtl">
            <div className="bg-slate-900/90 border border-white/10 rounded-2xl p-5 md:p-6 shadow-2xl space-y-5 text-right relative overflow-hidden">
              {/* Top Accent Line */}
              <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />

              {/* Header Badges Grid */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-bold flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    {isAr ? "تفاصيل المهمة بالكامل" : "Task Execution Details"}
                  </span>

                  {isWhatsApp && (
                    <span className="px-3 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" />
                      {isAr ? "إرسال واتساب (WhatsApp Web)" : "WhatsApp Web Dispatch"}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs font-mono text-gray-400">
                  <Calendar className="w-3.5 h-3.5 text-gray-500" />
                  <span>{isAr ? `تاريخ الإنشاء: ${new Date(job.createdAt).toLocaleString("ar-EG")}` : `Created: ${new Date(job.createdAt).toLocaleString()}`}</span>
                  {job.completedAt && (
                    <span className="text-emerald-400/90">
                      {isAr ? `• اكتملت: ${new Date(job.completedAt).toLocaleTimeString("ar-EG")}` : `• Completed: ${new Date(job.completedAt).toLocaleTimeString()}`}
                    </span>
                  )}
                </div>
              </div>

              {/* Recipient & Meta Section */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {/* Phone / Target */}
                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/5 space-y-1.5">
                  <span className="text-gray-400 font-medium flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-emerald-400" />
                    {isAr ? "المستلم / رقم الواتساب:" : "Recipient / WhatsApp Number:"}
                  </span>
                  {phone ? (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-emerald-300 font-mono text-sm font-bold tracking-wide" dir="ltr">
                        +{phone}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => onCopy(phone, `phone-${job.id}`, e)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          {copiedId === `phone-${job.id}` ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>{isAr ? "تم النسخ!" : "Copied!"}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>{isAr ? "نسخ الرقم" : "Copy Number"}</span>
                            </>
                          )}
                        </button>
                        <a
                          href={`https://web.whatsapp.com/send?phone=${phone}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-cyan-300 text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>{isAr ? "فتح الشات" : "Open Chat"}</span>
                        </a>
                      </div>
                    </div>
                  ) : (
                    <p className="text-gray-300 font-mono break-all pt-1" dir="ltr">
                      {job.targetUrl || (isAr ? "نشر تلقائي على الحساب" : "Auto-publish on account")}
                    </p>
                  )}
                </div>

                {/* Full Job ID */}
                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/5 space-y-1.5">
                  <span className="text-gray-400 font-medium flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-cyan-400" />
                    {isAr ? "المعرف الفريد للمهمة (UUID):" : "Job UUID:"}
                  </span>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-gray-300 font-mono text-xs break-all" dir="ltr">
                      {job.id}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => onCopy(job.id, `fullid-${job.id}`, e)}
                      className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-cyan-300 text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer flex-shrink-0"
                    >
                      {copiedId === `fullid-${job.id}` ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>{isAr ? "تم!" : "Copied!"}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>{isAr ? "نسخ" : "Copy"}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Full Content Body */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
                    <MessageSquare className="w-4 h-4 text-cyan-400" />
                    {isAr ? "محتوى الرسالة / الفاتورة بالكامل:" : "Full Message / Invoice Content:"}
                  </span>
                  {fullContent && (
                    <button
                      type="button"
                      onClick={(e) => onCopy(fullContent, `content-${job.id}`, e)}
                      className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      {copiedId === `content-${job.id}` ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400">{isAr ? "تم نسخ النص بالكامل!" : "Full text copied!"}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>{isAr ? "نسخ النص كاملاً" : "Copy Full Text"}</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div
                  className="p-4 rounded-xl bg-black/50 border border-white/10 text-sm text-gray-100 font-sans leading-relaxed whitespace-pre-wrap select-text max-h-96 overflow-y-auto shadow-inner"
                  dir="auto"
                >
                  {fullContent || (
                    <span className="text-gray-500 italic">{isAr ? "لا يوجد محتوى نصي مسجل لهذه المهمة." : "No text payload recorded for this job."}</span>
                  )}
                </div>
              </div>

              {/* Media Attachments Preview if any */}
              {job.post?.mediaUrls && job.post.mediaUrls.length > 0 && (
                <div className="space-y-2 pt-1">
                  <span className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-cyan-400" />
                    {isAr ? `الملفات والمرفقات (${job.post.mediaUrls.length}):` : `Attachments & Media (${job.post.mediaUrls.length}):`}
                  </span>
                  <div className="flex flex-wrap gap-2.5">
                    {job.post.mediaUrls.map((url, idx) => (
                      <a
                        key={idx}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-cyan-300 flex items-center gap-1.5 transition-colors"
                      >
                        <span>{isAr ? `مرفق #${idx + 1}` : `Media #${idx + 1}`}</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Execution Result Box & Actions */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-white/10 text-xs">
                <div className="text-gray-400 flex flex-col gap-1 max-w-xl">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-gray-300">{isAr ? "نتيجة التنفيذ:" : "Execution Result:"}</span>
                    <span className={cn(
                      "font-mono font-medium",
                      status === "error" ? "text-red-400" : status === "success" ? "text-emerald-400" : "text-gray-200"
                    )}>
                      {job.result ? job.result.replace(/\[RESENT\]\s*/g, '') : (status === "success" ? (isAr ? "تم الإرسال بنجاح عبر الرانر المحلي" : "Dispatched successfully via Desktop Runner") : (isAr ? "قيد المعالجة" : "Processing"))}
                    </span>
                    {isResent && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                        <RotateCcw className="w-2.5 h-2.5" />
                        {isAr ? "تمت إعادة الإرسال (Resent 🔄)" : "Resent 🔄"}
                      </span>
                    )}
                  </div>
                  {isWhatsappless ? (
                    <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2.5 text-xs text-rose-300 mt-2">
                      <PhoneOff className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-rose-200">{isAr ? "🚫 رقم غير مسجل في واتساب (Whatsappless):" : "🚫 Non-WhatsApp Number (Whatsappless):"}</span>
                        <p className="text-rose-300/80 mt-1 leading-relaxed font-sans">
                          {isAr ? "تم اكتشاف أن هذا الرقم ليس لديه حساب على واتساب، وحُفظ تلقائياً في قائمة (whatsappless) لتخطي محاولات الإرسال المستقبلية وتوفير وقت الخادم والرانر. تظل هذه القائمة فعالة لمدة 30 يوماً." : "This phone number has no active WhatsApp account. It was auto-cached in the whatsappless registry for 30 days to save server & runner dispatch cycles."}
                        </p>
                      </div>
                    </div>
                  ) : status === "error" ? (
                    <p className="text-[11px] text-amber-400/90 leading-relaxed font-sans">
                      {isAr ? "💡 ملاحظة: إذا كان الخطأ متعلقاً بعدم وجود المتصفح أو انقطاع الهاتف، اضغط على زر إعادة الإرسال بعد الاتصال بالإنترنت." : "💡 Note: If failure was caused by browser outage or phone disconnect, click Resend once your device is reconnected."}
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={(e) => onRetry(job.id, e)}
                    disabled={isRetrying || status === "running"}
                    className={cn(
                      "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-bold transition-all shadow-md cursor-pointer disabled:opacity-50",
                      isResent
                        ? "bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 hover:shadow-[0_0_15px_rgba(6,182,212,0.3)]"
                        : status === "error"
                        ? "bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 hover:shadow-[0_0_15px_rgba(245,158,11,0.3)]"
                        : "bg-white/10 hover:bg-white/15 border border-white/20 text-gray-200 hover:text-white"
                    )}
                  >
                    <RotateCcw className={cn("w-4 h-4", isRetrying && "animate-spin")} />
                    <span>
                      {isRetrying
                        ? (isAr ? "جاري الإرسال للرانر..." : "Dispatching to runner...")
                        : isResent
                        ? (isAr ? "إعادة الإرسال مرة أخرى (Resend 🔄)" : "Retry Again (Resend 🔄)")
                        : (isAr ? "إعادة إرسال العملية (Resend)" : "Resend Job (Retry)")}
                    </span>
                  </button>

                  {job.screenshotUrl && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPreviewScreenshot();
                      }}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 font-bold transition-all shadow-md hover:shadow-[0_0_15px_rgba(6,182,212,0.3)] cursor-pointer"
                    >
                      <ImageIcon className="w-4 h-4" />
                      <span>{isAr ? "معاينة لقطة الشاشة" : "View Screenshot Proof"}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
