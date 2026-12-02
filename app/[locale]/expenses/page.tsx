"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "next-intl";
import AppSidebar from "@/components/layout/app-sidebar";

type Expense = {
  id: string;
  entryType: "EXPENSE";
  amount: string | number;
  description: string;
  reference?: string | null;
  entryDate: string;
  createdBy?: { name: string } | null;
};

type ExpenseSummary = {
  openingBalance: number;
  income: number;
  expenses: number;
  closingBalance: number;
  entries: Expense[];
};

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export default function ExpensesPage() {
  const locale = useLocale();
  const bn = locale === "bn";

  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [entryDate, setEntryDate] = useState(today());
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState("");
  const [search, setSearch] = useState("");
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);

  const [permissions, setPermissions] = useState({
    canAddCashExpense: false,
    canEditCashbook: false,
    canDeleteCashbook: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const api = `/${locale}/api/cashbook`;

  const money = (value: number | string) =>
    `৳${Number(value || 0).toLocaleString(bn ? "bn-BD" : "en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const inputClass =
    "w-full rounded-lg border border-[#e7e1d5] bg-white px-3 py-2.5 text-sm text-[#17243a] outline-none focus:border-[#17243a] focus:ring-2 focus:ring-slate-100";

  const cardClass = "rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm";

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${api}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to load expenses.");
      }

      const data = result.data;

      setSummary({
        ...data,
        entries: (data.entries || []).filter(
          (entry: Expense) => entry.entryType === "EXPENSE"
        ),
      });


      setPermissions(result.permissions || {
        canAddCashExpense: false,
        canEditCashbook: false,
        canDeleteCashbook: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load expenses.");
    } finally {
      setLoading(false);
    }
  }, [api, from, to]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  async function submitExpense(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryType: "EXPENSE",
          amount: Number(amount),
          description: description.trim(),
          reference: reference.trim(),
          entryDate,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to save expense.");
      }

      setMessage(bn ? "খরচ সফলভাবে সংরক্ষিত হয়েছে।" : "Expense saved successfully.");
      setAmount("");
      setDescription("");
      setReference("");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save expense.");
    } finally {
      setSaving(false);
    }
  }

  async function editExpense(expense: Expense) {
    const newAmount = window.prompt(
      bn ? "নতুন পরিমাণ লিখুন:" : "Enter new amount:",
      String(expense.amount)
    );

    if (newAmount === null) return;

    if (!Number.isFinite(Number(newAmount)) || Number(newAmount) <= 0) {
      setError("Invalid amount.");
      return;
    }

    const newDescription = window.prompt(
      bn ? "নতুন বিবরণ লিখুন:" : "Enter new description:",
      expense.description
    );

    if (newDescription === null || !newDescription.trim()) return;

    const newDate = window.prompt(
      bn ? "তারিখ (YYYY-MM-DD):" : "Date (YYYY-MM-DD):",
      expense.entryDate.slice(0, 10)
    );

    if (newDate === null) return;

    setError("");
    setMessage("");

    try {
      const response = await fetch(api, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: expense.id,
          amount: Number(newAmount),
          description: newDescription.trim(),
          entryType: "EXPENSE",
          entryDate: newDate,
          reference: expense.reference || "",
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to update expense.");
      }

      setMessage(bn ? "খরচ আপডেট হয়েছে।" : "Expense updated successfully.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update expense.");
    }
  }

  async function deleteExpense(expense: Expense) {
    const confirmed = window.confirm(
      bn
        ? `এই খরচটি মুছে ফেলতে চান?\n${expense.description} - ${money(expense.amount)}`
        : `Delete this expense?\n${expense.description} - ${money(expense.amount)}`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${api}?id=${encodeURIComponent(expense.id)}`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to delete expense.");
      }

      setMessage(bn ? "খরচ মুছে ফেলা হয়েছে।" : "Expense deleted successfully.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete expense.");
    }
  }

  const filteredExpenses = (summary?.entries || []).filter((expense) => {
    const query = search.trim().toLowerCase();

    return (
      !query ||
      expense.description.toLowerCase().includes(query) ||
      (expense.reference || "").toLowerCase().includes(query)
    );
  });

  const dailyTotal = filteredExpenses
    .filter((expense) => expense.entryDate.slice(0, 10) === today())
    .reduce((total, expense) => total + Number(expense.amount), 0);

  function printReport() {
    window.print();
  }

  return (
    <>
      <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex print:hidden">
        <AppSidebar />
        <div className="min-w-0 flex-1 space-y-6 p-4 md:p-8">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>


              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#b18a3b]">
                TKB SOLUTIONS
              </p>

              <h1 className="mt-1 text-2xl font-bold text-[#17243a]">
                {bn ? "খরচের হিসাব" : "Expenses"}
              </h1>

              <p className="mt-1 text-sm text-slate-500">
                {bn ? "ব্যবসার সকল খরচের হিসাব ও রিপোর্ট" : "Business expense records and reports"}
              </p>
            </div>

            <div className="flex gap-2">
              <a
                href={`/${bn ? "en" : "bn"}/expenses`}
                className="rounded-lg border border-[#c49a45] bg-[#fbf5e8] px-4 py-2 text-sm font-semibold text-[#8b6423] hover:bg-[#f5ecd9]"
              >
                {bn ? "English" : "বাংলা"}
              </a>
              <button
                onClick={loadData}
                disabled={loading}
                className="rounded-lg border border-[#e7e1d5] bg-white px-4 py-2 text-sm font-medium"
              >
                {bn ? "Refresh" : "Refresh"}
              </button>

              <button
                onClick={printReport}
                disabled={!summary || loading}
                className="rounded-lg bg-[#17243a] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {bn ? "PDF রিপোর্ট" : "Print / Save PDF"}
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

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <div className={cardClass}>
              <p className="text-sm text-slate-500">
                {bn ? "নির্বাচিত সময়ের মোট খরচ" : "Total Expenses"}
              </p>
              <p className="mt-2 text-2xl font-bold text-red-600">
                {loading ? "..." : money(summary?.expenses || 0)}
              </p>
            </div>

            <div className={cardClass}>
              <p className="text-sm text-slate-500">
                {bn ? "আজকের খরচ" : "Today's Expenses"}
              </p>
              <p className="mt-2 text-2xl font-bold text-[#17243a]">
                {loading ? "..." : money(dailyTotal)}
              </p>
            </div>

            <div className={cardClass}>
              <p className="text-sm text-slate-500">
                {bn ? "মোট খরচের রেকর্ড" : "Expense Records"}
              </p>
              <p className="mt-2 text-2xl font-bold text-[#17243a]">
                {loading ? "..." : filteredExpenses.length.toLocaleString(bn ? "bn-BD" : "en-US")}
              </p>
            </div>
          </section>

          <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
            {permissions.canAddCashExpense && (<form onSubmit={submitExpense} className={`${cardClass} space-y-4`}>
              <h2 className="text-lg font-bold text-[#17243a]">
                {bn ? "নতুন খরচ যোগ করুন" : "Add New Expense"}
              </h2>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {bn ? "খরচের পরিমাণ (৳)" : "Amount (BDT)"}
                </label>
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className={inputClass}
                  placeholder="0.00"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {bn ? "খরচের বিবরণ" : "Description"}
                </label>
                <input
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className={inputClass}
                  placeholder={bn ? "কী কারণে খরচ হয়েছে?" : "Reason for expense"}
                />
              </div>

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
                  {bn ? "রেফারেন্স (ঐচ্ছিক)" : "Reference (Optional)"}
                </label>
                <input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className={inputClass}
                  placeholder="Optional"
                />
              </div>

              <button
                type="submit"
                disabled={
                  saving ||
                  !description.trim() ||
                  !amount.trim() ||
                  !Number.isFinite(Number(amount)) ||
                  Number(amount) <= 0
                }
                className="w-full rounded-lg bg-red-600 px-4 py-3 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {saving
                  ? (bn ? "সংরক্ষণ হচ্ছে..." : "Saving...")
                  : (bn ? "খরচ সংরক্ষণ করুন" : "Save Expense")}
              </button>

              <p className="text-xs text-slate-500">
                {bn
                  ? "এই খরচ Cashbook-এ Expense হিসেবে স্বয়ংক্রিয়ভাবে যুক্ত হবে।"
                  : "This expense is automatically recorded in the Cashbook."}
              </p>
            </form>)}

            <section className={`${cardClass} space-y-4`}>
              <h2 className="text-lg font-bold text-[#17243a]">
                {bn ? "খরচের ইতিহাস" : "Expense History"}
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">
                    {bn ? "শুরুর তারিখ" : "From"}
                  </label>
                  <input
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">
                    {bn ? "শেষ তারিখ" : "To"}
                  </label>
                  <input
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {bn ? "খরচ খুঁজুন" : "Search Expenses"}
                </label>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={inputClass}
                  placeholder={bn ? "বিবরণ বা Reference" : "Description or reference"}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{bn ? "মোট রেকর্ড" : "Records"}: {filteredExpenses.length}</span>
                <span>{bn ? "সর্বোচ্চ ৫০০টি রেকর্ড" : "Maximum 500 records"}</span>
              </div>

              {loading ? (
                <p className="py-8 text-center text-sm text-slate-500">Loading...</p>
              ) : !filteredExpenses.length ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  {bn ? "এই সময়ে কোনো খরচ পাওয়া যায়নি।" : "No expenses found for these dates."}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#e7e1d5] text-xs text-slate-500">
                        <th className="pb-3">{bn ? "তারিখ" : "Date"}</th>
                        <th className="pb-3">{bn ? "বিবরণ" : "Description"}</th>
                        <th className="pb-3 text-right">{bn ? "পরিমাণ" : "Amount"}</th>
                        {(permissions.canEditCashbook || permissions.canDeleteCashbook) && (
                          <th className="pb-3 text-right">{bn ? "Action" : "Actions"}</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredExpenses.map((expense) => (
                        <tr key={expense.id} className="border-b border-slate-100 last:border-0">
                          <td className="py-3 text-slate-600">
                            {new Date(expense.entryDate).toLocaleDateString(
                              bn ? "bn-BD" : "en-GB"
                            )}
                          </td>
                          <td className="py-3">
                            <p className="font-medium text-[#17243a]">{expense.description}</p>
                            {expense.reference && (
                              <p className="text-xs text-slate-400">{expense.reference}</p>
                            )}
                          </td>
                          <td className="py-3 text-right font-semibold text-red-600">
                            {money(expense.amount)}
                          </td>
                          {(permissions.canEditCashbook || permissions.canDeleteCashbook) && (
                            <td className="py-3 text-right whitespace-nowrap">
                              {permissions.canEditCashbook && (
                                <button
                                  type="button"
                                  onClick={() => editExpense(expense)}
                                  className="mr-2 rounded-md border border-[#e7e1d5] px-2.5 py-1.5 text-xs font-medium"
                                >
                                  Edit
                                </button>
                              )}
                              {permissions.canDeleteCashbook && (
                                <button
                                  type="button"
                                  onClick={() => deleteExpense(expense)}
                                  className="rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600"
                                >
                                  Delete
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </section>
        </div>
    </main>

      {summary && (
        <div className="hidden print:block bg-white p-8 text-black">
          <style>{`
            @page { size: A4; margin: 15mm; }
            @media print {
              body { background: white !important; }
            }
          `}</style>

          <div className="border-b-2 border-black pb-4 text-center">
            <h1 className="text-2xl font-bold">M/s Tapan Kumar Barua</h1>
            <p className="mt-1 text-sm">TKB SOLUTIONS</p>
            <h2 className="mt-4 text-xl font-bold">
              {bn ? "খরচের রিপোর্ট" : "EXPENSE REPORT"}
            </h2>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
            <p>From: {from}</p>
            <p>To: {to}</p>
            <p className="col-span-2 text-lg font-bold">
              Total Expenses: {money(summary.expenses)}
            </p>
          </div>

          <table className="mt-6 w-full border-collapse text-xs">
            <thead>
              <tr>
                <th className="border border-black p-2 text-left">Date</th>
                <th className="border border-black p-2 text-left">Description</th>
                <th className="border border-black p-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {summary.entries.map((expense) => (
                <tr key={expense.id}>
                  <td className="border border-black p-2">
                    {expense.entryDate.slice(0, 10)}
                  </td>
                  <td className="border border-black p-2">
                    {expense.description}
                    {expense.reference ? ` (${expense.reference})` : ""}
                  </td>
                  <td className="border border-black p-2 text-right">
                    {money(expense.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="mt-8 text-center text-xs">Generated by TKB Solutions</p>
        </div>
      )}
    </>
  );
}
