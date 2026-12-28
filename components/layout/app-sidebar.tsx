"use client";
import Image from "next/image";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { LayoutDashboard, ClipboardList, Users, UserRound, ShoppingCart, FileText, CalendarCheck, Fish, CreditCard, Wallet, Landmark, BarChart3, BrainCircuit, Settings, LogOut, Loader2, ChevronRight, Menu as MenuIcon, X } from "lucide-react";

const translations = {
  en: {
    navigation: "MAIN MENU",
    dashboard: "Dashboard",
    bepari: "Party Accounts",
    paikar: "Paikar Accounts",
    tukka: "Daily Tukka",
    sales: "Sales Management",
    invoices: "Party Invoices",
    paikarInvoices: "Paikar Invoices",
    dailyClosing: "Daily Closing",
    fishTypes: "Fish Types",
    payments: "Payments",
    cashbook: "Cashbook",
    bankbook: "Bankbook",
    reports: "Reports",
    aiAnalyst: "AI Analyst",
    settings: "Settings",
    staff: "Staff Management",
    logout: "Logout",
    loggingOut: "Logging out...",
    logoutFailed: "Could not log out. Please try again.",
  },
  bn: {
    navigation: "\u09AA\u09CD\u09B0\u09A7\u09BE\u09A8\u0020\u09AE\u09C7\u09A8\u09C1",
    dashboard: "\u09A1\u09CD\u09AF\u09BE\u09B6\u09AC\u09CB\u09B0\u09CD\u09A1",
    bepari: "\u09AA\u09BE\u09B0\u09CD\u099F\u09BF\u0020\u09B9\u09BF\u09B8\u09BE\u09AC",
    paikar: "\u09AA\u09BE\u0987\u0995\u09BE\u09B0\u0020\u09B9\u09BF\u09B8\u09BE\u09AC",
    tukka: "\u09A6\u09C8\u09A8\u09BF\u0995\u0020\u099F\u09C1\u0995\u09BE",
    sales: "\u09AC\u09BF\u0995\u09CD\u09B0\u09AF\u09BC\u0020\u09AC\u09CD\u09AF\u09AC\u09B8\u09CD\u09A5\u09BE\u09AA\u09A8\u09BE",
    invoices: "\u09AA\u09BE\u09B0\u09CD\u099F\u09BF\u0020\u0987\u09A8\u09AD\u09AF\u09BC\u09C7\u09B8",
    paikarInvoices: "\u09AA\u09BE\u0987\u0995\u09BE\u09B0\u0020\u0987\u09A8\u09AD\u09AF\u09BC\u09C7\u09B8",
    dailyClosing: "\u09A6\u09C8\u09A8\u09BF\u0995\u0020\u0995\u09CD\u09B2\u09CB\u099C\u09BF\u0982",
    fishTypes: "\u09AE\u09BE\u099B\u09C7\u09B0\u0020\u09A7\u09B0\u09A8",
    payments: "\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F",
    cashbook: "\u0995\u09CD\u09AF\u09BE\u09B6\u09AC\u09C1\u0995",
    bankbook: "\u09AC\u09CD\u09AF\u09BE\u0982\u0995\u09AC\u09C1\u0995",
    reports: "\u09B0\u09BF\u09AA\u09CB\u09B0\u09CD\u099F",
    aiAnalyst: "\u098F\u0986\u0987 \u09AC\u09BF\u09B6\u09CD\u09B2\u09C7\u09B7\u0995",
    settings: "\u09B8\u09C7\u099F\u09BF\u0982\u09B8",
    staff: "\u09B8\u09CD\u099F\u09BE\u09AB\u0020\u09AE\u09CD\u09AF\u09BE\u09A8\u09C7\u099C\u09AE\u09C7\u09A8\u09CD\u099F",
    logout: "\u09B2\u0997\u0986\u0989\u099F",
    loggingOut: "\u09B2\u0997\u0986\u0989\u099F\u0020\u09B9\u099A\u09CD\u099B\u09C7...",
    logoutFailed: "\u09B2\u0997\u0986\u0989\u099F\u0020\u0995\u09B0\u09BE\u0020\u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964\u0020\u0986\u09AC\u09BE\u09B0\u0020\u099A\u09C7\u09B7\u09CD\u099F\u09BE\u0020\u0995\u09B0\u09C1\u09A8\u0964",
  },
};

const menu = [
  { key: "dashboard", icon: "DB", path: "/dashboard" },
  { key: "tukka", icon: "DT", path: "/tukka" },
  { key: "bepari", icon: "PA", path: "/beparis" },
  { key: "paikar", icon: "PK", path: "/paikars" },
  { key: "sales", icon: "SL", path: "/sales" },
  { key: "invoices", icon: "PI", path: "/invoices" },
  { key: "paikarInvoices", icon: "PK", path: "/paikar-invoices" },
  { key: "dailyClosing", icon: "DC", path: "/daily-closing" },
  { key: "fishTypes", icon: "FT", path: "/fish-types" },
  { key: "payments", icon: "PM", path: "/payments" },
  { key: "cashbook", icon: "CB", path: "/cashbook" },
  { key: "bankbook", icon: "BB", path: "/bankbook" },
  { key: "reports", icon: "RP", path: "/reports" },
  { key: "aiAnalyst", icon: "AI", path: "/ai-analyst" },
  { key: "settings", icon: "ST", path: "/settings" },
  { key: "staff", icon: "SF", path: "/staff" },
] as const;

const iconMap = {
  dashboard: LayoutDashboard,
  tukka: ClipboardList,
  bepari: Users,
  paikar: UserRound,
  sales: ShoppingCart,
  invoices: FileText,
  paikarInvoices: FileText,
  dailyClosing: CalendarCheck,
  fishTypes: Fish,
  payments: CreditCard,
  cashbook: Wallet,
  bankbook: Landmark,
  reports: BarChart3,
  aiAnalyst: BrainCircuit,
  settings: Settings,
  staff: Users,
};
export default function AppSidebar() {
  const locale = useLocale() as "en" | "bn";
  const router = useRouter();
  const pathname = usePathname();
  const t = translations[locale];
  const supabase = createClient();

  const [isAdmin, setIsAdmin] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;

    fetch(`/${locale}/api/staff/access`, { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        if (active) setIsAdmin(data?.isAdmin === true);
      })
      .catch(() => {
        if (active) setIsAdmin(false);
      });

    return () => {
      active = false;
    };
  }, [locale]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setIsMobileMenuOpen(false);
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isMobileMenuOpen]);

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError("");

    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout failed:", error);
      setLogoutError(t.logoutFailed);
      setLoggingOut(false);
      return;
    }

    setIsMobileMenuOpen(false);
    router.replace(`/${locale}/login`);
    router.refresh();
  }

  return (
    <aside className="relative z-50 w-full shrink-0 bg-[#17243a] text-white md:sticky md:top-0 md:flex md:h-screen md:w-64 md:flex-col md:self-start">
      <div className="fixed left-3 right-3 top-3 z-[60] flex items-center justify-between rounded-2xl border border-white/10 bg-[#17243a]/95 px-4 py-2 shadow-xl shadow-slate-900/20 backdrop-blur-xl md:static md:flex-col md:items-center md:justify-start md:w-full md:rounded-none md:border-0 md:border-b md:border-white/10 md:bg-[#17243a] md:px-6 md:py-6 md:shadow-none md:backdrop-blur-none">
        <div className="mb-0 flex w-full items-center justify-center gap-3 md:mb-0">
          <Image
            src="/tkb-logo-final.png"
            alt="TKB Logo"
            width={48}
            height={56}
            className="h-14 w-12 shrink-0 object-contain"
            priority
          />
          <div
            className="font-sans text-[24px] font-bold leading-tight tracking-wide text-white"
            style={{ fontFamily: "Helvetica, Arial, sans-serif" }}
          >
            TKB
            <span className="block text-[12px] font-normal tracking-[0.12em] text-[#d6b36a]">SOLUTIONS</span>
          </div>
        </div>
        <p className="mt-3 hidden w-full text-center text-xs leading-5 text-slate-300 md:block">
          M/s Tapan Kumar Barua
        </p>
        <button
          type="button"
          onClick={() => setIsMobileMenuOpen((open) => !open)}
          aria-label={isMobileMenuOpen ? (locale === "bn" ? "à¦®à§‡à¦¨à§ à¦¬à¦¨à§à¦§ à¦•à¦°à§à¦¨" : "Close navigation menu") : (locale === "bn" ? "à¦®à§‡à¦¨à§ à¦–à§à¦²à§à¦¨" : "Open navigation menu")}
          aria-expanded={isMobileMenuOpen}
          aria-controls="tkb-mobile-navigation"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/15 text-white transition-colors hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-[#c49a45] md:hidden"
        >
          {isMobileMenuOpen ? <X size={23} /> : <MenuIcon size={23} />}
        </button>
      </div>

      <div className="h-[4.5rem] md:hidden" />

      <nav
        id="tkb-mobile-navigation"
        className={`${isMobileMenuOpen ? "block" : "hidden"} fixed left-3 right-3 top-[4.5rem] z-50 max-h-[calc(100dvh-11rem)] overflow-y-auto rounded-2xl border border-white/10 bg-[#17243a]/98 p-4 shadow-2xl backdrop-blur-xl md:static md:left-auto md:right-auto md:top-auto md:z-auto md:max-h-none md:!flex md:flex-1 md:flex-col md:rounded-none md:border-0 md:bg-[#17243a] md:p-4 md:shadow-none md:backdrop-blur-none`}
      >
        <p className="mb-3 px-3 text-xs font-semibold tracking-widest text-[#d6b36a]">
          {t.navigation}
        </p>

        <div className="flex w-full min-w-0 flex-col gap-1 overflow-x-hidden pb-2 md:block md:space-y-1 md:overflow-visible md:pb-0">
          {menu
            .filter((item) => item.key !== "staff" || isAdmin)
            .map((item) => {
              const itemPath = `/${locale}${item.path}`;
              const active = pathname === itemPath || pathname.startsWith(`${itemPath}/`);
              const Icon = iconMap[item.key];

              return (
                <button
                  key={item.key}
                  onClick={() => router.push(`/${locale}${item.path}`)}
                  aria-current={active ? "page" : undefined}
                  className={`group relative flex w-full min-w-0 items-center gap-3 rounded-lg px-3 py-3 text-left text-sm transition-[background-color,color,box-shadow,transform] duration-300 ease-out hover:-translate-y-0.5 hover:bg-white/10 motion-reduce:transform-none motion-reduce:transition-none ${
                    active
                      ? "bg-[#c49a45] font-semibold text-[#17243a] shadow-[0_4px_14px_rgba(196,154,69,0.22)] hover:bg-[#d0a64e]"
                      : "text-slate-200 hover:text-white"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute left-0 top-1/2 hidden w-1 -translate-y-1/2 rounded-full bg-[#17243a] transition-[height,opacity] duration-300 ease-out md:block motion-reduce:transition-none ${
                      active ? "h-6 opacity-80" : "h-0 opacity-0"
                    }`}
                  />
                  <span className="flex w-5 items-center justify-center transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none">
                    <Icon size={18} strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0 flex-1 whitespace-normal break-words">{t[item.key]}</span>
                </button>
              );
            })}
        </div>
      </nav>

      <div className={`${isMobileMenuOpen ? "block" : "hidden"} fixed bottom-3 left-3 right-3 z-50 rounded-2xl border border-white/10 bg-[#17243a]/98 p-4 shadow-2xl backdrop-blur-xl md:static md:!block md:rounded-none md:border-t md:border-x-0 md:border-b-0 md:bg-[#17243a] md:shadow-none md:backdrop-blur-none`}>
        {logoutError && (
          <p role="alert" className="mb-3 rounded-lg bg-red-500/10 p-2 text-xs text-red-200">
            {logoutError}
          </p>
        )}
        <p className="text-xs text-slate-400">TKB Solutions Â© 2026</p>
        <button
  onClick={handleLogout}
  disabled={loggingOut}
  className="group mt-4 flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3 transition-all duration-200 hover:border-[#c49a45]/50 hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-50"
>
  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#c49a45]/15 text-[#d6b36a] transition-colors group-hover:bg-[#c49a45]/25">
    {loggingOut ? (
      <Loader2 size={19} className="animate-spin" />
    ) : (
      <LogOut size={19} strokeWidth={1.9} />
    )}
  </span>
  <span className="flex-1 text-left">
    <span className="block text-sm font-semibold text-white">
      {loggingOut ? t.loggingOut : t.logout}
    </span>
    <span className="mt-0.5 block text-[11px] text-slate-400">
      Sign out of your account
    </span>
  </span>
  {!loggingOut && (
    <ChevronRight size={17} className="text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-[#d6b36a]" />
  )}
</button>
      </div>
    </aside>
  );
}
