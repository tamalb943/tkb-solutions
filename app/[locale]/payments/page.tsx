"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import AppSidebar from "@/components/layout/app-sidebar";

type RelatedParty = { id?: string; name?: string | null };
type RecordItem = {
  id: string;
  name?: string;
  amount?: number | string | null;
  paymentDate: string;
  method?: string;
  reference?: string | null;
  notes?: string | null;
  bepari?: RelatedParty | null;
  paikar?: RelatedParty | null;
  bepariId?: string;
  status?: string;
  invoiceNumber?: string | null;
  netPayable?: number | string | null;
  receiptNumber?: string | null;
};

type ApiObject = Record<string, unknown>;

function isApiObject(value: unknown): value is ApiObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toRecordItems(value: unknown): RecordItem[] {
  return Array.isArray(value) ? value.filter(isApiObject) as RecordItem[] : [];
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

const METHODS = [
  { value: "CASH", en: "Cash", bn: "নগদ" },
  { value: "CHEQUE", en: "Cheque", bn: "চেক" },
  { value: "BANK_TRANSFER", en: "Bank Transfer", bn: "ব্যাংক ট্রান্সফার" },
  { value: "MOBILE_BANKING", en: "Mobile Banking", bn: "মোবাইল ব্যাংকিং" },
];

const money = (value: number | string | null | undefined) =>
  `৳${Number(value || 0).toLocaleString("en-BD", { maximumFractionDigits: 2 })}`;

const today = () => {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-slate-700">{label}</label>
      {children}
    </div>
  );
}
export default function PaymentsPage() {
  const locale = useLocale();
  const bn = locale === "bn";

  const [tab, setTab] = useState<"bepari" | "paikar">("bepari");
  const [bepariPayments, setBepariPayments] = useState<RecordItem[]>([]);
  const [paikarPayments, setPaikarPayments] = useState<RecordItem[]>([]);
  const [beparis, setBeparis] = useState<RecordItem[]>([]);
  const [paikars, setPaikars] = useState<RecordItem[]>([]);
  const [invoices, setInvoices] = useState<RecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [bepariId, setBepariId] = useState("");
  const [bepariSearch, setBepariSearch] = useState("");
  const [bepariDropdownOpen, setBepariDropdownOpen] = useState(false);
  const [invoiceId, setInvoiceId] = useState("");
  const [bepariAmount, setBepariAmount] = useState("");
  const [bepariMethod, setBepariMethod] = useState("CASH");
  const [bepariDate, setBepariDate] = useState(today());
  const [bepariReference, setBepariReference] = useState("");
  const [bepariNotes, setBepariNotes] = useState("");

  const [paikarId, setPaikarId] = useState("");
  const [paikarSearch, setPaikarSearch] = useState("");
  const [paikarDropdownOpen, setPaikarDropdownOpen] = useState(false);
  const [paikarAmount, setPaikarAmount] = useState("");
  const [paikarMethod, setPaikarMethod] = useState("CASH");
  const [paikarDate, setPaikarDate] = useState(today());
  const [paikarReference, setPaikarReference] = useState("");
  const [paikarNotes, setPaikarNotes] = useState("");
  const [paikarHistoryDate, setPaikarHistoryDate] = useState(today());

  const selectedPaikarPayments = useMemo(() => {
    if (!paikarHistoryDate) return paikarPayments;
    return paikarPayments.filter(
      (payment) => String(payment.paymentDate || "").slice(0, 10) === paikarHistoryDate
    );
  }, [paikarPayments, paikarHistoryDate]);

  const selectedPaikarTotal = useMemo(
    () => selectedPaikarPayments.reduce(
      (total, payment) => total + Number(payment.amount || 0),
      0
    ),
    [selectedPaikarPayments]
  );
  const api = useCallback(async (url: string, options?: RequestInit) => {
    const response = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options?.headers || {}),
      },
      cache: "no-store",
    });
    const result: unknown = await response.json();
    if (!isApiObject(result)) {
      if (!response.ok) throw new Error("Request failed");
      return result;
    }
    if (!response.ok || result.success === false) {
      const message = typeof result.error === "string"
        ? result.error
        : typeof result.message === "string"
          ? result.message
          : "Request failed";
      throw new Error(message);
    }
    return result.data ?? result;
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [bpResult, ppResult, invoiceResult, paikarResult] = await Promise.all([
        api(`/${locale}/api/payments/bepari`),
        api(`/${locale}/api/payments/paikar`),
        api(`/${locale}/api/invoices`),
        api(`/${locale}/api/paikars`),
      ]);

      const bp = isApiObject(bpResult) ? bpResult : {};
      const pp = isApiObject(ppResult) ? ppResult : {};
      const invoiceData = isApiObject(invoiceResult) ? invoiceResult : {};
      const pk = isApiObject(paikarResult) ? paikarResult : {};

      setBepariPayments(toRecordItems(Array.isArray(bpResult) ? bpResult : bp.payments));
      setPaikarPayments(toRecordItems(Array.isArray(ppResult) ? ppResult : pp.payments));
      setBeparis(toRecordItems(invoiceData.beparis));
      setInvoices(toRecordItems(invoiceData.invoices));
      setPaikars(toRecordItems(Array.isArray(paikarResult) ? paikarResult : pk.paikars));
    } catch (err: unknown) {
      setError(getErrorMessage(err, bn ? "তথ্য লোড করা যায়নি" : "Could not load payment data"));
    } finally {
      setLoading(false);
    }
  }, [api, locale, bn]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const filteredInvoices = useMemo(
    () => invoices.filter((item) => item.bepariId === bepariId && item.status === "ISSUED"),
    [invoices, bepariId]
  );

async function submitBepari(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await api(`/${locale}/api/payments/bepari`, {
        method: "POST",
        body: JSON.stringify({
          bepariId,
          invoiceId: invoiceId || null,
          amount: Number(bepariAmount),
          method: bepariMethod,
          paymentDate: bepariDate,
          reference: bepariReference,
          notes: bepariNotes,
        }),
      });
      setMessage(bn ? "পার্টি পেমেন্ট সফলভাবে সংরক্ষিত হয়েছে" : "Party payment saved successfully");
      setInvoiceId("");
      setBepariAmount("");
      setBepariReference("");
      setBepariNotes("");
      await loadData();
    } catch (err: unknown) {
      setError(getErrorMessage(err, bn ? "পেমেন্ট সংরক্ষণ করা যায়নি" : "Could not save payment"));
    } finally {
      setSaving(false);
    }
  }

  async function submitPaikar(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      await api(`/${locale}/api/payments/paikar`, {
        method: "POST",
        body: JSON.stringify({
          paikarId,
          amount: Number(paikarAmount),
          method: paikarMethod,
          paymentDate: paikarDate,
          reference: paikarReference,
          notes: paikarNotes,
        }),
      });

      setMessage(bn ? "পাইকার পেমেন্ট সফলভাবে সংরক্ষিত হয়েছে" : "Paikar payment saved successfully");
      setPaikarAmount("");
      setPaikarReference("");
      setPaikarNotes("");
      await loadData();
    } catch (err: unknown) {
      setError(getErrorMessage(err, bn ? "পেমেন্ট সংরক্ষণ করা যায়নি" : "Could not save payment"));
    } finally {
      setSaving(false);
    }
  }
  async function editPayment(kind: "bepari" | "paikar", payment: RecordItem) {
    const amount = window.prompt("New amount (BDT):", String(payment.amount));
    if (amount === null) return;
    const method = window.prompt("Method: CASH, CHEQUE, BANK_TRANSFER, MOBILE_BANKING", payment.method);
    if (method === null) return;
    const date = window.prompt("Payment date (YYYY-MM-DD):", new Date(payment.paymentDate).toISOString().slice(0,10));
    if (date === null) return;
    setSaving(true); setError(""); setMessage("");
    try {
      await api(`/${locale}/api/payments/${kind}`, { method: "PATCH", body: JSON.stringify({ id: payment.id, amount: Number(amount), method: method.trim().toUpperCase(), paymentDate: date, reference: payment.reference, notes: payment.notes }) });
      setMessage("Payment updated successfully."); await loadData();
    } catch (err: unknown) { setError(getErrorMessage(err, "Could not update payment")); } finally { setSaving(false); }
  }

  async function deletePayment(kind: "bepari" | "paikar", payment: RecordItem) {
    if (!window.confirm("Delete this payment and its linked ledger entry? This cannot be undone.")) return;
    setSaving(true); setError(""); setMessage("");
    try {
      await api(`/${locale}/api/payments/${kind}`, { method: "DELETE", body: JSON.stringify({ id: payment.id }) });
      setMessage("Payment deleted successfully."); await loadData();
    } catch (err: unknown) { setError(getErrorMessage(err, "Could not delete payment")); } finally { setSaving(false); }
  }
  const inputClass = "w-full rounded-lg border border-[#e7e1d5] bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#17243a] focus:ring-2 focus:ring-[#f5ecd9]";
  const cardClass = "rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm";



  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
      <div className="min-w-0 flex-1 space-y-6 p-4 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#b18a3b]">TKB SOLUTIONS</p>
            <h1 className="mt-1 text-2xl font-bold text-[#17243a]">
              {bn ? "পেমেন্ট ম্যানেজমেন্ট" : "Payment Management"}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {bn ? "পার্টি ও পাইকারের পেমেন্ট পরিচালনা করুন" : "Manage Party and Paikar payments"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/${bn ? "en" : "bn"}/payments`}
              className="rounded-lg border border-[#c49a45] bg-[#fbf5e8] px-4 py-2 text-sm font-semibold text-[#8b6423] hover:bg-[#f5ecd9]"
            >
              {bn ? "English" : "বাংলা"}
            </Link>
            <button
              type="button"
              onClick={loadData}
              className="rounded-lg border border-[#e7e1d5] bg-white px-4 py-2 text-sm font-semibold text-[#17243a] hover:bg-[#fbf5e8]"
            >
              {bn ? "রিফ্রেশ" : "Refresh"}
            </button>
          </div>
        </div>

        <div className="flex gap-2 rounded-xl border border-slate-200 bg-white p-1.5">
          <button onClick={() => { setTab("bepari"); setMessage(""); setError(""); }} className={`flex-1 rounded-lg px-4 py-3 text-sm font-semibold transition ${tab === "bepari" ? "bg-[#17243a] text-white" : "text-slate-600 hover:bg-slate-100"}`}>
            {bn ? "পার্টি পেমেন্ট" : "Party Payments"}
          </button>
          <button onClick={() => { setTab("paikar"); setMessage(""); setError(""); }} className={`flex-1 rounded-lg px-4 py-3 text-sm font-semibold transition ${tab === "paikar" ? "bg-[#17243a] text-white" : "text-slate-600 hover:bg-slate-100"}`}>
            {bn ? "পাইকার পেমেন্ট" : "Paikar Payments"}
          </button>
        </div>

        {message && <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{message}</div>}
        {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        {tab === "bepari" ? (
          <section className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <form onSubmit={submitBepari} className={`${cardClass} space-y-4`}>
              <div>
                <h2 className="text-lg font-bold text-[#17243a]">{bn ? "নতুন পার্টি পেমেন্ট" : "New Party Payment"}</h2>
                <p className="mt-1 text-xs text-slate-500">{bn ? "ইনভয়েস পেমেন্ট অথবা অগ্রিম পেমেন্ট" : "Invoice payment or advance payment"}</p>
              </div>
              <Field label={bn ? "পার্টি নির্বাচন" : "Select Party"}>
  <div className="relative">
    <div className="flex w-full overflow-hidden rounded-lg border border-[#e7e1d5] bg-white focus-within:border-[#17243a] focus-within:ring-2 focus-within:ring-[#f5ecd9]">
      <input
        required
        role="combobox"
        aria-expanded={bepariDropdownOpen}
        aria-controls="bepari-options"
        aria-autocomplete="list"
        value={bepariSearch}
        onFocus={() => setBepariDropdownOpen(true)}
        onChange={(e) => {
          setBepariSearch(e.target.value);
          setBepariId("");
          setInvoiceId("");
          setBepariDropdownOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setBepariDropdownOpen(false);
        }}
        className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm text-slate-800 outline-none"
        placeholder={bn ? "পার্টির নাম লিখুন বা নির্বাচন করুন" : "Type or select a Party"}
      />
      <button
        type="button"
        aria-label={bn ? "পার্টির তালিকা খুলুন" : "Show Party options"}
        onClick={() => setBepariDropdownOpen((open) => !open)}
        className="px-3 text-slate-600 hover:bg-slate-50"
      >
        <span aria-hidden="true">▾</span>
      </button>
    </div>

    {bepariDropdownOpen && (
      <div id="bepari-options" role="listbox" className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
        {beparis
          .filter((item) => String(item.name || "").toLowerCase().includes(bepariSearch.trim().toLowerCase()))
          .map((item) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={bepariId === item.id}
              onClick={() => {
                setBepariId(item.id);
                setBepariSearch(String(item.name || ""));
                setInvoiceId("");
                setBepariDropdownOpen(false);
              }}
              className="block w-full px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-100"
            >
              {item.name}
            </button>
          ))}
        {beparis.filter((item) => String(item.name || "").toLowerCase().includes(bepariSearch.trim().toLowerCase())).length === 0 && (
          <p className="px-3 py-2 text-sm text-slate-500">{bn ? "কোনো পার্টি পাওয়া যায়নি" : "No Party found"}</p>
        )}
      </div>
    )}
  </div>
</Field>
              <Field label={bn ? "ইনভয়েস (ঐচ্ছিক)" : "Invoice (Optional)"}>
                <select value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} className={inputClass}>
                  <option value="">{bn ? "অগ্রিম / ইনভয়েস ছাড়া পেমেন্ট" : "Advance / Unallocated payment"}</option>
                  {filteredInvoices.map((item) => <option key={item.id} value={item.id}>{item.invoiceNumber || item.id} — {money(item.netPayable)}</option>)}
                </select>
              </Field>
              <Field label={bn ? "পেমেন্টের পরিমাণ (৳)" : "Payment Amount (BDT)"}>
                <input required min="0.01" step="0.01" type="text" inputMode="decimal" value={bepariAmount} onChange={(e) => setBepariAmount(e.target.value)} className={inputClass} placeholder="0.00" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={bn ? "পেমেন্ট পদ্ধতি" : "Payment Method"}>
                  <select value={bepariMethod} onChange={(e) => setBepariMethod(e.target.value)} className={inputClass}>
                    {METHODS.map((m) => <option key={m.value} value={m.value}>{bn ? m.bn : m.en}</option>)}
                  </select>
                </Field>
                <Field label={bn ? "তারিখ" : "Payment Date"}>
                  <input required type="date" value={bepariDate} onChange={(e) => setBepariDate(e.target.value)} className={inputClass} />
                </Field>
              </div>
              <Field label={bn ? "রেফারেন্স নম্বর" : "Reference Number"}>
                <input value={bepariReference} onChange={(e) => setBepariReference(e.target.value)} className={inputClass} placeholder="Optional" />
              </Field>
              <Field label={bn ? "নোট" : "Notes"}>
                <textarea value={bepariNotes} onChange={(e) => setBepariNotes(e.target.value)} className={inputClass} rows={2} placeholder={bn ? "ঐচ্ছিক নোট" : "Optional notes"} />
              </Field>
              <button disabled={saving || !bepariId} className="w-full rounded-lg bg-[#17243a] px-4 py-3 text-sm font-semibold text-white hover:bg-[#263b5b] disabled:opacity-50">
                {saving ? (bn ? "সংরক্ষণ হচ্ছে..." : "Saving...") : (bn ? "পেমেন্ট সংরক্ষণ করুন" : "Save Payment")}
              </button>
            </form>

            <div className={cardClass}>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#17243a]">{bn ? "পার্টি পেমেন্ট হিস্ট্রি" : "Party Payment History"}</h2>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">{bepariPayments.length}</span>
              </div>
              {loading ? <p className="py-8 text-center text-sm text-slate-500">{bn ? "লোড হচ্ছে..." : "Loading..."}</p> : bepariPayments.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">{bn ? "কোনো পেমেন্ট পাওয়া যায়নি" : "No payments found"}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead><tr className="border-b border-slate-200 text-xs text-slate-500"><th className="pb-3">Date</th><th className="pb-3">Party</th><th className="pb-3">Method</th><th className="pb-3 text-right">Amount</th><th className="pb-3 text-right">Actions</th></tr></thead>
                    <tbody>
                      {bepariPayments.map((p) => <tr key={p.id} className="border-b border-slate-100 last:border-0"><td className="py-3 text-slate-600">{new Date(p.paymentDate).toLocaleDateString()}</td><td className="py-3 font-medium text-slate-800">{p.bepari?.id ? <Link href={`/${locale}/beparis/${p.bepari.id}`} className="text-blue-700 hover:text-blue-900 hover:underline">{p.bepari.name}</Link> : (p.bepari?.name || "—")}</td><td className="py-3 text-slate-600">{p.method?.replaceAll("_", " ")}</td><td className="py-3 text-right font-semibold text-[#17243a]">{money(p.amount)}</td><td className="py-3 text-right"><div className="flex justify-end gap-2"><button type="button" disabled={saving} onClick={() => editPayment("bepari", p)} className="text-xs font-semibold text-blue-700 hover:underline">Edit</button><button type="button" disabled={saving} onClick={() => deletePayment("bepari", p)} className="text-xs font-semibold text-red-700 hover:underline">Delete</button></div></td></tr>)}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        ) : (
          <section className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <form onSubmit={submitPaikar} className={`${cardClass} space-y-4`}>
              <div>
                <h2 className="text-lg font-bold text-[#17243a]">{bn ? "নতুন পাইকার পেমেন্ট" : "New Paikar Payment"}</h2>
                              <p className="mt-1 text-xs text-slate-500">
                {bn ? "পাইকারের পেমেন্ট সহজেই রেকর্ড করুন" : "Record a payment from the selected Paikar"}
              </p>
              </div>
              <Field label={bn ? "পাইকার নির্বাচন" : "Select Paikar"}>
                <div className="relative">
                  <div className="flex w-full overflow-hidden rounded-lg border border-[#e7e1d5] bg-white focus-within:border-[#17243a] focus-within:ring-2 focus-within:ring-[#f5ecd9]">
                    <input
                      required
                      role="combobox"
                      aria-expanded={paikarDropdownOpen}
                      aria-controls="paikar-options"
                      aria-autocomplete="list"
                      value={paikarSearch}
                      onFocus={() => setPaikarDropdownOpen(true)}
                      onChange={(e) => {
                        setPaikarSearch(e.target.value);
                        setPaikarId("");
                        setPaikarDropdownOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setPaikarDropdownOpen(false);
                      }}
                      className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm text-slate-800 outline-none"
                      placeholder={bn ? "পাইকারের নাম লিখুন বা নির্বাচন করুন" : "Type or select a Paikar"}
                    />
                    <button
                      type="button"
                      aria-label={bn ? "পাইকারের তালিকা খুলুন" : "Show Paikar options"}
                      onClick={() => setPaikarDropdownOpen((open) => !open)}
                      className="px-3 text-slate-600 hover:bg-slate-50"
                    >
                      <span aria-hidden="true">▾</span>
                    </button>
                  </div>

                  {paikarDropdownOpen && (
                    <div id="paikar-options" role="listbox" className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                      {paikars
                        .filter((item) => String(item.name || "").toLowerCase().includes(paikarSearch.trim().toLowerCase()))
                        .map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            role="option"
                            aria-selected={paikarId === item.id}
                            onClick={() => {
                              setPaikarId(item.id);
                              setPaikarSearch(String(item.name || ""));
                              setPaikarDropdownOpen(false);
                            }}
                            className="block w-full px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-100"
                          >
                            {item.name}
                          </button>
                        ))}
                      {paikars.filter((item) => String(item.name || "").toLowerCase().includes(paikarSearch.trim().toLowerCase())).length === 0 && (
                        <p className="px-3 py-2 text-sm text-slate-500">{bn ? "কোনো পাইকার পাওয়া যায়নি" : "No Paikar found"}</p>
                      )}
                    </div>
                  )}
                </div>
              </Field>
              <Field label={bn ? "মোট পেমেন্ট (৳)" : "Total Payment (BDT)"}>
                <input required type="text" inputMode="decimal" value={paikarAmount} onChange={(e) => setPaikarAmount(e.target.value)} className={inputClass} placeholder="0.00" />
              </Field><div className="grid grid-cols-2 gap-3">
                <Field label={bn ? "পেমেন্ট পদ্ধতি" : "Payment Method"}>
                  <select value={paikarMethod} onChange={(e) => setPaikarMethod(e.target.value)} className={inputClass}>{METHODS.map((m) => <option key={m.value} value={m.value}>{bn ? m.bn : m.en}</option>)}</select>
                </Field>
                <Field label={bn ? "তারিখ" : "Payment Date"}>
                  <input required type="date" value={paikarDate} onChange={(e) => setPaikarDate(e.target.value)} className={inputClass} />
                </Field>
              </div>
              <Field label={bn ? "রেফারেন্স নম্বর" : "Reference Number"}>
                <input value={paikarReference} onChange={(e) => setPaikarReference(e.target.value)} className={inputClass} placeholder="Optional" />
              </Field>
              <Field label={bn ? "নোট" : "Notes"}>
                <textarea value={paikarNotes} onChange={(e) => setPaikarNotes(e.target.value)} className={inputClass} rows={2} placeholder={bn ? "ঐচ্ছিক নোট" : "Optional notes"} />
              </Field>
              <button disabled={saving || !paikarId || !paikarAmount || !Number.isFinite(Number(paikarAmount)) || Number(paikarAmount) <= 0} className="w-full rounded-lg bg-[#17243a] px-4 py-3 text-sm font-semibold text-white hover:bg-[#263b5b] disabled:opacity-50">
                {saving ? (bn ? "সংরক্ষণ হচ্ছে..." : "Saving...") : (bn ? "পেমেন্ট সংরক্ষণ করুন" : "Save Payment")}
              </button>
            </form>

            <div className="overflow-hidden rounded-2xl border border-[#e7e1d5] bg-white shadow-sm">
              <div className="border-b border-[#eee8dc] bg-gradient-to-r from-[#17243a] to-[#263b5b] p-5 text-white">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#d9bd7b]">
                      {bn ? "পেমেন্ট রেকর্ড" : "PAYMENT RECORDS"}
                    </p>
                    <h2 className="mt-1 text-xl font-bold">
                      {bn ? "পাইকার পেমেন্ট হিস্ট্রি" : "Paikar Payment History"}
                    </h2>
                  </div>
                  <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-sm font-semibold">
                    {selectedPaikarPayments.length} {bn ? "টি পেমেন্ট" : "payments"}
                  </span>
                </div>
              </div>

              <div className="space-y-4 p-4 sm:p-5">
                <div className="flex flex-col gap-3 rounded-xl border border-[#eee8dc] bg-[#faf9f5] p-4 sm:flex-row sm:items-end sm:justify-between">
                  <div className="w-full sm:max-w-xs">
                    <label htmlFor="paikar-history-date" className="mb-1.5 block text-sm font-semibold text-[#17243a]">
                      {bn ? "পেমেন্টের তারিখ নির্বাচন করুন" : "Filter by payment date"}
                    </label>
                    <input
                      id="paikar-history-date"
                      type="date"
                      value={paikarHistoryDate}
                      onChange={(e) => setPaikarHistoryDate(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setPaikarHistoryDate(today())}
                      className="rounded-lg border border-[#c49a45] bg-[#fbf5e8] px-3 py-2.5 text-sm font-semibold text-[#8b6423] hover:bg-[#f5ecd9]">
                      {bn ? "আজ" : "Today"}
                    </button>
                    <button type="button" onClick={() => setPaikarHistoryDate("")}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">
                      {bn ? "সব তারিখ" : "All dates"}
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#eadfc7] bg-[#fbf5e8] p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#8b6423]">
                      {bn ? "নির্বাচিত তারিখের মোট পেমেন্ট" : "Total payments for selected date"}
                    </p>
                    <p className="mt-2 text-2xl font-bold tracking-tight text-[#17243a]">
                      {money(selectedPaikarTotal)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {paikarHistoryDate || (bn ? "সকল তারিখ" : "All dates")}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {bn ? "পেমেন্টের সংখ্যা" : "Number of payments"}
                    </p>
                    <p className="mt-2 text-2xl font-bold text-[#17243a]">
                      {selectedPaikarPayments.length}
                    </p>
                  </div>
                </div>

                {loading ? (
                  <p className="py-10 text-center text-sm text-slate-500">
                    {bn ? "লোড হচ্ছে..." : "Loading payments..."}
                  </p>
                ) : selectedPaikarPayments.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-12 text-center">
                    <p className="font-semibold text-slate-600">
                      {bn ? "এই তারিখে কোনো পেমেন্ট পাওয়া যায়নি" : "No payments found for this date"}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {bn ? "অন্য তারিখ নির্বাচন করুন অথবা সব তারিখ দেখুন" : "Choose another date or view all dates"}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[620px] text-left text-sm">
                        <thead className="bg-[#f7f5ef] text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="px-4 py-3">{bn ? "রসিদ" : "Receipt"}</th>
                            <th className="px-4 py-3">{bn ? "তারিখ" : "Date"}</th>
                            <th className="px-4 py-3">{bn ? "পাইকার" : "Paikar"}</th>
                            <th className="px-4 py-3 text-right">{bn ? "পরিমাণ" : "Amount"}</th>
                            <th className="px-4 py-3 text-right">{bn ? "অ্যাকশন" : "Actions"}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {selectedPaikarPayments.map((p) => (
                            <tr key={p.id} className="transition hover:bg-[#fcfbf8]">
                              <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{p.receiptNumber || "—"}</td>
                              <td className="whitespace-nowrap px-4 py-3 text-slate-600">{new Date(p.paymentDate).toLocaleDateString()}</td>
                              <td className="px-4 py-3 font-medium text-slate-800">
                                {p.paikar?.id ? (
                                  <Link href={`/${locale}/paikars/${p.paikar.id}`} className="text-blue-700 hover:underline">
                                    {p.paikar.name}
                                  </Link>
                                ) : (p.paikar?.name || "—")}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums text-[#17243a]">{money(p.amount)}</td>
                              <td className="whitespace-nowrap px-4 py-3">
                                <div className="flex justify-end gap-3">
                                  <button type="button" disabled={saving} onClick={() => editPayment("paikar", p)}
                                    className="rounded-md px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50">
                                    {bn ? "এডিট" : "Edit"}
                                  </button>
                                  <button type="button" disabled={saving} onClick={() => deletePayment("paikar", p)}
                                    className="rounded-md px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
                                    {bn ? "ডিলিট" : "Delete"}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="border-t-2 border-[#e7e1d5] bg-[#faf9f5]">
                          <tr>
                            <td colSpan={3} className="px-4 py-3 font-bold text-[#17243a]">{bn ? "মোট" : "TOTAL"}</td>
                            <td className="px-4 py-3 text-right font-bold tabular-nums text-[#17243a]">{money(selectedPaikarTotal)}</td>
                            <td />
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}