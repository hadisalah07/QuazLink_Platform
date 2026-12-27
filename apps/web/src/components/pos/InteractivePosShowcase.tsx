"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Store,
  QrCode,
  CheckCircle2,
  Printer,
  Plus,
  Minus,
  Trash2,
  RotateCcw,
  Package,
  Wrench,
  Monitor,
  FileText,
  Receipt,
  Sparkles,
  BadgePercent,
  Layers,
  Infinity as InfinityIcon,
} from "lucide-react";

type ScenarioId = "retail" | "wholesale" | "services";
type PrintFormat = "thermal" | "a4" | "a5";

interface DemoCartItem {
  id: string;
  nameAr: string;
  nameEn: string;
  subAr: string;
  subEn: string;
  qty: number;
  price: number;
  isService?: boolean;
  discountType?: "fixed" | "percent" | "none";
  discountValue?: number;
  // Wholesale dual-unit support
  multiUnit?: {
    activeUnit: "carton" | "pack";
    cartonLabelAr: string;
    cartonLabelEn: string;
    cartonPrice: number;
    packLabelAr: string;
    packLabelEn: string;
    packPrice: number;
    packRatioAr: string;
    packRatioEn: string;
  };
}

interface QuickAddItem {
  id: string;
  barcode: string;
  labelAr: string;
  labelEn: string;
  item: Omit<DemoCartItem, "qty">;
}

interface ScenarioConfig {
  id: ScenarioId;
  tabLabelAr: string;
  tabLabelEn: string;
  tabSubAr: string;
  tabSubEn: string;
  branchAr: string;
  branchEn: string;
  customerAr: string;
  customerEn: string;
  invoiceNo: string;
  defaultFormat: PrintFormat;
  barcodeSample: string;
  accentColor: string;
  initialItems: DemoCartItem[];
  quickAdds: QuickAddItem[];
}

const SCENARIOS: Record<ScenarioId, ScenarioConfig> = {
  retail: {
    id: "retail",
    tabLabelAr: "إلكترونيات وقطاعي",
    tabLabelEn: "Electronics & Retail",
    tabSubAr: "سيريال وضمان • 80mm حراري",
    tabSubEn: "Serial & Warranty • 80mm Thermal",
    branchAr: "QuazLink POS & ERP — الفرع الرئيسي (B01) — كاشير (POS-01)",
    branchEn: "QuazLink POS & ERP — Main Branch (B01) — Cashier (POS-01)",
    customerAr: "عميل نقدي (كاش)",
    customerEn: "Walk-in Cash Customer",
    invoiceNo: "INV-B01-POS01-0042",
    defaultFormat: "thermal",
    barcodeSample: "6221155990012",
    accentColor: "emerald",
    initialItems: [
      {
        id: "r1",
        nameAr: 'شاشة Dell UltraSharp 27" 4K',
        nameEn: 'Dell UltraSharp 27" 4K Monitor',
        subAr: "SN: DL-4K-992182 (ضمان سنتين)",
        subEn: "SN: DL-4K-992182 (2-Yr Warranty)",
        qty: 1,
        price: 18500,
      },
      {
        id: "r2",
        nameAr: "كابل HDMI 2.1 فائق السرعة 2 متر",
        nameEn: "HDMI 2.1 Ultra High Speed Cable 2M",
        subAr: "باركود: 6220011244",
        subEn: "Barcode: 6220011244",
        qty: 2,
        price: 350,
      },
      {
        id: "r3",
        nameAr: "ماوس لاسلكي Logitech MX Master 3S",
        nameEn: "Logitech MX Master 3S Wireless Mouse",
        subAr: "SN: MX-3S-881924",
        subEn: "SN: MX-3S-881924",
        qty: 1,
        price: 4200,
      },
    ],
    quickAdds: [
      {
        id: "rq1",
        barcode: "6229901122334",
        labelAr: "+ شاحن GaN 65W",
        labelEn: "+ 65W GaN Charger",
        item: {
          id: "rq1",
          nameAr: "شاحن سريع Anker GaN 65W",
          nameEn: "Anker 65W GaN Fast Charger",
          subAr: "SN: ANK-65W-4410",
          subEn: "SN: ANK-65W-4410",
          price: 950,
        },
      },
      {
        id: "rq2",
        barcode: "6229905544331",
        labelAr: "+ ماوس باد احترافي",
        labelEn: "+ Pro Desk Mat",
        item: {
          id: "rq2",
          nameAr: "ماوس باد جلدي احترافي XL",
          nameEn: "Pro Leather Desk Mat XL",
          subAr: "باركود: 6229905544331",
          subEn: "Barcode: 6229905544331",
          price: 320,
        },
      },
    ],
  },
  wholesale: {
    id: "wholesale",
    tabLabelAr: "تجارة جملة وفرط",
    tabLabelEn: "Wholesale & Carton/Pack",
    tabSubAr: "كرتونة ↔ عبوة • فواتير A4 / A5",
    tabSubEn: "Carton ↔ Pack • Official A4 / A5",
    branchAr: "QuazLink ERP — مستودع الجملة (WH-01) — مبيعات B2B",
    branchEn: "QuazLink ERP — Wholesale Hub (WH-01) — B2B Sales",
    customerAr: "شركة النيل للأدوات المنزلية (عميل جملة)",
    customerEn: "Nile Homeware Trading Co. (B2B)",
    invoiceNo: "INV-WH01-B2B-0189",
    defaultFormat: "a4",
    barcodeSample: "6224008812005",
    accentColor: "cyan",
    initialItems: [
      {
        id: "w1",
        nameAr: "طقم كاسات كريستال بوهيمي (فاخر)",
        nameEn: "Bohemia Crystal Glass Set (Premium)",
        subAr: "الكرتونة = 4 عبوات × 6 قطع (24 قطعة)",
        subEn: "Carton = 4 Packs × 6 pcs (24 pcs)",
        qty: 3,
        price: 2400,
        multiUnit: {
          activeUnit: "carton",
          cartonLabelAr: "كرتونة مقفولة",
          cartonLabelEn: "Sealed Carton",
          cartonPrice: 2400,
          packLabelAr: "عبوة (فرط)",
          packLabelEn: "Pack (Retail)",
          packPrice: 660,
          packRatioAr: "4 عبوات/كرتونة (+10% فرط)",
          packRatioEn: "4 packs/ctn (+10% retail)",
        },
      },
      {
        id: "w2",
        nameAr: "طقم شاي بورسلين حراري 18 قطعة",
        nameEn: "Porcelain Tea Set 18-Piece Thermal",
        subAr: "الكرتونة = 4 أطقم | بيع جملة أو فرط",
        subEn: "Carton = 4 Sets | Dual Wholesale/Retail",
        qty: 2,
        price: 990,
        multiUnit: {
          activeUnit: "pack",
          cartonLabelAr: "كرتونة مقفولة",
          cartonLabelEn: "Sealed Carton",
          cartonPrice: 3600,
          packLabelAr: "عبوة (فرط)",
          packLabelEn: "Pack (Retail)",
          packPrice: 990,
          packRatioAr: "4 عبوات/كرتونة",
          packRatioEn: "4 packs/ctn",
        },
      },
      {
        id: "w3",
        nameAr: "أطباق تقديم زجاج بايركس (1 دستة)",
        nameEn: "Pyrex Serving Plates (1 Dozen)",
        subAr: "الكرتونة = 1 دستة (12 قطعة)",
        subEn: "Carton = 1 Dozen (12 pcs)",
        qty: 5,
        price: 1200,
        multiUnit: {
          activeUnit: "carton",
          cartonLabelAr: "كرتونة (دستة)",
          cartonLabelEn: "Carton (Dozen)",
          cartonPrice: 1200,
          packLabelAr: "عبوة (3 قطع)",
          packLabelEn: "Pack (3 pcs)",
          packPrice: 330,
          packRatioAr: "4 عبوات/دستة",
          packRatioEn: "4 packs/dozen",
        },
      },
    ],
    quickAdds: [
      {
        id: "wq1",
        barcode: "6224008819901",
        labelAr: "+ كرتونة مجات زجاج",
        labelEn: "+ Glass Mugs Carton",
        item: {
          id: "wq1",
          nameAr: "مج زجاج حراري دبل وول (كرتونة)",
          nameEn: "Double-Wall Thermal Mugs",
          subAr: "الكرتونة = 6 عبوات × 2 قطعة",
          subEn: "Carton = 6 Packs × 2 pcs",
          price: 1800,
          multiUnit: {
            activeUnit: "carton",
            cartonLabelAr: "كرتونة مقفولة",
            cartonLabelEn: "Sealed Carton",
            cartonPrice: 1800,
            packLabelAr: "عبوة (فرط)",
            packLabelEn: "Pack (Retail)",
            packPrice: 330,
            packRatioAr: "6 عبوات/كرتونة",
            packRatioEn: "6 packs/ctn",
          },
        },
      },
    ],
  },
  services: {
    id: "services",
    tabLabelAr: "خدمات ومنتجات رقمية",
    tabLabelEn: "Services & Digital",
    tabSubAr: "بدون مخزون (∞) • خصومات • A5/A4",
    tabSubEn: "No Stock Limit (∞) • Discounts • A5/A4",
    branchAr: "QuazLink Services & Billing — مبيعات الاشتراكات والخدمات",
    branchEn: "QuazLink Services & Billing — Software & Services Desk",
    customerAr: "أكاديمية المستقبل للتدريب والتطوير",
    customerEn: "Future Academy for Training & Tech",
    invoiceNo: "INV-SRV-2026-0094",
    defaultFormat: "a5",
    barcodeSample: "SRV-ERP-PRO-01",
    accentColor: "purple",
    initialItems: [
      {
        id: "s1",
        nameAr: "رخصة برنامج QuazLink ERP (باقة Business Pro)",
        nameEn: "QuazLink ERP License (Business Pro Lifetime)",
        subAr: "منتج رقمي / خدمة • متاح دائماً (∞)",
        subEn: "Digital Product / Service • Unlimited (∞)",
        qty: 1,
        price: 4499,
        isService: true,
        discountType: "fixed",
        discountValue: 499,
      },
      {
        id: "s2",
        nameAr: "خدمة تركيب وتعريف طابعة حرارية + قارئ باركود",
        nameEn: "Thermal Printer & Barcode Setup Service",
        subAr: "خدمة فنية ميدانية • خصم 10%",
        subEn: "On-site Technical Setup • 10% Promo",
        qty: 1,
        price: 600,
        isService: true,
        discountType: "percent",
        discountValue: 10,
      },
      {
        id: "s3",
        nameAr: "تأسيس قاعدة الأصناف وتدريب الكاشير",
        nameEn: "Inventory Onboarding & Cashier Training",
        subAr: "خدمة استشارية • بدون مخزون (∞)",
        subEn: "Onboarding Service • No Stock (∞)",
        qty: 1,
        price: 1200,
        isService: true,
        discountType: "none",
        discountValue: 0,
      },
    ],
    quickAdds: [
      {
        id: "sq1",
        barcode: "SRV-CLOUD-SYNC",
        labelAr: "+ ربط فرع سحابي إضافي",
        labelEn: "+ Extra Cloud Branch Setup",
        item: {
          id: "sq1",
          nameAr: "تفعيل وربط فرع إضافي أونلاين",
          nameEn: "Additional Cloud Branch Activation",
          subAr: "خدمة سحابية • متاح دائماً (∞)",
          subEn: "Cloud Service • Unlimited (∞)",
          price: 1500,
          isService: true,
          discountType: "percent",
          discountValue: 15,
        },
      },
      {
        id: "sq2",
        barcode: "SRV-MAINT-YR",
        labelAr: "+ عقد صيانة ودعم سنوي",
        labelEn: "+ Annual VIP Support",
        item: {
          id: "sq2",
          nameAr: "عقد دعم فني وصيانة VIP سنوي",
          nameEn: "Annual VIP Maintenance & Support",
          subAr: "خدمة دورية • متاح دائماً (∞)",
          subEn: "Recurring Service • Unlimited (∞)",
          price: 1000,
          isService: true,
          discountType: "none",
          discountValue: 0,
        },
      },
    ],
  },
};

function getLineNet(item: DemoCartItem): { gross: number; discount: number; net: number } {
  const gross = item.price * item.qty;
  let discount = 0;
  if (item.discountType === "fixed" && item.discountValue) {
    discount = Math.min(gross, item.discountValue * item.qty);
  } else if (item.discountType === "percent" && item.discountValue) {
    discount = Math.round(((gross * item.discountValue) / 100) * 100) / 100;
  }
  return { gross, discount, net: Math.max(0, gross - discount) };
}

function formatMoney(n: number): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function InteractivePosShowcase({ isAr }: { isAr: boolean }) {
  const [scenarioId, setScenarioId] = React.useState<ScenarioId>("retail");
  const [printFormat, setPrintFormat] = React.useState<PrintFormat>("thermal");
  const [cartByScenario, setCartByScenario] = React.useState<Record<ScenarioId, DemoCartItem[]>>({
    retail: SCENARIOS.retail.initialItems,
    wholesale: SCENARIOS.wholesale.initialItems,
    services: SCENARIOS.services.initialItems,
  });
  const [lastBarcode, setLastBarcode] = React.useState<string>(SCENARIOS.retail.barcodeSample);
  const [scanFlash, setScanFlash] = React.useState(false);
  const [actionToast, setActionToast] = React.useState<string | null>(null);

  const scenario = SCENARIOS[scenarioId];
  const items = cartByScenario[scenarioId];
  const currency = isAr ? "ج.م" : "EGP";

  const switchScenario = (nextId: ScenarioId) => {
    setScenarioId(nextId);
    setPrintFormat(SCENARIOS[nextId].defaultFormat);
    setLastBarcode(SCENARIOS[nextId].barcodeSample);
    setActionToast(null);
  };

  const updateCart = (updater: (prev: DemoCartItem[]) => DemoCartItem[]) => {
    setCartByScenario((prev) => ({
      ...prev,
      [scenarioId]: updater(prev[scenarioId]),
    }));
  };

  const adjustQty = (id: string, delta: number) => {
    updateCart((prev) =>
      prev
        .map((it) => (it.id === id ? { ...it, qty: Math.max(0, it.qty + delta) } : it))
        .filter((it) => it.qty > 0)
    );
  };

  const removeItem = (id: string) => {
    updateCart((prev) => prev.filter((it) => it.id !== id));
  };

  const toggleItemUnit = (id: string) => {
    updateCart((prev) =>
      prev.map((it) => {
        if (it.id !== id || !it.multiUnit) return it;
        const nextUnit = it.multiUnit.activeUnit === "carton" ? "pack" : "carton";
        const nextPrice = nextUnit === "carton" ? it.multiUnit.cartonPrice : it.multiUnit.packPrice;
        return {
          ...it,
          price: nextPrice,
          multiUnit: { ...it.multiUnit, activeUnit: nextUnit },
        };
      })
    );
  };

  const toggleServiceDiscount = (id: string) => {
    updateCart((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        if (!it.discountType || it.discountType === "none") {
          return { ...it, discountType: "percent", discountValue: 10 };
        }
        return { ...it, discountType: "none", discountValue: 0 };
      })
    );
  };

  const handleQuickAdd = (qa: QuickAddItem) => {
    setLastBarcode(qa.barcode);
    setScanFlash(true);
    setTimeout(() => setScanFlash(false), 600);
    updateCart((prev) => {
      const existing = prev.find((i) => i.id === qa.item.id);
      if (existing) {
        return prev.map((i) => (i.id === qa.item.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { ...qa.item, qty: 1 }];
    });
  };

  const handleReset = () => {
    updateCart(() => SCENARIOS[scenarioId].initialItems);
    setLastBarcode(SCENARIOS[scenarioId].barcodeSample);
    setActionToast(null);
  };

  const triggerToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 2800);
  };

  // Financial calculations
  const totals = React.useMemo(() => {
    let gross = 0;
    let totalDiscount = 0;
    let netTotal = 0;
    for (const it of items) {
      const r = getLineNet(it);
      gross += r.gross;
      totalDiscount += r.discount;
      netTotal += r.net;
    }
    const taxable = netTotal / 1.14;
    const vat = netTotal - taxable;
    return { gross, totalDiscount, netTotal, taxable, vat };
  }, [items]);

  return (
    <section id="live-demo" className="w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-10 scroll-mt-24">
      {/* Live Section Intro & Scenario Switcher */}
      <div className="flex flex-col items-center text-center mb-6 gap-4">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>
            {isAr
              ? "تجربة حية تفاعلية (Live Interactive Demo) — جرّب تعديل الكميات، الوحدات، ونوع الفاتورة بنفسك!"
              : "Live Interactive Demo — Try editing quantities, Carton/Pack units, Services, and Invoice formats!"}
          </span>
        </div>

        {/* 3 Real-World Business Scenarios Switcher */}
        <div className="w-full max-w-4xl grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-1.5 rounded-2xl bg-[#0B101D] border border-white/10">
          {(["retail", "wholesale", "services"] as ScenarioId[]).map((id) => {
            const sc = SCENARIOS[id];
            const active = scenarioId === id;
            const Icon = id === "retail" ? Monitor : id === "wholesale" ? Package : Wrench;
            return (
              <button
                key={id}
                onClick={() => switchScenario(id)}
                className={`relative flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
                  isAr ? "text-right" : "text-left"
                } ${
                  active
                    ? id === "retail"
                      ? "bg-emerald-500/15 border border-emerald-500/45 text-white shadow-lg shadow-emerald-500/10"
                      : id === "wholesale"
                      ? "bg-cyan-500/15 border border-cyan-500/45 text-white shadow-lg shadow-cyan-500/10"
                      : "bg-purple-500/15 border border-purple-500/45 text-white shadow-lg shadow-purple-500/10"
                    : "border border-transparent text-gray-400 hover:text-white hover:bg-white/[0.04]"
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    active
                      ? id === "retail"
                        ? "bg-emerald-500/20 text-emerald-400"
                        : id === "wholesale"
                        ? "bg-cyan-500/20 text-cyan-400"
                        : "bg-purple-500/20 text-purple-400"
                      : "bg-white/5 text-gray-400"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-bold truncate">
                    {isAr ? sc.tabLabelAr : sc.tabLabelEn}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-gray-400 truncate mt-0.5">
                    {isAr ? sc.tabSubAr : sc.tabSubEn}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main App Window Chrome */}
      <div className="relative rounded-3xl bg-gradient-to-b from-[#131B2E] to-[#0A0E18] p-1 border border-emerald-500/25 shadow-2xl shadow-emerald-950/50 overflow-hidden">
        {/* Top Window Chrome */}
        <div className="min-h-[44px] px-4 py-2 bg-[#0B101D] border-b border-white/10 rounded-t-[22px] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-red-500/80 inline-block" />
            <span className="w-3 h-3 rounded-full bg-amber-500/80 inline-block" />
            <span className="w-3 h-3 rounded-full bg-emerald-500/80 inline-block" />
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-gray-300">
            <Store className="w-3.5 h-3.5 text-emerald-400" />
            <span className="truncate max-w-[260px] sm:max-w-none">
              {isAr ? scenario.branchAr : scenario.branchEn}
            </span>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono">
            <button
              onClick={handleReset}
              title={isAr ? "إعادة ضبط المثال" : "Reset Demo Cart"}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{isAr ? "إعادة ضبط" : "Reset"}</span>
            </button>
            <div className="flex items-center gap-1.5 text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{isAr ? "وردية #12 مفتوحة" : "Shift #12 Open"}</span>
            </div>
          </div>
        </div>

        {/* Interactive Mock POS Body */}
        <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-[#080C16]">
          {/* Left 7 Cols: Live Sales Register Screen */}
          <div className={`lg:col-span-7 flex flex-col gap-4 ${isAr ? "text-right" : "text-left"}`}>
            {/* Barcode & Quick-Add Bar */}
            <div className="p-3.5 rounded-2xl bg-[#0F1626] border border-white/10 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="px-3 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-mono font-bold">
                  {isAr ? "دفع سريع : F2" : "Quick Checkout : F2"}
                </span>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-xs text-gray-400">
                    {isAr ? "باركود / كود الصنف:" : "Scanned Code:"}
                  </span>
                  <div
                    className={`px-3 py-1.5 rounded-lg border font-mono text-xs sm:text-sm flex items-center gap-2 transition-all ${
                      scanFlash
                        ? "bg-emerald-500/25 border-emerald-400 text-white scale-[1.03]"
                        : "bg-black/40 border-emerald-500/40 text-emerald-300"
                    }`}
                  >
                    <span className="w-1.5 h-3.5 bg-emerald-400 animate-pulse" />
                    <span>{lastBarcode}</span>
                  </div>
                </div>
              </div>

              {/* Quick-add interactive pills */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/5">
                <span className="text-[11px] text-gray-400 font-semibold">
                  {isAr ? "إضافة سريعة للتجربة:" : "Quick-Add to Cart:"}
                </span>
                {scenario.quickAdds.map((qa) => (
                  <button
                    key={qa.id}
                    onClick={() => handleQuickAdd(qa)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-semibold transition-all cursor-pointer active:scale-95"
                  >
                    <span>{isAr ? qa.labelAr : qa.labelEn}</span>
                    <span className="text-[10px] font-mono text-emerald-200/80">
                      ({qa.item.price.toLocaleString()})
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive Items Table */}
            <div className="rounded-2xl bg-[#0E1424] border border-white/5 overflow-hidden">
              <div className="grid grid-cols-12 px-4 py-2.5 bg-white/5 text-[11px] sm:text-xs font-semibold text-gray-300 border-b border-white/5">
                <div className={`col-span-5 ${isAr ? "text-right" : "text-left"}`}>
                  {isAr ? "الصنف / الخدمة" : "Item / Service"}
                </div>
                <div className="col-span-3 text-center">{isAr ? "الكمية" : "Qty"}</div>
                <div className="col-span-2 text-center">{isAr ? "السعر" : "Price"}</div>
                <div className={`col-span-2 ${isAr ? "text-left" : "text-right"}`}>
                  {isAr ? "الصافي" : "Total"}
                </div>
              </div>

              <div className="divide-y divide-white/5 text-xs sm:text-sm min-h-[210px]">
                <AnimatePresence mode="popLayout">
                  {items.length === 0 ? (
                    <motion.div
                      key="empty"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="py-12 text-center text-gray-500 text-xs flex flex-col items-center gap-2"
                    >
                      <span>{isAr ? "السلة فارغة — أضف صنفاً من الأعلى أو اضغط إعادة ضبط" : "Cart is empty — click a quick-add item or Reset"}</span>
                      <button
                        onClick={handleReset}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 font-semibold hover:bg-emerald-500/25 cursor-pointer"
                      >
                        {isAr ? "استعادة المثال الافتراضي" : "Restore Default Demo"}
                      </button>
                    </motion.div>
                  ) : (
                    items.map((item) => {
                      const { discount, net } = getLineNet(item);
                      return (
                        <motion.div
                          key={item.id}
                          layout
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: isAr ? 20 : -20 }}
                          className="grid grid-cols-12 px-3.5 py-3 items-center hover:bg-white/[0.025] gap-1"
                        >
                          {/* Item Info + Interactive Unit/Service Badges */}
                          <div className={`col-span-5 ${isAr ? "text-right" : "text-left"} font-medium`}>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-white font-semibold leading-snug">
                                {isAr ? item.nameAr : item.nameEn}
                              </span>
                              {item.isService && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-300 text-[10px] font-bold">
                                  <InfinityIcon className="w-3 h-3" />
                                  <span>{isAr ? "خدمة" : "Service"}</span>
                                </span>
                              )}
                            </div>

                            <span className="block text-[10px] sm:text-[11px] text-gray-400 font-mono mt-0.5">
                              {isAr ? item.subAr : item.subEn}
                            </span>

                            {/* Wholesale Dual-Unit Switcher right inside cart! */}
                            {item.multiUnit && (
                              <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                                <button
                                  onClick={() => toggleItemUnit(item.id)}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border transition-all cursor-pointer ${
                                    item.multiUnit.activeUnit === "carton"
                                      ? "bg-cyan-500/20 border-cyan-400/50 text-cyan-200"
                                      : "bg-amber-500/20 border-amber-400/50 text-amber-200"
                                  }`}
                                >
                                  <Layers className="w-3 h-3" />
                                  <span>
                                    {item.multiUnit.activeUnit === "carton"
                                      ? isAr
                                        ? `📦 ${item.multiUnit.cartonLabelAr}`
                                        : `📦 ${item.multiUnit.cartonLabelEn}`
                                      : isAr
                                      ? `🛍️ ${item.multiUnit.packLabelAr}`
                                      : `🛍️ ${item.multiUnit.packLabelEn}`}
                                  </span>
                                  <span className="opacity-70 underline">
                                    ({isAr ? "تبديل" : "Switch"})
                                  </span>
                                </button>
                              </div>
                            )}

                            {/* Service Discount interactive toggle */}
                            {item.isService && (
                              <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                                <button
                                  onClick={() => toggleServiceDiscount(item.id)}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border transition-all cursor-pointer ${
                                    discount > 0
                                      ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                                      : "bg-white/5 border-white/10 text-gray-400 hover:text-white"
                                  }`}
                                >
                                  <BadgePercent className="w-3 h-3" />
                                  <span>
                                    {discount > 0
                                      ? isAr
                                        ? `خصم -${formatMoney(discount)} ${currency}`
                                        : `Discount -${formatMoney(discount)}`
                                      : isAr
                                      ? "+ تطبيق خصم 10%"
                                      : "+ Apply 10% Off"}
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Interactive +/- Qty Controls */}
                          <div className="col-span-3 flex items-center justify-center gap-1">
                            <button
                              onClick={() => adjustQty(item.id, -1)}
                              aria-label="Decrease quantity"
                              className="w-6 h-6 rounded-md bg-white/5 hover:bg-red-500/20 hover:text-red-300 border border-white/10 flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-7 text-center font-mono font-bold text-white">
                              {item.qty}
                            </span>
                            <button
                              onClick={() => adjustQty(item.id, 1)}
                              aria-label="Increase quantity"
                              className="w-6 h-6 rounded-md bg-white/5 hover:bg-emerald-500/20 hover:text-emerald-300 border border-white/10 flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => removeItem(item.id)}
                              aria-label="Remove item"
                              className="w-6 h-6 rounded-md text-gray-500 hover:text-red-400 flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>

                          {/* Unit Price */}
                          <div className="col-span-2 text-center font-mono text-gray-300 text-xs">
                            {item.price.toLocaleString()}
                          </div>

                          {/* Line Net Total */}
                          <div className={`col-span-2 ${isAr ? "text-left" : "text-right"} font-mono font-bold text-emerald-400 text-xs sm:text-sm`}>
                            {net.toLocaleString()}
                          </div>
                        </motion.div>
                      );
                    })
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Bottom Live Financial Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-white/5 border border-white/5">
                <span className="text-[10px] text-gray-400 block">
                  {isAr ? "قبل الضريبة" : "Subtotal (Excl. Tax)"}
                </span>
                <span className="text-sm font-bold font-mono text-gray-200">
                  {formatMoney(totals.taxable)} {currency}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/5">
                <span className="text-[10px] text-purple-300 block">
                  {isAr ? "إجمالي الخصومات" : "Total Discount"}
                </span>
                <span className="text-sm font-bold font-mono text-purple-300">
                  {totals.totalDiscount > 0 ? `-${formatMoney(totals.totalDiscount)}` : "0.00"} {currency}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/5">
                <span className="text-[10px] text-amber-300 block">
                  {isAr ? "ضريبة القيمة المضافة (14%)" : "VAT (14%)"}
                </span>
                <span className="text-sm font-bold font-mono text-amber-400">
                  {formatMoney(totals.vat)} {currency}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35">
                <span className="text-[10px] text-emerald-300 block font-semibold">
                  {isAr ? "الصافي النهائي" : "Grand Total Due"}
                </span>
                <span className="text-base font-black font-mono text-emerald-400">
                  {formatMoney(totals.netTotal)} {currency}
                </span>
              </div>
            </div>
          </div>

          {/* Right 5 Cols: Live 80mm / A4 / A5 Document Simulator */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className="p-4 rounded-2xl bg-[#0F1626] border border-emerald-500/20 flex flex-col items-center h-full justify-between">
              {/* Format Switcher Pills */}
              <div className="w-full flex flex-col items-center gap-2 mb-3">
                <div className="inline-flex p-1 rounded-xl bg-black/40 border border-white/10 gap-1">
                  <button
                    onClick={() => setPrintFormat("thermal")}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      printFormat === "thermal"
                        ? "bg-emerald-500 text-black shadow"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>{isAr ? "80mm حراري" : "80mm Thermal"}</span>
                  </button>
                  <button
                    onClick={() => setPrintFormat("a4")}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      printFormat === "a4"
                        ? "bg-cyan-500 text-black shadow"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{isAr ? "فاتورة A4 رسمية" : "A4 Official"}</span>
                  </button>
                  <button
                    onClick={() => setPrintFormat("a5")}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      printFormat === "a5"
                        ? "bg-purple-500 text-white shadow"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isAr ? "فاتورة A5 مدمجة" : "A5 Compact"}</span>
                  </button>
                </div>
                <span className="text-[10px] text-gray-400">
                  {printFormat === "thermal"
                    ? isAr
                      ? "طباعة حرارية فورية (1.8ms) متوافقة مع Xprinter / Epson"
                      : "1.8ms instant ESC/POS thermal receipt rendering"
                    : printFormat === "a4"
                    ? isAr
                      ? "فاتورة ضريبية رسمية A4 للشركات والجملة والخدمات مع QR"
                      : "Official A4 B2B Tax Invoice with ETA TLV QR & Signatures"
                    : isAr
                    ? "نموذج A5 نصف صفحة اقتصادي للخدمات ومحلات الجملة والكمبيوتر"
                    : "Compact Half-Page A5 Invoice ideal for Services & Wholesale"}
                </span>
              </div>

              {/* LIVE PAPER PREVIEW */}
              <div className="w-full flex items-center justify-center flex-1 py-1">
                <AnimatePresence mode="wait">
                  {printFormat === "thermal" ? (
                    /* 80MM THERMAL RECEIPT */
                    <motion.div
                      key="thermal"
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      transition={{ duration: 0.2 }}
                      className={`w-full max-w-[265px] bg-white text-black p-4 rounded-lg shadow-xl font-mono text-[10px] ${
                        isAr ? "text-right" : "text-left"
                      } space-y-2 border border-gray-300`}
                    >
                      <div className="text-center font-bold text-xs pb-1.5 border-b border-dashed border-gray-400">
                        {isAr ? "شركة كواز لينك للتجارة" : "QuazLink Commerce Co."}
                        <div className="text-[8.5px] font-normal text-gray-600">
                          {isAr ? "سجل ضريبي: 489182 | س.ت: 233-901" : "Tax ID: 489182 | CR: 233-901"}
                        </div>
                      </div>

                      <div className="flex justify-between text-[9.5px]">
                        <span>{isAr ? "رقم الفاتورة:" : "Invoice #:"}</span>
                        <span className="font-bold">{scenario.invoiceNo}</span>
                      </div>
                      <div className="flex justify-between text-[9.5px]">
                        <span>{isAr ? "العميل:" : "Customer:"}</span>
                        <span className="truncate max-w-[140px]">{isAr ? scenario.customerAr : scenario.customerEn}</span>
                      </div>

                      <div className="border-t border-b border-dashed border-gray-400 py-1.5 text-[9.5px] space-y-1.5 max-h-[145px] overflow-y-auto">
                        {items.map((it) => {
                          const { net, discount } = getLineNet(it);
                          return (
                            <div key={it.id}>
                              <div className="flex justify-between font-bold gap-2">
                                <span className="truncate">
                                  {isAr ? it.nameAr : it.nameEn} ×{it.qty}
                                </span>
                                <span className="shrink-0">{formatMoney(net)}</span>
                              </div>
                              {it.multiUnit && (
                                <div className="text-[8px] text-gray-600">
                                  [{it.multiUnit.activeUnit === "carton"
                                    ? isAr ? it.multiUnit.cartonLabelAr : it.multiUnit.cartonLabelEn
                                    : isAr ? it.multiUnit.packLabelAr : it.multiUnit.packLabelEn}]
                                </div>
                              )}
                              {discount > 0 && (
                                <div className="text-[8px] text-emerald-700">
                                  {isAr ? `خصم خدمة: -${formatMoney(discount)}` : `Discount: -${formatMoney(discount)}`}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="space-y-0.5 text-[9.5px]">
                        {totals.totalDiscount > 0 && (
                          <div className="flex justify-between text-emerald-700">
                            <span>{isAr ? "الخصم:" : "Discount:"}</span>
                            <span>-{formatMoney(totals.totalDiscount)}</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span>{isAr ? "خاضع للضريبة:" : "Taxable:"}</span>
                          <span>{formatMoney(totals.taxable)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>{isAr ? "ضريبة 14%:" : "VAT 14%:"}</span>
                          <span>{formatMoney(totals.vat)}</span>
                        </div>
                        <div className="flex justify-between font-black text-xs pt-1 border-t border-gray-300">
                          <span>{isAr ? "الإجمالي:" : "Net Total:"}</span>
                          <span>{formatMoney(totals.netTotal)} {currency}</span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-dashed border-gray-400 flex flex-col items-center gap-1">
                        <div className="w-12 h-12 bg-gray-900 rounded p-1 flex items-center justify-center text-white">
                          <QrCode className="w-9 h-9 text-white" />
                        </div>
                        <span className="text-[8px] text-gray-600">
                          {isAr ? "إيصال إلكتروني معتمد (ETA TLV QR)" : "Certified ETA TLV Electronic Receipt"}
                        </span>
                      </div>
                    </motion.div>
                  ) : (
                    /* A4 OFFICIAL / A5 COMPACT TAX INVOICE */
                    <motion.div
                      key={printFormat}
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      transition={{ duration: 0.2 }}
                      className={`w-full ${
                        printFormat === "a4" ? "max-w-[390px] p-4" : "max-w-[345px] p-3"
                      } bg-white text-slate-900 rounded-lg shadow-2xl border border-slate-300 ${
                        isAr ? "text-right" : "text-left"
                      } space-y-2.5`}
                    >
                      {/* Official Invoice Header */}
                      <div className="flex items-start justify-between gap-2 pb-2 border-b-2 border-slate-900">
                        <div>
                          <div className="font-black text-xs sm:text-sm text-slate-900">
                            {isAr ? "كواز لينك للتجارة والحلول" : "QuazLink ERP Solutions"}
                          </div>
                          <div className="text-[8.5px] text-slate-500">
                            {isAr ? "القاهرة، مصر • سجل ضريبي: 489-182-502" : "Cairo, Egypt • Tax Reg: 489-182-502"}
                          </div>
                        </div>
                        <div className="px-2 py-1 rounded bg-slate-900 text-white text-center shrink-0">
                          <div className="text-[9px] font-extrabold leading-tight">
                            {printFormat === "a4"
                              ? isAr ? "فاتورة ضريبية رسمية A4" : "OFFICIAL A4 INVOICE"
                              : isAr ? "فاتورة مدمجة A5" : "COMPACT A5 INVOICE"}
                          </div>
                          <div className="text-[7px] text-emerald-300 font-mono">{scenario.invoiceNo}</div>
                        </div>
                      </div>

                      {/* Two-Column Meta Box */}
                      <div className="grid grid-cols-2 gap-2 text-[8.5px] bg-slate-50 p-2 rounded border border-slate-200">
                        <div>
                          <span className="text-slate-400 block font-bold">
                            {isAr ? "بيانات العميل:" : "Bill To:"}
                          </span>
                          <span className="font-bold text-slate-800 block truncate">
                            {isAr ? scenario.customerAr : scenario.customerEn}
                          </span>
                        </div>
                        <div className={isAr ? "text-left" : "text-right"}>
                          <span className="text-slate-400 block font-bold">
                            {isAr ? "نوع التعامل:" : "Order Mode:"}
                          </span>
                          <span className="font-bold text-emerald-700 block">
                            {scenarioId === "wholesale"
                              ? isAr ? "جملة / وحدات متعددة" : "Wholesale B2B"
                              : scenarioId === "services"
                              ? isAr ? "خدمات ورقمي (بدون مخزون)" : "Services / Digital"
                              : isAr ? "مبيعات قطاعي / ضمان" : "Retail / Warranty"}
                          </span>
                        </div>
                      </div>

                      {/* Official Table */}
                      <div className="border border-slate-200 rounded overflow-hidden">
                        <div className="grid grid-cols-12 bg-slate-900 text-white text-[8px] font-bold px-2 py-1">
                          <div className="col-span-6">{isAr ? "البيان والوحدة" : "Description & Unit"}</div>
                          <div className="col-span-2 text-center">{isAr ? "الكمية" : "Qty"}</div>
                          <div className="col-span-2 text-center">{isAr ? "السعر" : "Unit"}</div>
                          <div className={`col-span-2 ${isAr ? "text-left" : "text-right"}`}>{isAr ? "الإجمالي" : "Net"}</div>
                        </div>
                        <div className="divide-y divide-slate-200 text-[8.5px] max-h-[120px] overflow-y-auto">
                          {items.map((it) => {
                            const { net, discount } = getLineNet(it);
                            return (
                              <div key={it.id} className="grid grid-cols-12 px-2 py-1.5 items-center">
                                <div className="col-span-6 pr-1">
                                  <div className="font-bold text-slate-900 truncate">
                                    {isAr ? it.nameAr : it.nameEn}
                                  </div>
                                  <div className="text-[7.5px] text-slate-500 flex items-center gap-1">
                                    {it.multiUnit ? (
                                      <span className="text-cyan-700 font-semibold">
                                        {it.multiUnit.activeUnit === "carton"
                                          ? isAr ? it.multiUnit.cartonLabelAr : it.multiUnit.cartonLabelEn
                                          : isAr ? it.multiUnit.packLabelAr : it.multiUnit.packLabelEn}
                                      </span>
                                    ) : it.isService ? (
                                      <span className="text-purple-700 font-semibold">
                                        {isAr ? "خدمة / ∞" : "Service / ∞"}
                                      </span>
                                    ) : (
                                      <span>{isAr ? "قطعة" : "Pcs"}</span>
                                    )}
                                    {discount > 0 && (
                                      <span className="text-emerald-700 font-bold">
                                        (-{formatMoney(discount)})
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="col-span-2 text-center font-mono">{it.qty}</div>
                                <div className="col-span-2 text-center font-mono">{it.price.toLocaleString()}</div>
                                <div className={`col-span-2 font-mono font-bold ${isAr ? "text-left" : "text-right"}`}>
                                  {net.toLocaleString()}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Totals + ETA QR Footer */}
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <div className="flex items-center gap-2">
                          <div className="w-11 h-11 bg-slate-900 rounded p-1 flex items-center justify-center shrink-0">
                            <QrCode className="w-8 h-8 text-white" />
                          </div>
                          <div className="text-[7.5px] text-slate-500 leading-tight max-w-[115px]">
                            <div className="font-bold text-slate-800">ETA TLV QR</div>
                            {isAr ? "رمز التحقق الإلكتروني المعتمد للضرائب" : "Verified Egyptian Tax Authority QR"}
                          </div>
                        </div>

                        <div className="min-w-[135px] space-y-0.5 text-[8.5px]">
                          {totals.totalDiscount > 0 && (
                            <div className="flex justify-between text-emerald-700 font-semibold">
                              <span>{isAr ? "الخصم:" : "Discount:"}</span>
                              <span className="font-mono">-{formatMoney(totals.totalDiscount)}</span>
                            </div>
                          )}
                          <div className="flex justify-between text-slate-600">
                            <span>{isAr ? "الضريبة 14%:" : "VAT 14%:"}</span>
                            <span className="font-mono">{formatMoney(totals.vat)}</span>
                          </div>
                          <div className="flex justify-between bg-slate-900 text-white px-2 py-1 rounded font-black text-[9.5px]">
                            <span>{isAr ? "المستحق:" : "TOTAL:"}</span>
                            <span className="font-mono">{formatMoney(totals.netTotal)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Signatures strip on A4 */}
                      {printFormat === "a4" && (
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-dashed border-slate-300 text-center text-[7.5px] text-slate-400">
                          <div>{isAr ? "توقيع العميل" : "Customer Sign"}</div>
                          <div>{isAr ? "توقيع المحاسب" : "Accountant"}</div>
                          <div>{isAr ? "ختم المنشأة" : "Company Stamp"}</div>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Action Buttons & Live Toast */}
              <div className="w-full mt-3 space-y-2">
                {actionToast && (
                  <div className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold text-center animate-pulse">
                    {actionToast}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() =>
                      triggerToast(
                        printFormat === "thermal"
                          ? isAr
                            ? "✅ تم إرسال أمر الطباعة الحرارية (80mm) في 1.8ms!"
                            : "✅ Sent to 80mm Thermal Printer in 1.8ms!"
                          : isAr
                          ? `✅ تم تجهيز فاتورة ${printFormat.toUpperCase()} الرسمية للطباعة أو PDF!`
                          : `✅ Official ${printFormat.toUpperCase()} Invoice ready to print/PDF!`
                      )
                    }
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs transition-all cursor-pointer active:scale-95"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{isAr ? "معاينة طباعة" : "Test Print"}</span>
                  </button>
                  <button
                    onClick={() =>
                      triggerToast(
                        isAr
                          ? "💬 الفاتورة جاهزة للإرسال الفوري على واتساب العميل!"
                          : "💬 Invoice formatted & ready for 1-click WhatsApp share!"
                      )
                    }
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#4ade80] border border-[#25D366]/35 font-bold text-xs transition-all cursor-pointer active:scale-95"
                  >
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                      <path d="M12.031 2C6.504 2 2.008 6.494 2.008 12.018c0 1.766.462 3.49 1.339 5.01L2 22l5.106-1.339a9.978 9.978 0 004.925 1.298h.004c5.524 0 10.02-4.494 10.024-10.018A9.956 9.956 0 0019.123 4.93 9.953 9.953 0 0012.031 2zm5.826 14.225c-.246.693-1.436 1.324-1.988 1.404-.503.073-1.157.105-1.869-.121-.434-.138-.993-.323-1.706-.631-3.003-1.297-4.962-4.324-5.111-4.524-.149-.199-1.221-1.624-1.221-3.098 0-1.474.772-2.199 1.046-2.498.274-.299.598-.374.797-.374.199 0 .399.002.573.01.184.009.431-.07.674.515.249.598.847 2.072.922 2.222.075.15.125.324.025.524-.1.199-.149.324-.299.499-.15.175-.314.39-.449.524-.15.149-.306.311-.131.61.174.299.776 1.281 1.667 2.075 1.146 1.022 2.111 1.339 2.41 1.488.299.15.474.125.648-.075.175-.199.748-.873.947-1.172.199-.299.399-.249.673-.15.274.1 1.744.823 2.043.972.299.15.499.225.573.349.075.125.075.724-.171 1.417z" />
                    </svg>
                    <span>{isAr ? "إرسال واتساب" : "Send WhatsApp"}</span>
                  </button>
                </div>
                <div className="flex items-center justify-center gap-1.5 text-[11px] text-emerald-300/90 pt-0.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    {printFormat === "thermal"
                      ? isAr ? "طابعة Xprinter 80mm متصلة وجاهزة" : "Xprinter 80mm Connected & Ready"
                      : isAr ? "محرك طباعة A4/A5 والـ PDF جاهز للعمل" : "A4/A5 & PDF Print Engine Ready"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
