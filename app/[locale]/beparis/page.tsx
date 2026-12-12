"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import AppSidebar from "@/components/layout/app-sidebar";

type Bepari = {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  openingBalance?: number | string;
  notes?: string | null;
  isActive?: boolean;
};

const translations = {
  en: {
    title: "Party Management",
    subtitle: "Manage supplier accounts and financial records",
    add: "Add Party",
    edit: "Edit",
    archive: "Delete",
    ledger: "View Ledger",
    search: "Search by name or phone...",
    name: "Party Name",
    phone: "Phone Number",
    address: "Address",
    opening: "Opening Balance (৳)",
    notes: "Notes",
    save: "Save Account",
    update: "Save Changes",
    cancel: "Cancel",
    loading: "Loading accounts...",
    empty: "No Party accounts found.",
    count: "Total Accounts",
    balance: "Total Opening Balance",
    required: "Party name is required.",
    error: "Something went wrong. Please try again.",
    created: "Account created successfully.",
    updated: "Account updated successfully.",
    archived: "Party permanently deleted.",
    confirmArchive: "Permanently delete this Party account? This action cannot be undone.",
    actions: "Actions",
    language: "বাংলা",
    back: "Back to Dashboard"
  },
  bn: {
    title: "পার্টি ব্যবস্থাপনা",
    subtitle: "পার্টির হিসাব ও আর্থিক তথ্য পরিচালনা করুন",
    add: "নতুন পার্টি যোগ করুন",
    edit: "সম্পাদনা",
    archive: "ডিলিট",
    ledger: "লেজার দেখুন",
    search: "নাম অথবা ফোন নম্বর দিয়ে খুঁজুন...",
    name: "পার্টির নাম",
    phone: "ফোন নম্বর",
    address: "ঠিকানা",
    opening: "প্রারম্ভিক ব্যালেন্স (৳)",
    notes: "মন্তব্য",
    save: "হিসাব সংরক্ষণ করুন",
    update: "পরিবর্তন সংরক্ষণ করুন",
    cancel: "বাতিল",
    loading: "হিসাব লোড হচ্ছে...",
    empty: "কোনো পার্টি পাওয়া যায়নি।",
    count: "মোট পার্টি",
    balance: "মোট প্রারম্ভিক ব্যালেন্স",
    required: "পার্টির নাম আবশ্যক।",
    error: "সমস্যা হয়েছে। আবার চেষ্টা করুন।",
    created: "হিসাব সফলভাবে তৈরি হয়েছে।",
    updated: "হিসাব সফলভাবে আপডেট হয়েছে।",
    archived: "হিসাব আর্কাইভ করা হয়েছে।",
    confirmArchive: "আপনি কি নিশ্চিত যে এই পার্টি হিসাব স্থায়ীভাবে মুছে ফেলতে চান? এই কাজটি পূর্বাবস্থায় ফেরানো যাবে না।",
    actions: "কার্যক্রম",
    language: "English",
    back: "ড্যাশবোর্ডে ফিরুন"
  }
};

export default function BepariPage() {
  const locale = useLocale() as "en" | "bn";
  const router = useRouter();
  const t = translations[locale];

  const [beparis, setBeparis] = useState<Bepari[]>([]);
  const [userRole, setUserRole] = useState<string | null>(null);
  const canViewFinancial = userRole === "ADMIN" || userRole === "MANAGEMENT";
  const canManageBeparis = userRole === "ADMIN" || userRole === "MANAGEMENT";
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const emptyForm = {
    name: "",
    phone: "",
    address: "",
    openingBalance: "0",
    notes: ""
  };

  const [form, setForm] = useState(emptyForm);

  const beparisRequestRef = useRef<AbortController | null>(null);

  const loadBeparis = useCallback(async () => {
    beparisRequestRef.current?.abort();

    const controller = new AbortController();
    beparisRequestRef.current = controller;

    setLoading(true);

    try {
      const response = await fetch(
        `/${locale}/api/beparis?search=${encodeURIComponent(search)}`,
        { signal: controller.signal }
      );

      if (!response.ok) throw new Error();

      const data = await response.json();

      if (controller.signal.aborted) return;

      setBeparis(Array.isArray(data) ? data : data.beparis || []);
      setUserRole(data.userRole || null);
    } catch {
      if (!controller.signal.aborted) {
        setError(t.error);
      }
    } finally {
      if (beparisRequestRef.current === controller) {
        beparisRequestRef.current = null;
        setLoading(false);
      }
    }
  }, [locale, search, t.error]);

  useEffect(() => {
    const timer = setTimeout(() => void loadBeparis(), 300);

    return () => {
      clearTimeout(timer);
      beparisRequestRef.current?.abort();
    };
  }, [loadBeparis]);

  function startEdit(item: Bepari) {
    setEditingId(item.id);
    setForm({
      name: item.name,
      phone: item.phone || "",
      address: item.address || "",
      openingBalance: String(item.openingBalance ?? 0),
      notes: item.notes || ""
    });
    setShowForm(true);
    setError("");
    setSuccess("");
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.name.trim()) {
      setError(t.required);
      return;
    }

    const openingBalance = Number(form.openingBalance);

    if (!Number.isFinite(openingBalance)) {
      setError(t.error);
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        editingId
          ? `/${locale}/api/beparis/${editingId}`
          : `/${locale}/api/beparis`,
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...form, openingBalance })
        }
      );

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.error);

      setSuccess(editingId ? t.updated : t.created);
      closeForm();
      await loadBeparis();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.error);
    } finally {
      setSaving(false);
    }
  }

  async function deleteBepari(id: string) {
    if (!window.confirm(t.confirmArchive)) return;

    setError("");
    setSuccess("");

    try {
      const response = await fetch(`/${locale}/api/beparis/${id}`, {
        method: "DELETE"
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.error);

      setSuccess(t.archived);
      await loadBeparis();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.error);
    }
  }

  const totalOpeningBalance = beparis.reduce(
    (total, item) => total + Number(item.openingBalance || 0),
    0
  );

  const currency = (amount: number) =>
    new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD", {
      style: "currency",
      currency: "BDT",
      maximumFractionDigits: 2
    }).format(amount);

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
      <section className="min-w-0 flex-1 px-4 py-5 md:px-8 md:py-8 lg:px-10">
      <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">{t.title}</h1>
          <p className="mt-2 text-sm text-slate-500">{t.subtitle}</p>
        </div>

        <div className="flex flex-wrap gap-2">

          <button
            onClick={() => router.push(`/${locale === "bn" ? "en" : "bn"}/beparis`)}
            className="rounded-lg border border-[#c49a45] bg-white px-4 py-3 text-sm font-semibold"
          >
            {t.language}
          </button>
          {canManageBeparis && (
            <button
              onClick={() => {
                closeForm();
                setShowForm(true);
                setError("");
                setSuccess("");
              }}
              className="rounded-lg bg-[#17243a] px-5 py-3 text-sm font-semibold text-white"
            >
              + {t.add}
            </button>
          )}
        </div>
      </header>

      <section className="mt-7 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">{t.count}</p>
          <p className="mt-3 text-2xl font-bold">{beparis.length}</p>
        </div>
        {canViewFinancial && (
          <div className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{t.balance}</p>
            <p className="mt-3 text-2xl font-bold">
              {currency(totalOpeningBalance)}
            </p>
          </div>
        )}
      </section>

      {error && (
        <p className="mt-5 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      )}
      {success && (
        <p className="mt-5 rounded-lg bg-green-50 p-4 text-sm text-green-700">
          {success}
        </p>
      )}

      {showForm && canManageBeparis && (
        <section className="mt-7 rounded-xl border border-[#e7e1d5] bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-lg font-bold">
            {editingId ? t.edit : t.add}
          </h2>

          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">
              {t.name} *
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3"
              />
            </label>

            <label className="text-sm font-medium">
              {t.phone}
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3"
              />
            </label>

            <label className="text-sm font-medium">
              {t.address}
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3"
              />
            </label>

            <label className="text-sm font-medium">
              {t.opening}
              <input
                type="number"
                step="0.01"
                value={form.openingBalance}
                onChange={(e) => setForm({ ...form, openingBalance: e.target.value })}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3"
              />
            </label>

            <label className="text-sm font-medium sm:col-span-2">
              {t.notes}
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3"
              />
            </label>

            <div className="flex flex-wrap gap-3 sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#17243a] px-5 py-3 font-semibold text-white disabled:opacity-50"
              >
                {saving ? "..." : editingId ? t.update : t.save}
              </button>
              <button
                type="button"
                onClick={closeForm}
                className="rounded-lg border border-slate-300 px-5 py-3"
              >
                {t.cancel}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="mt-7 rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
        <div className="relative">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.search}
            className="w-full rounded-xl border border-[#e7e1d5] bg-[#fcfbf8] px-4 py-3.5 pr-12 text-sm text-[#17243a] outline-none transition focus:border-[#c49a45] focus:bg-white focus:ring-2 focus:ring-[#c49a45]/20"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              ×
            </button>
          )}
        </div>

        <div className="mt-5 max-h-[600px] overflow-auto rounded-xl border border-[#e7e1d5]">
          <table className="w-full min-w-[1000px] text-left text-sm">
            <thead className="sticky top-0 z-20 bg-[#f7f5ef] text-slate-600 shadow-sm">
              <tr>
                <th className="whitespace-nowrap px-4 py-4 text-xs font-bold uppercase tracking-wide text-[#596579]">{t.name}</th>
                <th className="whitespace-nowrap px-4 py-4 text-xs font-bold uppercase tracking-wide text-[#596579]">{t.phone}</th>
                <th className="whitespace-nowrap px-4 py-4 text-xs font-bold uppercase tracking-wide text-[#596579]">{t.address}</th>
                {canViewFinancial && (
                  <th className="whitespace-nowrap px-4 py-4 text-right text-xs font-bold uppercase tracking-wide text-[#596579]">{t.opening}</th>
                )}
                {canManageBeparis && (
                  <th className="whitespace-nowrap px-4 py-4 text-xs font-bold uppercase tracking-wide text-[#596579]">{t.actions}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={canManageBeparis ? 5 : 3} className="p-8 text-center">{t.loading}</td></tr>
              ) : beparis.length === 0 ? (
                <tr><td colSpan={canManageBeparis ? 5 : 3} className="p-8 text-center text-slate-500">{t.empty}</td></tr>
              ) : beparis.map((item) => (
                <tr key={item.id} className="border-t border-[#eee9df] transition-colors hover:bg-[#faf8f2]">
                  <td className="px-4 py-4 font-semibold">
                    {canViewFinancial ? (
                      <button
                        onClick={() => router.push(`/${locale}/beparis/${item.id}`)}
                        className="text-[#9a722d] hover:underline"
                      >
                        {item.name}
                      </button>
                    ) : (
                      <span>{item.name}</span>
                    )}
                  </td>
                  <td className="px-4 py-4">{item.phone || "—"}</td>
                  <td className="px-4 py-4">{item.address || "—"}</td>
                  {canViewFinancial && (
                    <td className="px-4 py-4 text-right tabular-nums font-medium">
                      {currency(Number(item.openingBalance || 0))}
                    </td>
                  )}
                  {canManageBeparis && (
                    <td className="px-4 py-4">
                      <div className="flex gap-2">
                        <button
                          onClick={() => startEdit(item)}
                          className="rounded-md border border-slate-300 px-3 py-2 hover:bg-slate-50"
                        >
                          {t.edit}
                        </button>
                        <button
                          onClick={() => deleteBepari(item.id)}
                          className="rounded-md border border-red-200 px-3 py-2 text-red-600 hover:bg-red-50"
                        >
                          {t.archive}
                        </button>
                        <button
                          onClick={() => router.push(`/${locale}/beparis/${item.id}`)}
                          className="rounded-md bg-[#17243a] px-3 py-2 text-white"
                        >
                          {t.ledger}
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
          </div>
    </section>
    </main>
  );
}
