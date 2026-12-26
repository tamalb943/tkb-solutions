"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "next-intl";
import AppSidebar from "@/components/layout/app-sidebar";

type Summary = {
  date: string;
  openingBalance: number;
  totalIncome: number;
  totalExpense: number;
  closingBalance: number;
  isClosed: boolean;
  closedAt: string | null;
  archive: {
    closedBy?: { name: string } | null;
    notes?: string | null;
    closedAt: string;
  } | null;
};

type Archive = {
  id: string;
  date: string;
  cashBalance: string | number;
  totalIncome: string | number;
  totalExpense: string | number;
  notes?: string | null;
  closedAt: string;
  closedBy?: { name: string } | null;
};

function bdToday() {
  return new Date(Date.now() + 6 * 60 * 60 * 1000)
    .toISOString().slice(0, 10);
}

export default function DailyClosingPage() {
  const locale = useLocale();
  const bn = locale === "bn";
  const [date, setDate] = useState(bdToday());
  const [summary, setSummary] = useState<Summary | null>(null);
  const [archives, setArchives] = useState<Archive[]>([]);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);

  const t = {
    title: bn ? "\u09A6\u09BF\u09A8\u09C7\u09B0 \u09B9\u09BF\u09B8\u09BE\u09AC \u09AC\u09A8\u09CD\u09A7" : "Daily Closing",
    subtitle: bn ? "\u09A6\u09BF\u09A8\u09C7\u09B0 \u09A8\u0997\u09A6 \u09B9\u09BF\u09B8\u09BE\u09AC \u09AF\u09BE\u099A\u09BE\u0987 \u0993 \u09B8\u0982\u09B0\u0995\u09CD\u09B7\u09A3" : "Review and securely close your daily cash position",
    date: bn ? "\u09A4\u09BE\u09B0\u09BF\u0996" : "Business date",
    opening: bn ? "\u09AA\u09CD\u09B0\u09BE\u09B0\u09AE\u09CD\u09AD\u09BF\u0995 \u09AC\u09CD\u09AF\u09BE\u09B2\u09BE\u09A8\u09CD\u09B8" : "Opening Balance",
    income: bn ? "\u09AE\u09CB\u099F \u0986\u09AF\u09BC" : "Total Income",
    expense: bn ? "\u09AE\u09CB\u099F \u0996\u09B0\u099A" : "Total Expenses",
    closing: bn ? "\u09B8\u09AE\u09BE\u09AA\u09A8\u09C0 \u09AC\u09CD\u09AF\u09BE\u09B2\u09BE\u09A8\u09CD\u09B8" : "Closing Balance",
    notes: bn ? "\u09AE\u09A8\u09CD\u09A4\u09AC\u09CD\u09AF (\u0987\u099A\u09CD\u099B\u09BE\u09A7\u09C0\u09A8)" : "Closing notes (optional)",
    close: bn ? "\u09A6\u09BF\u09A8 \u09AC\u09A8\u09CD\u09A7 \u0995\u09B0\u09C1\u09A8" : "Close Business Day",
    closed: bn ? "\u098F\u0987 \u09A6\u09BF\u09A8\u09C7\u09B0 \u09B9\u09BF\u09B8\u09BE\u09AC \u09AC\u09A8\u09CD\u09A7 \u09B0\u09AF\u09BC\u09C7\u099B\u09C7" : "This business day is closed",
    archive: bn ? "\u09AA\u09C2\u09B0\u09CD\u09AC\u09AC\u09B0\u09CD\u09A4\u09C0 \u09A6\u09BF\u09A8\u09C7\u09B0 \u0986\u09B0\u09CD\u0995\u09BE\u0987\u09AD" : "Closing Archive",
    reopen: bn ? "\u09AA\u09C1\u09A8\u09B0\u09BE\u09AF\u09BC \u0996\u09C1\u09B2\u09C1\u09A8" : "Reopen Day",
    reason: bn ? "\u09AA\u09C1\u09A8\u09B0\u09BE\u09AF\u09BC \u0996\u09CB\u09B2\u09BE\u09B0 \u0995\u09BE\u09B0\u09A3 \u09B2\u09BF\u0996\u09C1\u09A8" : "Reason for reopening",
    loading: bn ? "\u09B2\u09CB\u09A1 \u09B9\u099A\u09CD\u099B\u09C7..." : "Loading...",
    noArchive: bn ? "\u0995\u09CB\u09A8\u09CB \u0986\u09B0\u09CD\u0995\u09BE\u0987\u09AD \u09A8\u09C7\u0987" : "No closing records yet",
    by: bn ? "\u09AC\u09A8\u09CD\u09A7 \u0995\u09B0\u09C7\u099B\u09C7\u09A8" : "Closed by",
    status: bn ? "\u0985\u09AC\u09B8\u09CD\u09A5\u09BE" : "Status",
    closedStatus: bn ? "\u09AC\u09A8\u09CD\u09A7" : "Closed",
    openStatus: bn ? "\u0996\u09CB\u09B2\u09BE" : "Open",
    confirm: bn ? "\u09B8\u09A4\u09CD\u09AF\u09BF\u0987 \u09A6\u09BF\u09A8\u099F\u09BF \u09AC\u09A8\u09CD\u09A7 \u0995\u09B0\u09AC\u09C7\u09A8?" : "Are you sure you want to close this business day?",
    confirmReopen: bn ? "\u09AA\u09C1\u09A8\u09B0\u09BE\u09AF\u09BC \u0996\u09CB\u09B2\u09BE\u09B0 \u0995\u09BE\u09B0\u09A3 \u09A6\u09BF\u09A8" : "Enter a reason before reopening.",
    reopenConfirm: bn ? "\u0986\u09AA\u09A8\u09BF \u0995\u09BF \u098F\u0987 \u09A6\u09BF\u09A8\u099F\u09BF \u09AA\u09C1\u09A8\u09B0\u09BE\u09AF\u09BC \u0996\u09C1\u09B2\u09A4\u09C7 \u099A\u09BE\u09A8?" : "Are you sure you want to reopen this business day?",
  };

  const money = (value: number | string) =>
    `\u09F3${Number(value || 0).toLocaleString(bn ? "bn-BD" : "en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [summaryResponse, archiveResponse] = await Promise.all([
        fetch(`/${locale}/api/daily-closing?date=${date}`, { cache: "no-store" }),
        fetch(`/${locale}/api/daily-closing`, { cache: "no-store" }),
      ]);

      const summaryResult = await summaryResponse.json();
      const archiveResult = await archiveResponse.json();

      if (!summaryResponse.ok || !summaryResult.success) {
        throw new Error(summaryResult.error || "Unable to load daily closing.");
      }

      setSummary(summaryResult.data);
      setIsAdmin(summaryResult.userRole === "ADMIN");
      setArchives(archiveResult.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load data.");
    } finally {
      setLoading(false);
    }
  }, [locale, date]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  async function closeDay() {
    if (!window.confirm(t.confirm)) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/${locale}/api/daily-closing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, notes }),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to close business day.");
      }

      setMessage(result.message || "Business day closed successfully.");
      setNotes("");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to close day.");
    } finally {
      setSaving(false);
    }
  }


  async function reopenDay() {
    const reason = window.prompt(t.reason)?.trim() || "";

    if (!reason) {
      setError(t.confirmReopen);
      return;
    }

    if (!window.confirm(t.reopenConfirm)) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/${locale}/api/daily-closing`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, reason }),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to reopen business day.");
      }

      setMessage(result.message || "Business day reopened successfully.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reopen business day.");
    } finally {
      setSaving(false);
    }
  }
  async function permanentlyDelete(item: Archive) {
    const businessDate = new Date(item.date).toLocaleDateString();

    const confirmed = window.confirm(
      bn
        ? `${businessDate} তারিখের দৈনিক ক্লোজিং স্থায়ীভাবে মুছে ফেলবেন? এই কাজটি আর ফিরিয়ে আনা যাবে না।`
        : `Permanently delete the daily closing record for ${businessDate}? This action cannot be undone.`
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/${locale}/api/daily-closing`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to delete closing record.");
      }

      setMessage(
        bn
          ? "দৈনিক ক্লোজিং স্থায়ীভাবে মুছে ফেলা হয়েছে।"
          : "Daily closing permanently deleted."
      );

      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete closing record.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
      <div className="min-w-0 flex-1 space-y-6 p-4 md:p-8">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{t.title}</h1>
            <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium text-slate-600">
              {t.date}
              <input
                type="date"
                value={date}
                max={bdToday()}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 block rounded-lg border border-[#e7e1d5] bg-white px-3 py-2 text-slate-900"
              />
            </label>
            <a
              href={`/${locale === "bn" ? "en" : "bn"}/daily-closing`}
              className="rounded-lg border border-[#c49a45] bg-[#fbf5e8] px-4 py-2 text-sm font-semibold text-[#8b6423] hover:bg-[#f5ecd9]"
            >
              {locale === "bn" ? "English" : "বাংলা"}
            </a>
          </div>
        </header>

        {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        {message && <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">{message}</div>}

        {loading ? (
          <div className="rounded-xl bg-white p-10 text-center text-slate-500">{t.loading}</div>
        ) : summary && (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: t.opening, value: summary.openingBalance },
                { label: t.income, value: summary.totalIncome },
                { label: t.expense, value: summary.totalExpense },
                { label: t.closing, value: summary.closingBalance },
              ].map((card, index) => (
                <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-sm text-slate-500">{card.label}</p>
                  <p className={`mt-3 text-2xl font-bold ${index === 3 ? "text-blue-900" : "text-slate-900"}`}>
                    {money(card.value)}
                  </p>
                </div>
              ))}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              {summary.isClosed ? (
                <div className="space-y-3">
                  <p className="font-semibold text-green-700">{t.closed}</p>
                  <p className="text-sm text-slate-500">
                    {summary.closedAt ? new Date(summary.closedAt).toLocaleString() : ""}
                  </p>
                  {summary.archive?.closedBy?.name && (
                    <p className="text-sm text-slate-600">{t.by}: {summary.archive.closedBy.name}</p>
                  )}
                    {isAdmin && (
                      <button
                        onClick={reopenDay}
                        disabled={saving}
                        className="mt-3 inline-flex min-h-11 items-center justify-center rounded-lg border border-amber-300 bg-amber-50 px-5 py-2 text-sm font-semibold text-amber-800 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {saving ? t.loading : t.reopen}
                      </button>
                    )}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                    <label className="block min-w-0 flex-1">
                      <span className="mb-2 block text-sm font-semibold text-slate-700">
                        {t.notes}
                      </span>
                      <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={3}
                        placeholder="ইচ্ছাধীন মন্তব্যয লিখুন..."
                        className="block w-full resize-y rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                      />
                    </label>

                    <div className="flex shrink-0 justify-end">
                      <button
                        onClick={closeDay}
                        disabled={saving}
                        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-7 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-700 hover:shadow-md focus:outline-none focus:ring-4 focus:ring-slate-900/15 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                      >
                        {saving ? t.loading : t.close}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </>
        )}

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-5">
            <h2 className="text-lg font-bold text-slate-900">{t.archive}</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-5 py-3">{t.date}</th>
                  <th className="px-5 py-3">{t.income}</th>
                  <th className="px-5 py-3">{t.expense}</th>
                  <th className="px-5 py-3">{t.closing}</th>
                  <th className="px-5 py-3">{t.by}</th>
                  <th className="px-5 py-3">{t.status}</th>
                  {isAdmin && <th className="px-5 py-3">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {archives.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setDate(new Date(item.date).toISOString().slice(0, 10))}
                    className="cursor-pointer hover:bg-slate-50"
                  >
                    <td className="whitespace-nowrap px-5 py-3 font-medium text-slate-800">{new Date(item.date).toLocaleDateString()}</td>
                    <td className="whitespace-nowrap px-5 py-3">{money(item.totalIncome)}</td>
                    <td className="whitespace-nowrap px-5 py-3">{money(item.totalExpense)}</td>
                    <td className="whitespace-nowrap px-5 py-3 font-semibold">{money(item.cashBalance)}</td>
                    <td className="whitespace-nowrap px-5 py-3">{item.closedBy?.name || "├óΓé¼ΓÇ¥"}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-green-700">{t.closedStatus}</td>
                    {isAdmin && (
                      <td className="whitespace-nowrap px-5 py-3">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={(event) => {
                            event.stopPropagation();
                            void permanentlyDelete(item);
                          }}
                          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {bn ? "স্থায়ীভাবে মুছুন" : "Hard Delete"}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
                {archives.length === 0 && (
                  <tr><td colSpan={isAdmin ? 7 : 6} className="p-8 text-center text-slate-500">{t.noArchive}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
