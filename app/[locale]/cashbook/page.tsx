"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import AppSidebar from "@/components/layout/app-sidebar";

type Entry = {
  id: string;
  entryType: "INCOME" | "EXPENSE";
  amount: string | number;
  description: string;
  reference?: string | null;
  entryDate: string;
  createdBy?: { name: string } | null;
};

type Summary = {
  openingBalance: number;
  income: number;
  expenses: number;
  todayIncome: number;
  todayExpenses: number;
  closingBalance: number;
  entries: Entry[];
};

const banglaMonths = [
  "বৈশাখ", "জ্যৈষ্ঠ", "আষাঢ়", "শ্রাবণ", "ভাদ্র", "আশ্বিন",
  "কার্তিক", "অগ্রহায়ণ", "পৌষ", "মাঘ", "ফাল্গুন", "চৈত্র",
];

function getBanglaDate(dateValue: string | Date) {
  const date = typeof dateValue === "string"
    ? new Date(dateValue)
    : dateValue;

  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();

  const startYear =
    month > 3 || (month === 3 && day >= 14)
      ? year
      : year - 1;

  const banglaYear = startYear - 593;

  const start = Date.UTC(startYear, 3, 14);
  const current = Date.UTC(year, month, day);

  let elapsed = Math.floor((current - start) / 86400000);

  const nextGregorianYear = startYear + 1;
  const leapYear =
    nextGregorianYear % 4 === 0 &&
    (nextGregorianYear % 100 !== 0 ||
      nextGregorianYear % 400 === 0);

  const monthLengths = [
    31, 31, 31, 31, 31, 31,
    30, 30, 30, 30,
    leapYear ? 30 : 29,
    30,
  ];

  let banglaMonth = 0;

  while (
    banglaMonth < 11 &&
    elapsed >= monthLengths[banglaMonth]
  ) {
    elapsed -= monthLengths[banglaMonth];
    banglaMonth++;
  }

  return `${elapsed + 1} ${banglaMonths[banglaMonth]} ${banglaYear}`;
}

function englishDate(dateValue: string) {
  const date = new Date(dateValue + "T12:00:00");
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}
function today() {
  const date = new Date(Date.now() + 6 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

export default function CashbookPage() {
  const locale = useLocale();
  const bn = locale === "bn";
  const router = useRouter();
  const pathname = usePathname();

  function toggleLanguage() {
    const nextLocale = bn ? "en" : "bn";
    const nextPath = pathname.replace(/^\/(en|bn)(?=\/|$)/, `/${nextLocale}`);
    router.push(nextPath);
  }

  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | "INCOME" | "EXPENSE">("ALL");
  const [entryDate, setEntryDate] = useState(today());
  const [entryType, setEntryType] = useState<"INCOME" | "EXPENSE">("INCOME");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [userRole, setUserRole] = useState("");
  const [openingCashInput, setOpeningCashInput] = useState("");
  const [openingSaving, setOpeningSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedEntryIds, setSelectedEntryIds] = useState<string[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");


  const money = (value: number | string) =>
    `৳${Number(value || 0).toLocaleString(bn ? "bn-BD" : "en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/${locale}/api/cashbook?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        { cache: "no-store" }
      );
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to load cashbook.");
      }

      setSummary(result.data);
      setUserRole(result.userRole || "");
      setOpeningCashInput(String(result.data.baseOpeningCashBalance ?? 0));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load cashbook.");
    } finally {
      setLoading(false);
    }
  }, [locale, from, to]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  async function saveOpeningBalance(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOpeningSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/${locale}/api/cashbook`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          openingCashBalance: Number(openingCashInput),
        }),
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to save opening balance.");
      }

      setMessage(bn ? "প্রাথমিক নগদ ব্যালেন্স সংরক্ষিত হয়েছে" : "Opening cash balance saved.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save opening balance.");
    } finally {
      setOpeningSaving(false);
    }
  }
  async function submitEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/${locale}/api/cashbook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryType,
          amount: Number(amount),
          description,
          reference,
          entryDate,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to save entry.");
      }

      setMessage(bn ? "ক্যাশবুক এন্ট্রি সফলভাবে সংরক্ষিত হয়েছে" : "Cashbook entry saved successfully");
      setAmount("");
      setDescription("");
      setReference("");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save entry.");
    } finally {
      setSaving(false);
    }
  }

  async function editEntry(entry: Entry) {
    const newAmount = window.prompt(
      bn ? "নতুন পরিমাণ লিখুন" : "Enter new amount",
      String(entry.amount)
    );
    if (newAmount === null) return;

    const newDescription = window.prompt(
      bn ? "বিবরণ লিখুন" : "Enter description",
      entry.description
    );
    if (newDescription === null) return;

    const newType = window.prompt(
      "Type: INCOME or EXPENSE",
      entry.entryType
    );
    if (newType === null) return;

    const normalizedType = newType.trim().toUpperCase();
    if (!["INCOME", "EXPENSE"].includes(normalizedType)) {
      setError("Invalid entry type.");
      return;
    }

    const date = new Date(entry.entryDate);
    const dateValue = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

    const newDate = window.prompt(
      bn ? "তারিখ (YYYY-MM-DD)" : "Date (YYYY-MM-DD)",
      dateValue
    );
    if (newDate === null) return;

    setError("");
    setMessage("");

    try {
      const response = await fetch(`/${locale}/api/cashbook`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: entry.id,
          amount: Number(newAmount),
          description: newDescription,
          entryType: normalizedType,
          entryDate: newDate,
          reference: entry.reference,
        }),
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to edit entry.");
      }

      setMessage(bn ? "লেনদেন আপডেট হয়েছে" : "Transaction updated.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to edit entry.");
    }
  }

  async function deleteEntry(entry: Entry) {
    const confirmed = window.confirm(
      bn
        ? `এই লেনদেনটি মুছে ফেলতে চান?\n${formatEntryDescription(entry.description)} - ${money(entry.amount)}`
        : `Delete this transaction?\n${formatEntryDescription(entry.description)} - ${money(entry.amount)}`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/${locale}/api/cashbook?id=${encodeURIComponent(entry.id)}`,
        { method: "DELETE" }
      );

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to delete entry.");
      }

      setMessage(bn ? "লেনদেন মুছে ফেলা হয়েছে" : "Transaction deleted.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete entry.");
    }
  }
  async function deleteSelectedEntries() {
    const ids = selectedEntryIds.filter((id) =>
      filteredEntries.some((entry) => entry.id === id)
    );

    if (!ids.length || bulkDeleting) return;

    if (!window.confirm(`Delete ${ids.length} selected Cashbook transaction(s)?`)) return;

    setBulkDeleting(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/${locale}/api/cashbook?ids=${encodeURIComponent(ids.join(","))}`,
        { method: "DELETE" }
      );

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to delete selected entries.");
      }

      setSelectedEntryIds([]);
      setMessage(`${result.deletedCount} transaction(s) deleted.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete selected entries.");
    } finally {
      setBulkDeleting(false);
    }
  }

  function formatEntryDescription(description: string) {
    if (!bn) return description;

    return description
      .replace(/^Advance payment to\s+/i, "অগ্রিম টাকা প্রদান: ")
      .replace(/^Payment received from\s+/i, "পেমেন্ট গ্রহণ: ")
      .replace(/^Payment to\s+/i, "পেমেন্ট প্রদান: ")
      .replace(/\s+-\s+TKB-PAY-[A-Z0-9-]+$/i, "");
  }
  const filteredEntries = (summary?.entries || []).filter((entry) => {
    const query = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !query ||
      entry.description.toLowerCase().includes(query) ||
      (entry.reference || "").toLowerCase().includes(query);

    const matchesType =
      typeFilter === "ALL" || entry.entryType === typeFilter;

    return matchesSearch && matchesType;
  });
  function printCashbookReport() {
    if (!summary) return;
    window.print();
  }
  const inputClass =
    "w-full rounded-lg border border-[#e7e1d5] bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-[#17243a] focus:ring-2 focus:ring-[#f3ead6]";

  const cardClass = "rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm";

  const cards = [
    {
      label: bn ? "শুরুর ব্যালেন্স" : "Opening Balance",
      value: summary?.openingBalance || 0,
      color: "text-[#17243a]",
    },
    {
      label: bn ? "\u0986\u099C\u0995\u09C7\u09B0 \u09A8\u0997\u09A6 \u0986\u09DF" : "Today's Cash Income",
      value: summary?.todayIncome || 0,
      color: "text-emerald-700",
    },
    {
      label: bn ? "\u0986\u099C\u0995\u09C7\u09B0 \u09A8\u0997\u09A6 \u0996\u09B0\u099A" : "Today's Cash Expenses",
      value: summary?.todayExpenses || 0,
      color: "text-red-600",
    },
    {
      label: bn ? "শেষের ব্যালেন্স" : "Closing Balance",
      value: summary?.closingBalance || 0,
      color: "text-[#17243a]",
    },
  ];

  return (
    <>
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex print:hidden">
      <AppSidebar />
      <section className="min-w-0 flex-1 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#c49a45]">
              TKB SOLUTIONS
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#17243a]">
              {bn ? "ক্যাশবুক" : "Cashbook"}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {bn ? "ব্যবসার দৈনিক নগদ টাকা আসা ও যাওয়ার হিসাব" : "Daily cash income and expense records"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <button
              type="button"
              onClick={toggleLanguage}
              className="rounded-lg border border-[#c49a45] bg-white px-4 py-2 text-sm font-semibold text-[#17243a] hover:bg-[#f7f5ef]"
            >
              {bn ? "English" : "বাংলা"}
            </button>

            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="rounded-lg border border-[#c49a45] bg-white px-4 py-2 text-sm font-semibold text-[#17243a] hover:bg-[#f7f5ef] disabled:opacity-50"
            >
              {bn ? "রিফ্রেশ" : "Refresh"}
            </button>

            <button
              type="button"
              onClick={printCashbookReport}
              disabled={!summary || loading}
              className="rounded-lg bg-[#17243a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#263b5b] disabled:opacity-50"
            >
              {bn ? "PDF রিপোর্ট" : "PDF Report"}
            </button>
          </div>
        </header>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        {message && (
          <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            {message}
          </div>
        )}

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => (
            <div key={card.label} className={cardClass}>
              <p className="text-sm text-slate-500">{card.label}</p>
              <p className={`mt-2 text-2xl font-bold ${card.color}`}>
                {loading ? "..." : money(card.value)}
              </p>
            </div>
          ))}
        </section>

        {userRole === "ADMIN" && (
          <form onSubmit={saveOpeningBalance} className={`${cardClass} flex flex-wrap items-end gap-3`}>
            <div className="min-w-[220px] flex-1">
              <h2 className="mb-1 text-base font-bold text-[#17243a]">
                {bn ? "প্রাথমিক নগদ ব্যালেন্স সেটিং" : "Opening Cash Balance"}
              </h2>
              <label className="mb-1.5 block text-sm text-slate-600">
                {bn ? "ব্যবসার প্রাথমিক হাতে থাকা নগদ টাকা (৳)" : "Initial cash in hand (BDT)"}
              </label>
              <input
                required
                type="text"
                inputMode="decimal"
                value={openingCashInput}
                onChange={(e) => setOpeningCashInput(e.target.value)}
                className={inputClass}
                placeholder="0.00"
              />
            </div>
            <button
              disabled={openingSaving || !openingCashInput.trim() || !Number.isFinite(Number(openingCashInput)) || Number(openingCashInput) < 0}
              className="rounded-lg bg-[#17243a] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {openingSaving ? (bn ? "সংরক্ষণ হচ্ছে..." : "Saving...") : (bn ? "ব্যালেন্স সংরক্ষণ করুন" : "Save Balance")}
            </button>
          </form>
        )}
        <section className="space-y-6">
          <form onSubmit={submitEntry} className={`${cardClass} mx-auto w-full max-w-3xl space-y-4`}>
            <h2 className="text-lg font-bold text-[#17243a]">
              {bn ? "নতুন ক্যাশ এন্ট্রি" : "New Cash Entry"}
            </h2>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {bn ? "এন্ট্রির ধরন" : "Entry Type"}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEntryType("INCOME")}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-semibold ${
                    entryType === "INCOME"
                      ? "border-emerald-700 bg-emerald-700 text-white"
                      : "border-[#e7e1d5] text-slate-600"
                  }`}
                >
                  {bn ? "নগদ আয়" : "Cash Income"}
                </button>
                <button
                  type="button"
                  onClick={() => setEntryType("EXPENSE")}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-semibold ${
                    entryType === "EXPENSE"
                      ? "border-red-600 bg-red-600 text-white"
                      : "border-[#e7e1d5] text-slate-600"
                  }`}
                >
                  {bn ? "নগদ খরচ" : "Cash Expense"}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {bn ? "টাকার পরিমাণ (৳)" : "Amount (BDT)"}
              </label>
              <input
                required
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={inputClass}
                placeholder="0.00"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {bn ? "বিবরণ" : "Description"}
              </label>
              <input
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={inputClass}
                placeholder={bn ? "কী কারণে টাকা এসেছে বা খরচ হয়েছে?" : "Reason for income or expense"}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {bn ? "তারিখ" : "Date"}
                </label>
                <input
                  required
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {bn ? "রেফারেন্স" : "Reference"}
                </label>
                <input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className={inputClass}
                  placeholder="Optional"
                />
              </div>
            </div>

            <button
              disabled={
                saving ||
                !description.trim() ||
                !amount.trim() ||
                !Number.isFinite(Number(amount)) ||
                Number(amount) <= 0
              }
              className="w-full rounded-lg bg-[#17243a] px-4 py-3 text-sm font-semibold text-white hover:bg-[#243650] disabled:opacity-50"
            >
              {saving
                ? bn ? "সংরক্ষণ হচ্ছে..." : "Saving..."
                : bn ? "ক্যাশ এন্ট্রি সংরক্ষণ করুন" : "Save Cash Entry"}
            </button>
          </form>

          <div className={`${cardClass} w-full min-w-0 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#17243a]">
                {bn ? "ক্যাশ লেনদেনের ইতিহাস" : "Cash Transaction History"}
              </h2>
              <span className="rounded-full bg-[#f1eee6] px-3 py-1 text-xs font-medium text-slate-600">
                {filteredEntries.length}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {bn ? "শুরুর তারিখ" : "From"}
                </label>
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {bn ? "শেষ তারিখ" : "To"}
                </label>
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {bn ? "লেনদেন খুঁজুন" : "Search transactions"}
                </label>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={bn ? "বিবরণ বা রেফারেন্স লিখুন" : "Description or reference"}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {bn ? "লেনদেনের ধরন" : "Transaction type"}
                </label>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as "ALL" | "INCOME" | "EXPENSE")}
                  className={inputClass}
                >
                  <option value="ALL">{bn ? "সব লেনদেন" : "All transactions"}</option>
                  <option value="INCOME">{bn ? "আয়" : "Income"}</option>
                  <option value="EXPENSE">{bn ? "খরচ" : "Expense"}</option>
                </select>
              </div>
            </div>

            {loading ? (
              <p className="py-8 text-center text-sm text-slate-500">
                {bn ? "লোড হচ্ছে..." : "Loading..."}
              </p>
            ) : !filteredEntries.length ? (
              <p className="py-10 text-center text-sm text-slate-500">
                {bn ? "এই তারিখে কোনো লেনদেন পাওয়া যায়নি" : "No transactions found for these dates"}
              </p>
            ) : (
              <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  <input
                    type="checkbox"
                    checked={filteredEntries.length > 0 && filteredEntries.every((entry) => selectedEntryIds.includes(entry.id))}
                    onChange={(e) => setSelectedEntryIds((current) =>
                      e.target.checked
                        ? Array.from(new Set([...current, ...filteredEntries.map((entry) => entry.id)]))
                        : current.filter((id) => !filteredEntries.some((entry) => entry.id === id))
                    )}
                    className="h-4 w-4 accent-red-600"
                  />
                  {bn ? "সব নির্বাচন করুন" : "Select all"}
                </label>
                {userRole === "ADMIN" && (
                  <button
                    type="button"
                    onClick={deleteSelectedEntries}
                    disabled={bulkDeleting || !selectedEntryIds.some((id) => filteredEntries.some((entry) => entry.id === id))}
                    className="rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-40"
                  >
                    {bulkDeleting ? "Deleting..." : `Delete selected (${selectedEntryIds.filter((id) => filteredEntries.some((entry) => entry.id === id)).length})`}
                  </button>
                )}
              </div>
              <div className="max-h-[620px] overflow-auto rounded-lg">
                <table className="w-full min-w-[960px] table-fixed text-left text-sm">
                  <colgroup>
                    <col className="w-[44px]" />
                    <col className="w-[120px]" />
                    <col className="w-[360px]" />
                    <col className="w-[110px]" />
                    <col className="w-[150px]" />
                    {userRole === "ADMIN" && <col className="w-[170px]" />}
                  </colgroup>
                  <thead>
                    <tr className="sticky top-0 z-10 border-b border-[#e7e1d5] bg-white text-xs text-slate-500">
                      <th className="px-2 pb-3"></th>
                      <th className="pb-3 px-2">{bn ? "তারিখ" : "Date"}</th>
                      <th className="pb-3 px-2">{bn ? "বিবরণ" : "Description"}</th>
                      <th className="pb-3 px-2">{bn ? "ধরন" : "Type"}</th>
                      <th className="pb-3 px-2 text-right">{bn ? "পরিমাণ" : "Amount"}</th>
                      {userRole === "ADMIN" && <th className="pb-3 px-2 text-right">{bn ? "অ্যাকশন" : "Actions"}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEntries.map((entry) => (
                      <tr key={entry.id} className="border-b border-[#eee9df] last:border-0">
                        <td className="px-2 py-3">
                          <input
                            type="checkbox"
                            checked={selectedEntryIds.includes(entry.id)}
                            onChange={(e) => setSelectedEntryIds((current) =>
                              e.target.checked
                                ? [...current, entry.id]
                                : current.filter((id) => id !== entry.id)
                            )}
                            aria-label={`Select transaction ${entry.description}`}
                            className="h-4 w-4 accent-red-600"
                          />
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap text-slate-600">
                          {new Date(entry.entryDate).toLocaleDateString(bn ? "bn-BD" : "en-GB")}
                        </td>
                        <td className="py-3 px-2 min-w-0">
                          <p className="break-words font-medium leading-6 text-slate-800">{formatEntryDescription(entry.description)}</p>
                          {entry.reference && (
                            <p className="mt-1 break-all text-xs leading-5 text-slate-400">{entry.reference}</p>
                          )}
                        </td>
                        <td className="py-3 px-2 min-w-0">
                          <span className={`rounded-full px-2 py-1 text-xs font-medium ${
                            entry.entryType === "INCOME"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}>
                            {entry.entryType === "INCOME"
                              ? bn ? "আয়" : "Income"
                              : bn ? "খরচ" : "Expense"}
                          </span>
                        </td>
                        <td className={`py-3 px-2 whitespace-nowrap text-right font-semibold ${
                          entry.entryType === "INCOME" ? "text-emerald-700" : "text-red-600"
                        }`}>
                          {entry.entryType === "INCOME" ? "+" : "−"}{money(entry.amount)}
                        </td>
                        {userRole === "ADMIN" && (
                          <td className="py-3 px-2 whitespace-nowrap text-right">
                            <button
                              type="button"
                              onClick={() => editEntry(entry)}
                              className="mr-2 rounded-md border border-[#e7e1d5] px-2.5 py-1.5 text-xs font-medium text-[#17243a] hover:bg-[#f1eee6]"
                            >
                              {bn ? "এডিট" : "Edit"}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteEntry(entry)}
                              className="rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                            >
                              {bn ? "মুছুন" : "Delete"}
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </div>
        </section>
      </div>
      </section>
    </main>

    {summary && (
      <div className="hidden print:block bg-white p-8 text-black">
        <style>{`
          @page { size: A4; margin: 15mm; }
          @media print {
            body { background: white !important; }
            .print\\:hidden { display: none !important; }
          }
        `}</style>

        <div className="border-b-2 border-black pb-4 text-center">
          <h1 className="text-2xl font-bold">M/s Tapan Kumar Barua</h1>
          <p className="mt-1 text-sm">TKB SOLUTIONS</p>
          <h2 className="mt-4 text-xl font-bold">
            {bn ? "দৈনিক ক্যাশবুক রিপোর্ট" : "DAILY CASHBOOK REPORT"}
          </h2>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="font-semibold">From / শুরু:</p>
            <p>{englishDate(from)}</p>
            <p>{getBanglaDate(from + "T12:00:00")}</p>
          </div>
          <div>
            <p className="font-semibold">To / শেষ:</p>
            <p>{englishDate(to)}</p>
            <p>{getBanglaDate(to + "T12:00:00")}</p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4 text-sm">
          <div className="border border-black p-3">
            <p>Opening Balance / প্রারম্ভিক জমা</p>
            <p className="mt-1 text-lg font-bold">
              BDT {money(summary.openingBalance)}
            </p>
          </div>
          <div className="border border-black p-3">
            <p>Cash Income / নগদ আয়</p>
            <p className="mt-1 text-lg font-bold">
              BDT {money(summary.income)}
            </p>
          </div>
          <div className="border border-black p-3">
            <p>Cash Expenses / নগদ খরচ</p>
            <p className="mt-1 text-lg font-bold">
              BDT {money(summary.expenses)}
            </p>
          </div>
          <div className="border border-black p-3">
            <p>Closing Balance / সমাপনী জমা</p>
            <p className="mt-1 text-lg font-bold">
              BDT {money(summary.closingBalance)}
            </p>
          </div>
        </div>

        <h3 className="mt-7 mb-3 text-base font-bold">
          Transaction Details / লেনদেনের বিবরণ
        </h3>

        <table className="w-full border-collapse text-xs">
          <thead>
            <tr>
              <th className="border border-black p-2 text-left">Date / তারিখ</th>
              <th className="border border-black p-2 text-left">Description / বিবরণ</th>
              <th className="border border-black p-2 text-left">Type / ধরন</th>
              <th className="border border-black p-2 text-right">Amount / পরিমাণ</th>
            </tr>
          </thead>
          <tbody>
            {summary.entries.map((entry) => (
              <tr key={entry.id}>
                <td className="border border-black p-2">
                  {englishDate(entry.entryDate.slice(0, 10))}
                  <br />
                  {getBanglaDate(entry.entryDate)}
                </td>
                <td className="border border-black p-2">
                  {formatEntryDescription(entry.description)}
                  {entry.reference && (
                    <p className="text-gray-600">{entry.reference}</p>
                  )}
                </td>
                <td className="border border-black p-2">
                  {entry.entryType === "INCOME" ? "Income / আয়" : "Expense / খরচ"}
                </td>
                <td className="border border-black p-2 text-right">
                  {money(entry.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-12 grid grid-cols-2 gap-16 text-center text-sm">
          <div className="border-t border-black pt-2">Prepared By / প্রস্তুতকারী</div>
          <div className="border-t border-black pt-2">Authorized Signature / অনুমোদন</div>
        </div>

        <p className="mt-8 text-center text-xs">
          Generated by TKB Solutions
        </p>
      </div>
    )}
    </>
  );
}
