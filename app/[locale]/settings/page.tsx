"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "next-intl";
import AppSidebar from "@/components/layout/app-sidebar";

type SettingsData = {
  businessName: string;
  openingCashBalance: number | string;
  openingBankBalance: number | string;
};

type FishType = {
  id: string;
  name: string;
  isActive: boolean;
};

export default function SettingsPage() {
  const locale = useLocale();
  const isBn = locale === "bn";

  const [settings, setSettings] = useState<SettingsData>({
    businessName: "",
    openingCashBalance: 0,
    openingBankBalance: 0,
  });

  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [fishTypes, setFishTypes] = useState<FishType[]>([]);
  const [fishName, setFishName] = useState("");
  const [fishLoading, setFishLoading] = useState(true);
  const [fishSaving, setFishSaving] = useState(false);
  const [fishError, setFishError] = useState("");
  const [fishSuccess, setFishSuccess] = useState("");
  const [editingFishId, setEditingFishId] = useState("");
  const [editingFishName, setEditingFishName] = useState("");

  const t = {
    title: isBn ? "সেটিংস" : "Settings",
    subtitle: isBn
      ? "আপনার ব্যবসার তথ্য ও প্রাথমিক ব্যালেন্স পরিচালনা করুন"
      : "Manage your business information and opening balances",
    business: isBn ? "ব্যবসার তথ্য" : "Business Information",
    businessName: isBn ? "ব্যবসার নাম" : "Business Name",
    balances: isBn ? "প্রাথমিক ব্যালেন্স" : "Opening Balances",
    cash: isBn ? "প্রাথমিক নগদ ব্যালেন্স" : "Opening Cash Balance",
    bank: isBn ? "প্রাথমিক ব্যাংক ব্যালেন্স" : "Opening Bank Balance",
    reason: isBn ? "পরিবর্তনের কারণ" : "Reason for changes",
    reasonHint: isBn
      ? "ব্যালেন্স পরিবর্তনের কারণ লিখুন"
      : "Explain why you are changing the opening balance",
    save: isBn ? "সেটিংস সংরক্ষণ করুন" : "Save Settings",
    loading: isBn ? "সেটিংস লোড হচ্ছে..." : "Loading settings...",
    saving: isBn ? "সংরক্ষণ হচ্ছে..." : "Saving...",
    success: isBn ? "সেটিংস সফলভাবে সংরক্ষিত হয়েছে।" : "Settings saved successfully.",
    locked: isBn
      ? "দৈনিক ক্লোজিং শুরু হওয়ার পর প্রাথমিক ব্যালেন্স পরিবর্তন করা যাবে না।"
      : "Opening balances cannot be changed after daily closing has started.",
    adminOnly: isBn
      ? "এই পৃষ্ঠা ব্যবহারের জন্য Admin access প্রয়োজন।"
      : "Admin access is required to use this page.",
    required: isBn
      ? "ব্যালেন্স পরিবর্তনের কারণ কমপক্ষে ৫ অক্ষরের হতে হবে।"
      : "A reason of at least 5 characters is required.",
    info: isBn
      ? "প্রাথমিক ব্যালেন্স পরিবর্তন করলে তা Audit Log-এ সংরক্ষিত হবে। দৈনিক ক্লোজিং শুরু হলে এই ব্যালেন্স লক হয়ে যাবে।"
      : "Opening balance changes are recorded in the audit log. These balances become locked after daily closing starts.",
    fishSettings: isBn ? "মাছের ধরন পরিচালনা" : "Fish Type Settings",
    fishDescription: isBn
      ? "মাছের ধরন যোগ করুন, সরান অথবা পুনরায় চালু করুন।"
      : "Add, remove, or reactivate fish types.",
    addFish: isBn ? "মাছের ধরন যোগ করুন" : "Add Fish Type",
    fishPlaceholder: isBn ? "মাছের নাম লিখুন" : "Enter fish name",
    add: isBn ? "যোগ করুন" : "Add",
    active: isBn ? "সক্রিয়" : "Active",
    inactive: isBn ? "নিষ্ক্রিয়" : "Inactive",
    remove: isBn ? "সরান" : "Remove",
    restore: isBn ? "পুনরায় চালু করুন" : "Reactivate",
    noFish: isBn ? "কোনো মাছের ধরন পাওয়া যায়নি।" : "No fish types found.",
    fishAdded: isBn ? "মাছের ধরন যোগ করা হয়েছে।" : "Fish type added.",
    fishRemoved: isBn ? "মাছের ধরন সরানো হয়েছে।" : "Fish type removed.",
    fishRestored: isBn ? "মাছের ধরন পুনরায় চালু হয়েছে।" : "Fish type reactivated.",
    fishLoadError: isBn ? "মাছের তালিকা লোড করা যায়নি।" : "Could not load fish types.",
  };

  const inputClass =
    "mt-2 w-full rounded-lg border border-[#e7e1d5] bg-white px-3 py-3 text-[#17243a] outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const number = (value: number | string) =>
    new Intl.NumberFormat(isBn ? "bn-BD" : "en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value || 0));

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`/${locale}/api/settings`, {
        cache: "no-store",
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        if (response.status === 403) throw new Error(t.adminOnly);
        throw new Error(result.error || "Unable to load settings.");
      }

      setSettings({
        businessName: result.data.businessName || "",
        openingCashBalance: Number(result.data.openingCashBalance || 0),
        openingBankBalance: Number(result.data.openingBankBalance || 0),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load settings.");
    } finally {
      setLoading(false);
    }
  }, [locale, t.adminOnly]);

  const loadFishTypes = useCallback(async () => {
    setFishLoading(true);
    setFishError("");

    try {
      const response = await fetch(
        `/${locale}/api/fish-types`,
        { cache: "no-store" }
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || t.fishLoadError);
      }

      setFishTypes(result);
    } catch (err) {
      setFishError(err instanceof Error ? err.message : t.fishLoadError);
    } finally {
      setFishLoading(false);
    }
  }, [locale, t.fishLoadError]);

  useEffect(() => {
    void Promise.resolve().then(() =>
      Promise.all([loadSettings(), loadFishTypes()])
    );
  }, [loadSettings, loadFishTypes]);
  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (reason.trim().length < 5) {
      setError(t.required);
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(`/${locale}/api/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: settings.businessName,
          openingCashBalance: Number(settings.openingCashBalance),
          openingBankBalance: Number(settings.openingBankBalance),
          reason: reason.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error === "Opening balances are locked after daily closing has started."
            ? t.locked
            : result.error || "Unable to save settings."
        );
      }

      setSettings({
        businessName: result.data.businessName,
        openingCashBalance: Number(result.data.openingCashBalance),
        openingBankBalance: Number(result.data.openingBankBalance),
      });

      setReason("");
      setSuccess(t.success);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save settings.");
    } finally {
      setSaving(false);
    }
  }

  async function addFishType(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFishError("");
    setFishSuccess("");

    const name = fishName.trim();
    if (!name) return;

    setFishSaving(true);

    try {
      const response = await fetch(`/${locale}/api/fish-types`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not add fish type.");
      }

      setFishName("");
      setFishSuccess(t.fishAdded);
      await loadFishTypes();
    } catch (err) {
      setFishError(err instanceof Error ? err.message : "Could not add fish type.");
    } finally {
      setFishSaving(false);
    }
  }

  async function saveFishName(fish: FishType) {
    setFishError("");
    setFishSuccess("");

    const name = editingFishName.trim();
    if (!name) {
      setFishError(isBn ? "মাছের নাম লিখুন।" : "Enter a fish name.");
      return;
    }

    try {
      const response = await fetch(`/${locale}/api/fish-types`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: fish.id, name }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update fish name.");

      setEditingFishId("");
      setEditingFishName("");
      setFishSuccess(isBn ? "মাছের নাম পরিবর্তন হয়েছে।" : "Fish name updated.");
      await loadFishTypes();
    } catch (err) {
      setFishError(err instanceof Error ? err.message : "Could not update fish name.");
    }
  }

  async function deleteFishType(fish: FishType) {
    const confirmed = window.confirm(
      isBn
        ? `আপনি কি "${fish.name}" মাছের ধরনটি সরাতে চান? পুরোনো লেনদেনের তথ্য অক্ষত থাকবে।`
        : `Remove "${fish.name}"? Existing transaction history will be preserved.`
    );

    if (!confirmed) return;

    setFishError("");
    setFishSuccess("");

    try {
      const response = await fetch(`/${locale}/api/fish-types`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: fish.id, isActive: false }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not delete fish type.");

      setFishSuccess(isBn ? "মাছের ধরন সরানো হয়েছে।" : "Fish type deleted.");
      await loadFishTypes();
    } catch (err) {
      setFishError(err instanceof Error ? err.message : "Could not delete fish type.");
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
        <div className="min-w-0 flex-1 rounded-xl bg-white p-8 text-center text-slate-500 m-4 md:m-8">
          {t.loading}
        </div>
      </main>
    );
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
          <a
            href={`/${isBn ? "en" : "bn"}/settings`}
            className="rounded-lg border border-[#c49a45] bg-[#fbf5e8] px-4 py-2 text-sm font-semibold text-[#8b6423] hover:bg-[#f5ecd9]"
          >
            {isBn ? "English" : "বাংলা"}
          </a>
        </header>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}
        {success && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            {success}
          </div>
        )}

        <details open className="rounded-xl border border-[#e7e1d5] bg-white shadow-sm">
          <summary className="cursor-pointer list-none px-5 py-4 font-semibold md:px-6">
            <span className="flex items-center justify-between">
              {t.title}
              <span className="text-slate-400">⌄</span>
            </span>
          </summary>

          <form onSubmit={saveSettings} className="space-y-6 border-t border-slate-100 p-5 md:p-6">
            <section>
              <h2 className="text-lg font-semibold">{t.business}</h2>
              <div className="mt-5">
                <label className="text-sm font-medium text-slate-600">
                  {t.businessName}
                </label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={settings.businessName}
                  onChange={(e) =>
                    setSettings({ ...settings, businessName: e.target.value })
                  }
                  className={inputClass}
                />
              </div>
            </section>

            <section className="border-t border-slate-100 pt-5">
              <h2 className="text-lg font-semibold">{t.balances}</h2>
              <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <label className="text-sm font-medium text-slate-600">{t.cash}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={settings.openingCashBalance}
                    onChange={(e) =>
                      setSettings({ ...settings, openingCashBalance: e.target.value })
                    }
                    className={inputClass}
                  />
                  <p className="mt-2 text-xs text-slate-400">
                    ৳ {number(settings.openingCashBalance)}
                  </p>
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-600">{t.bank}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={settings.openingBankBalance}
                    onChange={(e) =>
                      setSettings({ ...settings, openingBankBalance: e.target.value })
                    }
                    className={inputClass}
                  />
                  <p className="mt-2 text-xs text-slate-400">
                    ৳ {number(settings.openingBankBalance)}
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <label className="text-sm font-medium text-slate-600">{t.reason}</label>
                <textarea
                  required
                  minLength={5}
                  maxLength={500}
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={t.reasonHint}
                  className={inputClass}
                />
              </div>

              <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                {t.info}
              </p>
            </section>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-slate-900 px-6 py-3 font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
              >
                {saving ? t.saving : t.save}
              </button>
            </div>
          </form>
        </details>

        <details className="rounded-xl border border-[#e7e1d5] bg-white shadow-sm">
          <summary className="cursor-pointer list-none px-5 py-4 font-semibold md:px-6">
            <span className="flex items-center justify-between">
              {t.fishSettings}
              <span className="text-slate-400">⌄</span>
            </span>
            <span className="mt-1 block text-sm font-normal text-slate-500">
              {t.fishDescription}
            </span>
          </summary>

          <div className="space-y-5 border-t border-slate-100 p-5 md:p-6">
            {fishError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {fishError}
              </div>
            )}
            {fishSuccess && (
              <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
                {fishSuccess}
              </div>
            )}

            <form onSubmit={addFishType} className="flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                required
                maxLength={100}
                value={fishName}
                onChange={(e) => setFishName(e.target.value)}
                placeholder={t.fishPlaceholder}
                className="min-w-0 flex-1 rounded-lg border border-[#e7e1d5] px-3 py-3 outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={fishSaving || !fishName.trim()}
                className="rounded-lg bg-blue-700 px-6 py-3 font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {fishSaving ? t.saving : t.add}
              </button>
            </form>

            {fishLoading ? (
              <p className="text-sm text-slate-500">{t.loading}</p>
            ) : fishTypes.length === 0 ? (
              <p className="text-sm text-slate-500">{t.noFish}</p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-[#e7e1d5]">
                {fishTypes.filter((fish) => fish.isActive).map((fish) => (
                  <div
                    key={fish.id}
                    className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    {editingFishId === fish.id ? (
                      <input
                        autoFocus
                        value={editingFishName}
                        onChange={(e) => setEditingFishName(e.target.value)}
                        maxLength={100}
                        className="min-w-0 flex-1 rounded-lg border border-[#e7e1d5] px-3 py-2 outline-none focus:border-blue-500"
                      />
                    ) : (
                      <p className="font-medium text-[#17243a]">{fish.name}</p>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {editingFishId === fish.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => saveFishName(fish)}
                            className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                          >
                            {isBn ? "Save" : "Save"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFishId("");
                              setEditingFishName("");
                            }}
                            className="rounded-lg border border-[#e7e1d5] px-4 py-2 text-sm"
                          >
                            {isBn ? "বাতিল" : "Cancel"}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFishId(fish.id);
                              setEditingFishName(fish.name);
                            }}
                            className="rounded-lg border border-blue-200 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
                          >
                            {isBn ? "Edit" : "Edit"}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteFishType(fish)}
                            className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
                          >
                            {isBn ? "Delete" : "Delete"}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <p className="text-xs text-slate-500">
              {isBn
                ? "মাছ সরালে পুরোনো বিক্রির তথ্য মুছে যাবে না।"
                : "Removing a fish type will not delete its existing sales history."}
            </p>
          </div>
        </details>
      </div>
    </main>
  );
}
