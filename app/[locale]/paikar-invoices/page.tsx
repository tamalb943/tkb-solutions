"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import AppSidebar from "@/components/layout/app-sidebar";
import SearchableSelect from "@/components/ui/searchable-select";

type Paikar = { id: string; name: string; shopName?: string | null; phone?: string | null; address?: string | null };
type Sale = {
  id: string; saleDate: string; totalKg: number | string; totalBostaWeight: number | string;
  finalWeight: number | string; ratePerKg: number | string; finalTotalAmount: number | string;
  fishType: { name: string }; bepari: { id: string; name: string }; bags: { id: string; bagNumber: number; weightKg: number | string; indicator?: string | null }[]; totalBostaPrice?: number | string; motBostarShongkha?: number | string;
};
type Item = {
  id: string; fishName: string; grossWeight: number | string; bostaWeight: number | string;
  netWeight: number | string; ratePerKg: number | string; totalAmount: number | string; saleDate: string; sale?: { bepari?: { name?: string } | null; bags?: { id: string; bagNumber: number; weightKg: number | string; indicator?: string | null }[]; totalBostaPrice?: number | string; motBostarShongkha?: number | string } | null;
};
type Invoice = {
  id: string; invoiceNumber: string; invoiceType: string; status: string;
  totalAmount: number | string; issuedAt: string; notes?: string | null;
  paikar: Paikar; items: Item[];
};

const toBanglaNumber = (value: number | string) => String(value).replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
const money = (v: number | string) => `৳ ${toBanglaNumber(Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}`;
const qty = (v: number | string) => toBanglaNumber(Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 }));
const dateText = (value: string) => {
  const date = new Date(value);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);

  const part = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value || 0);

  const year = part("year");
  const month = part("month");
  const day = part("day");

  const current = Date.UTC(year, month - 1, day);
  const thisYearStart = Date.UTC(year, 3, 14);
  const startYear = current >= thisYearStart ? year : year - 1;
  const banglaYear = current >= thisYearStart ? year - 593 : year - 594;
  const start = Date.UTC(startYear, 3, 14);

  const leapYear = (startYear + 1) % 4 === 0 &&
    ((startYear + 1) % 100 !== 0 || (startYear + 1) % 400 === 0);

  const monthLengths = [
    31, 31, 31, 31, 31, 31, 30, 30, 30, 30,
    leapYear ? 30 : 29, 30
  ];

  const months = [
    "বৈশাখ", "জ্যৈষ্ঠ", "আষাঢ়", "শ্রাবণ", "ভাদ্র", "আশ্বিন",
    "কার্তিক", "অগ্রহায়ণ", "পৌষ", "মাঘ", "ফাল্গুন", "চৈত্র"
  ];

  let remaining = Math.floor((current - start) / 86400000);
  let monthIndex = 0;

  while (monthIndex < 11 && remaining >= monthLengths[monthIndex]) {
    remaining -= monthLengths[monthIndex];
    monthIndex++;
  }

  return `${toBanglaNumber(remaining + 1)} ${months[monthIndex]}, ${toBanglaNumber(banglaYear)} বঙ্গাব্দ`;
};

const englishDateText = (value: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
export default function PaikarInvoicesPage() {
  const params = useParams();
  const locale = params.locale as string;
  const bn = locale === "bn";
  const [paikars, setPaikars] = useState<Paikar[]>([]);
  const [paikarId, setPaikarId] = useState("");
  const [sales, setSales] = useState<Sale[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [invoiceType, setInvoiceType] = useState<"FULL" | "PARTIAL">("FULL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [active, setActive] = useState<Invoice | null>(null);
  const [canManageInvoices, setCanManageInvoices] = useState(false);
  const [canCreateInvoices, setCanCreateInvoices] = useState(false);
  const [showingTrash, setShowingTrash] = useState(false);
  const [restoringInvoiceId, setRestoringInvoiceId] = useState<string | null>(null);
  const [permanentlyDeletingInvoiceId, setPermanentlyDeletingInvoiceId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    setCanManageInvoices(false);
    setCanCreateInvoices(false);
    try {
      const q = new URLSearchParams();
      if (paikarId) q.set("paikarId", paikarId);
      if (from) q.set("from", from);
      if (to) q.set("to", to);
      if (showingTrash) q.set("trash", "1");
      const res = await fetch(`/${locale}/api/paikar-invoices?${q.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load invoices");
      setCanManageInvoices(res.headers.get("X-Can-Manage-Invoices") === "true");
      setCanCreateInvoices(res.headers.get("X-Can-Create-Invoices") === "true");
      setPaikars(data.paikars || []);
      setSales(data.eligibleSales || []);
      setInvoices(data.invoices || []);
      setSelected([]);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load data"); }
    finally { setLoading(false); }
  }, [locale, paikarId, from, to, showingTrash]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const chosen = invoiceType === "FULL" ? sales : sales.filter(s => selected.includes(s.id));
  const total = useMemo(() => chosen.reduce((sum, s) => sum + Number(s.finalTotalAmount || 0), 0), [chosen]);

  const create = async () => {
    if (!canCreateInvoices) return;
    if (!paikarId) return setError(bn ? "প্রথমে পাইকার নির্বাচন করুন" : "Select a Paikar first");
    if (invoiceType === "PARTIAL" && selected.length === 0) return setError(bn ? "কমপক্ষে একটি বিক্রি নির্বাচন করুন" : "Select at least one sale");
    setCreating(true); setError(""); setMessage("");
    try {
      const res = await fetch(`/${locale}/api/paikar-invoices`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paikarId, invoiceType, saleIds: selected, from: from || undefined, to: to || undefined, notes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invoice creation failed");
      setMessage(`${bn ? "ইনভয়েস তৈরি হয়েছে" : "Invoice created"}: ${data.invoice.invoiceNumber}`);
      setNotes(""); await load(); setActive(data.invoice);
    } catch (e) { setError(e instanceof Error ? e.message : "Invoice creation failed"); }
    finally { setCreating(false); }
  };

  const deleteInvoice = async (inv: Invoice) => {
    const confirmed = window.confirm(
      bn
        ? `আপনি কি ${inv.invoiceNumber} ইনভয়েসটি ট্র্যাশে পাঠাতে চান? পরে পুনরুদ্ধার করা যাবে। মূল Tukka বিক্রির রেকর্ড অক্ষত থাকবে।`
        : `Move invoice ${inv.invoiceNumber} to Trash? You can restore it later. Original Tukka sale records will remain unchanged.`
    );
    if (!confirmed) return;

    setError("");
    setMessage("");
    try {
      const res = await fetch(`/${locale}/api/paikar-invoices?id=${encodeURIComponent(inv.id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invoice deletion failed");

      if (active?.id === inv.id) setActive(null);
      setMessage(
        bn
          ? `ইনভয়েস মুছে ফেলা হয়েছে: ${data.invoiceNumber}`
          : `Invoice deleted: ${data.invoiceNumber}`
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Invoice deletion failed");
    }
  };
  const permanentlyDeleteInvoice = async (inv: Invoice) => {
    if (!showingTrash || !canManageInvoices) return;

    const confirmed = window.confirm(
      bn
        ? `ইনভয়েস ${inv.invoiceNumber} স্থায়ীভাবে মুছে যাবে। এই কাজ আর ফিরিয়ে আনা যাবে না। ইনভয়েসটি মুছে যাবে। অন্য Invoice বা Payment-এ ব্যবহৃত Sale অক্ষত থাকবে। এই Invoice-এর Audit History মুছে যাবে।`
        : `Permanently delete invoice ${inv.invoiceNumber}? This cannot be undone. Shared sales and unrelated payments will be retained. This invoice's audit history will be deleted.`
    );

    if (!confirmed) return;

    setPermanentlyDeletingInvoiceId(inv.id);
    setError("");
    setMessage("");

    try {
      const res = await fetch(`/${locale}/api/paikar-invoices/${encodeURIComponent(inv.id)}/permanent`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(data?.error || "Permanent invoice deletion failed");
      }

      if (active?.id === inv.id) setActive(null);

      setMessage(
        bn
          ? `ইনভয়েস স্থায়ীভাবে মুছে ফেলা হয়েছে: ${data.invoiceNumber}`
          : `Invoice permanently deleted: ${data.invoiceNumber}`
      );

      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Permanent invoice deletion failed");
    } finally {
      setPermanentlyDeletingInvoiceId(null);
    }
  };
  const restoreInvoice = async (inv: Invoice) => {
    setRestoringInvoiceId(inv.id);
    setError("");
    setMessage("");
    try {
      const res = await fetch(`/${locale}/api/paikar-invoices?id=${encodeURIComponent(inv.id)}`, {
        method: "PATCH",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invoice restore failed");
      setMessage(bn ? `ইনভয়েস পুনরুদ্ধার হয়েছে: ${data.invoiceNumber}` : `Invoice restored: ${data.invoiceNumber}`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Invoice restore failed");
    } finally {
      setRestoringInvoiceId(null);
    }
  };

  const toggle = (id: string) => setSelected(old => old.includes(id) ? old.filter(x => x !== id) : [...old, id]);

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
      <div className="min-w-0 flex-1 space-y-6 p-4 md:p-8">
      <style jsx global>{`
        @import url("https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;500;600;700&display=swap");
        #paikar-invoice-print, #paikar-invoice-print * { font-family: "Noto Sans Bengali", sans-serif !important; }
        @page {
          size: A4 portrait;
          margin: 2mm 6mm;
        }

        @media print {
          main {
            display: block !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          main > div.min-w-0.flex-1 {
            padding: 0 !important;
            margin: 0 !important;
            gap: 0 !important;
            width: 100% !important;
          }

          html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            height: auto !important;
            overflow: visible !important;
            background: white !important;
          }

          body * {
            visibility: hidden !important;
          }

          #paikar-invoice-print,
          #paikar-invoice-print * {
            visibility: visible !important;
          }

          .invoice-print-overlay {
            position: static !important;
            display: block !important;
            overflow: visible !important;
            padding: 0 !important;
            margin: 0 !important;
            background: white !important;
          }

          #paikar-invoice-print {
            position: relative !important;
            inset: auto !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            overflow: visible !important;
            background: white !important;
          }

          .invoice-print-table-wrap {
            width: 100% !important;
            max-width: 100% !important;
            overflow: visible !important;
          }

          #paikar-invoice-print table {
            width: 100% !important;
            max-width: 100% !important;
            border-collapse: collapse !important;
          }

          #paikar-invoice-print,
          #paikar-invoice-print * {
            font-size: 11px !important;
            line-height: 1.3 !important;
          }

          #paikar-invoice-print table {
            table-layout: fixed !important;
            font-size: 11px !important;
          }

          #paikar-invoice-print th,
          #paikar-invoice-print td {
            border: 1px solid #64748b !important;
            vertical-align: middle !important;
            padding: 3px 2px !important;
            font-weight: 400 !important;
          }

          #paikar-invoice-print th {
            font-weight: 600 !important;
          }

          #paikar-invoice-print thead {
            display: table-header-group !important;
          }

          #paikar-invoice-print tbody tr {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }

          #paikar-invoice-print tbody tr:nth-child(15n + 16) {
            break-before: page !important;
            page-break-before: always !important;
          }

          #paikar-invoice-print th,
          #paikar-invoice-print td {
            padding: 3px 2px !important;
            overflow-wrap: anywhere !important;
          }

          .no-print {
            display: none !important;
          }
        }
      `}</style>
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{bn ? "পাইকার ইনভয়েস" : "Paikar Invoice"}</h1>
          <p className="mt-1 text-sm text-slate-500">{bn ? "টুক্কার বিক্রির ভিত্তিতে পাইকারের প্রিন্টযোগ্য ইনভয়েস" : "Print-ready invoices based on Tukka sales"}</p>
        </div>
          <div className="flex flex-wrap items-center gap-2">
            <a href={`/${bn ? "en" : "bn"}/paikar-invoices`} className="rounded-lg border border-blue-300 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-800 hover:bg-blue-100">{bn ? "English" : "বাংলা"}</a>
            <a href={`/${locale}/invoices`} className="rounded-lg border px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">{bn ? "পার্টি ইনভয়েস" : "Party Invoices"}</a>
          </div>
      </div>

      {error && <div className="no-print rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {message && <div className="no-print rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">{message}</div>}

      <section className="no-print rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
        <h2 className="mb-4 text-lg font-semibold text-slate-800">{bn ? "নতুন ইনভয়েস তৈরি" : "Create New Invoice"}</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-sm font-medium text-slate-700">{bn ? "পাইকার নির্বাচন" : "Select Paikar"}
            <SearchableSelect
              value={paikarId}
              onChange={setPaikarId}
              options={[{ value: "", label: bn ? "পাইকার নির্বাচন করুন" : "Choose a Paikar" }, ...paikars.map((p) => ({ value: p.id, label: `${p.name}${p.shopName ? ` — ${p.shopName}` : ""}` }))]}
              placeholder={bn ? "পাইকার নির্বাচন করুন" : "Choose a Paikar"}
              searchPlaceholder={bn ? "পাইকারের নাম লিখে খুঁজুন..." : "Type Paikar name to search..."}
              emptyMessage={bn ? "কোনো পাইকার পাওয়া যায়নি" : "No Paikar found"}
            />
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">{bn ? "ইনভয়েসের ধরন" : "Invoice Type"}
            <select className="w-full rounded-lg border border-slate-300 p-2.5" value={invoiceType} onChange={e => setInvoiceType(e.target.value as "FULL" | "PARTIAL")}>
              <option value="FULL">{bn ? "সম্পূর্ণ ইনভয়েস" : "Full Invoice"}</option>
              <option value="PARTIAL">{bn ? "আংশিক ইনভয়েস" : "Partial Invoice"}</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">{bn ? "শুরুর তারিখ" : "From Date"}
            <input type="date" className="w-full rounded-lg border border-slate-300 p-2.5" value={from} onChange={e => setFrom(e.target.value)} />
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">{bn ? "শেষের তারিখ" : "To Date"}
            <input type="date" className="w-full rounded-lg border border-slate-300 p-2.5" value={to} onChange={e => setTo(e.target.value)} />
          </label>
        </div>

        <div className="mt-5 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[850px] text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                {invoiceType === "PARTIAL" && <th className="p-3">{bn ? "নির্বাচন" : "Select"}</th>}
                <th className="p-3">{bn ? "তারিখ" : "Date"}</th><th className="p-3">{bn ? "মাছের নাম" : "Fish"}</th>
                <th className="p-3 text-right">{bn ? "ওজন (বস্তাসহ)" : "Gross Weight"}</th>
                <th className="p-3 text-right">{bn ? "বস্তা বাদ" : "Bosta Deduction"}</th>
                <th className="p-3 text-right">{bn ? "নিট ওজন" : "Net Weight"}</th>
                <th className="p-3 text-right">{bn ? "দর / কেজি" : "Rate / kg"}</th>
                <th className="p-3 text-right">{bn ? "মোট টাকা" : "Total"}</th>
              </tr>
            </thead>
            <tbody>
              {sales.map(s => <tr key={s.id} className="border-t border-slate-100">
                {invoiceType === "PARTIAL" && <td className="p-3"><input type="checkbox" checked={selected.includes(s.id)} onChange={() => toggle(s.id)} /></td>}
                <td className="p-3">{dateText(s.saleDate)}</td><td className="p-3 font-medium">{s.fishType.name}</td>
                <td className="p-3 text-right">{qty(s.totalKg)}</td><td className="p-3 text-right">{qty(s.totalBostaWeight)}</td>
                <td className="p-3 text-right">{qty(s.finalWeight)}</td><td className="p-3 text-right">{money(s.ratePerKg)}</td>
                <td className="p-3 text-right font-semibold">{money(s.finalTotalAmount)}</td>
              </tr>)}
              {!sales.length && <tr><td colSpan={invoiceType === "PARTIAL" ? 8 : 7} className="p-6 text-center text-slate-500">{loading ? (bn ? "লোড হচ্ছে..." : "Loading...") : (bn ? "কোনো ইনভয়েসযোগ্য বিক্রি পাওয়া যায়নি" : "No eligible sales found")}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <label className="text-sm text-slate-600">{bn ? "মন্তব্য (ঐচ্ছিক)" : "Notes (optional)"}
            <input className="ml-2 rounded-lg border border-slate-300 p-2" value={notes} onChange={e => setNotes(e.target.value)} />
          </label>
          <div className="flex items-center gap-4">
            <div className="text-right"><div className="text-xs text-slate-500">{bn ? "সর্বমোট" : "Grand Total"}</div><div className="text-xl font-bold text-slate-900">{money(total)}</div></div>  {canCreateInvoices && (
    <button disabled={creating || loading || !sales.length} onClick={create} className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{creating ? (bn ? "তৈরি হচ্ছে..." : "Creating...") : (bn ? "ইনভয়েস তৈরি করুন" : "Create Invoice")}</button>
  )}
          </div>
        </div>
      </section>

      <section className="no-print rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-800">{showingTrash ? (bn ? "ট্র্যাশ" : "Trash") : (bn ? "ইনভয়েসের ইতিহাস" : "Invoice History")}</h2>
          <button
            type="button"
            onClick={() => setShowingTrash((current) => !current)}
            className="rounded-lg border border-blue-300 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-800 hover:bg-blue-100"
          >
            {showingTrash ? (bn ? "ইনভয়েসের ইতিহাসে ফিরুন" : "Back to Invoice History") : (bn ? "ট্র্যাশ" : "Trash")}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[650px] text-sm">
            <thead className="bg-slate-50 text-left text-slate-600"><tr><th className="p-3">{bn ? "ইনভয়েস নম্বর" : "Invoice Number"}</th><th className="p-3">{bn ? "পাইকার" : "Paikar"}</th><th className="p-3">{bn ? "তারিখ" : "Date"}</th><th className="p-3 text-right">{bn ? "মোট টাকা" : "Total"}</th><th className="p-3">{bn ? "অ্যাকশন" : "Action"}</th></tr></thead>
            <tbody>{invoices.map(inv => <tr key={inv.id} className="border-t border-slate-100"><td className="p-3 font-medium">{inv.invoiceNumber}</td><td className="p-3">{inv.paikar.name}</td><td className="p-3">{dateText(inv.issuedAt)}</td><td className="p-3 text-right font-semibold">{money(inv.totalAmount)}</td><td className="p-3"><button onClick={() => setActive(inv)} className="rounded-md border px-3 py-1.5 hover:bg-slate-50">{bn ? "দেখুন / প্রিন্ট" : "View / Print"}</button>{canManageInvoices && (showingTrash ? (
<div className="ml-2 inline-flex flex-wrap gap-2">
<button disabled={restoringInvoiceId === inv.id || permanentlyDeletingInvoiceId === inv.id} onClick={() => restoreInvoice(inv)} className="rounded-md border border-emerald-300 px-3 py-1.5 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50">{restoringInvoiceId === inv.id ? (bn ? "পুনরুদ্ধার হচ্ছে..." : "Restoring...") : (bn ? "পুনরুদ্ধার" : "Restore")}</button>
<button disabled={permanentlyDeletingInvoiceId === inv.id || restoringInvoiceId === inv.id} onClick={() => permanentlyDeleteInvoice(inv)} className="rounded-md border border-red-300 px-3 py-1.5 text-red-700 hover:bg-red-50 disabled:opacity-50">{permanentlyDeletingInvoiceId === inv.id ? (bn ? "স্থায়ীভাবে মুছছে..." : "Deleting permanently...") : (bn ? "স্থায়ীভাবে মুছুন" : "Permanently Delete")}</button>
</div>
) : (
<button onClick={() => deleteInvoice(inv)} className="ml-2 rounded-md border border-red-300 px-3 py-1.5 text-red-700 hover:bg-red-50">{bn ? "ট্র্যাশে পাঠান" : "Move to Trash"}</button>
))}</td></tr>)}
            {!invoices.length && <tr><td colSpan={5} className="p-5 text-center text-slate-500">{showingTrash ? (bn ? "ট্র্যাশে কোনো ইনভয়েস নেই" : "Trash is empty") : (bn ? "এখনো কোনো ইনভয়েস তৈরি হয়নি" : "No invoices created yet")}</td></tr>}</tbody>
          </table>
        </div>
      </section>

      {active && <div className="invoice-print-overlay fixed inset-0 z-50 overflow-y-auto bg-black/50 p-3 md:p-8">
        <div className="no-print mx-auto mb-3 flex max-w-4xl justify-end gap-2">
          <button onClick={() => window.print()} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white">{bn ? "প্রিন্ট / PDF" : "Print / Save PDF"}</button>
          <button onClick={() => setActive(null)} className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-700">{bn ? "বন্ধ করুন" : "Close"}</button>
        </div>
                <article id="paikar-invoice-print" className="paikar-invoice-print mx-auto w-full max-w-5xl bg-white px-5 py-6 text-slate-950 md:px-8 md:py-8" style={{ fontFamily: "\"Noto Sans Bengali\", sans-serif" }}>
          <header className="flex items-start justify-between gap-2 border-b-2 border-slate-900 pb-3">
            <div className="min-w-0">
              <h2 className="text-2xl font-bold leading-tight">{active.paikar.name}</h2>
              {active.paikar.shopName && <p className="text-base font-semibold">{active.paikar.shopName}</p>}
              {active.paikar.phone && <p className="text-base">{active.paikar.phone}</p>}
              {active.paikar.address && <p className="text-base">{active.paikar.address}</p>}

            </div>
            <div className="w-52 shrink-0 text-right">
              <h1 className="text-xl font-bold leading-tight">মেসার্স তপন কুমার বড়ুয়া</h1>
              <p className="mt-1 text-lg font-bold text-black">২০৯, আসাদগঞ্জ, চট্টগ্রাম</p>
              <p className="mt-2 break-all text-sm font-bold">{toBanglaNumber(active.invoiceNumber)}</p>
              <p className="mt-2 text-base font-bold">পাইকার বিক্রয় ইনভয়েস</p>
              <p className="text-sm text-slate-600">
                {active.invoiceType === "FULL" ? "সম্পূর্ণ ইনভয়েস" : "আংশিক ইনভয়েস"}
              </p>
            </div>
          </header>

          <div className="mt-1 flex flex-wrap justify-between gap-2 text-lg font-semibold text-black">
            <span>ইনভয়েসের তারিখ: <strong className="text-xl font-bold text-black">{dateText(active.issuedAt)}</strong><span className="ml-2 text-lg font-medium">| {englishDateText(active.issuedAt)}</span></span>
            <span>অবস্থা: <strong className="text-xl font-bold text-black">{active.status}</strong></span>
          </div>

          <div className="invoice-print-table-wrap mt-5 overflow-x-auto">
            <table className="w-full table-fixed border-collapse text-sm text-slate-950">
              <thead>
                <tr className="text-center align-middle">
                  <th className="border border-slate-500 bg-slate-100 px-1 py-1 font-semibold font-normal">বস্তার সংখ্যা</th>
                  <th className="border border-slate-500 bg-slate-100 px-1 py-1 font-semibold font-normal">মার্কা</th>
                  <th className="border border-slate-500 bg-slate-100 px-1 py-1 font-semibold font-normal">মাছের নাম</th>
                  <th className="border border-slate-500 bg-slate-100 px-1 py-1 font-semibold text-right font-normal">মোট ওজন (কেজি)</th>
                  <th className="border border-slate-500 bg-slate-100 px-1 py-1 font-semibold text-right font-normal">বস্তা বাদ (কেজি)</th>
                  <th className="border border-slate-500 bg-slate-100 px-1 py-1 font-semibold text-right font-normal">নিট ওজন (কেজি)</th>
                  <th className="border border-slate-500 bg-slate-100 px-1 py-1 font-semibold text-right font-normal">দর / কেজি</th>
                  <th className="border border-slate-500 bg-slate-100 px-1 py-1 text-right font-normal">প্রতি বস্তার দাম</th>
                  <th className="border border-slate-500 bg-slate-100 px-1 py-1 text-right font-normal">মোট বস্তার দাম</th>
                  <th className="border border-slate-500 bg-slate-100 px-1 py-1 font-semibold text-right font-normal">মোট টাকা</th>
                </tr>
              </thead>
              <tbody>
                {active.items.map((item, index) => (
                  <tr key={item.id} className="">
                    <td className="border border-slate-500 px-1 py-1 text-center align-middle tabular-nums">{toBanglaNumber(item.sale?.motBostarShongkha ?? 0)}</td>
                    <td className="border border-slate-500 px-1 py-1">{item.sale?.bepari?.name || "—"}</td><td className="border border-slate-500 px-1 py-1">
                      <strong>{item.fishName}</strong>

                    </td>
                    
                    <td className="border border-slate-500 px-1 py-1 text-base font-semibold tabular-nums text-right">{qty(item.grossWeight)}</td>
                    <td className="border border-slate-500 px-1 py-1 text-base font-semibold tabular-nums text-right">{qty(item.bostaWeight)}{item.sale?.bags?.length
                      ? ` (${[...new Set(item.sale.bags.map((bag) => (bag.indicator || "B").toUpperCase()))].join(", ")})`
                      : ""}</td>
                    <td className="border border-slate-500 px-1 py-1 text-base font-semibold tabular-nums text-right">{qty(item.netWeight)}</td>
                    <td className="border border-slate-500 px-1 py-1 text-base font-semibold tabular-nums text-right">{money(item.ratePerKg)}</td>
                    <td className="border border-slate-500 px-1 py-1 text-xs tabular-nums text-right">{money(Number(item.sale?.motBostarShongkha ?? 0) > 0 ? Number(item.sale?.totalBostaPrice ?? 0) / Number(item.sale?.motBostarShongkha ?? 0) : 0)}</td>
                    <td className="border border-slate-500 px-1 py-1 text-xs tabular-nums text-right">{money(item.sale?.totalBostaPrice ?? 0)}</td>
                    <td className="border border-slate-500 px-1 py-1 text-xs font-bold tabular-nums text-right">{money(item.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3">
            <div className="ml-auto w-full max-w-sm space-y-0 text-sm leading-tight flex flex-col items-stretch">
              <div className="flex items-center justify-between gap-6 pb-1">
                <span>মোট বস্তার সংখ্যা</span>
                <strong className="text-left">{toBanglaNumber(active.items.reduce((sum, item) => sum + Number(item.sale?.motBostarShongkha ?? 0), 0))}</strong>
              </div>
              <div className="flex items-center justify-between gap-6 pb-1">
                <span>মোট ওজন</span>
                <strong className="text-left">{qty(active.items.reduce((sum, item) => sum + Number(item.grossWeight || 0), 0))} kg</strong>
              </div>
              <div className="flex items-center justify-between gap-6 pb-1">
                <span>মোট বস্তা বাদ</span>
                <strong className="text-left">{qty(active.items.reduce((sum, item) => sum + Number(item.bostaWeight || 0), 0))} kg</strong>
              </div>
              <div className="flex items-center justify-between gap-6 pb-1">
                <span>মোট নিট ওজন</span>
                <strong className="text-left">{qty(active.items.reduce((sum, item) => sum + Number(item.netWeight || 0), 0))} kg</strong>
              </div>
            </div>

            <div className="mt-2 flex items-baseline justify-end gap-3 border-t-2 border-slate-800 pt-2 text-right">
              <p className="text-lg font-semibold text-slate-700">সর্বমোট টাকা</p>
              <p className="text-2xl font-bold tabular-nums">{money(active.totalAmount)}</p>
            </div>
          </div>

          {active.notes && (
            <p className="mt-5 border-t border-slate-200 pt-3 text-sm">
              <strong>মন্তব্য: </strong>{active.notes}
            </p>
          )}

          <div className="mt-12 grid grid-cols-2 gap-12 text-center text-xs">
            <div className="border-t border-slate-500 pt-2">গ্রহণকারীর স্বাক্ষর</div>
            <div className="border-t border-slate-500 pt-2">অনুমোদিত স্বাক্ষর</div>
          </div>
          <p className="mt-3 text-center text-xs text-slate-500">ধন্যবাদ</p>
        </article>
      </div>}
    </div>
    </main>
  );
}