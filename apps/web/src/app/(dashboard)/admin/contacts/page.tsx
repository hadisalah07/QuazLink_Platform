"use client";

import * as React from "react";
import Link from "next/link";
import {
  MessageSquare,
  Search,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Mail,
  Phone,
  Clock,
  Send,
  Store,
  Bot,
  Sparkles,
  CreditCard,
  Headphones,
  Save,
  Check,
  CheckCheck,
  User,
  Radio,
  ExternalLink,
  MapPin,
  ShieldCheck,
  ShieldAlert,
  Globe,
  Cpu,
  Wifi,
  Copy,
  Trash2,
} from "lucide-react";
import {
  getAdminContactMessages,
  updateAdminContactMessage,
  deleteAdminContactMessage,
  replyAdminContactMessage,
  type ContactMessageItem,
} from "@/lib/api";
import { useLiveHub } from "@/lib/useLiveHub";
import { useLanguage } from "@/context/LanguageContext";

type StatusTab = "all" | "pending" | "in_progress" | "contacted" | "resolved";

export default function AdminContactsPage() {
  const { isAr } = useLanguage();
  const [items, setItems] = React.useState<ContactMessageItem[]>([]);
  const [counts, setCounts] = React.useState({
    all: 0,
    pending: 0,
    inProgress: 0,
    contacted: 0,
    resolved: 0,
  });
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [newContactAlert, setNewContactAlert] = React.useState<string | null>(null);

  // Real-time bidirectional LiveHub connection (WebSocket)
  const { isConnected: isLiveConnected } = useLiveHub({
    role: "admin",
    onNewContact: (newMsg) => {
      setItems((prev) => [newMsg, ...prev.filter((it) => it.id !== newMsg.id)]);
      setCounts((prev) => ({
        ...prev,
        pending: prev.pending + 1,
        all: prev.all + 1,
      }));
      setNewContactAlert(
        isAr
          ? `استفسار جديد وصل للتو من ${newMsg.name}: "${newMsg.subject}"`
          : `New inquiry received from ${newMsg.name}: "${newMsg.subject}"`
      );
      setTimeout(() => setNewContactAlert(null), 7000);
    },
    onReply: ({ contactId, data }) => {
      setItems((prev) =>
        prev.map((item) => (item.id === contactId ? { ...item, ...data } : item))
      );
    },
    onReplyStatus: ({ contactId, replyStatus, replyDeliveredAt, replyReadAt }) => {
      setItems((prev) =>
        prev.map((item) =>
          item.id === contactId
            ? { ...item, replyStatus, replyDeliveredAt, replyReadAt }
            : item
        )
      );
    },
  });

  // Filters
  const [statusTab, setStatusTab] = React.useState<StatusTab>("all");
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [searchQuery, setSearchQuery] = React.useState("");

  // Action states
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [notesDrafts, setNotesDrafts] = React.useState<Record<string, string>>({});
  const [savedNotesId, setSavedNotesId] = React.useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = React.useState<Record<string, string>>({});
  const [sendingReplyId, setSendingReplyId] = React.useState<string | null>(null);
  const [repliedSuccessId, setRepliedSuccessId] = React.useState<string | null>(null);
  const [copiedText, setCopiedText] = React.useState<string | null>(null);

  const handleCopyText = (val: string) => {
    if (!val) return;
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedText(val);
    setTimeout(() => setCopiedText((curr) => (curr === val ? null : curr)), 2000);
  };

  const fetchMessages = React.useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    setError(null);

    try {
      const res = await getAdminContactMessages({
        status: statusTab !== "all" ? statusTab : undefined,
        category: categoryFilter !== "all" ? categoryFilter : undefined,
        search: searchQuery.trim() || undefined,
      });

      setItems(res.items || []);
      if (res.counts) {
        setCounts({
          all: res.counts.all || 0,
          pending: res.counts.pending || 0,
          inProgress: res.counts.inProgress || 0,
          contacted: 0,
          resolved: res.counts.resolved || 0,
        });
      }

      // Initialize notes drafts
      const drafts: Record<string, string> = {};
      res.items?.forEach((it) => {
        drafts[it.id] = it.adminNotes || "";
      });
      setNotesDrafts(drafts);
    } catch (err: any) {
      setError(err.message || (isAr ? "تعذر تحميل استفسارات العملاء." : "Failed to load customer inquiries."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [statusTab, categoryFilter, searchQuery, isAr]);

  React.useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  const handleStatusChange = async (id: string, newStatus: string) => {
    setUpdatingId(id);
    try {
      await updateAdminContactMessage(id, { status: newStatus });
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status: newStatus } : item))
      );
      fetchMessages(true);
    } catch (err: any) {
      alert(isAr ? "تعذر تحديث الحالة: " + err.message : "Failed to update status: " + err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveNotes = async (id: string) => {
    setUpdatingId(id);
    try {
      const notes = notesDrafts[id] ?? "";
      await updateAdminContactMessage(id, { adminNotes: notes });
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, adminNotes: notes } : item))
      );
      setSavedNotesId(id);
      setTimeout(() => setSavedNotesId(null), 3000);
    } catch (err: any) {
      alert(isAr ? "تعذر حفظ الملاحظات: " + err.message : "Failed to save notes: " + err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSendReply = async (id: string) => {
    const replyText = replyDrafts[id]?.trim();
    if (!replyText) {
      alert(isAr ? "يرجى كتابة نص الرد أولاً." : "Please type a reply message first.");
      return;
    }

    setSendingReplyId(id);
    try {
      const res = await replyAdminContactMessage(id, replyText);
      if (res.item) {
        setItems((prev) =>
          prev.map((item) => (item.id === id ? { ...item, ...res.item } : item))
        );
      }
      setRepliedSuccessId(id);
      setReplyDrafts((prev) => ({ ...prev, [id]: "" }));
      setTimeout(() => setRepliedSuccessId(null), 4000);
    } catch (err: any) {
      alert(isAr ? "فشل إرسال الرد: " + err.message : "Failed to send reply: " + err.message);
    } finally {
      setSendingReplyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm(isAr ? "هل أنت متأكد من رغبتك في حذف هذه الرسالة؟" : "Are you sure you want to delete this message?")) return;
    setDeletingId(id);
    try {
      await deleteAdminContactMessage(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      fetchMessages(true);
    } catch (err: any) {
      alert(isAr ? "فشل حذف الرسالة: " + err.message : "Failed to delete message: " + err.message);
    } finally {
      setDeletingId(null);
    }
  };

  const getCategoryBadge = (cat: string) => {
    switch (cat) {
      case "subscription_renewal":
        return {
          label: isAr ? "تجديد اشتراك" : "Subscription Renewal",
          bg: "bg-amber-500/15 text-amber-300 border-amber-500/30",
          icon: CreditCard,
        };
      case "pos_support":
        return {
          label: isAr ? "كاشير ومخازن" : "POS & Retail System",
          bg: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
          icon: Store,
        };
      case "runner_support":
        return {
          label: isAr ? "رانر الأتمتة" : "Desktop Runner",
          bg: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
          icon: Bot,
        };
      case "sales_inquiry":
        return {
          label: isAr ? "مبيعات وتراخيص" : "Sales Inquiry",
          bg: "bg-purple-500/15 text-purple-300 border-purple-500/30",
          icon: Sparkles,
        };
      default:
        return {
          label: isAr ? "دعم فني عام" : "General Support",
          bg: "bg-blue-500/15 text-blue-300 border-blue-500/30",
          icon: Headphones,
        };
    }
  };

  return (
    <div className="flex flex-col gap-6 w-full max-w-7xl mx-auto pb-16">
      
      {/* Page Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-r from-cyan-950/40 via-[#0B101D] to-[#060913] border border-white/10 backdrop-blur-xl shadow-xl">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
            <MessageSquare className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                {isAr ? "رسائل واستفسارات العملاء والدعم الفني" : "Customer Inquiries & Support Messages"}
              </h1>
              {counts.pending > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 font-mono text-xs font-bold animate-pulse">
                  {counts.pending} {isAr ? "جديد" : "New"}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-gray-400 mt-1">
              {isAr
                ? "إدارة ومتابعة رسائل العملاء، طلبات تجديد الاشتراكات، واستفسارات الدعم الفني والمبيعات."
                : "Manage customer inquiries, subscription renewals, POS and automation support requests."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Live Webhook Status Indicator */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs font-mono shadow-sm">
            <span className={`w-2 h-2 rounded-full ${isLiveConnected ? "bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.8)]" : "bg-amber-400"}`} />
            <span className={isLiveConnected ? "text-emerald-300 font-semibold" : "text-amber-300"}>
              {isLiveConnected
                ? isAr ? "الويب هوك المباشر نشط" : "Live Webhook Active"
                : isAr ? "جاري الاتصال..." : "Connecting..."}
            </span>
          </div>

          <Link
            href="/contact"
            target="_blank"
            className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-gray-300 hover:text-white transition-colors flex items-center gap-2"
          >
            <span>{isAr ? "فتح النموذج العام" : "Open Public Form"}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            onClick={() => fetchMessages(true)}
            disabled={refreshing}
            className="px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 text-xs font-bold transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>{isAr ? "تحديث" : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* Real-time New Inquiry Push Alert Banner */}
      {newContactAlert && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-cyan-500/20 via-emerald-500/20 to-cyan-500/20 border border-cyan-500/40 text-cyan-200 text-xs sm:text-sm font-bold flex items-center justify-between shadow-2xl animate-bounce">
          <div className="flex items-center gap-2.5">
            <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
            <span>⚡ {newContactAlert}</span>
          </div>
          <button
            onClick={() => setNewContactAlert(null)}
            className="text-gray-400 hover:text-white text-xs underline cursor-pointer"
          >
            {isAr ? "إغلاق" : "Dismiss"}
          </button>
        </div>
      )}

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-2xl bg-[#0B101D]/80 border border-white/10 backdrop-blur-md">
          <span className="text-xs text-gray-400 font-medium">
            {isAr ? "استفسارات معلقة" : "Pending Inquiries"}
          </span>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-2xl font-extrabold text-amber-400 font-mono">{counts.pending}</span>
            <span className="text-[10px] text-amber-400/80 bg-amber-500/10 px-2 py-0.5 rounded-full">
              {isAr ? "تتطلب إجراء" : "Requires action"}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0B101D]/80 border border-white/10 backdrop-blur-md">
          <span className="text-xs text-gray-400 font-medium">
            {isAr ? "قيد المتابعة" : "In Progress"}
          </span>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-2xl font-extrabold text-cyan-400 font-mono">{counts.inProgress}</span>
            <span className="text-[10px] text-cyan-400/80 bg-cyan-500/10 px-2 py-0.5 rounded-full">
              {isAr ? "جاري المتابعة" : "Being followed up"}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0B101D]/80 border border-white/10 backdrop-blur-md">
          <span className="text-xs text-gray-400 font-medium">
            {isAr ? "مكتملة ومغلقة" : "Resolved & Closed"}
          </span>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-2xl font-extrabold text-emerald-400 font-mono">{counts.resolved}</span>
            <span className="text-[10px] text-emerald-400/80 bg-emerald-500/10 px-2 py-0.5 rounded-full">
              {isAr ? "مكتملة" : "Completed"}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0B101D]/80 border border-white/10 backdrop-blur-md">
          <span className="text-xs text-gray-400 font-medium">
            {isAr ? "إجمالي الرسائل" : "Total Messages"}
          </span>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-2xl font-extrabold text-white font-mono">{counts.all}</span>
            <span className="text-[10px] text-gray-400 bg-white/5 px-2 py-0.5 rounded-full">
              {isAr ? "مدى الحياة" : "Lifetime"}
            </span>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="p-4 rounded-2xl bg-[#0B101D]/90 border border-white/10 backdrop-blur-md flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Status Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto">
          {[
            { id: "all" as StatusTab, label: isAr ? "كل الرسائل" : "All Messages", badge: undefined },
            { id: "pending" as StatusTab, label: isAr ? "معلقة" : "Pending", badge: counts.pending },
            { id: "in_progress" as StatusTab, label: isAr ? "قيد المتابعة" : "In Progress", badge: undefined },
            { id: "contacted" as StatusTab, label: isAr ? "تم التواصل" : "Contacted", badge: undefined },
            { id: "resolved" as StatusTab, label: isAr ? "مكتملة" : "Resolved", badge: undefined },
          ].map((tab) => {
            const isSelected = statusTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setStatusTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  isSelected
                    ? "bg-cyan-500 text-black shadow-lg shadow-cyan-500/25"
                    : "bg-white/5 text-gray-300 hover:text-white hover:bg-white/10 border border-white/5"
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.badge === "number" && tab.badge > 0 && (
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${isSelected ? "bg-black text-cyan-400" : "bg-amber-500 text-black"}`}>
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search & Category Dropdown */}
        <div className="flex items-center gap-3 w-full md:w-auto">
          {/* Category Dropdown */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-black/50 border border-white/10 text-xs text-gray-300 focus:outline-none focus:border-cyan-400"
          >
            <option value="all">{isAr ? "كل التصنيفات" : "All Categories"}</option>
            <option value="subscription_renewal">{isAr ? "تجديد اشتراك" : "Subscription Renewal"}</option>
            <option value="pos_support">{isAr ? "كاشير ومخازن POS" : "POS & Retail System"}</option>
            <option value="runner_support">{isAr ? "رانر الأتمتة" : "Automation Runner"}</option>
            <option value="sales_inquiry">{isAr ? "مبيعات وتراخيص" : "Enterprise Sales"}</option>
            <option value="general">{isAr ? "دعم فني عام" : "General Support"}</option>
          </select>

          {/* Search Input */}
          <div className="relative flex-1 md:w-64">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder={isAr ? "بحث في الاستفسارات..." : "Search inquiries..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-black/50 border border-white/10 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-cyan-400 transition-colors"
            />
          </div>
        </div>
      </div>

      {/* Messages Feed */}
      {loading ? (
        <div className="p-16 flex flex-col items-center justify-center gap-3">
          <RefreshCw className="w-8 h-8 text-cyan-400 animate-spin" />
          <span className="text-xs text-gray-400 font-mono">
            {isAr ? "جاري تحميل الاستفسارات..." : "Loading inquiries..."}
          </span>
        </div>
      ) : items.length === 0 ? (
        <div className="p-16 rounded-3xl bg-[#0B101D]/40 border border-white/10 text-center flex flex-col items-center justify-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-gray-400">
            <CheckCircle2 className="w-7 h-7 text-emerald-400" />
          </div>
          <h3 className="text-base font-bold text-white">
            {isAr ? "لا توجد رسائل مطابقة" : "No inquiries found"}
          </h3>
          <p className="text-xs text-gray-400 max-w-sm">
            {searchQuery || statusTab !== "all" || categoryFilter !== "all"
              ? isAr ? "لا توجد رسائل تطابق معايير البحث المحددة." : "No messages match your selected search filters."
              : isAr ? "تم الرد على كافة الاستفسارات، الصندوق فارغ ومحدث!" : "All customer inquiries have been addressed. The inbox is clean!"}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {items.map((item) => {
            const badge = getCategoryBadge(item.category);
            const CategoryIcon = badge.icon;

            return (
              <div
                key={item.id}
                className="rounded-3xl p-6 bg-gradient-to-b from-[#0B1120] to-[#070B16] border border-white/10 hover:border-white/20 transition-all shadow-xl flex flex-col gap-4"
              >
                {/* Message Header Bar */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-white/5 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-gray-300 font-bold text-sm shrink-0">
                      {item.flag || "🌐"}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-sm text-white">{item.name}</span>
                        {item.userId || item.user ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-extrabold flex items-center gap-1 shadow-sm">
                            <User className="w-2.5 h-2.5 text-emerald-400" />
                            <span>{isAr ? "عضو مسجل" : "Registered Member"}</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-gray-400 text-[10px] font-medium flex items-center gap-1">
                            <span>{isAr ? "زائر" : "Guest"}</span>
                          </span>
                        )}
                        {item.country && (
                          <span className="text-[11px] text-gray-400 flex items-center gap-1 font-mono">
                            <MapPin className="w-3 h-3 text-cyan-400" />
                            <span>{item.city ? `${item.city}, ${item.country}` : item.country}</span>
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-gray-400 mt-0.5">
                        <span className="flex items-center gap-1 font-mono">
                          <Clock className="w-3 h-3 text-gray-500" />
                          <span>{new Date(item.createdAt).toLocaleString()}</span>
                        </span>
                        <span className="font-mono text-[10px] text-gray-500">ID: {item.id.slice(0, 8)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Category & Status Pill */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 ${badge.bg}`}>
                      <CategoryIcon className="w-3.5 h-3.5" />
                      <span>{badge.label}</span>
                    </span>

                    {/* Status Dropdown */}
                    <select
                      value={item.status}
                      disabled={updatingId === item.id}
                      onChange={(e) => handleStatusChange(item.id, e.target.value)}
                      className={`px-3 py-1 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                        item.status === "pending"
                          ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                          : item.status === "in_progress"
                          ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/40"
                          : item.status === "contacted"
                          ? "bg-purple-500/20 text-purple-300 border-purple-500/40"
                          : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                      }`}
                    >
                      <option value="pending" className="bg-[#0B101D] text-amber-300">
                        {isAr ? "قيد الانتظار (جديد)" : "Pending (New)"}
                      </option>
                      <option value="in_progress" className="bg-[#0B101D] text-cyan-300">
                        {isAr ? "قيد المتابعة" : "In Progress"}
                      </option>
                      <option value="contacted" className="bg-[#0B101D] text-purple-300">
                        {isAr ? "تم التواصل" : "Contacted"}
                      </option>
                      <option value="resolved" className="bg-[#0B101D] text-emerald-300">
                        {isAr ? "مكتمل" : "Resolved"}
                      </option>
                      <option value="spam" className="bg-[#0B101D] text-red-300">
                        {isAr ? "مزعج (Spam)" : "Spam"}
                      </option>
                    </select>
                  </div>
                </div>

                {/* Contact Coordinates & Fast Actions Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-black/40 border border-white/5 text-xs font-mono">
                  <div className="flex flex-wrap items-center gap-4">
                    {/* Email */}
                    <a
                      href={`mailto:${item.email}?subject=${encodeURIComponent(`Re: ${item.subject} — QuazLink Platform`)}`}
                      className="flex items-center gap-1.5 text-cyan-400 hover:text-cyan-300 transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>{item.email}</span>
                    </a>

                    {/* Phone */}
                    {item.phone && (
                      <span className="flex items-center gap-1.5 text-gray-300">
                        <Phone className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{item.phone}</span>
                      </span>
                    )}
                  </div>

                  {/* Fast Action Buttons */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleDelete(item.id)}
                      disabled={deletingId === item.id}
                      className="px-3.5 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 border border-red-500/30 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                      title={isAr ? "حذف الرسالة" : "Delete inquiry"}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isAr ? "حذف الرسالة" : "Delete Message"}</span>
                    </button>
                  </div>
                </div>

                {/* Admin-Only Identity, Real IP & Device Intelligence Panel */}
                {(item.ipAddress || item.adminIntel) && (() => {
                  const intel = item.adminIntel;
                  const webNet = intel?.webNetwork;
                  const realSummary = intel?.realIpSummary;
                  const posList = intel?.matchedPosTerminals || [];
                  const runnerList = intel?.matchedRunnerDevices || [];
                  const accInfo = intel?.accountInfo;

                  const webIp = item.ipAddress || webNet?.ip;
                  const webLoc = [
                    webNet?.city && webNet.city !== "City Node" ? webNet.city : item.city && item.city !== "City Node" ? item.city : null,
                    webNet?.country || item.country,
                  ].filter(Boolean).join(", ");

                  return (
                    <div className="p-4 rounded-2xl bg-[#060B17]/90 border border-cyan-500/20 flex flex-col gap-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-cyan-300 uppercase tracking-wider">
                          <Wifi className="w-3.5 h-3.5 text-cyan-400" />
                          <span>{isAr ? "بيانات الشبكة والـ IP الحقيقي (للأدمن فقط)" : "Admin Network & Real IP Intelligence"}</span>
                        </div>
                        {webNet?.isTor ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-red-500/15 border border-red-500/40 text-red-300 text-[10px] font-extrabold flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3 text-red-400" />
                            <span>{isAr ? "تصفح عبر Tor Exit Node" : "Tor Exit Node Detected"}</span>
                          </span>
                        ) : webNet?.isTorOrProxy ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px] font-extrabold flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3 text-amber-400" />
                            <span>{isAr ? "VPN / Proxy مكتشف" : "VPN / Proxy Detected"}</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
                            {isAr ? "اتصال مباشر" : "Direct Connection"}
                          </span>
                        )}
                      </div>

                      {/* Primary IP Row: Web IP vs Real App IP */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 font-mono">
                        {/* Web Submission IP */}
                        <div className="p-2.5 rounded-xl bg-black/50 border border-white/10 flex flex-col gap-1">
                          <span className="text-[10px] text-gray-400 font-sans font-semibold flex items-center gap-1">
                            <Globe className="w-3 h-3 text-gray-400" />
                            <span>{isAr ? "IP التصفح عند إرسال التذكرة (Web):" : "Web Submission IP:"}</span>
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-white font-bold">{webIp || "—"}</span>
                            {webIp && (
                              <button
                                onClick={() => handleCopyText(webIp)}
                                className="text-gray-500 hover:text-cyan-300 transition-colors cursor-pointer"
                                title={isAr ? "نسخ الـ IP" : "Copy IP"}
                              >
                                {copiedText === webIp ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                              </button>
                            )}
                            {webLoc && (
                              <span className="text-[11px] text-gray-300">
                                {webNet?.flag || item.flag || "🌐"} {webLoc}
                              </span>
                            )}
                          </div>
                          {webNet?.isp && (
                            <span className="text-[10px] text-gray-400 truncate">
                              ISP: {webNet.isp}
                            </span>
                          )}
                        </div>

                        {/* Real App / Verified IP Summary */}
                        {realSummary ? (
                          <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/35 flex flex-col gap-1">
                            <span className="text-[10px] text-emerald-300 font-sans font-bold flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3 text-emerald-400" />
                              <span>
                                {realSummary.source === "pos_app"
                                  ? isAr ? "الـ IP الحقيقي لبرنامج الكاشير (POS):" : "Real POS App IP:"
                                  : realSummary.source === "desktop_runner"
                                  ? isAr ? "الـ IP الحقيقي لتطبيق الرانر (Runner):" : "Real Desktop Runner IP:"
                                  : realSummary.source === "account_login"
                                  ? isAr ? "الـ IP الحقيقي لتسجيل الدخول:" : "Real Account Login IP:"
                                  : isAr ? "الـ IP الحقيقي المباشر:" : "Verified Direct IP:"}
                              </span>
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-emerald-200 font-extrabold">{realSummary.ip}</span>
                              <button
                                onClick={() => handleCopyText(realSummary.ip)}
                                className="text-emerald-400/70 hover:text-emerald-200 transition-colors cursor-pointer"
                                title={isAr ? "نسخ الـ IP الحقيقي" : "Copy Real IP"}
                              >
                                {copiedText === realSummary.ip ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                              </button>
                              <span className="text-[11px] text-emerald-100">
                                {realSummary.flag} {[realSummary.city && realSummary.city !== "City Node" ? realSummary.city : null, realSummary.country].filter(Boolean).join(", ")}
                              </span>
                            </div>
                            <span className="text-[10px] text-emerald-300/80 truncate">
                              {[realSummary.isp ? `ISP: ${realSummary.isp}` : null, realSummary.deviceLabel].filter(Boolean).join(" • ")}
                            </span>
                          </div>
                        ) : (
                          <div className="p-2.5 rounded-xl bg-amber-950/20 border border-amber-500/25 flex flex-col justify-center gap-1">
                            <span className="text-[10px] text-amber-300 font-sans font-bold">
                              {isAr ? "الـ IP الحقيقي للبرنامج:" : "Real App IP:"}
                            </span>
                            <span className="text-[11px] text-gray-400 font-sans">
                              {isAr ? "لم يتم ربط جهاز POS أو Runner مطابق لهذا العميل بعد." : "No matched POS terminal or Runner device linked yet."}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Matched POS Terminals */}
                      {posList.length > 0 && (
                        <div className="flex flex-col gap-2">
                          {posList.map((term) => (
                            <div
                              key={term.id}
                              className="p-2.5 rounded-xl bg-emerald-500/[0.06] border border-emerald-500/25 flex flex-col gap-1.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
                                    <Store className="w-3.5 h-3.5" />
                                    <span>{term.hostname || term.businessName || "POS PC"}</span>
                                  </span>
                                  {term.appVersion && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-200 font-mono text-[10px]">
                                      v{term.appVersion}
                                    </span>
                                  )}
                                  <span className="px-1.5 py-0.5 rounded bg-white/5 text-gray-300 font-mono text-[10px]">
                                    {term.licenseType || "trial"} • {term.launchCount} {isAr ? "تشغيل" : "runs"}
                                  </span>
                                  {term.ipAddress && (
                                    <span className="text-[11px] font-mono text-emerald-200">
                                      📡 {term.ipAddress} ({term.flag} {term.country}{term.isp ? ` — ${term.isp}` : ""})
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-gray-400 font-mono">
                                  {isAr ? "آخر نشاط:" : "Last seen:"} {new Date(term.lastSeenAt).toLocaleString()}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                                <span className="text-gray-400 flex items-center gap-1">
                                  <Cpu className="w-3 h-3 text-cyan-400" />
                                  <span>{isAr ? "البصمة النشطة:" : "Active HWID:"}</span>
                                </span>
                                <code className="px-2 py-0.5 rounded bg-black/60 border border-cyan-500/30 text-cyan-200 font-bold">
                                  {term.hardwareId}
                                </code>
                                <button
                                  onClick={() => handleCopyText(term.hardwareId)}
                                  className="px-2 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 text-[10px] font-sans font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  {copiedText === term.hardwareId ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                  <span>{copiedText === term.hardwareId ? (isAr ? "تم النسخ" : "Copied") : (isAr ? "نسخ البصمة" : "Copy HWID")}</span>
                                </button>
                              </div>

                              {term.hwidChanged && term.mentionedHardwareId && (
                                <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-200 text-[11px] flex items-center gap-1.5">
                                  <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                  <span>
                                    {isAr
                                      ? `تنبيه: العميل أرسل البصمة ${term.mentionedHardwareId} لكن البصمة المسجلة حالياً على نفس جهازه هي ${term.hardwareId} (استخدم النشطة عند التفعيل).`
                                      : `Note: Customer sent ${term.mentionedHardwareId}, but the current active HWID on the same PC is ${term.hardwareId}.`}
                                  </span>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Matched Runner Devices */}
                      {runnerList.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {runnerList.map((dev) => (
                            <div
                              key={dev.id}
                              className="px-2.5 py-1.5 rounded-xl bg-cyan-500/[0.06] border border-cyan-500/25 flex flex-wrap items-center gap-2 font-mono text-[11px]"
                            >
                              <Bot className="w-3.5 h-3.5 text-cyan-400" />
                              <span className="text-white font-bold font-sans">{dev.name}</span>
                              <span className={`w-1.5 h-1.5 rounded-full ${dev.status === "online" ? "bg-emerald-400" : "bg-gray-500"}`} />
                              {dev.ipAddress && (
                                <span className="text-cyan-200">
                                  {dev.ipAddress} ({dev.flag} {dev.country}{dev.isp ? ` — ${dev.isp}` : ""})
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Account Context Strip */}
                      {accInfo && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 border-t border-white/5 text-[11px] text-gray-400 font-mono">
                          <span>
                            {isAr ? "تاريخ التسجيل:" : "Joined:"} {new Date(accInfo.createdAt).toLocaleDateString()}
                          </span>
                          <span>
                            {isAr ? "إجمالي تذاكر الحساب:" : "Account Tickets:"} <strong className="text-white">{accInfo.totalTickets}</strong>
                          </span>
                          {accInfo.lastLoginIp && (
                            <span>
                              {isAr ? "آخر دخول IP:" : "Last Login IP:"} <strong className="text-gray-200">{accInfo.lastLoginIp}</strong>
                              {accInfo.lastLoginNetwork?.isTorOrProxy && (
                                <span className="text-amber-300 ml-1">(Tor/VPN)</span>
                              )}
                            </span>
                          )}
                          {accInfo.emailMismatch && (
                            <span className="text-amber-300 font-sans font-semibold">
                              ⚠️ {isAr ? `بريد الحساب المسجل مختلف: ${accInfo.accountEmail}` : `Account email differs: ${accInfo.accountEmail}`}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Message Subject & Body */}
                <div className="flex flex-col gap-2">
                  <h3 className="font-extrabold text-base text-white">
                    {item.subject}
                  </h3>
                  <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 text-sm text-gray-300 leading-relaxed whitespace-pre-wrap font-sans">
                    {item.message}
                  </div>
                </div>

                {/* In-Platform Reply Section (Registered Users Only) */}
                {item.userId || item.user ? (
                  <div className="p-4 rounded-2xl bg-cyan-950/25 border border-cyan-500/30 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                        <Send className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{isAr ? "الرد الرسمي للعميل داخل المنصة" : "Official In-Platform Reply"}</span>
                      </label>
                      {repliedSuccessId === item.id && (
                        <span className="text-xs font-bold text-emerald-400 flex items-center gap-1 animate-pulse">
                          <Check className="w-3.5 h-3.5" />
                          <span>{isAr ? "تم إرسال الرد للعميل بنجاح!" : "Reply sent to customer successfully!"}</span>
                        </span>
                      )}
                    </div>

                    {item.adminReply && (
                      <div className="p-3 rounded-xl bg-black/50 border border-emerald-500/25 flex flex-col gap-2 text-xs">
                        <div className="flex items-center justify-between text-[11px] text-gray-400 font-mono">
                          <span className="text-emerald-300 font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            <span>{isAr ? "الرد المرسل للعميل:" : "Sent Reply to Customer:"}</span>
                          </span>
                          {item.repliedAt && (
                            <span>{new Date(item.repliedAt).toLocaleString()} ({item.repliedBy || (isAr ? "الإدارة" : "Management")})</span>
                          )}
                        </div>

                        <p className="text-gray-200 whitespace-pre-wrap leading-relaxed font-sans">
                          {item.adminReply}
                        </p>

                        {/* Customer Delivery & Seen Verification Status */}
                        <div className="flex flex-wrap items-center justify-between pt-2 border-t border-white/10 mt-1 text-[11px] font-mono">
                          <span className="text-gray-400">
                            {isAr ? "حالة تسليم الرد للعميل:" : "Customer Delivery Status:"}
                          </span>
                          {item.replyStatus === "read" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold shadow-sm">
                              <CheckCheck className="w-3.5 h-3.5 text-emerald-400" />
                              <span>{isAr ? "تمت المشاهدة" : "Seen"}</span>
                              {item.replyReadAt && (
                                <span className="text-gray-400 font-normal">({new Date(item.replyReadAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})</span>
                              )}
                            </span>
                          ) : item.replyStatus === "delivered" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-bold shadow-sm">
                              <CheckCheck className="w-3.5 h-3.5 text-cyan-400" />
                              <span>{isAr ? "وصل لجهاز العميل" : "Delivered to device"}</span>
                              {item.replyDeliveredAt && (
                                <span className="text-gray-400 font-normal">({new Date(item.replyDeliveredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})</span>
                              )}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-gray-300 font-medium">
                              <Check className="w-3.5 h-3.5 text-gray-400" />
                              <span>{isAr ? "تم الإرسال • في انتظار الاستلام" : "Sent • Pending receipt"}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2">
                      <textarea
                        rows={2}
                        placeholder={isAr
                          ? "اكتب رد الإدارة هنا ليظهر للعميل فوراً داخل حسابه على المنصة..."
                          : "Type official response here to appear live on the customer's dashboard..."}
                        value={replyDrafts[item.id] ?? ""}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="flex-1 p-3 rounded-xl bg-black/60 border border-cyan-500/30 focus:border-cyan-400 text-xs text-white placeholder-gray-500 focus:outline-none transition-colors resize-y min-h-[55px]"
                      />
                      <button
                        onClick={() => handleSendReply(item.id)}
                        disabled={sendingReplyId === item.id || !replyDrafts[item.id]?.trim()}
                        className="px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-teal-300 hover:from-cyan-300 hover:to-teal-200 text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                      >
                        {sendingReplyId === item.id ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>{isAr ? "جاري الإرسال..." : "Sending..."}</span>
                          </>
                        ) : (
                          <>
                            <span>{isAr ? "إرسال الرد للعميل" : "Send Reply"}</span>
                            <Send className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/5 flex items-center gap-2.5 text-xs text-gray-400">
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>
                      {isAr ? (
                        <>هذا الاستفسار من <strong>زائر غير مسجل</strong> في المنصة. الرد المباشر داخل المنصة متاح فقط للأعضاء المسجلين. للتواصل معه، استخدم البريد الإلكتروني أو رقم الهاتف أعلاه.</>
                      ) : (
                        <>This inquiry is from an <strong>unregistered guest</strong>. In-platform instant reply is available for registered members. Please contact them via email or phone above.</>
                      )}
                    </span>
                  </div>
                )}

                {/* Admin Internal Notes Section */}
                <div className="mt-1 pt-3 border-t border-white/5 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-cyan-400" />
                      <span>{isAr ? "ملاحظات الإدارة الداخلية وسجل المتابعة" : "Admin Private Notes & Follow-up Log"}</span>
                    </label>
                    {savedNotesId === item.id && (
                      <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1">
                        <Check className="w-3 h-3" />
                        <span>{isAr ? "تم حفظ الملاحظة!" : "Note Saved!"}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder={isAr
                        ? "إضافة ملاحظة متابعة داخلية (مثال: تم التواصل هاتفياً وتجديد الاشتراك لمدة عام)..."
                        : "Add internal follow-up notes (e.g. Contacted via phone, subscription renewed for 1 year)..."}
                      value={notesDrafts[item.id] ?? ""}
                      onChange={(e) =>
                        setNotesDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      className="flex-1 px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      onClick={() => handleSaveNotes(item.id)}
                      disabled={updatingId === item.id}
                      className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{isAr ? "حفظ" : "Save"}</span>
                    </button>
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}
