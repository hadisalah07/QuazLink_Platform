"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, Users, Zap, Settings, Workflow, PenSquare, ShoppingBag, LogOut, ChevronLeft, ChevronRight, Receipt, Download, Store, ShieldCheck, Activity, Smartphone, Headphones, MessageSquare, Tv } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";
import { logout, type AuthUser } from "@/lib/api";
import { PLATFORM_VERSION } from "@/lib/version";
import { useLanguage } from "@/context/LanguageContext";

interface NavItem {
  key: string;
  enName: string;
  arName: string;
  href: string;
  icon: any;
  badge?: string;
}

const baseNavItems: NavItem[] = [
  { key: "dashboard", enName: "Dashboard", arName: "لوحة التحكم", href: "/dashboard", icon: LayoutDashboard },
  { key: "workflows", enName: "Workflows", arName: "سير العمل المؤتمت", href: "/workflows", icon: Workflow },
  { key: "accounts", enName: "Accounts", arName: "الحسابات المرتبطة", href: "/accounts", icon: Users },
  { key: "catalogs", enName: "Catalogs", arName: "كتالوجات المنتجات", href: "/catalogs", icon: ShoppingBag },
  { key: "compose", enName: "Compose", arName: "صانع المنشورات", href: "/compose", icon: PenSquare },
  { key: "integrations", enName: "Invoices & WhatsApp", arName: "الفواتير والواتساب", href: "/integrations", icon: Receipt },
  { key: "runs", enName: "Runs", arName: "سجل التشغيل", href: "/runs", icon: Zap },
  { key: "pos", enName: "POS & ERP Portal | Prices", arName: "بوابة POS & ERP | الأسعار", href: "/pos", icon: Store },
  { key: "download", enName: "Downloads & Apps", arName: "التنزيلات والبرامج", href: "/download", icon: Download },
  { key: "contact", enName: "Support & Contact", arName: "الدعم والتواصل", href: "/contact", icon: Headphones },
  { key: "settings", enName: "Settings", arName: "الإعدادات", href: "/settings", icon: Settings },
];

function initials(user: AuthUser): string {
  const base = (user.name?.trim() || user.email).trim();
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return base.slice(0, 2).toUpperCase();
}

export function Sidebar({ user }: { user: AuthUser }) {
  const { isAr } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = React.useState(false);
  const [isHovered, setIsHovered] = React.useState(false);
  const isExpanded = isHovered;

  const isAdmin = user.role === "admin" || user.email.toLowerCase() === "hadisalah07@gmail.com";
  const hasEnterpriseCloud = Boolean(user.hasEnterpriseCloud) || isAdmin;
  const navItems: NavItem[] = React.useMemo(() => {
    const items = [...baseNavItems];
    // Show Live POS Monitor ONLY for Enterprise Cloud subscribers & Admins
    if (hasEnterpriseCloud) {
      items.splice(1, 0, {
        key: "monitor",
        enName: "Live POS Monitor",
        arName: "مراقبة نقاط البيع الحية",
        href: "/monitor",
        icon: Activity,
        badge: "CLOUD",
      });
    }
    if (!isAdmin) return items;
    // Insert Admin Console & Inquiries right after Dashboard for high visibility
    items.splice(1, 0, 
      {
        key: "admin",
        enName: "Admin Console",
        arName: "لوحة تحكم الإدارة",
        href: "/admin",
        icon: ShieldCheck,
        badge: "ADMIN",
      },
      {
        key: "inquiries",
        enName: "Customer Inquiries",
        arName: "استفسارات العملاء",
        href: "/admin/contacts",
        icon: MessageSquare,
        badge: "INBOX",
      },
      {
        key: "tv-studio",
        enName: "TV Mirror Studio",
        arName: "مرآة وتحكم التلفزيون",
        href: "/tv-studio",
        icon: Tv,
        badge: "LIVE",
      }
    );
    return items;
  }, [isAdmin, hasEnterpriseCloud]);

  const displayName = user.name || user.email.split("@")[0];

  async function handleLogout() {
    setSigningOut(true);
    try {
      await logout();
    } catch (e) {
      console.error("Logout error:", e);
    }
    window.location.href = "/login";
  }

  return (
    <div className="relative w-20 h-full flex-shrink-0 z-40">
      <aside
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={cn(
          "absolute inset-y-0 start-0 border-e border-white/10 bg-[var(--color-quaz-bg)]/95 backdrop-blur-xl flex flex-col h-full transition-all duration-200 ease-out",
          isExpanded
            ? "w-64 shadow-[12px_0_36px_rgba(0,0,0,0.65)] border-cyan-500/20"
            : "w-20"
        )}
      >
        <div className="h-16 flex items-center justify-between px-6 border-b border-white/10">
          <Link href="/" className="flex items-center space-x-2.5 group">
            <img src="/logo.png" alt="QuazLink Logo" className="w-8 h-8 flex-shrink-0 object-contain drop-shadow-[0_0_8px_rgba(34,211,238,0.4)] group-hover:drop-shadow-[0_0_20px_rgba(34,211,238,0.9)] transition-all duration-300" />
            {isExpanded && (
              <div className="flex items-center space-x-2">
                <span className="font-semibold text-lg text-white tracking-tight whitespace-nowrap">QuazLink</span>
                <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-md bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 tracking-wider">
                  {PLATFORM_VERSION}
                </span>
              </div>
            )}
          </Link>
        </div>

      <nav className="flex-1 overflow-y-auto no-scrollbar py-6 px-4 space-y-1">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          const label = isAr ? item.arName : item.enName;
          return (
            <Link
              key={item.href}
              href={item.href}
              title={!isExpanded ? label : undefined}
              className={cn(
                "flex items-center space-x-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors overflow-hidden",
                isActive
                  ? "bg-white/10 text-white"
                  : "text-gray-400 hover:bg-white/5 hover:text-white",
                !isExpanded && "justify-center px-0"
              )}
            >
              <item.icon className={cn("w-5 h-5 flex-shrink-0", isActive ? "text-[var(--color-quaz-cyan)]" : "")} />
              {isExpanded && (
                <div className="flex items-center justify-between flex-1 min-w-0">
                  <span className="whitespace-nowrap truncate">{label}</span>
                  {item.badge && (
                    <span className="ml-2 text-[9px] font-bold font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex-shrink-0">
                      {item.badge}
                    </span>
                  )}
                </div>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 space-y-2">
        <div className={cn("flex items-center rounded-lg overflow-hidden", isExpanded ? "space-x-3 p-2" : "justify-center p-0 mb-4")}>
          <div className="w-8 h-8 flex-shrink-0 rounded-full bg-gradient-to-tr from-gray-700 to-gray-600 flex items-center justify-center text-xs font-medium border border-white/10" title={!isExpanded ? displayName : undefined}>
            {initials(user)}
          </div>
          {isExpanded && (
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-medium text-white leading-tight truncate">{displayName}</span>
              <span className="text-xs text-gray-500 truncate">{user.email}</span>
            </div>
          )}
        </div>
        <button
          onClick={handleLogout}
          disabled={signingOut}
          title={!isExpanded ? (isAr ? "تسجيل الخروج" : "Sign out") : undefined}
          className={cn(
            "flex items-center space-x-3 px-3 py-2 rounded-lg text-sm font-medium text-gray-400 hover:bg-white/5 hover:text-white transition-colors disabled:opacity-60 disabled:cursor-not-allowed overflow-hidden cursor-pointer",
            isExpanded ? "w-full" : "w-10 h-10 justify-center mx-auto px-0"
          )}
        >
          <LogOut className="w-5 h-5 flex-shrink-0" />
          {isExpanded && (
            <span className="whitespace-nowrap">
              {isAr
                ? signingOut ? "جاري الخروج…" : "تسجيل الخروج"
                : signingOut ? "Signing out…" : "Sign out"}
            </span>
          )}
        </button>

        {isExpanded && (
          <div className="pt-2 px-1 flex items-center justify-between text-[11px] text-gray-500 font-mono">
            <span>{isAr ? "المنصة" : "Platform"}</span>
            <span className="text-cyan-400 font-semibold">{PLATFORM_VERSION}</span>
          </div>
        )}
      </div>
      </aside>
    </div>
  );
}
