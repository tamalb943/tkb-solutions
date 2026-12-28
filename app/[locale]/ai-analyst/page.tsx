"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import AppSidebar from "@/components/layout/app-sidebar";
import {
  BrainCircuit,
  Send,
  Sparkles,
  RefreshCw,
  TrendingUp,
  Wallet,
  Fish,
  ChartColumnIncreasing,
  UserRound,
  Bot,
  User,
  AlertCircle
} from "lucide-react";

type Analytics = {
  period: { from: string; to: string };
  summary: {
    totalSales: number;
    totalCommission: number;
    totalKg: number;
    operatingExpenses: number;
    commissionAfterOperatingExpenses: number;
    completedSalesCount: number;
  };
  charts: {
    dailyTrend: {
      date: string;
      sales: number;
      commission: number;
      kg: number;
    }[];
    fishPerformance: {
      fishType: string;
      sales: number;
      commission: number;
      kg: number;
    }[];
    topPaikars: {
      name: string;
      sales: number;
      kg: number;
      commission: number;
    }[];
    topBeparis: {
      name: string;
      sales: number;
      kg: number;
    }[];
  };
  balances: {
    paikarOutstanding: { name: string; outstanding: number }[];
    bepariOutstanding: { name: string; outstanding: number }[];
  };
  expenseDetails: { total: number; count: number };
};

type Message = {
  role: "user" | "assistant";
  content: string;
};

function dateDaysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export default function AIAnalystPage() {
  const locale = useLocale();
  const isBn = locale === "bn";

  const [from, setFrom] = useState(dateDaysAgo(29));
  const [to, setTo] = useState(dateDaysAgo(0));
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState("");

  const bottomRef = useRef<HTMLDivElement>(null);

  const t = {
    title: isBn ? "এআই বিশ্লেষক" : "AI Analyst",
    subtitle: isBn
      ? "আপনার ব্যবসার বুদ্ধিমান বিশ্লেষণ সহকারী"
      : "Your intelligent business analysis assistant",
    live: isBn ? "লাইভ ব্যবসার তথ্য" : "Live business data",
    period: isBn ? "সময়কাল" : "Date range",
    refresh: isBn ? "রিফ্রেশ" : "Refresh",
    sales: isBn ? "মোট বিক্রয়" : "Total Sales",
    commission: isBn ? "মোট কমিশন" : "Total Commission",
    expenses: isBn ? "পরিচালন ব্যয়" : "Operating Expenses",
    weight: isBn ? "বিক্রিত মাছ" : "Fish Sold",
    net: isBn ? "কমিশন - পরিচালন ব্যয়" : "Commission - Expenses",
    transactions: isBn ? "সম্পন্ন বিক্রয়" : "Completed Sales",
    welcome: isBn
      ? "আমি TKB AI Analyst। আপনার ব্যবসার বর্তমান তথ্য বিশ্লেষণ করতে পারি।"
      : "I am TKB AI Analyst. I can analyse your current business information.",
    prompt: isBn
      ? "ব্যবসা সম্পর্কে প্রশ্ন করুন..."
      : "Ask anything about your business...",
    thinking: isBn ? "বিশ্লেষণ করছি..." : "Analysing...",
    noData: isBn ? "তথ্য পাওয়া যায়নি" : "No analytics available",
    suggested: isBn ? "যা জানতে পারেন" : "Suggested questions",
    error: isBn ? "কিছু সমস্যা হয়েছে" : "Something went wrong"
  };

  const number = (value: number) =>
    new Intl.NumberFormat(isBn ? "bn-BD" : "en-IN", {
      maximumFractionDigits: 2
    }).format(value || 0);

  const money = (value: number) => `৳${number(value)}`;

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/${locale}/api/reports/analytics?from=${from}&to=${to}`,
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to load analytics.");
      }

      setAnalytics(result);
    } catch (err) {
      setAnalytics(null);
      setError(
        err instanceof Error ? err.message : "Unable to load analytics."
      );
    } finally {
      setLoading(false);
    }
  }, [locale, from, to]);

  useEffect(() => {
    void Promise.resolve().then(loadAnalytics);
  }, [loadAnalytics]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function sendMessage(question?: string) {
    const text = (question || input).trim();

    if (!text || sending) return;

    if (!analytics) {
      setError("Load business analytics before asking a question.");
      return;
    }

    const history = messages.slice(-8);
    const nextMessages: Message[] = [
      ...messages,
      { role: "user", content: text }
    ];

    setMessages(nextMessages);
    setInput("");
    setSending(true);
    setError("");

    try {
      const response = await fetch(`/${locale}/api/ai-analyst`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          analytics,
          history
        })
      });

      const result = await response.json();

      if (!response.ok) {
        if (result.code === "API_KEY_MISSING") {
          throw new Error(
            isBn
              ? "OpenAI API key configure করা হয়নি। .env.local ফাইলে OPENAI_API_KEY যোগ করুন।"
              : "OpenAI API key is not configured. Add OPENAI_API_KEY to .env.local."
          );
        }

        throw new Error([result.error, result.details].filter(Boolean).join(" — ") || "AI request failed.");
      }

      setMessages((previous) => [
        ...previous,
        { role: "assistant", content: result.answer }
      ]);
    } catch (err) {
      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          content:
            err instanceof Error
              ? `Error: ${err.message}`
              : "Unable to contact AI Analyst."
        }
      ]);
    } finally {
      setSending(false);
    }
  }

  const suggestions = isBn
    ? [
        "এই সময়ে মোট কমিশন কত?",
        "সবচেয়ে বেশি বিক্রি হওয়া মাছ কোনটি?",
        "কোন Paikar সবচেয়ে বেশি বিক্রয় করেছে?",
        "ব্যবসার outstanding balance বিশ্লেষণ করো"
      ]
    : [
        "How much commission did we earn?",
        "Which fish type sold the most?",
        "Which Paikar generated the highest sales?",
        "Analyse our outstanding balances"
      ];

  const cards = analytics
    ? [
        {
          label: t.sales,
          value: money(analytics.summary.totalSales),
          icon: TrendingUp
        },
        {
          label: t.commission,
          value: money(analytics.summary.totalCommission),
          icon: Wallet
        },
        {
          label: t.expenses,
          value: money(analytics.summary.operatingExpenses),
          icon: ChartColumnIncreasing
        },
        {
          label: t.weight,
          value: `${number(analytics.summary.totalKg)} kg`,
          icon: Fish
        }
      ]
    : [];

  return (
    <div className="min-h-screen bg-[#f7f5ef] md:flex">
      <AppSidebar />

      <main className="min-w-0 flex-1 p-4 md:p-8">
        <div className="mx-auto max-w-7xl">

          <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <div className="p-0 text-[#c49a45]">
                  <BrainCircuit size={25} />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-[#17243a]">
                    {t.title}
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-2 rounded-full border border-green-200 bg-green-50 px-3 py-2 text-xs font-semibold text-green-700">
                <span className="h-2 w-2 rounded-full bg-green-500" />
                {t.live}
              </span>

              <button
                onClick={loadAnalytics}
                disabled={loading}
                className="flex items-center gap-2 rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm text-[#17243a] hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw size={15} />
                {t.refresh}
              </button>
<a
  href={`/${isBn ? "en" : "bn"}/ai-analyst`}
  className="rounded-lg border border-[#c49a45] bg-[#fbf5e8] px-4 py-2 text-sm font-semibold text-[#8b6423] hover:bg-[#f5ecd9]"
>
  {isBn ? "English" : "বাংলা"}
</a>
            </div>
          </header>

          <section className="mb-6 rounded-xl border border-[#e5e7eb] bg-white p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#17243a]">
              <ChartColumnIncreasing size={17} />
              {t.period}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                type="date"
                value={from}
                max={to}
                onChange={(event) => setFrom(event.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#17243a]"
              />

              <span className="text-slate-400">—</span>

              <input
                type="date"
                value={to}
                min={from}
                max={dateDaysAgo(0)}
                onChange={(event) => setTo(event.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-[#17243a]"
              />
            </div>
          </section>

          {error && (
            <div className="mb-5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <section className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map((card) => {
              const Icon = card.icon;

              return (
                <div
                  key={card.label}
                  className="rounded-xl border border-[#e5e7eb] bg-white p-5"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-sm text-slate-500">
                      {card.label}
                    </span>
                    <Icon size={19} className="text-[#c49a45]" />
                  </div>

                  <div className="text-xl font-bold text-[#17243a]">
                    {loading ? "..." : card.value}
                  </div>
                </div>
              );
            })}
          </section>

          {analytics && (
            <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#e5e7eb] bg-white p-4">
                <p className="text-sm text-slate-500">{t.net}</p>
                <p className="mt-2 text-xl font-bold text-[#17243a]">
                  {money(
                    analytics.summary.commissionAfterOperatingExpenses
                  )}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {number(analytics.summary.completedSalesCount)} {t.transactions}
                </p>
              </div>

              <div className="rounded-xl border border-[#e5e7eb] bg-white p-4">
                <p className="text-sm text-slate-500">
                  {isBn ? "মোট পাওনা" : "Total Outstanding"}
                </p>
                <p className="mt-2 text-xl font-bold text-[#17243a]">
                  {money(
                    analytics.balances.paikarOutstanding.reduce(
                      (sum, item) => sum + item.outstanding,
                      0
                    ) +
                    analytics.balances.bepariOutstanding.reduce(
                      (sum, item) => sum + item.outstanding,
                      0
                    )
                  )}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {isBn ? "Paikar ও Bepari হিসাব" : "Paikar and Bepari balances"}
                </p>
              </div>
            </div>
          )}

          <section className="overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-[#17243a] p-2 text-[#e4c77f]">
                  <Sparkles size={18} />
                </div>
                <div>
                  <h2 className="font-bold text-[#17243a]">
                    {isBn ? "টিকেবি ব্যবসায়িক সহকারী" : "TKB Business Assistant"}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isBn ? "সরাসরি ব্যবসায়িক তথ্যের ভিত্তিতে বিশ্লেষণ" : "Powered by live business analytics"}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setMessages([])}
                className="text-xs text-slate-500 hover:text-[#17243a]"
              >
                {isBn ? "নতুন চ্যাট" : "New chat"}
              </button>
            </div>

            <div className="flex min-h-[380px] flex-col bg-[#fbfaf7]">
              <div className="max-h-[520px] overflow-y-auto overscroll-contain space-y-5 p-5">
                {messages.length === 0 && (
                  <div className="mx-auto max-w-xl py-8 text-center">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center text-[#c49a45]">
                      <BrainCircuit size={28} />
                    </div>

                    <h3 className="mb-2 text-lg font-bold text-[#17243a]">
                      {t.welcome}
                    </h3>

                    <p className="mb-7 text-sm text-slate-500">
                      {isBn
                        ? "আপনার ব্যবসার হিসাব, বিক্রয়, কমিশন ও পাওনা সম্পর্কে প্রশ্ন করুন।"
                        : "Ask about sales, commission, expenses, fish performance and outstanding balances."}
                    </p>

                    <p className="mb-3 text-left text-xs font-bold uppercase tracking-wider text-slate-400">
                      {t.suggested}
                    </p>

                    <div className="grid gap-2 text-left sm:grid-cols-2">
                      {suggestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          onClick={() => sendMessage(suggestion)}
                          disabled={!analytics || loading || sending}
                          className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-[#17243a] transition hover:border-[#c49a45] hover:bg-[#fffdf7] disabled:opacity-50"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((message, index) => (
                  <div
                    key={`${index}-${message.role}`}
                    className={`flex gap-3 ${
                      message.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    {message.role === "assistant" && (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#17243a] text-[#e4c77f]">
                        <Bot size={19} />
                      </div>
                    )}

                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-7 ${
                        message.role === "user"
                          ? "bg-[#17243a] text-white"
                          : "border border-slate-200 bg-white text-slate-700"
                      }`}
                    >
                      <div className="mb-1 flex items-center gap-2 text-xs opacity-60">
                        {message.role === "user" ? <User size={12} /> : <Sparkles size={12} />}
                        {message.role === "user" ? (isBn ? "আপনি" : "You") : (isBn ? "টিকেবি এআই বিশ্লেষক" : "TKB AI Analyst")}
                      </div>
                      <p className="whitespace-pre-wrap break-words">
                        {message.content}
                      </p>
                    </div>

                    {message.role === "user" && (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e4c77f] text-[#17243a]">
                        <UserRound size={18} />
                      </div>
                    )}
                  </div>
                ))}

                {sending && (
                  <div className="flex items-center gap-3 text-sm text-slate-500">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#17243a] text-[#e4c77f]">
                      <Bot size={19} />
                    </div>
                    {t.thinking}
                  </div>
                )}

                <div ref={bottomRef} />
              </div>

              <div className="border-t border-slate-200 bg-white p-4">
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    sendMessage();
                  }}
                  className="flex items-end gap-3"
                >
                  <textarea
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        !event.shiftKey
                      ) {
                        event.preventDefault();
                        sendMessage();
                      }
                    }}
                    placeholder={t.prompt}
                    rows={2}
                    maxLength={3000}
                    className="min-h-[54px] flex-1 resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm text-[#17243a] outline-none transition focus:border-[#c49a45] focus:ring-2 focus:ring-[#c49a45]/10"
                  />

                  <button
                    type="submit"
                    disabled={!input.trim() || sending || !analytics}
                    className="flex h-[54px] w-[54px] items-center justify-center rounded-xl bg-[#17243a] text-[#e4c77f] transition hover:bg-[#263b5b] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Send size={19} />
                  </button>
                </form>

                <p className="mt-2 text-center text-[11px] text-slate-400">
                  {isBn ? "টিকেবি এআই বিশ্লেষক · ব্যবসায়িক তথ্য শুধু দেখার জন্য" : "TKB AI Analyst · Business data is read-only"}
                </p>
              </div>
            </div>
          </section>

          <p className="mt-5 text-center text-xs text-slate-400">
            M/s Tapan Kumar Barua · TKB Solutions
          </p>

        </div>
      </main>
    </div>
  );
}