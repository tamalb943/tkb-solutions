"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import AppSidebar from "@/components/layout/app-sidebar";

type LedgerData = {
  userRole: string;
  paikar: {
    id: string;
    name: string;
    shopName: string | null;
    phone: string | null;
    address: string | null;
    openingBalance: number;
  };
  summary: {
    openingBalance: number;
    totalSales: number;
    totalPayments: number;
    outstanding: number;
  };
  sales: Array<{
    id: string;
    saleDate: string;
    totalKg: number;
    ratePerKg: number | null;
    grossAmount: number;
    isComplete: boolean;
    fishType?: { name: string } | null;
    bepari?: { name: string } | null;
  }>;
  payments: Array<{
    id: string;
    amount: number;
    method: string;
    status: string;
    receiptNumber?: string | null;
    createdAt: string;
  }>;
};

export default function PaikarLedgerPage() {
  const params = useParams();
  const locale = params.locale as string;
  const id = params.id as string;
  const isBn = locale === "bn";

  const [data, setData] = useState<LedgerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isEditingOpening, setIsEditingOpening] = useState(false);
  const [openingInput, setOpeningInput] = useState("");
  const [savingOpening, setSavingOpening] = useState(false);
  const [saveError, setSaveError] = useState("");

  const t = {
    title: isBn ? "পাইকারের হিসাব খাতা" : "Paikar Ledger",
    back: isBn ? "পাইকার তালিকায় ফিরুন" : "Back to Paikar List",
    opening: isBn ? "প্রারম্ভিক বকেয়া" : "Opening Balance",
    sales: isBn ? "মোট বিক্রয়" : "Total Sales",
    payments: isBn ? "মোট জমা" : "Total Payments",
    outstanding: isBn ? "বর্তমান বকেয়া" : "Current Outstanding",
    salesHistory: isBn ? "বিক্রয়ের বিবরণ" : "Sales History",
    paymentHistory: isBn ? "জমার বিবরণ" : "Payment History",
    date: isBn ? "তারিখ" : "Date",
    fish: isBn ? "মাছ" : "Fish",
    supplier: isBn ? "পার্টি" : "Party",
    kg: isBn ? "পরিমাণ (কেজি)" : "Quantity (kg)",
    rate: isBn ? "দর/কেজি" : "Rate/kg",
    amount: isBn ? "টাকার পরিমাণ" : "Amount",
    method: isBn ? "মাধ্যম" : "Method",
    status: isBn ? "অবস্থা" : "Status",
    receipt: isBn ? "রসিদ নম্বর" : "Receipt No.",
    cash: isBn ? "নগদ" : "Cash",
    cheque: isBn ? "চেক" : "Cheque",
    pending: isBn ? "অপেক্ষমাণ" : "Pending",
    paid: isBn ? "পরিশোধিত" : "Paid",
    bounced: isBn ? "চেক বাউন্স" : "Bounced",
    incomplete: isBn ? "দর দেওয়া হয়নি" : "Rate Pending",
    emptySales: isBn ? "এখনো কোনো বিক্রয় নেই" : "No sales recorded yet",
    emptyPayments: isBn ? "এখনো কোনো জমা নেই" : "No payments recorded yet",
    loading: isBn ? "হিসাব লোড হচ্ছে..." : "Loading ledger...",
    error: isBn ? "হিসাব লোড করা যায়নি" : "Could not load ledger",
  };

  useEffect(() => {
    async function loadLedger() {
      try {
        const response = await fetch(
          `/${locale}/api/paikars/${id}/ledger`
        );

        if (!response.ok) throw new Error(t.error);

        setData(await response.json());
      } catch {
        setError(t.error);
      } finally {
        setLoading(false);
      }
    }

    loadLedger();
  }, [locale, id, t.error]);

  async function saveOpeningBalance() {
    const amount = Number(openingInput);

    if (!Number.isFinite(amount) || amount < 0 || amount > 999999999999.99 ||
        Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7) {
      setSaveError("Enter a valid amount with up to 2 decimal places.");
      return;
    }

    setSavingOpening(true);
    setSaveError("");

    try {
      const response = await fetch(`/${locale}/api/paikars/${id}/ledger`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ openingBalance: amount }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not update opening balance.");
      }

      const ledgerResponse = await fetch(`/${locale}/api/paikars/${id}/ledger`);

      if (!ledgerResponse.ok) {
        throw new Error("Balance saved, but the ledger could not be refreshed. Reload the page.");
      }

      setData(await ledgerResponse.json());
      setIsEditingOpening(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setSavingOpening(false);
    }
  }
  const money = (value: number) =>
    `৳${Number(value || 0).toLocaleString(isBn ? "bn-BD" : "en-IN", {
      maximumFractionDigits: 2,
    })}`;

  const date = (value: string) =>
    new Date(value).toLocaleDateString(isBn ? "bn-BD" : "en-GB");

  const cardClass =
    "rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm";

  if (loading) {
    return (
      <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
        <AppSidebar />
        <div className="min-w-0 flex-1 p-8">{t.loading}</div>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
        <AppSidebar />
        <div className="min-w-0 flex-1 p-8 text-red-600">{error || t.error}</div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
      <div className="min-w-0 flex-1 p-4 md:p-8">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <a
              href={`/${locale}/paikars`}
              className="text-sm font-medium text-amber-700 hover:underline"
            >
              ← {t.back}
            </a>
            <h1 className="mt-3 text-2xl font-bold text-[#14243a]">
              {data.paikar.name}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {[data.paikar.shopName, data.paikar.phone, data.paikar.address]
                .filter(Boolean)
                .join(" • ")}
            </p>
          </div>

          <div className="flex gap-2">
            <a href={`/bn/paikars/${id}`} className={`rounded-lg border px-4 py-2 text-sm ${isBn ? "bg-[#14243a] text-white" : "bg-white"}`}>
              বাংলা
            </a>
            <a href={`/en/paikars/${id}`} className={`rounded-lg border px-4 py-2 text-sm ${!isBn ? "bg-[#14243a] text-white" : "bg-white"}`}>
              English
            </a>
          </div>
        </header>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className={cardClass}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-slate-500">{t.opening}</p>
              {data.userRole === "ADMIN" && !isEditingOpening && (
                <button
                  type="button"
                  onClick={() => {
                    setOpeningInput(data.summary.openingBalance.toFixed(2));
                    setSaveError("");
                    setIsEditingOpening(true);
                  }}
                  className="text-sm font-medium text-amber-700 hover:underline"
                >
                  Edit
                </button>
              )}
            </div>

            {isEditingOpening ? (
              <div className="mt-3 space-y-3">
                <input
                  type="number"
                  min="0"
                  max="999999999999.99"
                  step="0.01"
                  value={openingInput}
                  onChange={(event) => setOpeningInput(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-lg"
                  aria-label="Opening balance"
                />
                {saveError && (
                  <p className="text-sm text-red-600">{saveError}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={saveOpeningBalance}
                    disabled={savingOpening}
                    className="rounded-lg bg-amber-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    {savingOpening ? "Saving..." : "Save"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingOpening(false);
                      setSaveError("");
                    }}
                    disabled={savingOpening}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-2xl font-bold text-[#14243a]">
                {money(data.summary.openingBalance)}
              </p>
            )}
          </div>
          <div className={cardClass}>
            <p className="text-sm text-slate-500">{t.sales}</p>
            <p className="mt-2 text-2xl font-bold text-[#14243a]">{money(data.summary.totalSales)}</p>
          </div>
          <div className={cardClass}>
            <p className="text-sm text-slate-500">{t.payments}</p>
            <p className="mt-2 text-2xl font-bold text-emerald-700">{money(data.summary.totalPayments)}</p>
          </div>
          <div className={cardClass}>
            <p className="text-sm text-slate-500">{t.outstanding}</p>
            <p className="mt-2 text-2xl font-bold text-amber-600">{money(data.summary.outstanding)}</p>
          </div>
        </section>

        <section className={cardClass}>
          <h2 className="mb-4 text-lg font-semibold text-[#14243a]">{t.salesHistory}</h2>
          {data.sales.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">{t.emptySales}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    {[t.date, t.fish, t.supplier, t.kg, t.rate, t.amount].map((heading) => (
                      <th key={heading} className="p-3">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.sales.map((sale) => (
                    <tr key={sale.id} className="border-b border-slate-100">
                      <td className="p-3">{date(sale.saleDate)}</td>
                      <td className="p-3">{sale.fishType?.name || "—"}</td>
                      <td className="p-3">{sale.bepari?.name || "—"}</td>
                      <td className="p-3">{sale.totalKg.toLocaleString(isBn ? "bn-BD" : "en-IN")}</td>
                      <td className="p-3">
                        {sale.ratePerKg === null ? (
                          <span className="text-amber-700">{t.incomplete}</span>
                        ) : money(sale.ratePerKg)}
                      </td>
                      <td className="p-3 font-medium">
                        {sale.isComplete ? money(sale.grossAmount) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className={cardClass}>
          <h2 className="mb-4 text-lg font-semibold text-[#14243a]">{t.paymentHistory}</h2>
          {data.payments.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">{t.emptyPayments}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    {[t.date, t.amount, t.method, t.status, t.receipt].map((heading) => (
                      <th key={heading} className="p-3">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.payments.map((payment) => (
                    <tr key={payment.id} className="border-b border-slate-100">
                      <td className="p-3">{date(payment.createdAt)}</td>
                      <td className="p-3 font-medium">{money(payment.amount)}</td>
                      <td className="p-3">
                        {payment.method === "CASH" ? t.cash : t.cheque}
                      </td>
                      <td className="p-3">
                        {payment.status === "PAID" ? t.paid : payment.status === "BOUNCED" ? t.bounced : t.pending}
                      </td>
                      <td className="p-3">{payment.receiptNumber || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      </div>
    </main>
  );
}