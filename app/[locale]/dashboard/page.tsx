"use client";
import { useEffect, useRef, useState } from "react";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import AppSidebar from "@/components/layout/app-sidebar";
import { TrendingUp, Fish, ArrowDown, ArrowUp, Wallet, Landmark } from "lucide-react";

const content = {
  en: {
    title: "Business Dashboard",
    subtitle: "M/s Tapan Kumar Barua",
    overview: "Business Overview",
    todaySales: "Today's Sales",
    fishSold: "Fish Sold",
    bepariPayable: "Party Payable",
    paikarReceivable: "Paikar Receivable",
    cashBalance: "Cash Balance",
    bankbookBalance: "Bankbook Balance",
    navigation: "MAIN MENU",
    dashboard: "Dashboard",
    bepari: "Party Accounts",
    paikar: "Paikar Accounts",
    goods: "Goods Management",
    tukka: "Daily Tukka",
    sales: "Sales Management",
    invoices: "Party Invoices",
    payments: "Payments",
    cashbook: "Cashbook",
    dailyClosing: "Daily Closing",
    bankbook: "Bankbook",
    expenses: "Expenses",
    reports: "Reports",
    settings: "Settings",
    staff: "Staff Management",
    recent: "Recent Activity",
    welcome: "Welcome to TKB Solutions",
    description: "Your business management system is ready for development."
  },
  bn: {
    title: "\u09AC\u09CD\u09AF\u09AC\u09B8\u09BE\u09AF\u09BC\u09BF\u0995\u0020\u09A1\u09CD\u09AF\u09BE\u09B6\u09AC\u09CB\u09B0\u09CD\u09A1",
    subtitle: "\u09AE\u09C7\u09B8\u09BE\u09B0\u09CD\u09B8\u0020\u09A4\u09AA\u09A8\u0020\u0995\u09C1\u09AE\u09BE\u09B0\u0020\u09AC\u09A1\u09BC\u09C1\u09AF\u09BC\u09BE",
    overview: "\u09AC\u09CD\u09AF\u09AC\u09B8\u09BE\u09B0\u0020\u09B8\u09BE\u09B0\u09B8\u0982\u0995\u09CD\u09B7\u09C7\u09AA",
    todaySales: "\u0986\u099C\u0995\u09C7\u09B0\u0020\u09AC\u09BF\u0995\u09CD\u09B0\u09AF\u09BC",
    fishSold: "\u09AE\u09BE\u099B\u0020\u09AC\u09BF\u0995\u09CD\u09B0\u09AF\u09BC",
    bepariPayable: "\u09AA\u09BE\u09B0\u09CD\u099F\u09BF\u09B0\u0020\u09AA\u09BE\u0993\u09A8\u09BE",
    paikarReceivable: "\u09AA\u09BE\u0987\u0995\u09BE\u09B0\u09C7\u09B0\u0020\u09A6\u09C7\u09A8\u09BE",
    cashBalance: "\u09A8\u0997\u09A6\u0020\u09AC\u09CD\u09AF\u09BE\u09B2\u09C7\u09A8\u09CD\u09B8",
    bankbookBalance: "\u09AC\u09CD\u09AF\u09BE\u0982\u0995\u0020\u09AC\u09CD\u09AF\u09BE\u09B2\u09C7\u09A8\u09CD\u09B8",
    navigation: "\u09AA\u09CD\u09B0\u09A7\u09BE\u09A8\u0020\u09AE\u09C7\u09A8\u09C1",
    dashboard: "\u09A1\u09CD\u09AF\u09BE\u09B6\u09AC\u09CB\u09B0\u09CD\u09A1",
    bepari: "\u09AA\u09BE\u09B0\u09CD\u099F\u09BF\u0020\u09B9\u09BF\u09B8\u09BE\u09AC",
    paikar: "\u09AA\u09BE\u0987\u0995\u09BE\u09B0\u0020\u09B9\u09BF\u09B8\u09BE\u09AC",
    goods: "\u09AE\u09BE\u09B2\u09BE\u09AE\u09BE\u09B2\u0020\u09AC\u09CD\u09AF\u09AC\u09B8\u09CD\u09A5\u09BE\u09AA\u09A8\u09BE",
    tukka: "\u09A6\u09C8\u09A8\u09BF\u0995\u0020\u099F\u09C1\u0995\u09BE",
    sales: "\u09AC\u09BF\u0995\u09CD\u09B0\u09AF\u09BC\u0020\u09AC\u09CD\u09AF\u09AC\u09B8\u09CD\u09A5\u09BE\u09AA\u09A8\u09BE",
    invoices: "\u09AA\u09BE\u09B0\u09CD\u099F\u09BF\u0020\u0987\u09A8\u09AD\u09AF\u09BC\u09C7\u09B8",
    payments: "\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F",
    cashbook: "\u0995\u09CD\u09AF\u09BE\u09B6\u09AC\u09C1\u0995",
    dailyClosing: "\u09A6\u09BF\u09A8\u09C7\u09B0\u0020\u09B9\u09BF\u09B8\u09BE\u09AC\u0020\u09AC\u09A8\u09CD\u09A7",
    bankbook: "\u09AC\u09CD\u09AF\u09BE\u0982\u0995\u09AC\u09C1\u0995",
    expenses: "\u0996\u09B0\u099A",
    reports: "\u09B0\u09BF\u09AA\u09CB\u09B0\u09CD\u099F",
    settings: "\u09B8\u09C7\u099F\u09BF\u0982\u09B8",
    staff: "\u09B8\u09CD\u099F\u09BE\u09AB\u0020\u09AE\u09CD\u09AF\u09BE\u09A8\u09C7\u099C\u09AE\u09C7\u09A8\u09CD\u099F",
    recent: "\u09B8\u09BE\u09AE\u09CD\u09AA\u09CD\u09B0\u09A4\u09BF\u0995\u0020\u0995\u09BE\u09B0\u09CD\u09AF\u0995\u09CD\u09B0\u09AE",
    welcome: "TKB Solutions-\u098F\u0020\u09B8\u09CD\u09AC\u09BE\u0997\u09A4\u09AE",
    description: "\u0986\u09AA\u09A8\u09BE\u09B0\u0020\u09AC\u09CD\u09AF\u09AC\u09B8\u09BE\u0020\u09AC\u09CD\u09AF\u09AC\u09B8\u09CD\u09A5\u09BE\u09AA\u09A8\u09BE\u0020\u09B8\u09BF\u09B8\u09CD\u099F\u09C7\u09AE\u0020\u09AA\u09CD\u09B0\u09B8\u09CD\u09A4\u09C1\u09A4\u0964"
  }
};


const cards = [
  { key: "todaySales", value: "\u09F30.00", icon: "ÃƒÂ¢Ã¢â‚¬Â Ã¢â‚¬â€" },
  { key: "fishSold", value: "0 kg", icon: "ÃƒÂ¢Ã¢â‚¬â€Ã‹â€ " },
  { key: "bepariPayable", value: "\u09F30.00", icon: "ÃƒÂ¢Ã¢â‚¬Â Ã¢â‚¬Å“" },
  { key: "paikarReceivable", value: "\u09F30.00", icon: "ÃƒÂ¢Ã¢â‚¬Â Ã¢â‚¬Ëœ" },
  { key: "cashBalance", value: "\u09F30.00", icon: "\u09F3" },
  { key: "bankbookBalance", value: "\u09F30.00", icon: "\u09F3" }
] as const;

export default function DashboardPage() {
  const locale = useLocale() as "en" | "bn";
  const router = useRouter();
  const [currentUserName, setCurrentUserName] = useState("");
  const [activities, setActivities] = useState<Array<{
    id: string;
    action: string;
    entity: string;
    description: string | null;
    createdAt: string;
    user: { name: string; role: string } | null;
  }>>([]);
  const [canViewAllActivities, setCanViewAllActivities] = useState(false);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState("");
  const [activityCursor, setActivityCursor] = useState<string | null>(null);
  const [hasMoreActivities, setHasMoreActivities] = useState(false);
  const [activityLoadingMore, setActivityLoadingMore] = useState(false);
  const [activityMoreError, setActivityMoreError] = useState("");
  const activityHasLoadedMore = useRef(false);
  const t = content[locale];
  const [summary, setSummary] = useState<{
    todaySales?: number;
    fishSold: number;
    bepariPayable?: number;
    paikarReceivable?: number;
    cashBalance?: number;
    todaySaleCount: number;
    updatedAt: string;
  } | null>(null);

  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState("");
  const [bankbookBalance, setBankbookBalance] = useState<number | null>(null);
  const [canViewBankbook, setCanViewBankbook] = useState(false);

  useEffect(() => {
    let active = true;
    console.log("[Dashboard Debug] Effect started", { locale });

    async function loadDashboard() {
      console.log("[Dashboard Debug] Fetch started");
      try {
        setDashboardLoading(true);
        setDashboardError("");

        const response = await fetch(`/${locale}/api/dashboard/summary`, {
          cache: "no-store",
        });

        console.log("[Dashboard Debug] Response received", response.status);
        const result = await response.json();
        console.log("[Dashboard Debug] JSON parsed", result.success, active);

        if (!response.ok || !result.success) {
          throw new Error(result.error || "Failed to load dashboard");
        }

        if (active) {
          setSummary(result.data);
        }
      } catch (error) {
        console.error("Dashboard loading failed:", error);
        if (active) {
          setDashboardError(
            locale === "bn"
              ? "\u09A1\u09CD\u09AF\u09BE\u09B6\u09AC\u09CB\u09B0\u09CD\u09A1\u09C7\u09B0 \u09A4\u09A5\u09CD\u09AF \u09B2\u09CB\u09A1 \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964"
              : "Unable to load dashboard data."
          );
        }
      } finally {
        console.log("[Dashboard Debug] Finally reached", { active });
        if (active) setDashboardLoading(false);
      }
    }

    loadDashboard();

    return () => {
      console.log("[Dashboard Debug] Effect cleanup");
      active = false;
    };
  }, [locale]);

  useEffect(() => {
    let active = true;

    async function loadBankbookBalance() {
      try {
        const response = await fetch(`/${locale}/api/bankbook`, {
          cache: "no-store",
        });

        if (!response.ok) {
          if (active) {
            setCanViewBankbook(false);
            setBankbookBalance(null);
          }
          return;
        }

        const result = await response.json();
        const balance = Number(result?.data?.closingBalance);

        if (!result.success || !Number.isFinite(balance)) {
          throw new Error("Invalid Bankbook balance response.");
        }

        if (active) {
          setBankbookBalance(balance);
          setCanViewBankbook(true);
        }
      } catch (error) {
        console.error("Bankbook KPI loading failed:", error);
        if (active) {
          setCanViewBankbook(false);
          setBankbookBalance(null);
        }
      }
    }

    void loadBankbookBalance();

    return () => {
      active = false;
    };
  }, [locale]);
  useEffect(() => {
    let active = true;
    activityHasLoadedMore.current = false;
    setActivityLoading(true);
    setActivities([]);
    setActivityCursor(null);
    setHasMoreActivities(false);
    setActivityMoreError("");

    const loadActivities = async () => {
      try {
        const response = await fetch(`/${locale}/api/dashboard/activity?limit=30`, {
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Activity fetch failed");

        const data = await response.json();
        if (!active) return;

        const incoming = Array.isArray(data.activities) ? data.activities : [];
        setCurrentUserName(data.currentUser?.name || "");
        setCanViewAllActivities(Boolean(data.canViewAll));
        setActivities((previous) => {
          if (!activityHasLoadedMore.current) return incoming;
          const merged = new Map<string, (typeof incoming)[number]>();
          incoming.forEach((item: (typeof incoming)[number]) => merged.set(item.id, item));
          previous.forEach((item) => {
            if (!merged.has(item.id)) merged.set(item.id, item);
          });
          return Array.from(merged.values());
        });
        if (!activityHasLoadedMore.current) {
          setActivityCursor(data.nextCursor || null);
          setHasMoreActivities(Boolean(data.hasMore));
        }
        setActivityError("");
        setActivityMoreError("");
      } catch {
        if (active) setActivityError(
          locale === "bn" ? "\u0995\u09BE\u09B0\u09CD\u09AF\u0995\u09CD\u09B0\u09AE \u09B2\u09CB\u09A1 \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964" : "Could not load activity."
        );
      } finally {
        if (active) setActivityLoading(false);
      }
    };

    void loadActivities();
    const interval = setInterval(() => { void loadActivities(); }, 30000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [locale]);

  const loadMoreActivities = async () => {
    if (!activityCursor || activityLoadingMore) return;
    setActivityLoadingMore(true);
    setActivityMoreError("");
    try {
      const response = await fetch(
        `/${locale}/api/dashboard/activity?limit=30&cursor=${encodeURIComponent(activityCursor)}`,
        { cache: "no-store" }
      );
      if (!response.ok) throw new Error("Activity pagination fetch failed");
      const data = await response.json();
      const incoming = Array.isArray(data.activities) ? data.activities : [];
      activityHasLoadedMore.current = true;
      setActivities((previous) => {
        const existingIds = new Set(previous.map((item) => item.id));
        return [...previous, ...incoming.filter((item: (typeof incoming)[number]) => !existingIds.has(item.id))];
      });
      setActivityCursor(data.nextCursor || null);
      setHasMoreActivities(Boolean(data.hasMore));
    } catch {
      setActivityMoreError(locale === "bn" ? "আরও কার্যক্রম লোড করা যায়নি। আবার চেষ্টা করুন।" : "Could not load more activity. Please try again.");
    } finally {
      setActivityLoadingMore(false);
    }
  };

  const activityText = (activity: (typeof activities)[number]) => {
    const entities: Record<string, string> = {
      Sale: "\u09AC\u09BF\u0995\u09CD\u09B0\u09AF\u09BC",
      BusinessSetting: "\u09AC\u09CD\u09AF\u09AC\u09B8\u09BE\u09AF\u09BC\u09BF\u0995 \u09B8\u09C7\u099F\u09BF\u0982\u09B8",
      GoodsReceipt: "\u09AE\u09BE\u09B2 \u0997\u09CD\u09B0\u09B9\u09A3",
      BepariInvoice: "\u09AA\u09BE\u09B0\u09CD\u099F\u09BF \u0987\u09A8\u09AD\u09AF\u09BC\u09C7\u09B8",
      PaikarInvoice: "\u09AA\u09BE\u0987\u0995\u09BE\u09B0 \u0987\u09A8\u09AD\u09AF\u09BC\u09C7\u09B8",
      BepariPayment: "\u09AA\u09BE\u09B0\u09CD\u099F\u09BF \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F",
      PaikarPayment: "\u09AA\u09BE\u0987\u0995\u09BE\u09B0 \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F",
      CashbookEntry: "\u0995\u09CD\u09AF\u09BE\u09B6\u09AC\u09C1\u0995",
      BankbookEntry: "\u09AC\u09CD\u09AF\u09BE\u0982\u0995\u09AC\u09C1\u0995",
      Expense: "\u0996\u09B0\u099A",
      Party: "\u09AA\u09BE\u09B0\u09CD\u099F\u09BF",
      Paikar: "\u09AA\u09BE\u0987\u0995\u09BE\u09B0",
      DailyClosing: "\u09A6\u09C8\u09A8\u09BF\u0995 \u09B9\u09BF\u09B8\u09BE\u09AC \u09AC\u09A8\u09CD\u09A7",
      UserProfile: "\u09B8\u09CD\u099F\u09BE\u09AB",
      FishType: "\u09AE\u09BE\u099B\u09C7\u09B0 \u09A7\u09B0\u09A8",
    };

    const actions: Record<string, string> = {
      CREATE: "\u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09C7\u099B\u09C7\u09A8",
      UPDATE: "\u09AA\u09B0\u09BF\u09AC\u09B0\u09CD\u09A4\u09A8 \u0995\u09B0\u09C7\u099B\u09C7\u09A8",
      DELETE: "\u09AE\u09C1\u099B\u09C7 \u09A6\u09BF\u09AF\u09BC\u09C7\u099B\u09C7\u09A8",
      ARCHIVE: "\u0986\u09B0\u09CD\u0995\u09BE\u0987\u09AD \u0995\u09B0\u09C7\u099B\u09C7\u09A8",
      REOPEN: "\u09AA\u09C1\u09A8\u09B0\u09BE\u09AF\u09BC \u0996\u09C1\u09B2\u09C7\u099B\u09C7\u09A8",
      CLOSE: "\u09AC\u09A8\u09CD\u09A7 \u0995\u09B0\u09C7\u099B\u09C7\u09A8",
      VOID: "\u09AC\u09BE\u09A4\u09BF\u09B2 \u0995\u09B0\u09C7\u099B\u09C7\u09A8",
    };

    if (locale === "en") {
      return `${activity.user?.name || "User"} ${activity.action.toLowerCase()} ${activity.entity}`;
    }

    return `${activity.user?.name || "\u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0\u0995\u09BE\u09B0\u09C0"} ${entities[activity.entity] || activity.entity} ${actions[activity.action] || "\u09B8\u09AE\u09CD\u09AA\u09B0\u09CD\u0995\u09BF\u09A4 \u0995\u09BE\u099C \u0995\u09B0\u09C7\u099B\u09C7\u09A8"}`;
  };
  const formatActivityDate = (value: string) =>
    new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
      timeZone: "Asia/Dhaka",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));

  const formatMoney = (amount: number) =>
    new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-US", {
      style: "currency",
      currency: "BDT",
      maximumFractionDigits: 2,
    }).format(amount);

  const dashboardValues: Record<string, string> = {
    todaySales: summary?.todaySales !== undefined ? formatMoney(summary.todaySales) : "\u2014",
    fishSold: summary
      ? `${summary.fishSold.toLocaleString(locale === "bn" ? "bn-BD" : "en-US")} kg`
      : "\u2014",
    bepariPayable: summary?.bepariPayable !== undefined ? formatMoney(summary.bepariPayable) : "\u2014",
    paikarReceivable: summary?.paikarReceivable !== undefined ? formatMoney(summary.paikarReceivable) : "\u2014",
    cashBalance: summary?.cashBalance !== undefined ? formatMoney(summary.cashBalance) : "\u2014",
  bankbookBalance: bankbookBalance !== null ? formatMoney(bankbookBalance) : "\u2014",
  };


  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />

      <section className="min-w-0 flex-1 p-5 md:p-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
            <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
          </div>
          <button
            onClick={() => router.push(`/${locale === "bn" ? "en" : "bn"}/dashboard`)}
            className="rounded-lg border border-[#c49a45] bg-white px-4 py-2 text-sm font-semibold text-[#17243a] hover:bg-[#fbf5e8]"
          >
            {locale === "bn" ? "English" : "\u09AC\u09BE\u0982\u09B2\u09BE"}
          </button>
        </header>

        <div className="mt-8">
          <h2 className="mb-4 text-lg font-bold">{t.overview}</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {cards.filter((card) => card.key !== "bankbookBalance" || canViewBankbook).map((card, index) => (
              <div
                key={card.key}
                className="dashboard-card-enter group rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-1 hover:border-[#d8c28f] hover:shadow-md motion-reduce:transform-none"
                style={{ animationDelay: `${index * 80}ms` }}
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-500">{t[card.key]}</p>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#f8f1e2] text-lg text-[#a77b2d]">
                    {card.key === "todaySales" ? <TrendingUp size={19} /> : card.key === "fishSold" ? <Fish size={19} /> : card.key === "bepariPayable" ? <ArrowDown size={19} /> : card.key === "paikarReceivable" ? <ArrowUp size={19} /> : card.key === "bankbookBalance" ? <Landmark size={19} /> : <Wallet size={19} />}
                  </span>
                </div>
                {dashboardLoading ? (
                  <div className="mt-4" role="status" aria-label={locale === "bn" ? "à¦²à§‹à¦¡ à¦¹à¦šà§à¦›à§‡" : "Loading dashboard value"}>
                    <span className="dashboard-skeleton block h-7 w-32 rounded-md" />
                  </div>
                ) : (
                  <p className="mt-4 text-2xl font-bold">
                    {dashboardError ? "\u2014" : dashboardValues[card.key]}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        <section className="mt-8 rounded-xl border border-[#e7e1d5] bg-white p-6 shadow-sm">
          <div className="mb-6">
            <h2 className="text-xl font-bold">
              {locale === "bn" ? `\u09B8\u09CD\u09AC\u09BE\u0997\u09A4\u09AE, ${currentUserName || "\u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0\u0995\u09BE\u09B0\u09C0"}!` : `Welcome, ${currentUserName || "User"}!`}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {locale === "bn" ? "\u0986\u09AA\u09A8\u09BE\u09B0 \u09A1\u09CD\u09AF\u09BE\u09B6\u09AC\u09CB\u09B0\u09CD\u09A1\u09C7 \u09B8\u09CD\u09AC\u09BE\u0997\u09A4\u09AE\u0964" : "Welcome to your dashboard."}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold">{t.recent}</h3>
            <span className="rounded-full bg-[#f8f6f0] px-3 py-1 text-xs font-medium text-slate-600">
              {canViewAllActivities
                ? (locale === "bn" ? "\u09B8\u0995\u09B2 \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0\u0995\u09BE\u09B0\u09C0\u09B0 \u0995\u09BE\u09B0\u09CD\u09AF\u0995\u09CD\u09B0\u09AE" : "All user activity")
                : (locale === "bn" ? "\u0986\u09AA\u09A8\u09BE\u09B0 \u0995\u09BE\u09B0\u09CD\u09AF\u0995\u09CD\u09B0\u09AE" : "Your activity")}
            </span>
          </div>


          {activityLoading ? (
            <div className="space-y-4 py-5" role="status" aria-label={locale === "bn" ? "à¦²à§‹à¦¡ à¦¹à¦šà§à¦›à§‡" : "Loading recent activity"}>
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="flex items-start justify-between gap-4">
                  <div className="flex-1 space-y-2">
                    <span className="dashboard-skeleton block h-4 w-3/4 rounded" />
                    <span className="dashboard-skeleton block h-3 w-1/2 rounded" />
                  </div>
                  <span className="dashboard-skeleton block h-3 w-20 rounded" />
                </div>
              ))}
            </div>
          ) : activityError ? (
            <p className="py-8 text-center text-sm text-red-600">{activityError}</p>
          ) : activities.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              {locale === "bn" ? "\u098F\u0996\u09A8\u09CB \u0995\u09CB\u09A8\u09CB \u0995\u09BE\u09B0\u09CD\u09AF\u0995\u09CD\u09B0\u09AE \u09B0\u09C7\u0995\u09B0\u09CD\u09A1 \u09B9\u09AF\u09BC\u09A8\u09BF\u0964" : "No activity recorded yet."}
            </p>
          ) : (
            <>
              <div className="mt-4 max-h-[480px] overflow-y-auto overscroll-contain divide-y divide-[#eee9df] pr-2">
                {activities.map((activity, index) => (
                  <div
                    key={activity.id}
                    className="dashboard-activity-enter flex flex-wrap items-start justify-between gap-3 py-4 transition-colors duration-200 hover:bg-[#fbf9f4]"
                    style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-800">{activityText(activity)}</p>
                      {activity.description && (
                        <p className="mt-1 text-xs text-slate-500">{activity.description}</p>
                      )}
                      <p className="mt-1 text-xs text-slate-400">{activity.user?.role || ""}</p>
                    </div>
                    <span className="whitespace-nowrap text-xs text-slate-500">
                      {formatActivityDate(activity.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
              {activityMoreError && <p role="alert" className="mt-3 text-center text-sm text-red-600">{activityMoreError}</p>}
              {hasMoreActivities && (
                <div className="mt-4 text-center">
                  <button
                    type="button"
                    onClick={() => { void loadMoreActivities(); }}
                    disabled={activityLoadingMore}
                    className="rounded-lg border border-[#c49a45] bg-[#fbf5e8] px-5 py-2 text-sm font-semibold text-[#8b6423] hover:bg-[#f5ecd9] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {activityLoadingMore
                      ? (locale === "bn" ? "লোড হচ্ছে..." : "Loading...")
                      : (locale === "bn" ? "আরও কার্যক্রম দেখুন" : "Load More Activity")}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </section>

      <style jsx>{`
        @keyframes dashboardFadeUp {
          from { opacity: 0; transform: translate3d(0, 12px, 0); }
          to { opacity: 1; transform: translate3d(0, 0, 0); }
        }
        @keyframes dashboardShimmer {
          100% { transform: translateX(100%); }
        }
        .dashboard-card-enter,
        .dashboard-activity-enter {
          animation: dashboardFadeUp 420ms cubic-bezier(0.2, 0.7, 0.2, 1) both;
        }
        .dashboard-skeleton {
          position: relative;
          overflow: hidden;
          background: #eee9df;
        }
        .dashboard-skeleton::after {
          position: absolute;
          inset: 0;
          content: "";
          transform: translateX(-100%);
          background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.7), transparent);
          animation: dashboardShimmer 1.4s infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .dashboard-card-enter,
          .dashboard-activity-enter,
          .dashboard-skeleton::after {
            animation: none;
          }
        }
      `}</style>
    </main>
  );
}
