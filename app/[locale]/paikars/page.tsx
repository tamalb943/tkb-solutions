"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import AppSidebar from "@/components/layout/app-sidebar";
import { Pencil, Power, Trash2, Search } from "lucide-react";

type Paikar = {
  id: string;
  name: string;
  shopName: string | null;
  phone: string | null;
  address: string | null;
  openingBalance: number;
  outstanding: number;
  isActive: boolean;
};

export default function PaikarsPage() {
  const params = useParams();
  const locale = params.locale as string;
  const isBn = locale === "bn";
  const formatNumber = (value: number) =>
  Number(value || 0).toLocaleString(isBn ? "bn-BD" : "en-IN");

  const [paikars, setPaikars] = useState<Paikar[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [canAddPaikars, setCanAddPaikars] = useState(false);

  const [form, setForm] = useState({
    name: "",
    shopName: "",
    phone: "",
    address: "",
    openingBalance: "0",
  });

  const t = {
    title: isBn ? "পাইকার / কাস্টমার ব্যবস্থাপনা" : "Paikar / Customer Management",
    subtitle: isBn ? "পাইকারদের হিসাব ও তথ্য পরিচালনা করুন" : "Manage customer accounts and information",
    add: isBn ? "নতুন পাইকার যোগ করুন" : "Add New Paikar",
    name: isBn ? "পাইকারের নাম" : "Customer Name",
    shop: isBn ? "দোকানের নাম" : "Shop Name",
    phone: isBn ? "মোবাইল নম্বর" : "Phone Number",
    address: isBn ? "ঠিকানা" : "Address",
    currentBalance: isBn ? "\u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8 \u09AC\u0995\u09C7\u09DF\u09BE (\u09F3)" : "Current Balance (৳)",
    balance: isBn ? "প্রারম্ভিক বকেয়া (৳)" : "Opening Balance (৳)",
    save: isBn ? "সংরক্ষণ করুন" : "Save Paikar",
    saving: isBn ? "সংরক্ষণ হচ্ছে..." : "Saving...",
    search: isBn ? "নাম বা মোবাইল দিয়ে খুঁজুন..." : "Search by name or phone...",
    total: isBn ? "মোট পাইকার" : "Total Paikars",
    outstanding: isBn ? "\u09AE\u09CB\u099F \u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8 \u09AC\u0995\u09C7\u09DF\u09BE" : "Total Current Outstanding",
    list: isBn ? "পাইকার তালিকা" : "Paikar List",
    empty: isBn ? "কোনো পাইকার পাওয়া যায়নি" : "No paikar accounts found",
    required: isBn ? "পাইকারের নাম লিখুন" : "Customer name is required",
    success: isBn ? "পাইকার সফলভাবে যোগ হয়েছে" : "Paikar added successfully",
    failed: isBn ? "তথ্য সংরক্ষণ করা যায়নি" : "Could not save paikar",
    loadError: isBn ? "তথ্য লোড করা যায়নি" : "Could not load paikar accounts",
    ledger: isBn ? "খাতা দেখুন" : "View Ledger",
    activate: "সক্রিয় করুন",
    deactivate: "নিষ্ক্রিয় করুন",
    statusActive: "সক্রিয়",
    statusInactive: "নিষ্ক্রিয়",
    confirmDeactivate: "আপনি কি এই পাইকারকে নিষ্ক্রিয় করতে চান? পুরোনো হিসাব ও লেনদেন অপরিবর্তিত থাকবে।",
    confirmActivate: "আপনি কি এই পাইকারকে আবার সক্রিয় করতে চান?",
    statusFailed: "পাইকারের অবস্থা পরিবর্তন করা যায়নি",
    delete: "স্থায়ীভাবে মুছুন",
    deleteConfirm: "আপনি কি এই পাইকারকে স্থায়ীভাবে মুছে ফেলতে চান? এই কাজ আর ফিরিয়ে আনা যাবে না।",
    deleteFailed: "পাইকার মুছে ফেলা যায়নি",  };

  const paikarsRequestRef = useRef<AbortController | null>(null);

  const loadPaikars = useCallback(async () => {
    paikarsRequestRef.current?.abort();

    const controller = new AbortController();
    paikarsRequestRef.current = controller;

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/${locale}/api/paikars?search=${encodeURIComponent(search)}`,
        { signal: controller.signal }
      );

      if (!response.ok) throw new Error(t.loadError);

      const data = await response.json();

      if (controller.signal.aborted) return;

      setPaikars(Array.isArray(data) ? data : data.paikars ?? []);
      setIsAdmin(data.userRole === "ADMIN");
      setUserRole(data.userRole || null);
      setCanAddPaikars(data.permissions?.canAddPaikars === true);
    } catch {
      if (!controller.signal.aborted) {
        setError(t.loadError);
      }
    } finally {
      if (paikarsRequestRef.current === controller) {
        paikarsRequestRef.current = null;
        setLoading(false);
      }
    }
  }, [locale, search, t.loadError]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPaikars();
    }, 250);

    return () => {
      clearTimeout(timer);
      paikarsRequestRef.current?.abort();
    };
  }, [loadPaikars]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!form.name.trim()) {
      setError(t.required);
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(`/${locale}/api/paikars`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          shopName: form.shopName.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
          openingBalance: Number(form.openingBalance) || 0,
        }),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || t.failed);
      }

      setForm({
        name: "",
        shopName: "",
        phone: "",
        address: "",
        openingBalance: "0",
      });

      await loadPaikars();
      alert(t.success);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.failed);
    } finally {
      setSaving(false);
    }
  }

  async function editPaikarName(paikar: Paikar) {
    const newName = window.prompt(
      isBn ? "নতুন পাইকারের নাম লিখুন:" : "Enter the new Paikar name:",
      paikar.name
    );

    if (newName === null || !newName.trim() || newName.trim() === paikar.name) {
      return;
    }

    setSaving(true);
    setError("");

    try {
      const response = await fetch(`/${locale}/api/paikars`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: paikar.id, name: newName.trim() }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error || (isBn ? "নাম পরিবর্তন করা যায়নি" : "Could not update Paikar name")
        );
      }

      await loadPaikars();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : (isBn ? "নাম পরিবর্তন করা যায়নি" : "Could not update Paikar name")
      );
    } finally {
      setSaving(false);
    }
  }
  async function togglePaikarStatus(paikar: Paikar) {
    const nextStatus = !paikar.isActive;
    const confirmed = window.confirm(
      nextStatus ? t.confirmActivate : t.confirmDeactivate
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");

    try {
      const response = await fetch(`/${locale}/api/paikars`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: paikar.id, isActive: nextStatus }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.error || t.statusFailed);
      }

      await loadPaikars();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.statusFailed);
    } finally {
      setSaving(false);
    }
  }
  async function deletePaikarPermanently(paikar: Paikar) {
    const confirmed = window.confirm(`${t.deleteConfirm}\n\n${paikar.name}`);
    if (!confirmed) return;

    setSaving(true);
    setError("");

    try {
      const response = await fetch(
        `/${locale}/api/paikars?id=${encodeURIComponent(paikar.id)}`,
        { method: "DELETE" }
      );
      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.error || t.deleteFailed);
      }

      await loadPaikars();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.deleteFailed);
    } finally {
      setSaving(false);
    }
  }
  const totalOutstanding = paikars.reduce((sum, paikar) => sum + Number(paikar.outstanding || 0), 0);
  const canViewFinancial = userRole === "ADMIN" || userRole === "MANAGEMENT";

  const inputClass =
    "w-full rounded-lg border border-[#e7e1d5] bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100";

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
      <section className="min-w-0 flex-1 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-[#17243a]">{t.title}</h1>
            <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
<a
              href={`/bn/paikars`}
              className={`rounded-lg border px-4 py-2 text-sm font-semibold transition ${
                isBn
                  ? "border-[#17243a] bg-[#17243a] text-white"
                  : "border-[#c49a45] bg-white text-[#17243a] hover:bg-[#f7f5ef]"
              }`}
            >
              বাংলা
            </a>

            <a
              href={`/en/paikars`}
              className={`rounded-lg border px-4 py-2 text-sm font-semibold transition ${
                !isBn
                  ? "border-[#17243a] bg-[#17243a] text-white"
                  : "border-[#c49a45] bg-white text-[#17243a] hover:bg-[#f7f5ef]"
              }`}
            >
              English
            </a>
          </div>
        </header>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{t.total}</p>
            <p className="mt-2 text-3xl font-bold text-[#17243a]">
              {formatNumber(paikars.length)}
            </p>
          </div>

          {canViewFinancial && (
          <div className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{t.outstanding}</p>
            <p className="mt-2 text-3xl font-bold text-[#c49a45]">
              ৳{formatNumber(totalOutstanding)}
            </p>
          </div>
          )}
        </section>

        {canAddPaikars && (
        <section className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-[#17243a]">{t.add}</h2>

          <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
            <input
              className={inputClass}
              placeholder={`${t.name} *`}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
            <input
              className={inputClass}
              placeholder={t.shop}
              value={form.shopName}
              onChange={(e) => setForm({ ...form, shopName: e.target.value })}
            />
            <input
              className={inputClass}
              placeholder={t.phone}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <input
              className={inputClass}
              placeholder={t.address}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
            <input
              className={inputClass}
              type="number"
              min="0"
              step="0.01"
              placeholder={t.balance}
              value={form.openingBalance}
              onChange={(e) => { const value = e.target.value; if (/^\d*\.?\d*$/.test(value)) setForm({ ...form, openingBalance: value }); }}
            />

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#17243a] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#243650] disabled:opacity-50"
            >
              {saving ? t.saving : t.save}
            </button>
          </form>

          {error && (
            <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
        </section>
        )}

        <section className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-[#17243a]">{t.list}</h2>
            <div className="relative w-full sm:max-w-md">
              <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                className={`${inputClass} h-11 pl-10 pr-16 shadow-sm transition focus:bg-white`}
                placeholder={t.search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label={t.search}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-[#17243a]"
                >
                  {isBn ? "মুছুন" : "Clear"}
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              {isBn ? "লোড হচ্ছে..." : "Loading..."}
            </p>
          ) : paikars.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">{t.empty}</p>
          ) : (
            <div className="max-h-[min(70vh,600px)] overflow-auto overscroll-contain rounded-xl border border-[#e7e1d5] bg-white shadow-sm">
              <table className="w-full min-w-[1100px] table-auto text-left text-sm">
                <thead className="sticky top-0 z-20">
                  <tr className="border-b border-[#e7e1d5] bg-[#f7f5ef] text-xs font-bold uppercase tracking-wide text-slate-600">
                    <th className="p-3">{t.name}</th>
                    <th className="p-3">{t.phone}</th>
                    <th className="p-3">{t.address}</th>
                    {canViewFinancial && <th className="p-3 text-right">{t.currentBalance}</th>}
                    <th className="p-3">{"অবস্থা"}</th>
                    {canViewFinancial && <th className="p-3">{t.ledger}</th>}
                    {isAdmin && <th className="p-3">{"কার্যক্রম"}</th>}
                  </tr>
                </thead>
                <tbody>
                  {paikars.map((paikar) => (
                    <tr key={paikar.id} className="border-b border-slate-100 odd:bg-white even:bg-[#fcfbf8] transition-colors duration-150 hover:bg-[#f8f3e8]">
                      <td className="p-3 font-semibold text-[#17243a]">{paikar.name}</td>
                      <td className="p-3">{paikar.phone || "—"}</td>
                      <td className="p-3">{paikar.address || "—"}</td>
                      <td className="p-3 text-right font-medium">
                        ৳{formatNumber(paikar.outstanding)}
                      </td>
                      <td className="p-3">
                        <span className={`rounded-full px-2 py-1 text-xs font-semibold ${paikar.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                          {paikar.isActive ? t.statusActive : t.statusInactive}
                        </span>
                      </td>
                      <td className="p-3">
                        <a
                          href={`/${locale}/paikars/${paikar.id}`}
                          className="font-semibold text-[#a77d2e] hover:underline"
                        >
                          {t.ledger}
                        </a>
                      </td>
                      {isAdmin && (
                        <td className="min-w-[320px] p-3 align-middle">
  <div className="flex flex-nowrap items-center justify-start gap-2 whitespace-nowrap">
    <button
      type="button"
      disabled={saving}
      onClick={() => editPaikarName(paikar)}
      title={isBn ? "পাইকারের নাম সম্পাদনা করুন" : "Edit Paikar name"}
      className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#c49a45] bg-white px-3 text-xs font-semibold text-[#8a6726] shadow-sm transition-all hover:bg-amber-50 hover:shadow disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Pencil size={14} />
      {isBn ? "নাম সম্পাদনা" : "Edit Name"}
    </button>

    <button
      type="button"
      disabled={saving}
      onClick={() => togglePaikarStatus(paikar)}
      title={paikar.isActive ? (isBn ? "নিষ্ক্রিয় করুন" : "Deactivate") : (isBn ? "সক্রিয় করুন" : "Activate")}
      className={`inline-flex h-9 items-center gap-1 rounded-lg border px-3 text-xs font-semibold shadow-sm transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
        paikar.isActive
          ? "border-slate-200 bg-slate-50 text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
          : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
      }`}
    >
      <Power size={14} />
      {paikar.isActive ? t.deactivate : t.activate}
    </button>

    <button
      type="button"
      disabled={saving}
      onClick={() => deletePaikarPermanently(paikar)}
      title={isBn ? "স্থায়ীভাবে মুছে ফেলুন" : "Delete permanently"}
      className="inline-flex h-9 items-center gap-1 rounded-lg border border-red-200 bg-red-50/60 px-3 text-xs font-semibold text-red-600 shadow-sm transition-all hover:border-red-300 hover:bg-red-100 hover:text-red-800 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Trash2 size={14} />
      {t.delete}
    </button>
  </div>
</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      </section>
    </main>
  );
}
