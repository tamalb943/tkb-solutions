"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import AppSidebar from "@/components/layout/app-sidebar";

type FishType = {
  id: string;
  name: string;
};

export default function FishTypesPage() {
  const params = useParams();
  const locale = params.locale as string;
  const isBn = locale === "bn";

  const [fishTypes, setFishTypes] = useState<FishType[]>([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const t = {
    title: isBn ? "মাছের ধরন ব্যবস্থাপনা" : "Fish Type Management",
    subtitle: isBn ? "ব্যবসায় ব্যবহৃত মাছের তালিকা পরিচালনা করুন" : "Manage the fish types used in your business",
    add: isBn ? "নতুন মাছ যোগ করুন" : "Add New Fish Type",
    placeholder: isBn ? "মাছের নাম লিখুন" : "Enter fish name",
    save: isBn ? "যোগ করুন" : "Add Fish Type",
    saving: isBn ? "সংরক্ষণ হচ্ছে..." : "Saving...",
    list: isBn ? "মাছের তালিকা" : "Fish Type List",
    total: isBn ? "মোট মাছের ধরন" : "Total Fish Types",
    empty: isBn ? "এখনো কোনো মাছ যোগ করা হয়নি" : "No fish types added yet",
    loading: isBn ? "লোড হচ্ছে..." : "Loading...",
    required: isBn ? "মাছের নাম লিখুন" : "Enter a fish name",
    success: isBn ? "মাছের ধরন যোগ হয়েছে" : "Fish type added successfully",
    failed: isBn ? "মাছ যোগ করা যায়নি" : "Could not add fish type",
    duplicate: isBn ? "এই মাছের নাম আগে থেকেই আছে" : "This fish type already exists",
    permission: isBn ? "শুধুমাত্র অ্যাডমিন মাছ যোগ করতে পারবেন" : "Only administrators can add fish types",
    special: isBn ? "বিশেষ কমিশন চার্ট প্রযোজ্য" : "Special commission chart applies",
    edit: isBn ? "সম্পাদনা" : "Edit",
    delete: isBn ? "মুছে ফেলুন" : "Remove",
    update: isBn ? "নাম সংরক্ষণ করুন" : "Save Name",
    cancel: isBn ? "বাতিল" : "Cancel",
    confirmDelete: isBn
      ? "এই মাছের ধরনটি তালিকা থেকে সরাতে চান? পুরোনো লেনদেনের তথ্য অক্ষত থাকবে।"
      : "Remove this fish type from the list? Existing transaction history will be preserved.",
    updated: isBn ? "মাছের নাম পরিবর্তন হয়েছে" : "Fish name updated successfully",
    removed: isBn ? "মাছের ধরন তালিকা থেকে সরানো হয়েছে" : "Fish type removed successfully",
  };

  const fetchFishTypes = useCallback(async () => {
    const response = await fetch(`/${locale}/api/fish-types`);
    if (!response.ok) throw new Error(t.failed);

    const result = await response.json();
    return Array.isArray(result) ? (result as FishType[]) : [];
  }, [locale, t.failed]);

  const loadFishTypes = useCallback(async () => {
    try {
      const result = await fetchFishTypes();
      setFishTypes(result);
      setError("");
    } catch {
      setError(t.failed);
    } finally {
      setLoading(false);
    }
  }, [fetchFishTypes, t.failed]);

  useEffect(() => {
    let cancelled = false;

    async function loadInitialFishTypes() {
      try {
        const result = await fetchFishTypes();
        if (!cancelled) setFishTypes(result);
      } catch {
        if (!cancelled) setError(t.failed);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadInitialFishTypes();
    return () => {
      cancelled = true;
    };
  }, [fetchFishTypes, t.failed]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!name.trim()) {
      setError(t.required);
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(`/${locale}/api/fish-types`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });

      if (!response.ok) {
        if (response.status === 409) throw new Error(t.duplicate);
        if (response.status === 403) throw new Error(t.permission);
        throw new Error(t.failed);
      }

      setName("");
      await loadFishTypes();
      setMessage(t.success);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.failed);
    } finally {
      setSaving(false);
    }
  }

  function startEditing(fish: FishType) {
    setEditingId(fish.id);
    setEditingName(fish.name);
    setError("");
    setMessage("");
  }

  async function saveFishName(fish: FishType) {
    const nextName = editingName.trim();
    if (!nextName) {
      setError(t.required);
      return;
    }

    setUpdatingId(fish.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/${locale}/api/fish-types`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: fish.id, name: nextName }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok) {
        if (response.status === 409) throw new Error(t.duplicate);
        if (response.status === 403) throw new Error(t.permission);
        throw new Error(result?.error || t.failed);
      }

      setEditingId(null);
      setEditingName("");
      await loadFishTypes();
      setMessage(t.updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.failed);
    } finally {
      setUpdatingId(null);
    }
  }

  async function removeFishType(fish: FishType) {
    if (!window.confirm(`${t.confirmDelete}\\n\\n${fish.name}`)) return;

    setUpdatingId(fish.id);
    setError("");
    setMessage("");

    try {
      // Soft-delete only: existing transaction history is preserved.
      const response = await fetch(`/${locale}/api/fish-types`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: fish.id, isActive: false }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok) {
        if (response.status === 403) throw new Error(t.permission);
        throw new Error(result?.error || t.failed);
      }

      if (editingId === fish.id) {
        setEditingId(null);
        setEditingName("");
      }
      await loadFishTypes();
      setMessage(t.removed);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.failed);
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
      <div className="min-w-0 flex-1 space-y-6 p-4 md:p-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#17243a]">{t.title}</h1>
            <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
          </div>

          <div className="flex gap-2">
            <Link href="/bn/fish-types" className={`rounded-lg border px-4 py-2 text-sm ${isBn ? "border-[#14243a] bg-[#14243a] text-white" : "bg-white"}`}>
              বাংলা
            </Link>
            <Link href="/en/fish-types" className={`rounded-lg border px-4 py-2 text-sm ${!isBn ? "border-[#14243a] bg-[#14243a] text-white" : "bg-white"}`}>
              English
            </Link>
          </div>
        </header>

        <section className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">{t.total}</p>
          <p className="mt-2 text-3xl font-bold text-[#17243a]">{fishTypes.length}</p>
        </section>

        <section className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-[#17243a]">{t.add}</h2>

          <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.placeholder}
              className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              required
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#14243a] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#203956] disabled:opacity-50"
            >
              {saving ? t.saving : t.save}
            </button>
          </form>

          {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          {message && <p role="status" className="mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-700">{message}</p>}
        </section>

        <section className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-[#17243a]">{t.list}</h2>

          {loading ? (
            <p className="py-6 text-center text-sm text-slate-500">{t.loading}</p>
          ) : fishTypes.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">{t.empty}</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {fishTypes.map((fish) => (
                <div key={fish.id} className="rounded-lg border border-slate-200 p-4">
                  {editingId === fish.id ? (
                    <div className="space-y-3">
                      <input
                        value={editingName}
                        onChange={(event) => setEditingName(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void saveFishName(fish);
                          }
                          if (event.key === "Escape") {
                            setEditingId(null);
                            setEditingName("");
                          }
                        }}
                        maxLength={100}
                        autoFocus
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-amber-500"
                        aria-label={isBn ? "মাছের নাম" : "Fish name"}
                      />
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => void saveFishName(fish)} disabled={updatingId === fish.id} className="rounded-lg bg-[#14243a] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                          {t.update}
                        </button>
                        <button type="button" onClick={() => { setEditingId(null); setEditingName(""); }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700">
                          {t.cancel}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="font-semibold text-[#17243a]">{fish.name}</span>
                        {fish.name.trim().toLowerCase() === "lal icha" && (
                          <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-medium text-amber-700">
                            {t.special}
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button type="button" onClick={() => startEditing(fish)} disabled={updatingId === fish.id} className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50">
                          {t.edit}
                        </button>
                        <button type="button" onClick={() => void removeFishType(fish)} disabled={updatingId === fish.id} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
                          {t.delete}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}