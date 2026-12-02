"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import AppSidebar from "@/components/layout/app-sidebar";

type LedgerData = {
  bepari: {
    id: string;
    name: string;
    phone: string | null;
    openingBalance: number | string;
    sales: Array<{
      id: string;
      saleDate: string;
      totalKg: number | string;
      ratePerKg: number | string | null;
      grossAmount: number | string | null;
      commissionAmount: number | string | null;
      netPayable: number | string | null;
      fishType: { name: string };
      paikar: { name: string };
    }>;
    invoices: Array<{
      id: string;
      invoiceNumber: string;
      invoiceType: string;
      netPayable: number | string;
      issuedAt: string;
      status: string;
    }>;
    payments: Array<{
      id: string;
      amount: number | string;
      method: string;
      status: string;
      paymentDate: string;
    }>;
  };
  summary: {
    openingBalance: number;
    grossSales: number;
    commission: number;
    netSales: number;
    payments: number;
    outstandingPayable: number;
  };
};

const text = {
  en: {
    back: "Back to Parties",
    title: "Party Ledger",
    loading: "Loading ledger...",
    error: "Unable to load ledger.",
    opening: "Opening Balance",
    gross: "Gross Sales",
    commission: "Commission",
    net: "Net Payable",
    payments: "Payments Made",
    outstanding: "Outstanding Payable",
    sales: "Sales History",
    invoices: "Invoices",
    paymentHistory: "Payment History",
    date: "Date",
    fish: "Fish",
    customer: "Paikar",
    kg: "Quantity (kg)",
    rate: "Rate/kg",
    amount: "Gross Amount",
    noSales: "No sales recorded.",
    noInvoices: "No invoices found.",
    noPayments: "No payments recorded."
  },
  bn: {
    back: "পার্টি তালিকায় ফিরুন",
    title: "পার্টি লেজার",
    loading: "লেজার লোড হচ্ছে...",
    error: "লেজার লোড করা যায়নি।",
    opening: "প্রারম্ভিক ব্যালেন্স",
    gross: "মোট বিক্রয়",
    commission: "কমিশন",
    net: "নিট পাওনা",
    payments: "পরিশোধিত টাকা",
    outstanding: "বকেয়া পাওনা",
    sales: "বিক্রয়ের ইতিহাস",
    invoices: "ইনভয়েস",
    paymentHistory: "পেমেন্টের ইতিহাস",
    date: "তারিখ",
    fish: "মাছ",
    customer: "পাইকার",
    kg: "পরিমাণ (কেজি)",
    rate: "দর/কেজি",
    amount: "মোট বিক্রয়মূল্য",
    noSales: "কোনো বিক্রয় নেই।",
    noInvoices: "কোনো ইনভয়েস নেই।",
    noPayments: "কোনো পেমেন্ট নেই।"
  }
};

export default function BepariLedgerPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const locale = useLocale() as "en" | "bn";
  const t = text[locale];

  const [data, setData] = useState<LedgerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadLedger() {
      try {
        const response = await fetch(
          `/${locale}/api/beparis/${params.id}/ledger`
        );

        if (!response.ok) throw new Error(t.error);

        setData(await response.json());
      } catch {
        setError(t.error);
      } finally {
        setLoading(false);
      }
    }

    void loadLedger();
  }, [locale, params.id, t.error]);

  const money = (value: number | string | null | undefined) =>
    new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD", {
      style: "currency",
      currency: "BDT",
      maximumFractionDigits: 2
    }).format(Number(value ?? 0));

  const date = (value: string) =>
    new Date(value).toLocaleDateString(locale === "bn" ? "bn-BD" : "en-US");

  if (loading) {
    return <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex"><AppSidebar /><div className="min-w-0 flex-1 p-8">{t.loading}</div></main>;
  }

  if (error || !data) {
    return (
      <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
        <AppSidebar />
        <div className="min-w-0 flex-1 p-8">
          <p className="text-red-600">{error || t.error}</p>
          <button onClick={() => router.back()} className="mt-4 underline">
            {t.back}
          </button>
        </div>
      </main>
    );
  }

  const cards = [
    { label: t.opening, value: data.summary.openingBalance },
    { label: t.gross, value: data.summary.grossSales },
    { label: t.commission, value: data.summary.commission },
    { label: t.net, value: data.summary.netSales },
    { label: t.payments, value: data.summary.payments },
    { label: t.outstanding, value: data.summary.outstandingPayable }
  ];

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
      <div className="min-w-0 flex-1 space-y-6 p-4 md:p-8">
      <button
        onClick={() => router.push(`/${locale}/beparis`)}
        className="mb-6 text-sm font-semibold text-[#9a722d] hover:underline"
      >
        ← {t.back}
      </button>

      <header>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 text-xl font-semibold">{data.bepari.name}</p>
        {data.bepari.phone && (
          <p className="mt-1 text-sm text-slate-500">{data.bepari.phone}</p>
        )}
      </header>

      <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card, index) => (
          <div
            key={card.label}
            className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm"
          >
            <p className="text-sm text-slate-500">{card.label}</p>
            <p className={`mt-3 text-2xl font-bold ${
              index === 5 ? "text-[#a77b2d]" : ""
            }`}>
              {money(card.value)}
            </p>
          </div>
        ))}
      </section>

      <section className="mt-8 rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-lg font-bold">{t.sales}</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[750px] text-sm">
            <thead className="bg-[#f7f5ef] text-left">
              <tr>
                {[t.date, t.fish, t.customer, t.kg, t.rate, t.amount, t.commission].map((heading) => (
                  <th key={heading} className="p-3">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.bepari.sales.length === 0 ? (
                <tr><td colSpan={7} className="p-6 text-center">{t.noSales}</td></tr>
              ) : data.bepari.sales.map((sale) => (
                <tr key={sale.id} className="border-t border-slate-100">
                  <td className="p-3">{date(sale.saleDate)}</td>
                  <td className="p-3">{sale.fishType.name}</td>
                  <td className="p-3">{sale.paikar.name}</td>
                  <td className="p-3">{Number(sale.totalKg).toLocaleString()}</td>
                  <td className="p-3">{sale.ratePerKg == null ? "—" : money(sale.ratePerKg)}</td>
                  <td className="p-3">{money(sale.grossAmount)}</td>
                  <td className="p-3">{money(sale.commissionAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-8 grid gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-bold">{t.invoices}</h2>
          {data.bepari.invoices.length === 0 ? (
            <p className="py-5 text-sm text-slate-500">{t.noInvoices}</p>
          ) : data.bepari.invoices.map((invoice) => (
            <div key={invoice.id} className="flex justify-between gap-3 border-t py-3 text-sm">
              <div>
                <p className="font-semibold">{invoice.invoiceNumber}</p>
                <p className="text-slate-500">{date(invoice.issuedAt)} · {invoice.invoiceType}</p>
              </div>
              <p className="font-semibold">{money(invoice.netPayable)}</p>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-bold">{t.paymentHistory}</h2>
          {data.bepari.payments.length === 0 ? (
            <p className="py-5 text-sm text-slate-500">{t.noPayments}</p>
          ) : data.bepari.payments.map((payment) => (
            <div key={payment.id} className="flex justify-between gap-3 border-t py-3 text-sm">
              <div>
                <p className="font-semibold">{date(payment.paymentDate)}</p>
                <p className="text-slate-500">{payment.method} · {payment.status}</p>
              </div>
              <p className="font-semibold">{money(payment.amount)}</p>
            </div>
          ))}
        </div>
      </section>
      </div>
    </main>
  );
}