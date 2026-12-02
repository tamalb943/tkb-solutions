"use client";

import { useCallback, useEffect, useState, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import AppSidebar from "@/components/layout/app-sidebar";
import { PackageCheck, Trash2 } from "lucide-react";

type Owner = { id: string; name: string };
type FishType = { id: string; name: string };

type Receipt = {
  id: string;
  ownerType: string;
  receivedAt: string;
  sacksReceived: number;
  cratesReceived: number;
  basketsReceived: number;
  weightKg: number | null;
  bepari?: Owner | null;
  paikar?: Owner | null;
  fishType: FishType;
  returns?: Array<{
    sacksReturned: number;
    cratesReturned: number;
    basketsReturned: number;
  }>;
};

export default function GoodsPage() {
  const params = useParams();
  const locale = params.locale as string;
  const isBn = locale === "bn";

  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [beparis, setBeparis] = useState<Owner[]>([]);
  const [paikars, setPaikars] = useState<Owner[]>([]);
  const [fishTypes, setFishTypes] = useState<FishType[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [returnSaving, setReturnSaving] = useState(false);
  const [deleteSavingId, setDeleteSavingId] = useState<string | null>(null);
  const [canDeleteGoods, setCanDeleteGoods] = useState(false);
  const [error, setError] = useState("");
  const [returnError, setReturnError] = useState("");
  const [selectedReceiptId, setSelectedReceiptId] = useState("");
  const [ownerSearch, setOwnerSearch] = useState("");
  const [fishSearch, setFishSearch] = useState("");
  const [ownerDropdownOpen, setOwnerDropdownOpen] = useState(false);
  const [fishDropdownOpen, setFishDropdownOpen] = useState(false);

  const [form, setForm] = useState({
    ownerType: "BEPARI",
    ownerId: "",
    fishTypeId: "",
    date: new Date().toISOString().slice(0, 10),
    sacksReceived: "0",
    cratesReceived: "0",
    basketsReceived: "0",
    weightKg: "",
  });

  const [returnForm, setReturnForm] = useState({
    sacksReturned: "0",
    cratesReturned: "0",
    basketsReturned: "0",
  });

  const t = {
    title: isBn ? "মাল গ্রহণ ও কন্টেইনার হিসাব" : "Goods Receipt & Container Tracking",
    subtitle: isBn ? "মালিকের পক্ষে গ্রহণ করা মাছ ও কন্টেইনারের হিসাব রাখুন" : "Record goods and containers held on behalf of their owners",
    add: isBn ? "নতুন মাল গ্রহণের তথ্য" : "Record New Goods Receipt",
    ownerType: isBn ? "মালিকের ধরন" : "Owner Type",
    bepari: isBn ? "পার্টি" : "Party",
    paikar: isBn ? "পাইকার / কাস্টমার" : "Paikar / Customer",
    owner: isBn ? "মালিক নির্বাচন করুন" : "Select Owner",
    fish: isBn ? "মাছের ধরন" : "Fish Type",
    date: isBn ? "গ্রহণের তারিখ" : "Receipt Date",
    sacks: isBn ? "বস্তা" : "Sacks",
    crates: isBn ? "কেরেট" : "Crates",
    baskets: isBn ? "টুকরি" : "Baskets",
    weight: isBn ? "ওজন (কেজি) — ঐচ্ছিক" : "Weight (kg) — Optional",
    save: isBn ? "মাল গ্রহণ সংরক্ষণ করুন" : "Save Goods Receipt",
    saving: isBn ? "সংরক্ষণ হচ্ছে..." : "Saving...",
    list: isBn ? "গ্রহণ করা মালের তালিকা" : "Goods Receipt History",
    empty: isBn ? "কোনো মাল গ্রহণের তথ্য নেই" : "No goods receipts found",
    loading: isBn ? "লোড হচ্ছে..." : "Loading...",
    success: isBn ? "মাল গ্রহণের তথ্য সংরক্ষিত হয়েছে" : "Goods receipt recorded successfully",
    failed: isBn ? "তথ্য সংরক্ষণ করা যায়নি" : "Could not save goods receipt",
    ownerRequired: isBn ? "মালিক নির্বাচন করুন" : "Select an owner",
    fishRequired: isBn ? "মাছ নির্বাচন করুন" : "Select a fish type",
    containers: isBn ? "গ্রহণ করা কন্টেইনার" : "Containers Received",
    weightLabel: isBn ? "ওজন" : "Weight",
    held: isBn ? "বর্তমানে রাখা" : "Currently Held",
    note: isBn ? "মাছের মালিকানা মালিকের কাছেই থাকবে; এটি TKB-এর নিজস্ব স্টক নয়।" : "Goods remain the owner's property; they are not TKB-owned inventory.",
    return: isBn ? "কন্টেইনার ফেরত" : "Return Containers",
    returnTitle: isBn ? "ফেরত দেওয়া কন্টেইনারের সংখ্যা" : "Returned Container Quantities",
    saveReturn: isBn ? "ফেরত সংরক্ষণ করুন" : "Save Return",
    cancel: isBn ? "বাতিল" : "Cancel",
    returnSuccess: isBn ? "কন্টেইনার ফেরত সংরক্ষিত হয়েছে" : "Container return recorded",
    returnFailed: isBn ? "ফেরত সংরক্ষণ করা যায়নি" : "Could not record container return",
    action: isBn ? "কার্যক্রম" : "Action",
    noContainers: isBn ? "ফেরত দেওয়ার মতো কন্টেইনার নেই" : "No containers available to return",
    delete: isBn ? "রেকর্ড ডিলিট" : "Delete Record",
    deleting: isBn ? "ডিলিট হচ্ছে..." : "Deleting...",
    deleteConfirm: isBn ? "আপনি কি এই মাল গ্রহণের রেকর্ডটি ডিলিট করতে চান? কন্টেইনার ফেরতের ইতিহাস থাকলে এটি ডিলিট করা যাবে না।" : "Delete this goods receipt? Receipts with container return history cannot be deleted.",
    deleteSuccess: isBn ? "রেকর্ড সফলভাবে ডিলিট হয়েছে" : "Goods receipt deleted successfully",
    deleteFailed: isBn ? "রেকর্ড ডিলিট করা যায়নি" : "Could not delete goods receipt",
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    setCanDeleteGoods(false);

    try {
      const [goodsRes, bepariRes, paikarRes, fishRes] = await Promise.all([
        fetch(`/${locale}/api/goods`),
        fetch(`/${locale}/api/beparis`),
        fetch(`/${locale}/api/paikars`),
        fetch(`/${locale}/api/fish-types`),
      ]);

      if (![goodsRes, bepariRes, paikarRes, fishRes].every((r) => r.ok)) {
        throw new Error(t.failed);
      }

      setCanDeleteGoods(
        goodsRes.headers.get("X-Can-Delete-Goods") === "true"
      );

      const [goods, bepariData, paikarData, fishData] = await Promise.all([
        goodsRes.json(),
        bepariRes.json(),
        paikarRes.json(),
        fishRes.json(),
      ]);

      setReceipts(Array.isArray(goods) ? goods : []);
      setBeparis(Array.isArray(bepariData) ? bepariData : bepariData.beparis ?? []);
      setPaikars(Array.isArray(paikarData) ? paikarData : paikarData.paikars ?? []);
      setFishTypes(Array.isArray(fishData) ? fishData : []);
    } catch {
      setError(t.failed);
    } finally {
      setLoading(false);
    }
  }, [locale, t.failed]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadData]);

  const ownerAutocompleteRef = useRef<HTMLDivElement>(null);
  const fishAutocompleteRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: PointerEvent) {
      const target = event.target as Node;

      if (
        ownerAutocompleteRef.current &&
        !ownerAutocompleteRef.current.contains(target)
      ) {
        setOwnerDropdownOpen(false);
      }

      if (
        fishAutocompleteRef.current &&
        !fishAutocompleteRef.current.contains(target)
      ) {
        setFishDropdownOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleOutsideClick, true);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick, true);
    };
  }, []);
  const owners = form.ownerType === "BEPARI" ? beparis : paikars;
  const filteredOwners = owners.filter((owner) =>
    owner.name.toLocaleLowerCase().includes(ownerSearch.trim().toLocaleLowerCase())
  );
  const filteredFishTypes = fishTypes.filter((fish) =>
    fish.name.toLocaleLowerCase().includes(fishSearch.trim().toLocaleLowerCase())
  );

  function updateForm(field: string, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function getHeld(receipt: Receipt) {
    const returned = (receipt.returns || []).reduce(
      (sum, item) => ({
        sacks: sum.sacks + item.sacksReturned,
        crates: sum.crates + item.cratesReturned,
        baskets: sum.baskets + item.basketsReturned,
      }),
      { sacks: 0, crates: 0, baskets: 0 }
    );

    return {
      sacks: receipt.sacksReceived - returned.sacks,
      crates: receipt.cratesReceived - returned.crates,
      baskets: receipt.basketsReceived - returned.baskets,
    };
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!form.ownerId) {
      setError(t.ownerRequired);
      return;
    }

    if (!form.fishTypeId) {
      setError(t.fishRequired);
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(`/${locale}/api/goods`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || t.failed);
      }

      setForm((current) => ({
        ...current,
        ownerId: "",
        fishTypeId: "",
        sacksReceived: "0",
        cratesReceived: "0",
        basketsReceived: "0",
        weightKg: "",
      }));

      setOwnerSearch("");
      setFishSearch("");
      await loadData();
      alert(t.success);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.failed);
    } finally {
      setSaving(false);
    }
  }

  async function handleReturn(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setReturnError("");

    if (!selectedReceiptId) return;

    const selected = receipts.find((item) => item.id === selectedReceiptId);
    if (!selected) return;

    const held = getHeld(selected);
    const requested = {
      sacks: Number(returnForm.sacksReturned),
      crates: Number(returnForm.cratesReturned),
      baskets: Number(returnForm.basketsReturned),
    };

    if (
      requested.sacks > held.sacks ||
      requested.crates > held.crates ||
      requested.baskets > held.baskets ||
      requested.sacks + requested.crates + requested.baskets <= 0
    ) {
      setReturnError(t.returnFailed);
      return;
    }

    setReturnSaving(true);

    try {
      const response = await fetch(
        `/${locale}/api/goods/${selectedReceiptId}/returns`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(returnForm),
        }
      );

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || t.returnFailed);
      }

      setSelectedReceiptId("");
      setReturnForm({
        sacksReturned: "0",
        cratesReturned: "0",
        basketsReturned: "0",
      });

      await loadData();
      alert(t.returnSuccess);
    } catch (err) {
      setReturnError(err instanceof Error ? err.message : t.returnFailed);
    } finally {
      setReturnSaving(false);
    }
  }

  async function handleDeleteReceipt(receiptId: string) {
    const confirmed = window.confirm(t.deleteConfirm);
    if (!confirmed) return;

    setDeleteSavingId(receiptId);
    setError("");

    try {
      const response = await fetch(`/${locale}/api/goods/${receiptId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || t.deleteFailed);
      }

      if (selectedReceiptId === receiptId) {
        setSelectedReceiptId("");
      }

      await loadData();
      alert(t.deleteSuccess);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.deleteFailed);
    } finally {
      setDeleteSavingId(null);
    }
  }
  const inputClass =
    "w-full rounded-lg border border-[#e7e1d5] bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-[#c49a45] focus:ring-2 focus:ring-[#f3ead6]";

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
      <section className="min-w-0 flex-1 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#17243a]">{t.title}</h1>
            <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
          </div>
          <div className="flex gap-2">
            <Link href="/bn/goods" className={`rounded-lg border px-4 py-2 text-sm ${isBn ? "bg-[#17243a] text-white" : "bg-white"}`}>বাংলা</Link>
            <Link href="/en/goods" className={`rounded-lg border px-4 py-2 text-sm ${!isBn ? "bg-[#17243a] text-white" : "bg-white"}`}>English</Link>
          </div>
        </header>

        <div className="rounded-lg border border-[#e7d6ae] bg-[#fbf7ed] p-4 text-sm text-[#765b27]">
          {t.note}
        </div>

        <section className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-[#17243a]">{t.add}</h2>

          <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
            <select className={inputClass} value={form.ownerType} onChange={(e) => setForm((current) => ({ ...current, ownerType: e.target.value, ownerId: "" }))}>
              <option value="BEPARI">{t.bepari}</option>
              <option value="PAIKAR">{t.paikar}</option>
            </select>

                        <div ref={ownerAutocompleteRef} className="relative">
              <input
                className={inputClass}
                value={ownerSearch}
                placeholder={isBn ? "পাইকার / মালিকের নাম লিখুন..." : "Type owner name..."}
                onChange={(e) => {
                  setOwnerSearch(e.target.value);
                  updateForm("ownerId", "");
                  setOwnerDropdownOpen(true);
                }}
                onFocus={() => setOwnerDropdownOpen(true)}
                autoComplete="off"
                required={!form.ownerId}
              />
              {ownerDropdownOpen && (
                <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-[#e7e1d5] bg-white shadow-lg">
                  {filteredOwners.length ? filteredOwners.map((owner) => (
                    <button
                      key={owner.id}
                      type="button"
                      className="block w-full px-4 py-3 text-left text-sm hover:bg-[#f7f5ef]"
                      onClick={() => {
                        updateForm("ownerId", owner.id);
                        setOwnerSearch(owner.name);
                        setOwnerDropdownOpen(false);
                      }}
                    >
                      {owner.name}
                    </button>
                  )) : (
                    <p className="px-4 py-3 text-sm text-slate-500">
                      {isBn ? "কোনো নাম পাওয়া যায়নি" : "No matching names"}
                    </p>
                  )}
                </div>
              )}
            </div>

                        <div ref={fishAutocompleteRef} className="relative">
              <input
                className={inputClass}
                value={fishSearch}
                placeholder={isBn ? "মাছের নাম লিখুন..." : "Type fish name..."}
                onChange={(e) => {
                  setFishSearch(e.target.value);
                  updateForm("fishTypeId", "");
                  setFishDropdownOpen(true);
                }}
                onFocus={() => setFishDropdownOpen(true)}
                autoComplete="off"
                required={!form.fishTypeId}
              />
              {fishDropdownOpen && (
                <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-[#e7e1d5] bg-white shadow-lg">
                  {filteredFishTypes.length ? filteredFishTypes.map((fish) => (
                    <button
                      key={fish.id}
                      type="button"
                      className="block w-full px-4 py-3 text-left text-sm hover:bg-[#f7f5ef]"
                      onClick={() => {
                        updateForm("fishTypeId", fish.id);
                        setFishSearch(fish.name);
                        setFishDropdownOpen(false);
                      }}
                    >
                      {fish.name}
                    </button>
                  )) : (
                    <p className="px-4 py-3 text-sm text-slate-500">
                      {isBn ? "কোনো মাছ পাওয়া যায়নি" : "No matching fish types"}
                    </p>
                  )}
                </div>
              )}
            </div>

            <input className={inputClass} type="date" value={form.date} onChange={(e) => updateForm("date", e.target.value)} required />

            <div>
              <label className="mb-1 block text-sm text-slate-600">{t.sacks}</label>
              <input className={inputClass} type="number" min="0" step="1" value={form.sacksReceived} onChange={(e) => updateForm("sacksReceived", e.target.value)} />
            </div>

            <div>
              <label className="mb-1 block text-sm text-slate-600">{t.crates}</label>
              <input className={inputClass} type="number" min="0" step="1" value={form.cratesReceived} onChange={(e) => updateForm("cratesReceived", e.target.value)} />
            </div>

            <div>
              <label className="mb-1 block text-sm text-slate-600">{t.baskets}</label>
              <input className={inputClass} type="number" min="0" step="1" value={form.basketsReceived} onChange={(e) => updateForm("basketsReceived", e.target.value)} />
            </div>

            <div>
              <label className="mb-1 block text-sm text-slate-600">{t.weight}</label>
              <input className={inputClass} type="number" min="0" step="0.01" value={form.weightKg} onChange={(e) => updateForm("weightKg", e.target.value)} />
            </div>

            <button type="submit" disabled={saving} className="rounded-lg bg-[#17243a] px-5 py-3 text-sm font-semibold text-white hover:bg-[#243650] disabled:opacity-50 md:col-span-2">
              {saving ? t.saving : t.save}
            </button>
          </form>

          {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        </section>

        <section className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-[#17243a]">{t.list}</h2>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">{t.loading}</p>
          ) : receipts.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">{t.empty}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-[#f7f5ef] text-slate-500">
                  <tr>
                    <th className="p-3">{t.date}</th>
                    <th className="p-3">{t.owner}</th>
                    <th className="p-3">{t.fish}</th>
                    <th className="p-3">{t.containers}</th>
                    <th className="p-3">{t.held}</th>
                    <th className="p-3">{t.weightLabel}</th>
                    <th className="p-3">{t.action}</th>
                  </tr>
                </thead>
                <tbody>
                  {receipts.map((receipt) => {
                    const held = getHeld(receipt);
                    const hasContainers = held.sacks + held.crates + held.baskets > 0;

                    return (
                      <tr key={receipt.id} className="border-b border-[#eee9df]">
                        <td className="p-3">{new Date(receipt.receivedAt).toLocaleDateString(isBn ? "bn-BD" : "en-GB")}</td>
                        <td className="p-3">
                          <div className="font-medium text-[#17243a]">{receipt.bepari?.name || receipt.paikar?.name || "—"}</div>
                          <div className="text-xs text-slate-500">{receipt.ownerType === "BEPARI" ? t.bepari : t.paikar}</div>
                        </td>
                        <td className="p-3">{receipt.fishType.name}</td>
                        <td className="p-3">{receipt.sacksReceived} {t.sacks}, {receipt.cratesReceived} {t.crates}, {receipt.basketsReceived} {t.baskets}</td>
                        <td className="p-3 font-medium">{held.sacks} {t.sacks}, {held.crates} {t.crates}, {held.baskets} {t.baskets}</td>
                        <td className="p-3">{receipt.weightKg == null ? "—" : `${receipt.weightKg} kg`}</td>
                        <td className="p-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={!hasContainers}
                              onClick={() => {
                                setSelectedReceiptId(receipt.id);
                                setReturnError("");
                                setReturnForm({ sacksReturned: "0", cratesReturned: "0", basketsReturned: "0" });
                                window.setTimeout(() => {
                                  document.getElementById("container-return-form")?.scrollIntoView({
                                    behavior: "smooth",
                                    block: "center",
                                  });
                                }, 150);
                              }}
                              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#c49a45] bg-[#fffdf8] px-3 py-2 text-xs font-semibold text-[#8a692d] shadow-sm transition hover:border-[#a98235] hover:bg-[#fbf3df] hover:shadow disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <PackageCheck size={15} />
                              {hasContainers ? t.return : t.noContainers}
                            </button>

                            {canDeleteGoods && (
                              <button
                                type="button"
                                disabled={deleteSavingId === receipt.id}
                                onClick={() => handleDeleteReceipt(receipt.id)}
                                className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 shadow-sm transition hover:border-red-300 hover:bg-red-50 hover:shadow disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <Trash2 size={15} />
                                {deleteSavingId === receipt.id ? t.deleting : t.delete}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {selectedReceiptId && (() => {
          const receipt = receipts.find((item) => item.id === selectedReceiptId);
          if (!receipt) return null;
          const held = getHeld(receipt);

          return (
            <section id="container-return-form" className="rounded-xl border border-[#e7d6ae] bg-white p-5 shadow-sm">
              <h2 className="mb-2 text-lg font-semibold text-[#17243a]">{t.returnTitle}</h2>
              <p className="mb-4 text-sm text-slate-500">
                {receipt.bepari?.name || receipt.paikar?.name} — {receipt.fishType.name}
              </p>

              <div className="mb-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-[#f7f5ef] p-3 text-sm">{t.sacks}: <strong>{held.sacks}</strong></div>
                <div className="rounded-lg bg-[#f7f5ef] p-3 text-sm">{t.crates}: <strong>{held.crates}</strong></div>
                <div className="rounded-lg bg-[#f7f5ef] p-3 text-sm">{t.baskets}: <strong>{held.baskets}</strong></div>
              </div>

              <form onSubmit={handleReturn} className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-sm text-slate-600">{t.sacks}</label>
                  <input className={inputClass} type="number" min="0" max={held.sacks} step="1" value={returnForm.sacksReturned} onChange={(e) => setReturnForm({ ...returnForm, sacksReturned: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-sm text-slate-600">{t.crates}</label>
                  <input className={inputClass} type="number" min="0" max={held.crates} step="1" value={returnForm.cratesReturned} onChange={(e) => setReturnForm({ ...returnForm, cratesReturned: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-sm text-slate-600">{t.baskets}</label>
                  <input className={inputClass} type="number" min="0" max={held.baskets} step="1" value={returnForm.basketsReturned} onChange={(e) => setReturnForm({ ...returnForm, basketsReturned: e.target.value })} />
                </div>

                {returnError && <p className="text-sm text-red-600 sm:col-span-3">{returnError}</p>}

                <div className="flex gap-3 sm:col-span-3">
                  <button type="submit" disabled={returnSaving} className="rounded-lg bg-[#17243a] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                    {returnSaving ? t.saving : t.saveReturn}
                  </button>
                  <button type="button" onClick={() => setSelectedReceiptId("")} className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-700">
                    {t.cancel}
                  </button>
                </div>
              </form>
            </section>
          );
        })()}
      </div>
      </section>
    </main>
  );
}
