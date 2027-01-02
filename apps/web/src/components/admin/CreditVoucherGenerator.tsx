"use client";

import * as React from "react";
import {
  MessageSquare,
  Sparkles,
  Copy,
  Check,
  Trash2,
  Loader2,
  Gift,
  RefreshCw,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import {
  generateCreditVouchers,
  listCreditVouchers,
  deleteCreditVoucher,
  type CreditVoucherItem,
} from "@/lib/api";

const PACK_OPTIONS = [
  { key: "wa_500", type: "whatsapp_receipts" as const, label: "500 Receipts", price: 150, badge: "WhatsApp" },
  { key: "wa_1500", type: "whatsapp_receipts" as const, label: "1,500 Receipts", price: 350, badge: "WhatsApp ★" },
  { key: "wa_5000", type: "whatsapp_receipts" as const, label: "5,000 Receipts", price: 999, badge: "WhatsApp" },
  { key: "ai_100", type: "ai_ads" as const, label: "100 AI Ad Posts", price: 199, badge: "AI Copy" },
  { key: "ai_300", type: "ai_ads" as const, label: "300 AI Ad Posts", price: 450, badge: "AI Copy ★" },
];

export function CreditVoucherGenerator() {
  const { isAr } = useLanguage();
  const [selectedPack, setSelectedPack] = React.useState("wa_1500");
  const [quantity, setQuantity] = React.useState(1);
  const [note, setNote] = React.useState("");

  const [vouchers, setVouchers] = React.useState<CreditVoucherItem[]>([]);
  const [loadingList, setLoadingList] = React.useState(true);
  const [generating, setGenerating] = React.useState(false);
  const [latestCreated, setLatestCreated] = React.useState<CreditVoucherItem[]>([]);
  const [copiedCode, setCopiedCode] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const loadList = React.useCallback(async () => {
    setLoadingList(true);
    try {
      setVouchers(await listCreditVouchers());
    } catch (e: any) {
      setError(e?.message || "Failed to load vouchers");
    } finally {
      setLoadingList(false);
    }
  }, []);

  React.useEffect(() => {
    loadList();
  }, [loadList]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setGenerating(true);
    try {
      const res = await generateCreditVouchers({
        presetKey: selectedPack,
        quantity,
        note: note.trim() || undefined,
      });
      setLatestCreated(res.created);
      setVouchers(res.vouchers);
      setNote("");
    } catch (err: any) {
      setError(err?.message || "Failed to generate voucher code(s).");
    } finally {
      setGenerating(false);
    }
  }

  async function handleDelete(code: string) {
    try {
      setVouchers(await deleteCreditVoucher(code));
    } catch (err: any) {
      setError(err?.message || "Failed to delete voucher.");
    }
  }

  function handleCopy(code: string) {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl bg-white/[0.03] border border-white/10 p-6 space-y-5"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center">
            <Gift className="w-5 h-5 text-emerald-300" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              {isAr ? "مولّد أكواد رصيد الواتساب وإعلانات الذكاء الاصطناعي" : "WhatsApp & AI Ad Credits Voucher Generator"}
            </h2>
            <p className="text-xs text-gray-400">
              {isAr
                ? "أصدر أكواد شحن لمرة واحدة يفعّلها العميل مباشرة في حسابه"
                : "Generate single-use redeem codes users apply directly to their account balance"}
            </p>
          </div>
        </div>

        {/* Pack Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {PACK_OPTIONS.map((p) => {
            const active = selectedPack === p.key;
            const isWa = p.type === "whatsapp_receipts";
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => setSelectedPack(p.key)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                  active
                    ? isWa
                      ? "bg-emerald-500/15 border-emerald-400/70 text-white"
                      : "bg-cyan-500/15 border-cyan-400/70 text-white"
                    : "bg-black/30 border-white/10 text-gray-300 hover:border-white/25"
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                  <span className={isWa ? "text-emerald-300 flex items-center gap-1" : "text-cyan-300 flex items-center gap-1"}>
                    {isWa ? <MessageSquare className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
                    {p.badge}
                  </span>
                  <span className="font-mono text-gray-200">{p.price} ج</span>
                </div>
                <div className="text-sm font-bold">{p.label}</div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs text-gray-400">{isAr ? "عدد الأكواد (1–25)" : "Quantity (1–25)"}</label>
            <input
              type="number"
              min={1}
              max={25}
              value={quantity}
              onChange={(e) => setQuantity(Math.min(25, Math.max(1, Number(e.target.value) || 1)))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white text-sm font-mono"
            />
          </div>
          <div className="sm:col-span-2 space-y-1">
            <label className="text-xs text-gray-400">{isAr ? "ملاحظة / اسم العميل (اختياري)" : "Customer / Note (optional)"}</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isAr ? "مثال: House Of Glass — دفع انستاباي" : "e.g. Store name — Instapay"}
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white text-sm"
            />
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={generating}
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-black font-bold text-sm flex items-center gap-2 hover:opacity-95 disabled:opacity-50 cursor-pointer"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Gift className="w-4 h-4" />}
          <span>{isAr ? "إصدار الكود الآن" : "Generate Voucher Code(s)"}</span>
        </button>

        {latestCreated.length > 0 && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-400/40 space-y-2">
            <div className="text-xs font-bold text-emerald-300">
              {isAr ? `تم إصدار ${latestCreated.length} كود بنجاح:` : `Generated ${latestCreated.length} new code(s):`}
            </div>
            <div className="space-y-1.5">
              {latestCreated.map((v) => (
                <div
                  key={v.code}
                  className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-black/50 border border-white/10"
                >
                  <code className="font-mono text-sm font-bold text-white tracking-wider">{v.code}</code>
                  <button
                    type="button"
                    onClick={() => handleCopy(v.code)}
                    className="px-2.5 py-1 rounded-md bg-emerald-500/20 text-emerald-200 text-xs font-semibold flex items-center gap-1 cursor-pointer hover:bg-emerald-500/30"
                  >
                    {copiedCode === v.code ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode === v.code ? (isAr ? "تم النسخ" : "Copied") : (isAr ? "نسخ" : "Copy")}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Vouchers History Table */}
      <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">
            {isAr ? `سجل الأكواد (${vouchers.length})` : `Issued Vouchers (${vouchers.length})`}
          </h3>
          <button
            type="button"
            onClick={loadList}
            className="text-xs text-cyan-300 hover:text-cyan-200 flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? "animate-spin" : ""}`} />
            <span>{isAr ? "تحديث" : "Refresh"}</span>
          </button>
        </div>

        {vouchers.length === 0 ? (
          <div className="text-xs text-gray-500 py-6 text-center">
            {isAr ? "لم يتم إصدار أي أكواد بعد." : "No vouchers generated yet."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-400 border-b border-white/10">
                  <th className="text-left py-2 pr-3">Code</th>
                  <th className="text-left py-2 pr-3">Pack</th>
                  <th className="text-left py-2 pr-3">Note</th>
                  <th className="text-left py-2 pr-3">Status</th>
                  <th className="text-right py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {vouchers.map((v) => (
                  <tr key={v.code} className="text-gray-200">
                    <td className="py-2.5 pr-3 font-mono font-bold text-white">{v.code}</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          v.type === "whatsapp_receipts"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-cyan-500/15 text-cyan-300"
                        }`}
                      >
                        {v.amount.toLocaleString()} {v.type === "whatsapp_receipts" ? "WA" : "AI"}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-gray-400 max-w-[180px] truncate">{v.note || "—"}</td>
                    <td className="py-2.5 pr-3">
                      {v.redeemedAt ? (
                        <span className="text-emerald-300 font-semibold">
                          Redeemed ({v.redeemedByEmail?.split("@")[0]})
                        </span>
                      ) : (
                        <span className="text-amber-300 font-semibold">Unused</span>
                      )}
                    </td>
                    <td className="py-2.5 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopy(v.code)}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 cursor-pointer"
                        title="Copy"
                      >
                        {copiedCode === v.code ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      {!v.redeemedAt && (
                        <button
                          type="button"
                          onClick={() => handleDelete(v.code)}
                          className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 cursor-pointer"
                          title="Revoke"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
