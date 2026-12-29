"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import AppSidebar from "@/components/layout/app-sidebar";
import SearchableSelect from "@/components/ui/searchable-select";

type Bepari = { id: string; name: string; phone?: string | null };
type Sale = {
  id: string;
  saleDate: string;
  totalKg: number | string;
  finalWeight: number | string;
  totalBostaPrice: number | string; motBostarShongkha: number | string;
  grossAmount: number | string;
  commissionAmount: number | string;
  netPayable: number | string;
    ratePerKg: number | string | null;
paikar: { name: string };
  fishType: { name: string };
  bags: { id: string; bagNumber: number; weightKg: number | string }[];
};
type Invoice = {
  id: string;
  invoiceNumber: string;
  invoiceType: string;
  status: string;
  grossAmount: number | string;
  commission: number | string;
  porterageAmount: number | string;
  rentAmount: number | string;
  marketAmount: number | string;
  advanceAmount: number | string;
  donationAmount: number | string;
  unpaidAmount: number | string;
  netPayable: number | string;
    ratePerKg: number | string | null;
issuedAt: string;
  bepari: Bepari;
  items: { id: string; sale: Sale }[];
};

const money = (value: number | string | null | undefined, locale: string) =>
  `৳ ${Number(value || 0).toLocaleString(locale === "bn" ? "bn-BD" : "en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const dateLabel = (value: string, locale: string) =>
  new Date(value).toLocaleDateString(locale === "bn" ? "bn-BD" : "en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

export default function InvoicesPage() {
  const params = useParams();
  const locale = params.locale as string;
  const isBn = locale === "bn";

  const [beparis, setBeparis] = useState<Bepari[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [bepariId, setBepariId] = useState("");
  const [invoiceType, setInvoiceType] = useState<"FULL" | "PARTIAL">("FULL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [notes, setNotes] = useState("");
  const [rentAmount, setRentAmount] = useState("0");
  const [marketAmount, setMarketAmount] = useState("0");
  const [advanceAmount, setAdvanceAmount] = useState("0");
  const [donationAmount, setDonationAmount] = useState("0");
  const [unpaidAmount, setUnpaidAmount] = useState("0");
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [activeInvoice, setActiveInvoice] = useState<Invoice | null>(null);
  const [deletingInvoiceId, setDeletingInvoiceId] = useState<string | null>(null);
  const [restoringInvoiceId, setRestoringInvoiceId] = useState<string | null>(null);
  const [permanentlyDeletingInvoiceId, setPermanentlyDeletingInvoiceId] = useState<string | null>(null);
  const [showingTrash, setShowingTrash] = useState(false);
  const [canCreateInvoices, setCanCreateInvoices] = useState(false);
  const [accessChecked, setAccessChecked] = useState(false);
  const [accessForbidden, setAccessForbidden] = useState(false);

  const t = {
    title: isBn ? "ইনভয়েস ব্যবস্থাপনা" : "Invoice Management",
    subtitle: isBn ? "পার্টিদের মাছ বিক্রির হিসাব ও চূড়ান্ত পাওনা" : "Party fish sales statements and final payable amounts",
    create: isBn ? "নতুন ইনভয়েস তৈরি" : "Create New Invoice",
    bepari: isBn ? "পার্টি নির্বাচন" : "Select Party",
    choose: isBn ? "পার্টি নির্বাচন করুন" : "Choose a Party",
    full: isBn ? "সম্পূর্ণ ইনভয়েস" : "Full Invoice",
    partial: isBn ? "আংশিক ইনভয়েস" : "Partial Invoice",
    from: isBn ? "শুরুর তারিখ" : "From Date",
    to: isBn ? "শেষের তারিখ" : "To Date",
    sales: isBn ? "ইনভয়েসযোগ্য বিক্রির তালিকা" : "Eligible Sales",
    selectAll: isBn ? "সব নির্বাচন" : "Select All",
    fish: isBn ? "মাছের নাম" : "Fish Type",
    paikar: isBn ? "পাইকার" : "Paikar",
    date: isBn ? "তারিখ" : "Date",
    weight: isBn ? "ওজন (কেজি)" : "Weight (kg)",
    gross: isBn ? "মোট বিক্রি" : "Gross Sales",
    commission: isBn ? "কমিশন" : "Commission",
    net: isBn ? "চূড়ান্ত পাওনা" : "Net Payable",
    action: isBn ? "ইনভয়েস তৈরি করুন" : "Issue Invoice",
    history: isBn ? "ইনভয়েসের ইতিহাস" : "Invoice History",
    number: isBn ? "ইনভয়েস নম্বর" : "Invoice Number",
    type: isBn ? "ধরন" : "Type",
    status: isBn ? "অবস্থা" : "Status",
    view: isBn ? "দেখুন / প্রিন্ট" : "View / Print",
    delete: isBn ? "\u09ae\u09c1\u099b\u09c1\u09a8" : "Delete",
    deleting: isBn ? "\u09ae\u09c1\u099b\u09c7..." : "Deleting...",
    confirmDelete: isBn ? "আপনি কি এই ইনভয়েসটি ট্র্যাশে পাঠাতে চান? পরে পুনরুদ্ধার করা যাবে।" : "Move this invoice to Trash? You can restore it later.",
    trash: isBn ? "ট্র্যাশ" : "Trash",
    restore: isBn ? "পুনরুদ্ধার" : "Restore",
    restoring: isBn ? "পুনরুদ্ধার হচ্ছে..." : "Restoring...",

    permanentDelete: isBn ? "\u09b8\u09cd\u09a5\u09be\u09df\u09c0\u09ad\u09be\u09ac\u09c7 \u09ae\u09c1\u099b\u09c1\u09a8" : "Permanently Delete",
    permanentlyDeleting: isBn ? "\u09ae\u09c1\u099b\u09c7 \u09ab\u09c7\u09b2\u09be \u09b9\u099a\u09cd\u099b\u09c7..." : "Deleting permanently...",
    confirmPermanentDelete: isBn ? "\u098f\u0987 \u0987\u09a8\u09ad\u09df\u09c7\u09b8\u099f\u09bf \u09b8\u09cd\u09a5\u09be\u09df\u09c0\u09ad\u09be\u09ac\u09c7 \u09ae\u09c1\u099b\u09c7 \u09ab\u09c7\u09b2\u09be \u09b9\u09ac\u09c7\u0964 \u09b6\u09c1\u09a7\u09c1 \u098f\u09b0 \u09a8\u09bf\u099c\u09b8\u09cd\u09ac \u0987\u09a4\u09bf\u09b9\u09be\u09b8 \u0993 \u09b8\u0982\u09af\u09c1\u0995\u09cd\u09a4 \u09aa\u09c7\u09ae\u09c7\u09a8\u09cd\u099f \u09ae\u09c1\u099b\u09ac\u09c7\u0964 \u0985\u09a8\u09cd\u09af \u0987\u09a8\u09ad\u09df\u09c7\u09b8\u09c7 \u09ac\u09cd\u09af\u09ac\u09b9\u09c3\u09a4 Sale \u0985\u0995\u09cd\u09b7\u09a4 \u09a5\u09be\u0995\u09ac\u09c7\u0964" : "Permanently delete this invoice? Its own history and directly linked payments will be deleted after ledger validation. Sales shared with other invoices will be retained.",
    backToHistory: isBn ? "ইনভয়েসের ইতিহাসে ফিরুন" : "Back to Invoice History",
    noTrash: isBn ? "ট্র্যাশে কোনো ইনভয়েস নেই" : "Trash is empty",
    noSales: isBn ? "কোনো ইনভয়েসযোগ্য বিক্রি পাওয়া যায়নি" : "No eligible sales found",
    noInvoices: isBn ? "এখনো কোনো ইনভয়েস তৈরি হয়নি" : "No invoices created yet",
    loading: isBn ? "লোড হচ্ছে..." : "Loading...",
    notes: isBn ? "মন্তব্য (ঐচ্ছিক)" : "Notes (optional)",
    total: isBn ? "সর্বমোট" : "Grand Total",
    print: isBn ? "প্রিন্ট / PDF ডাউনলোড" : "Print / Save PDF",
    close: isBn ? "বন্ধ করুন" : "Close",
    issued: isBn ? "ইস্যু করা হয়েছে" : "Issued",
    fullLabel: isBn ? "সম্পূর্ণ" : "Full",
    partialLabel: isBn ? "আংশিক" : "Partial",
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setAccessChecked(false);
    setError("");
    try {
      const query = new URLSearchParams();
      if (bepariId) query.set("bepariId", bepariId);
      if (from) query.set("from", from);
      if (to) query.set("to", to);
      if (showingTrash) query.set("trash", "1");

      const response = await fetch(`/${locale}/api/invoices?${query.toString()}`);
      const data = await response.json().catch(() => ({}));
      if (response.status === 403) {
        setAccessForbidden(true);
        setCanCreateInvoices(false);
        setBeparis([]);
        setSales([]);
        setInvoices([]);
        setActiveInvoice(null);
        setError("");
        return;
      }
      if (!response.ok) throw new Error(data.error || "Failed to load invoices");

      setAccessForbidden(false);
      setCanCreateInvoices(response.headers.get("X-Can-Create-Invoices") === "true");
      setBeparis(data.beparis || []);
      setSales(data.eligibleSales || []);
      setInvoices(data.invoices || []);
      setSelectedIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data");
    } finally {
      setLoading(false);
      setAccessChecked(true);
    }
  }, [locale, bepariId, from, to, showingTrash]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  const totals = useMemo(() => {
    const chosen = invoiceType === "FULL"
      ? sales
      : sales.filter((sale) => selectedIds.includes(sale.id));

    return chosen.reduce(
      (acc, sale) => ({
        gross: acc.gross + Number(sale.grossAmount || 0) + Number(sale.totalBostaPrice || 0),
        commission: acc.commission + Number(sale.commissionAmount || 0),
        kg: acc.kg + Number(sale.finalWeight || 0),
      }),
      { gross: 0, commission: 0, kg: 0 }
    );
  }, [sales, selectedIds, invoiceType]);

  const porterageAmount = Math.round(totals.kg * 0.90 * 100) / 100;
  const manualExpenses =
    Number(rentAmount || 0) +
    Number(marketAmount || 0) +
    Number(advanceAmount || 0) +
    Number(donationAmount || 0) +
    Number(unpaidAmount || 0);
  const totalExpenses = Math.round(
    (totals.commission + porterageAmount + manualExpenses) * 100
  ) / 100;
  const finalPayable = Math.round(
    (totals.gross - totalExpenses) * 100
  ) / 100;

  const toggleSale = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  };

  const createInvoice = async () => {
    if (!bepariId) {
      setError(isBn ? "প্রথমে পার্টি নির্বাচন করুন" : "Select a Party first");
      return;
    }
    if (invoiceType === "PARTIAL" && selectedIds.length === 0) {
      setError(isBn ? "কমপক্ষে একটি বিক্রি নির্বাচন করুন" : "Select at least one sale");
      return;
    }

    setCreating(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`/${locale}/api/invoices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bepariId,
          invoiceType,
          saleIds: selectedIds,
          from: from || undefined,
          to: to || undefined,
          rentAmount: Number(rentAmount || 0),
          marketAmount: Number(marketAmount || 0),
          advanceAmount: Number(advanceAmount || 0),
          donationAmount: Number(donationAmount || 0),
          unpaidAmount: Number(unpaidAmount || 0),
          notes,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Invoice creation failed");

      setSuccess(
        `${isBn ? "ইনভয়েস তৈরি হয়েছে" : "Invoice created"}: ${data.invoice.invoiceNumber}`
      );
      setNotes("");
      setRentAmount("0");
      setMarketAmount("0");
      setAdvanceAmount("0");
      setDonationAmount("0");
      setUnpaidAmount("0");
      setSelectedIds([]);
      await loadData();
      setActiveInvoice(data.invoice);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invoice creation failed");
    } finally {
      setCreating(false);
    }
  };

  const printInvoice = () => window.print();

  const restoreInvoice = async (invoice: Invoice) => {
    setRestoringInvoiceId(invoice.id);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(`/${locale}/api/invoices/${invoice.id}`, {
        method: "PATCH",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Failed to restore invoice");

      setSuccess(isBn ? `ইনভয়েস পুনরুদ্ধার হয়েছে: ${data.invoiceNumber}` : `Invoice restored: ${data.invoiceNumber}`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to restore invoice");
    } finally {
      setRestoringInvoiceId(null);
    }
  };

  const permanentlyDeleteInvoice = async (invoice: Invoice) => {
    if (!showingTrash) return;
    if (!window.confirm(`${t.confirmPermanentDelete}\n\n${invoice.invoiceNumber}`)) return;

    setPermanentlyDeletingInvoiceId(invoice.id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`/${locale}/api/invoices/${encodeURIComponent(invoice.id)}/permanent`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(data?.error || "Failed to permanently delete invoice");
      }

      if (activeInvoice?.id === invoice.id) setActiveInvoice(null);

      setSuccess(
        isBn
          ? `ইনভয়েস স্থায়ীভাবে মুছে ফেলা হয়েছে: ${data.invoiceNumber}`
          : `Invoice permanently deleted: ${data.invoiceNumber}`
      );

      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to permanently delete invoice");
    } finally {
      setPermanentlyDeletingInvoiceId(null);
    }
  };
  const deleteInvoice = async (invoice: Invoice) => {
    if (!window.confirm(`${t.confirmDelete}\n\n${invoice.invoiceNumber}`)) return;

    setDeletingInvoiceId(invoice.id);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(`/${locale}/api/invoices/${invoice.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Failed to delete invoice");

      if (activeInvoice?.id === invoice.id) setActiveInvoice(null);
      setSuccess(isBn ? "\u0987\u09a8\u09ad\u09df\u09c7\u09b8 \u09ae\u09c1\u099b\u09c7 \u09ab\u09c7\u09b2\u09be \u09b9\u09df\u09c7\u099b\u09c7\u0964" : "Invoice deleted successfully.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete invoice");
    } finally {
      setDeletingInvoiceId(null);
    }
  };

  if (!accessChecked || loading) {
    return (
      <main className="min-h-screen grid place-items-center bg-[#f7f5ef] p-6 text-[#17243a]">
        <p>{isBn ? "অ্যাক্সেস যাচাই করা হচ্ছে..." : "Verifying access..."}</p>
      </main>
    );
  }

  if (accessForbidden) {
    return (
      <main className="min-h-screen grid place-items-center bg-[#f7f5ef] p-6 text-[#17243a]">
        <section className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-xl font-bold">{isBn ? "অ্যাক্সেস অনুমোদিত নয়" : "Access denied"}</h1>
          <p className="mt-2 text-sm text-slate-600">
            {isBn
              ? "ইনভয়েস ও আর্থিক তথ্য দেখার অনুমতি শুধু ADMIN ও MANAGEMENT-এর রয়েছে।"
              : "Only ADMIN and MANAGEMENT can access invoices and financial information."}
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
      <div className="min-w-0 flex-1 space-y-6 p-4 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#17243a]">{t.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/${isBn ? "en" : "bn"}/invoices`} className="rounded-lg border border-[#c49a45] bg-[#fbf5e8] px-4 py-2 text-sm font-semibold text-[#8b6423] hover:bg-[#f5ecd9]">{isBn ? "English" : "বাংলা"}</a>
          <a href={`/${locale}/paikar-invoices`} className="rounded-lg border border-[#c49a45] bg-[#fbf5e8] px-4 py-2 text-sm font-semibold text-[#8b6423] hover:bg-[#f5ecd9]">{isBn ? "পাইকার ইনভয়েস" : "Paikar Invoices"}</a>
        </div>
      </div>

{error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {success}
        </div>
      )}

      <section className="rounded-xl border border-[#e7e1d5] bg-white p-4 shadow-sm md:p-5">
        <h2 className="mb-4 text-lg font-semibold text-[#17243a]">{t.create}</h2>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-sm font-medium text-slate-700">
            {t.bepari}
            <SearchableSelect
              value={bepariId}
              onChange={setBepariId}
              options={[{ value: "", label: t.choose }, ...beparis.map((bepari) => ({ value: bepari.id, label: bepari.name }))]}
              placeholder={t.choose}
              searchPlaceholder={isBn ? "\u09AA\u09BE\u09B0\u09CD\u099F\u09BF\u09B0 \u09A8\u09BE\u09AE \u09B2\u09BF\u0996\u09C7 \u0996\u09C1\u0981\u099C\u09C1\u09A8..." : "Type party name to search..."}
              emptyMessage={isBn ? "\u0995\u09CB\u09A8\u09CB \u09AA\u09BE\u09B0\u09CD\u099F\u09BF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF" : "No party found"}
            />
          </label>

          <label className="space-y-1 text-sm font-medium text-slate-700">
            {t.from}
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5" />
          </label>

          <label className="space-y-1 text-sm font-medium text-slate-700">
            {t.to}
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5" />
          </label>

          <label className="space-y-1 text-sm font-medium text-slate-700">
            {t.type}
            <select
              value={invoiceType}
              onChange={(e) => {
                setInvoiceType(e.target.value as "FULL" | "PARTIAL");
                setSelectedIds([]);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white p-2.5"
            >
              <option value="FULL">{t.full}</option>
              <option value="PARTIAL">{t.partial}</option>
            </select>
          </label>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold text-[#17243a]">{t.sales}</h3>
          {invoiceType === "PARTIAL" && sales.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIds(
                selectedIds.length === sales.length ? [] : sales.map((sale) => sale.id)
              )}
              className="text-sm font-medium text-blue-700 hover:underline"
            >
              {t.selectAll}
            </button>
          )}
        </div>

        <div className="mt-3 overflow-x-auto rounded-lg border border-[#e7e1d5]">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                {invoiceType === "PARTIAL" && <th className="p-3"></th>}
                <th className="p-3">{t.date}</th>
                <th className="p-3">{t.fish}</th>
                <th className="p-3">{t.paikar}</th>
                <th className="p-3 text-right">{t.weight}</th>
                <th className="p-3 text-right">{t.gross}</th>
                <th className="p-3 text-right">{t.commission}</th>
                <th className="p-3 text-right">{t.net}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={invoiceType === "PARTIAL" ? 8 : 7} className="p-6 text-center text-slate-500">{t.loading}</td></tr>
              ) : sales.length === 0 ? (
                <tr><td colSpan={invoiceType === "PARTIAL" ? 8 : 7} className="p-6 text-center text-slate-500">{t.noSales}</td></tr>
              ) : sales.map((sale) => (
                <tr key={sale.id} className="hover:bg-slate-50">
                  {invoiceType === "PARTIAL" && (
                    <td className="p-3">
                      <input type="checkbox" checked={selectedIds.includes(sale.id)}
                        onChange={() => toggleSale(sale.id)} className="h-4 w-4 accent-blue-700" />
                    </td>
                  )}
                  <td className="p-3 whitespace-nowrap">{dateLabel(sale.saleDate, locale)}</td>
                  <td className="p-3">{sale.fishType.name}</td>
                  <td className="p-3">{sale.paikar.name}</td>
                  <td className="p-3 text-right">{Number(sale.finalWeight).toLocaleString(locale === "bn" ? "bn-BD" : "en-IN")}</td>
                  <td className="p-3 text-right">{money(sale.grossAmount, locale)}</td>
                  <td className="p-3 text-right">{money(sale.commissionAmount, locale)}</td>
                  <td className="p-3 text-right font-medium">{money(sale.netPayable, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: t.gross, value: totals.gross },
            { label: t.commission, value: totals.commission },
            { label: isBn ? "মোট ওজন (কেজি)" : "Total Weight (kg)", value: totals.kg, isKg: true },
            { label: isBn ? "চূড়ান্ত পাওনা" : "Final Payable", value: finalPayable, highlight: true },
          ].map((item) => (
            <div key={item.label} className={`rounded-lg border p-3 ${item.highlight ? "border-blue-200 bg-blue-50" : "border-[#e7e1d5] bg-slate-50"}`}>
              <p className="text-xs text-slate-500">{item.label}</p>
              <p className="mt-1 text-lg font-bold text-[#17243a]">
                {item.isKg
                  ? item.value.toLocaleString(locale === "bn" ? "bn-BD" : "en-IN")
                  : money(item.value, locale)}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-lg border border-[#e7e1d5] p-4">
          <h3 className="mb-4 text-lg font-semibold text-[#17243a]">
            {isBn ? "খরচের বিবরণ" : "Expense Breakdown"}
          </h3>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-sm text-slate-600">{isBn ? "কমিশন (স্বয়ংক্রিয়)" : "Commission (Automatic)"}</p>
              <p className="mt-1 font-bold">{money(totals.commission, locale)}</p>
            </div>
            <div className="rounded-lg bg-blue-50 p-3">
              <p className="text-sm text-slate-600">{isBn ? "কুলি (৳০.৯০ × কেজি)" : "Porterage (৳0.90 × kg)"}</p>
              <p className="mt-1 font-bold">{money(porterageAmount, locale)}</p>
            </div>

            {[
              { label: isBn ? "ভাড়া" : "Rent", value: rentAmount, set: setRentAmount },
              { label: isBn ? "বাজার" : "Market", value: marketAmount, set: setMarketAmount },
              { label: isBn ? "অগ্রিম" : "Advance", value: advanceAmount, set: setAdvanceAmount },
              { label: isBn ? "চাঁদা" : "Donation", value: donationAmount, set: setDonationAmount },
              { label: isBn ? "অনাদায়" : "Unpaid", value: unpaidAmount, set: setUnpaidAmount },
            ].map((expense) => (
              <label key={expense.label} className="space-y-1 text-sm font-medium text-slate-700">
                {expense.label}
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={expense.value}
                  onChange={(e) => expense.set(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5"
                />
              </label>
            ))}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-[#e7e1d5] p-3">
              <p className="text-sm text-slate-500">{isBn ? "সর্বমোট খরচ" : "Total Expenses"}</p>
              <p className="mt-1 text-xl font-bold text-red-700">{money(totalExpenses, locale)}</p>
            </div>
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
              <p className="text-sm text-slate-500">{isBn ? "পার্টির চূড়ান্ত পাওনা" : "Final Party Payable"}</p>
              <p className="mt-1 text-xl font-bold text-blue-900">{money(finalPayable, locale)}</p>
            </div>
          </div>
          {finalPayable < 0 && (
            <p className="mt-3 text-sm text-red-600">
              {isBn ? "সতর্কতা: মোট খরচ মোট বিক্রির চেয়ে বেশি।" : "Warning: Expenses exceed gross sales."}
            </p>
          )}
        </div>

        <label className="mt-4 block space-y-1 text-sm font-medium text-slate-700">
          {t.notes}
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)}
            rows={2} className="w-full rounded-lg border border-slate-300 p-2.5" />
        </label>

        <div className="mt-4 flex justify-end">
          {canCreateInvoices && (
            <button onClick={createInvoice} disabled={creating || loading || sales.length === 0}
              className="rounded-lg bg-slate-900 px-5 py-2.5 font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50">
              {creating ? t.loading : t.action}
            </button>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-[#e7e1d5] bg-white p-4 shadow-sm md:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-[#17243a]">{showingTrash ? t.trash : t.history}</h2>
          <button
            type="button"
            onClick={() => setShowingTrash((current) => !current)}
            className="rounded-lg border border-[#c49a45] bg-[#fbf5e8] px-4 py-2 text-sm font-semibold text-[#8b6423] hover:bg-[#f5ecd9]"
          >
            {showingTrash ? t.backToHistory : t.trash}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-3">{t.number}</th>
                <th className="p-3">{t.bepari}</th>
                <th className="p-3">{t.date}</th>
                <th className="p-3">{t.type}</th>
                <th className="p-3 text-right">{t.net}</th>
                <th className="p-3">{t.status}</th>
                <th className="p-3">{t.view}</th>
                <th className="p-3">{showingTrash ? t.restore : t.delete}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.length === 0 ? (
                <tr><td colSpan={8} className="p-6 text-center text-slate-500">{showingTrash ? t.noTrash : t.noInvoices}</td></tr>
              ) : invoices.map((invoice) => (
                <tr key={invoice.id} className="hover:bg-slate-50">
                  <td className="p-3 font-medium">{invoice.invoiceNumber}</td>
                  <td className="p-3">{invoice.bepari.name}</td>
                  <td className="p-3 whitespace-nowrap">{dateLabel(invoice.issuedAt, locale)}</td>
                  <td className="p-3">{invoice.invoiceType === "FULL" ? t.fullLabel : t.partialLabel}</td>
                  <td className="p-3 text-right font-medium">{money(invoice.netPayable, locale)}</td>
                  <td className="p-3">{invoice.status}</td>
                  <td className="p-3">
                    <button onClick={() => setActiveInvoice(invoice)}
                      className="font-medium text-blue-700 hover:underline">{t.view}</button>
                  </td>
                  <td className="p-3">
                    {showingTrash ? (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => restoreInvoice(invoice)}
                          disabled={restoringInvoiceId === invoice.id || permanentlyDeletingInvoiceId === invoice.id}
                          className="rounded-md border border-emerald-200 px-3 py-1.5 font-medium text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {restoringInvoiceId === invoice.id ? t.restoring : t.restore}
                        </button>
                        <button
                          type="button"
                          onClick={() => permanentlyDeleteInvoice(invoice)}
                          disabled={permanentlyDeletingInvoiceId === invoice.id || restoringInvoiceId === invoice.id}
                          className="rounded-md border border-red-300 px-3 py-1.5 font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {permanentlyDeletingInvoiceId === invoice.id ? t.permanentlyDeleting : t.permanentDelete}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => deleteInvoice(invoice)}
                        disabled={deletingInvoiceId === invoice.id}
                        className="rounded-md border border-red-200 px-3 py-1.5 font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {deletingInvoiceId === invoice.id ? t.deleting : t.delete}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {activeInvoice && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-3 md:p-8">
          <div className="mx-auto max-w-4xl rounded-xl bg-white p-5 shadow-xl print:shadow-none" id="invoice-print">
            <div className="mb-4 flex justify-end gap-2 print:hidden">
              <button onClick={printInvoice} className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white">{t.print}</button>
              <button onClick={() => setActiveInvoice(null)} className="rounded-lg border px-4 py-2 text-sm">{t.close}</button>
            </div>

            <div className="text-center border-b-2 border-orange-700 bg-orange-50 p-4">
              <h1 className="text-2xl font-bold text-orange-900">মেসার্স তপন কুমার বড়ুয়া</h1>
              <h2 className="text-lg font-bold text-[#17243a]">M/S. TAPAN KUMAR BARUA</h2>
              <p className="text-sm text-slate-600">General Market, Commission Agent & Arat Supplier</p>
            </div>

            <div className="mt-4 flex flex-wrap justify-between gap-3 text-sm">
              <div>
                <p><strong>{t.bepari}:</strong> {activeInvoice.bepari.name}</p>
                <p><strong>{isBn ? "ফোন" : "Phone"}:</strong> {activeInvoice.bepari.phone || "—"}</p>
              </div>
              <div>
                <p><strong>{t.number}:</strong> {activeInvoice.invoiceNumber}</p>
                <p><strong>{t.date}:</strong> {dateLabel(activeInvoice.issuedAt, locale)}</p>
              </div>
            </div>

            <h3 className="mt-5 mb-2 font-bold">{isBn ? "বিক্রির বিবরণ" : "SALES DETAILS"}</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-y text-left">
                  <th className="p-2">{t.fish}</th>
                  <th className="p-2 text-right">{isBn ? "বস্তার সংখ্যা" : "Bags"}</th>
                  <th className="p-2 text-right">{t.weight}</th>
                  <th className="p-2 text-right">{isBn ? "দর / কেজি" : "Rate / kg"}</th>
                  <th className="p-2 text-right">{t.net}</th>
                </tr></thead>
                <tbody>
                  {activeInvoice.items.map((item) => (
                    <tr key={item.id} className="border-b">
                      <td className="p-2">{item.sale.fishType.name}</td>
                      <td className="p-2 text-right">{Number(item.sale.motBostarShongkha ?? 0).toLocaleString(locale === "bn" ? "bn-BD" : "en-IN")}</td>
                      <td className="p-2 text-right">{Number(item.sale.totalKg).toLocaleString(locale === "bn" ? "bn-BD" : "en-IN")}</td>
                      <td className="p-2 text-right">{item.sale.ratePerKg == null ? "—" : money(item.sale.ratePerKg, locale)}</td>
                      <td className="p-2 text-right">{money(item.sale.netPayable, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-0 border border-slate-400">
              <div className="border-r border-slate-400 p-3">
                <h3 className="mb-2 border-b pb-2 text-center font-bold">{isBn ? "জমা" : "CREDIT / SALES"}</h3>
                <div className="space-y-2 text-sm">
                  <p>{isBn ? "মোট মাছ বিক্রি" : "Gross Fish Sales"}</p>
                  <p className="text-right font-semibold">{money(activeInvoice.grossAmount, locale)}</p>
                </div>
              </div>
              <div className="p-3">
                <h3 className="mb-2 border-b pb-2 text-center font-bold">{isBn ? "খরচ" : "DEDUCTIONS"}</h3>
                <div className="space-y-2 text-sm">
                  {[
                    [isBn ? "কমিশন" : "Commission", activeInvoice.commission],
                    [isBn ? "কুলি" : "Porterage", activeInvoice.porterageAmount],
                    [isBn ? "ভাড়া" : "Rent", activeInvoice.rentAmount],
                    [isBn ? "বাজার" : "Market", activeInvoice.marketAmount],
                    [isBn ? "অগ্রিম" : "Advance", activeInvoice.advanceAmount],
                    [isBn ? "চাঁদা" : "Donation", activeInvoice.donationAmount],
                    [isBn ? "অনাদায়" : "Unpaid", activeInvoice.unpaidAmount],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="flex justify-between gap-2">
                      <span>{label}</span>
                      <strong>{money(value as number | string, locale)}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 border-2 border-slate-800 p-4 text-right">
              <p className="text-sm text-slate-600">{isBn ? "পার্টির চূড়ান্ত পাওনা" : "FINAL AMOUNT PAYABLE TO PARTY"}</p>
              <p className="text-2xl font-bold">{money(activeInvoice.netPayable, locale)}</p>
            </div>

            <div className="mt-16 grid grid-cols-2 gap-10 text-center text-sm">
              <div className="border-t border-slate-600 pt-2">{isBn ? "মালিকের স্বাক্ষর" : "Owner's Signature"}</div>
              <div className="border-t border-slate-600 pt-2">{isBn ? "ক্যাশিয়ারের স্বাক্ষর" : "Cashier's Signature"}</div>
            </div>
            <div className="mt-8 bg-orange-700 p-3 text-center text-white">
              {isBn ? "বিস্তারিত হিসাব সংরক্ষণ করুন।" : "Please retain this invoice for your records."}
            </div>
          </div>
          <style jsx global>{`
            @media print {
              body * { visibility: hidden !important; }
              #invoice-print, #invoice-print * { visibility: visible !important; }
              #invoice-print {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                max-width: none !important;
                margin: 0 !important;
                padding: 12mm !important;
              }
              @page { size: A4; margin: 0; }
            }
          `}</style>
        </div>
      )}
    </div>
    </main>
  );
}