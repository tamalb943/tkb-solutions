"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import AppSidebar from "@/components/layout/app-sidebar";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

type Analytics = {
  success: boolean;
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
    dailyTrend: { date: string; sales: number; commission: number; kg: number }[];
    fishPerformance: { fishType: string; sales: number; commission: number; kg: number }[];
    topPaikars: { name: string; sales: number; kg: number; commission: number }[];
    topBeparis: { name: string; sales: number; kg: number }[];
  };
  balances: {
    paikarOutstanding: { name: string; outstanding: number }[];
    bepariOutstanding: { name: string; outstanding: number }[];
  };
  expenseDetails: { total: number; count: number };
};

function getDate(daysAgo: number) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

type StatCardProps = {
  label: string;
  value: string;
  detail?: string;
};

function StatCard({ label, value, detail }: StatCardProps) {
  return (
    <div className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-3 text-2xl font-bold text-[#17243a]">{value}</p>
      {detail && <p className="mt-2 text-xs text-slate-400">{detail}</p>}
    </div>
  );
}

type TableProps = {
  rows: Record<string, string | number>[];
  columns: { key: string; label: string }[];
  noData: string;
  scrollable?: boolean;
};

function Table({ rows, columns, noData, scrollable = false }: TableProps) {
  return (
    <div
      className={
        scrollable
          ? "max-h-96 overflow-x-auto overflow-y-auto overscroll-contain"
          : "overflow-x-auto"
      }
    >
      <table className="w-full text-sm">
        <thead>
          <tr
            className={`border-b border-[#e7e1d5] text-left text-slate-500 ${
              scrollable ? "sticky top-0 z-10 bg-white" : ""
            }`}
          >
            {columns.map((column) => (
              <th key={column.key} className="px-3 py-3 font-medium">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="px-3 py-6 text-center text-slate-400"
              >
                {noData}
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr key={index} className="border-b border-slate-100">
                {columns.map((column) => (
                  <td key={column.key} className="px-3 py-3 text-slate-700">
                    {row[column.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function ReportsPage() {
  const locale = useLocale();
  const isBn = locale === "bn";

  const [from, setFrom] = useState(getDate(29));
  const [to, setTo] = useState(getDate(0));
  const [appliedFrom, setAppliedFrom] = useState(getDate(29));
  const [appliedTo, setAppliedTo] = useState(getDate(0));
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const number = (value: number) =>
    new Intl.NumberFormat(isBn ? "bn-BD" : "en-IN", {
      maximumFractionDigits: 2,
    }).format(value || 0);

  const money = (value: number) =>
    `৳${number(value)}`;

  const dateLabel = (value: string) =>
    new Date(`${value}T00:00:00`).toLocaleDateString(
      isBn ? "bn-BD" : "en-GB",
      { day: "numeric", month: "short" }
    );

  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;

    fetch(
      `/${locale}/api/reports/analytics?from=${appliedFrom}&to=${appliedTo}`,
      { cache: "no-store" }
    )
      .then(async (response) => {
        const result = (await response.json()) as Analytics & { error?: string };

        if (!response.ok || !result.success) {
          throw new Error(result.error || "Unable to load reports.");
        }

        return result;
      })
      .then((result) => {
        if (active) {
          setData(result);
          setError("");
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load reports."
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [locale, appliedFrom, appliedTo, refreshKey]);

  const handleApply = () => {
    setLoading(true);
    setError("");
    setAppliedFrom(from);
    setAppliedTo(to);
    setRefreshKey((current) => current + 1);
  };

  const handleRetry = () => {
    setLoading(true);
    setError("");
    setRefreshKey((current) => current + 1);
  };

  const t = {
    title: isBn ? "ব্যবসায়িক রিপোর্ট" : "Business Reports",
    subtitle: isBn
      ? "আপনার ব্যবসার বিস্তারিত বিশ্লেষণ"
      : "Detailed analysis of your business performance",
    from: isBn ? "শুরুর তারিখ" : "From",
    to: isBn ? "শেষ তারিখ" : "To",
    apply: isBn ? "রিপোর্ট দেখুন" : "Apply Filters",
    sales: isBn ? "মোট বিক্রয়" : "Total Sales",
    commission: isBn ? "মোট কমিশন" : "Total Commission",
    kg: isBn ? "মোট মাছ বিক্রি" : "Total Fish Sold",
    expenses: isBn ? "পরিচালন ব্যয়" : "Operating Expenses",
    contribution: isBn
      ? "কমিশন থেকে ব্যয় বাদে"
      : "Commission After Expenses",
    transactions: isBn ? "সম্পন্ন বিক্রয়" : "Completed Sales",
    trend: isBn ? "দৈনিক বিক্রয়ের প্রবণতা" : "Daily Sales Trend",
    fish: isBn ? "মাছ অনুযায়ী পারফরম্যান্স" : "Fish Performance",
    topPaikars: isBn ? "শীর্ষ পাইকার" : "Top Paikars",
    topBeparis: isBn ? "শীর্ষ পার্টি" : "Top Parties",
    paikarBalance: isBn ? "পাইকারের বকেয়া" : "Paikar Outstanding",
    bepariBalance: isBn ? "পার্টির পাওনা" : "Party Outstanding",
    name: isBn ? "নাম" : "Name",
    amount: isBn ? "পরিমাণ" : "Amount",
    quantity: isBn ? "কেজি" : "Kg",
    noData: isBn ? "কোনো তথ্য পাওয়া যায়নি" : "No data available",
    loading: isBn ? "রিপোর্ট তৈরি হচ্ছে..." : "Generating reports...",
    retry: isBn ? "আবার চেষ্টা করুন" : "Try Again",
    count: isBn ? "টি" : "records",
  };



  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
      <div className="min-w-0 flex-1 space-y-6 p-4 md:p-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#17243a]">{t.title}</h1>
            <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
          </div>
          <Link
            href={`/${locale === "bn" ? "en" : "bn"}/reports`}
            className="rounded-lg border border-[#c49a45] bg-[#fbf5e8] px-4 py-2 text-sm font-semibold text-[#8b6423] hover:bg-[#f5ecd9]"
          >
            {locale === "bn" ? "English" : "বাংলা"}
          </Link>
        </header>

        <section className="flex flex-wrap items-end gap-3 rounded-xl border border-[#e7e1d5] bg-white p-4">
          <div>
            <label className="mb-1 block text-sm text-slate-600">{t.from}</label>
            <input
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-lg border border-[#e7e1d5] px-3 py-2"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm text-slate-600">{t.to}</label>
            <input
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-lg border border-[#e7e1d5] px-3 py-2"
            />
          </div>

          <button
            onClick={handleApply}
            disabled={loading}
            className="rounded-lg bg-[#17243a] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {t.apply}
          </button>
        </section>

        {loading ? (
          <div className="rounded-xl bg-white p-12 text-center text-slate-500">
            {t.loading}
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-white p-6 text-center">
            <p className="text-red-600">{error}</p>
            <button
              onClick={handleRetry}
              className="mt-4 rounded-lg bg-[#17243a] px-4 py-2 text-white"
            >
              {t.retry}
            </button>
          </div>
        ) : data ? (
          <>
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard label={t.sales} value={money(data.summary.totalSales)} />
              <StatCard label={t.commission} value={money(data.summary.totalCommission)} />
              <StatCard label={t.kg} value={`${number(data.summary.totalKg)} kg`} />
              <StatCard label={t.expenses} value={money(data.summary.operatingExpenses)} />
              <StatCard
                label={t.contribution}
                value={money(data.summary.commissionAfterOperatingExpenses)}
              />
              <StatCard
                label={t.transactions}
                value={number(data.summary.completedSalesCount)}
              />
            </section>

            <section className="rounded-xl border border-[#e7e1d5] bg-white p-5">
              <h2 className="mb-5 text-lg font-semibold">{t.trend}</h2>
              <div className="h-80 w-full">
                {data.charts.dailyTrend.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.charts.dailyTrend}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="date"
                        tickFormatter={dateLabel}
                        minTickGap={25}
                      />
                      <YAxis tickFormatter={(v) => number(v)} />
                      <Tooltip
                        labelFormatter={(v) => dateLabel(String(v))}
                        formatter={(value) => number(Number(value))}
                      />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="sales"
                        name={t.sales}
                        stroke="#2563eb"
                        strokeWidth={2}
                      />
                      <Line
                        type="monotone"
                        dataKey="commission"
                        name={t.commission}
                        stroke="#16a34a"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="py-20 text-center text-slate-400">{t.noData}</p>
                )}
              </div>
            </section>

            <section className="rounded-xl border border-[#e7e1d5] bg-white p-5">
              <h2 className="mb-5 text-lg font-semibold">{t.fish}</h2>
              <div className="h-80 w-full">
                {data.charts.fishPerformance.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.charts.fishPerformance}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="fishType" />
                      <YAxis tickFormatter={(v) => number(v)} />
                      <Tooltip formatter={(value) => number(Number(value))} />
                      <Legend />
                      <Bar dataKey="sales" name={t.sales} fill="#2563eb" />
                      <Bar dataKey="commission" name={t.commission} fill="#16a34a" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="py-20 text-center text-slate-400">{t.noData}</p>
                )}
              </div>
            </section>

            <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-xl border border-[#e7e1d5] bg-white p-5">
                <h2 className="mb-4 text-lg font-semibold">{t.topPaikars}</h2>
                <Table
                  noData={t.noData}
                  rows={data.charts.topPaikars.map((item) => ({
                    name: item.name,
                    sales: money(item.sales),
                    kg: number(item.kg),
                  }))}
                  columns={[
                    { key: "name", label: t.name },
                    { key: "sales", label: t.amount },
                    { key: "kg", label: t.quantity },
                  ]}
                />
              </div>

              <div className="rounded-xl border border-[#e7e1d5] bg-white p-5">
                <h2 className="mb-4 text-lg font-semibold">{t.topBeparis}</h2>
                <Table
                  noData={t.noData}
                  rows={data.charts.topBeparis.map((item) => ({
                    name: item.name,
                    sales: money(item.sales),
                    kg: number(item.kg),
                  }))}
                  columns={[
                    { key: "name", label: t.name },
                    { key: "sales", label: t.amount },
                    { key: "kg", label: t.quantity },
                  ]}
                />
              </div>
            </section>

            <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-xl border border-[#e7e1d5] bg-white p-5">
                <h2 className="mb-4 text-lg font-semibold">{t.paikarBalance}</h2>
                <Table
                  scrollable
                  noData={t.noData}
                  rows={data.balances.paikarOutstanding.map((item) => ({
                    name: item.name,
                    outstanding: money(item.outstanding),
                  }))}
                  columns={[
                    { key: "name", label: t.name },
                    { key: "outstanding", label: t.amount },
                  ]}
                />
              </div>

              <div className="rounded-xl border border-[#e7e1d5] bg-white p-5">
                <h2 className="mb-4 text-lg font-semibold">{t.bepariBalance}</h2>
                <Table
                  scrollable
                  noData={t.noData}
                  rows={data.balances.bepariOutstanding.map((item) => ({
                    name: item.name,
                    outstanding: money(item.outstanding),
                  }))}
                  columns={[
                    { key: "name", label: t.name },
                    { key: "outstanding", label: t.amount },
                  ]}
                />
              </div>
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}