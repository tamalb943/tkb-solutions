"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import AppSidebar from "@/components/layout/app-sidebar";
import SearchableSelect from "@/components/ui/searchable-select";

type Entry = {
  id: string;
  entryDate: string;
  entryType: "DEPOSIT" | "WITHDRAWAL";
  amount: string | number;
  description: string;
  reference: string | null;
  transferGroupId: string | null;
  isCleared: boolean;
  isCheque?: boolean;
  createdBy?: { name: string } | null;
};

type BankData = {
  openingBalance: number;
  baseOpeningBankBalance: number;
  deposits: number;
  withdrawals: number;
  closingBalance: number;
  entries: Entry[];
  adminAdjustmentEntries?: Entry[];
};


type BankAccountRecord = {
  id: string;
  accountName: string;
  accountNumber: string;
  bankName: string;
  branchName: string;
  bepariId: string | null;
  paikarId: string | null;
  bepari: { id: string; name: string } | null;
  paikar: { id: string; name: string } | null;
};

type BankOwner = {
  id: string;
  name: string;
};
export default function BankbookPage() {
  const params = useParams();
  const locale = params.locale as string;
  const isBn = locale === "bn";
  const [data, setData] = useState<BankData | null>(null);
  const [permissions, setPermissions] = useState({
    canAddBankDeposit: false,
    canAddBankWithdrawal: false,
    canEditBankbook: false,
    canDeleteBankbook: false,
    canClearBankCheques: false,
  });
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clearingId, setClearingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [from, setFrom] = useState(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }));
  const [to, setTo] = useState(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }));
  const [entryType, setEntryType] = useState<"DEPOSIT" | "WITHDRAWAL">("DEPOSIT");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [entryDate, setEntryDate] = useState(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }));
  const [reference, setReference] = useState("");
  const [linkCashbook, setLinkCashbook] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [openingAmount, setOpeningAmount] = useState("");
  const [openingReason, setOpeningReason] = useState("");
  const [bankAccounts, setBankAccounts] = useState<BankAccountRecord[]>([]);
  const [bankOwners, setBankOwners] = useState<{ beparis: BankOwner[]; paikars: BankOwner[] }>({
    beparis: [],
    paikars: [],
  });
  const [bankAccountsVisible, setBankAccountsVisible] = useState(false);
  const [bankAccountsLoading, setBankAccountsLoading] = useState(true);
  const [bankAccountSaving, setBankAccountSaving] = useState(false);
  const [bankAccountError, setBankAccountError] = useState("");
  const [bankAccountMessage, setBankAccountMessage] = useState("");
  const [bankAccountEditing, setBankAccountEditing] = useState<string | null>(null);
  const [ownerType, setOwnerType] = useState<"BEPARI" | "PAIKAR">("BEPARI");
  const [ownerId, setOwnerId] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [bankName, setBankName] = useState("");
  const [branchName, setBranchName] = useState("");


  const t = {
    title: isBn ? "ব্যাংকবুক" : "Bankbook",
    subtitle: isBn ? "ব্যাংক জমা ও উত্তোলনের হিসাব" : "Manage bank deposits and withdrawals",
    opening: isBn ? "প্রারম্ভিক ব্যালেন্স" : "Opening Balance",
    current: isBn ? "বর্তমান ব্যালেন্স" : "Current Balance",
    deposits: isBn ? "মোট জমা" : "Total Deposits",
    withdrawals: isBn ? "মোট উত্তোলন" : "Total Withdrawals",
    add: isBn ? "লেনদেন যোগ করুন" : "Add Transaction",
    deposit: isBn ? "জমা" : "Deposit",
    withdrawal: isBn ? "উত্তোলন" : "Withdrawal",
    amount: isBn ? "টাকার পরিমাণ" : "Amount",
    date: isBn ? "তারিখ" : "Date",
    description: isBn ? "বিবরণ (ঐচ্ছিক)" : "Description (optional)",
    reference: isBn ? "রেফারেন্স (ঐচ্ছিক)" : "Reference (optional)",
    linked: isBn ? "ক্যাশবুকের সঙ্গে যুক্ত করুন" : "Link with Cashbook",
    save: isBn ? "সংরক্ষণ করুন" : "Save Transaction",
    update: isBn ? "আপডেট করুন" : "Update Transaction",
    history: isBn ? "লেনদেনের তালিকা" : "Transaction History",
    from: isBn ? "শুরুর তারিখ" : "From",
    to: isBn ? "শেষ তারিখ" : "To",
    search: isBn ? "খুঁজুন" : "Search",
    type: isBn ? "ধরন" : "Type",
    action: isBn ? "অ্যাকশন" : "Actions",
    empty: isBn ? "কোনো লেনদেন পাওয়া যায়নি" : "No transactions found",
    loading: isBn ? "লোড হচ্ছে..." : "Loading...",
    openingSettings: isBn ? "প্রারম্ভিক ব্যাংক ব্যালেন্স সেট করুন" : "Adjust Current Bank Balance",
    reason: isBn ? "পরিবর্তনের কারণ" : "Reason for change",
    openingSave: isBn ? "ব্যালেন্স সংরক্ষণ করুন" : "Adjust to Target Balance",
    edit: isBn ? "সম্পাদনা" : "Edit",
    delete: isBn ? "মুছুন" : "Delete",
    cancel: isBn ? "বাতিল" : "Cancel",
    success: isBn ? "সফলভাবে সংরক্ষিত হয়েছে" : "Saved successfully",
    failed: isBn ? "সংরক্ষণ করা যায়নি" : "Unable to save",
    confirm: isBn ? "এই লেনদেন মুছে ফেলবেন?" : "Delete this transaction?",
    pendingCheque: isBn ? "চেক ক্লিয়ার হয়নি" : "Cheque pending",
    clearedCheque: isBn ? "চেক ক্লিয়ার হয়েছে" : "Cheque cleared",
    clearCheque: isBn ? "চেক ক্লিয়ার করুন" : "Clear cheque",
    clearConfirm: isBn ? "আপনি কি এই চেকটি ক্লিয়ার করতে চান?" : "Confirm that this cheque has cleared the bank?",
  };

  const format = (value: number) =>
    Number(value || 0).toLocaleString(isBn ? "bn-BD" : "en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const loadData = useCallback(async () => {
    try {
      const response = await fetch(
        `/${locale}/api/bankbook?from=${from}&to=${to}`,
        { cache: "no-store" }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.failed);
      setData(result.data);
      setPermissions(result.permissions);
      setIsAdmin(result.userRole === "ADMIN");
      setOpeningAmount(String(result.data.baseOpeningBankBalance));
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failed);
    } finally {
      setLoading(false);
    }
  }, [locale, from, to, t.failed]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);
  const loadBankAccounts = useCallback(async () => {

    try {
      const response = await fetch(`/${locale}/api/bank-accounts`, {
        cache: "no-store",
      });
      const result = await response.json();

      if (response.status === 403) {
        setBankAccountsVisible(false);
        return;
      }

      if (!response.ok) {
        throw new Error(result.error || "Unable to load bank accounts.");
      }

      setBankAccountsVisible(true);
      setBankAccounts(result.data || []);
      setBankOwners(result.owners || { beparis: [], paikars: [] });
    } catch (error) {
      setBankAccountError(
        error instanceof Error ? error.message : "Unable to load bank accounts."
      );
    } finally {
      setBankAccountsLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    void Promise.resolve().then(loadBankAccounts);
  }, [loadBankAccounts]);


  async function saveEntry(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/${locale}/api/bankbook`, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editing ? { id: editing } : {}),
          entryType,
          amount,
          description,
          entryDate,
          reference,
          linkCashbook,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.failed);

      setMessage(t.success);
      setAmount("");
      setDescription("");
      setReference("");
      setEditing(null);
      setLinkCashbook(true);
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failed);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(entry: Entry) {
    setEditing(entry.id);
    setEntryType(entry.entryType);
    setAmount(String(entry.amount));
    setDescription(entry.description);
    setReference(entry.reference || "");
    setEntryDate(new Date(new Date(entry.entryDate).getTime() + 21600000).toISOString().slice(0, 10));
    setLinkCashbook(Boolean(entry.transferGroupId));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function deleteEntry(id: string) {
    if (!window.confirm(t.confirm)) return;
    setError("");
    try {
      const response = await fetch(`/${locale}/api/bankbook?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.failed);
      setMessage(t.success);
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failed);
    }
  }

  async function clearCheque(id: string) {
    if (!window.confirm(t.clearConfirm)) return;
    setClearingId(id);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/${locale}/api/bankbook`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear-cheque", id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.failed);
      setMessage(isBn ? "চেক সফলভাবে ক্লিয়ার করা হয়েছে" : "Cheque cleared successfully");
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failed);
    } finally {
      setClearingId(null);
    }
  }

  async function saveOpening(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/${locale}/api/bankbook`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          openingBankBalance: openingAmount,
          reason: openingReason,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.failed);
      setMessage(t.success);
      setOpeningReason("");
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failed);
    } finally {
      setSaving(false);
    }
  }


  const availableOwners = ownerType === "BEPARI"
    ? bankOwners.beparis
    : bankOwners.paikars;

  function resetBankAccountForm() {
    setBankAccountEditing(null);
    setOwnerType("BEPARI");
    setOwnerId("");
    setAccountName("");
    setAccountNumber("");
    setBankName("");
    setBranchName("");
  }

  function editBankAccount(account: BankAccountRecord) {
    setBankAccountEditing(account.id);
    setOwnerType(account.bepariId ? "BEPARI" : "PAIKAR");
    setOwnerId(account.bepariId || account.paikarId || "");
    setAccountName(account.accountName);
    setAccountNumber(account.accountNumber);
    setBankName(account.bankName);
    setBranchName(account.branchName);
    setBankAccountError("");
    setBankAccountMessage("");
  }

  async function saveBankAccount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!ownerId) {
      setBankAccountError(isBn ? "\u09AE\u09BE\u09B2\u09BF\u0995 \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09A8 \u0995\u09B0\u09C1\u09A8" : "Please select an owner.");
      return;
    }

    setBankAccountSaving(true);
    setBankAccountError("");
    setBankAccountMessage("");

    try {
      const response = await fetch(`/${locale}/api/bank-accounts`, {
        method: bankAccountEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(bankAccountEditing ? { id: bankAccountEditing } : {}),
          ownerType,
          ownerId,
          accountName,
          accountNumber,
          bankName,
          branchName,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to save bank account.");
      }

      setBankAccountMessage(
        isBn ? "\u09AC\u09CD\u09AF\u09BE\u0982\u0995 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09B8\u09AB\u09B2\u09AD\u09BE\u09AC\u09C7 \u09B8\u0982\u09B0\u0995\u09CD\u09B7\u09BF\u09A4" : "Bank account saved successfully."
      );

      resetBankAccountForm();
      await loadBankAccounts();
    } catch (error) {
      setBankAccountError(
        error instanceof Error ? error.message : "Unable to save bank account."
      );
    } finally {
      setBankAccountSaving(false);
    }
  }

  async function deleteBankAccount(id: string) {
    const confirmed = window.confirm(
      isBn
        ? "\u0986\u09AA\u09A8\u09BF \u0995\u09BF \u098F\u0987 \u09AC\u09CD\u09AF\u09BE\u0982\u0995 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F\u099F\u09BF \u09AE\u09C1\u099B\u09C7 \u09AB\u09C7\u09B2\u09A4\u09C7 \u099A\u09BE\u09A8?"
        : "Delete this bank account?"
    );

    if (!confirmed) return;

    setBankAccountError("");
    setBankAccountMessage("");

    try {
      const response = await fetch(
        `/${locale}/api/bank-accounts?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to delete bank account.");
      }

      setBankAccountMessage(
        isBn ? "\u09AC\u09CD\u09AF\u09BE\u0982\u0995 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09AE\u09C1\u099B\u09C7 \u09AB\u09C7\u09B2\u09BE \u09B9\u09DF\u09C7\u099B\u09C7" : "Bank account deleted."
      );

      if (bankAccountEditing === id) resetBankAccountForm();

      await loadBankAccounts();
    } catch (error) {
      setBankAccountError(
        error instanceof Error ? error.message : "Unable to delete bank account."
      );
    }
  }
  const canEdit = isAdmin || permissions.canEditBankbook;
  const canDelete = isAdmin || permissions.canDeleteBankbook;
  const canAdd = isAdmin || permissions.canAddBankDeposit || permissions.canAddBankWithdrawal;

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
      <div className="min-w-0 flex-1 space-y-6 p-4 md:p-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{t.title}</h1>
            <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={`/${isBn ? "en" : "bn"}/bankbook`}
              className="rounded-lg border border-[#c49a45] bg-[#fbf5e8] px-4 py-2 text-sm font-semibold text-[#8b6423] hover:bg-[#f5ecd9]"
            >
              {isBn ? "English" : "বাংলা"}
            </a>
          </div>
        </header>

        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        {message && <div role="status" className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-700">{message}</div>}

        {data && (
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: t.opening, value: data.openingBalance, color: "text-[#17243a]" },
              { label: t.deposits, value: data.deposits, color: "text-emerald-700" },
              { label: t.withdrawals, value: data.withdrawals, color: "text-red-600" },
              { label: t.current, value: data.closingBalance, color: "text-blue-700" },
            ].map((card) => (
              <div key={card.label} className="rounded-2xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">{card.label}</p>
                <p className={`mt-3 text-2xl font-bold ${card.color}`}>৳ {format(card.value)}</p>
              </div>
            ))}
          </section>
        )}

        {canAdd && (
          <section className="rounded-2xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold">{editing ? t.update : t.add}</h2>
            <form onSubmit={saveEntry} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <label className="space-y-1 text-sm font-medium">
                {t.type}
                <select value={entryType} onChange={(e) => setEntryType(e.target.value as "DEPOSIT" | "WITHDRAWAL")} className="w-full rounded-lg border p-3">
                  {(isAdmin || permissions.canAddBankDeposit) && <option value="DEPOSIT">{t.deposit}</option>}
                  {(isAdmin || permissions.canAddBankWithdrawal) && <option value="WITHDRAWAL">{t.withdrawal}</option>}
                </select>
              </label>
              <label className="space-y-1 text-sm font-medium">
                {t.amount}
                <input required min="0.01" step="0.01" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-lg border p-3" />
              </label>
              <label className="space-y-1 text-sm font-medium">
                {t.date}
                <input required type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} className="w-full rounded-lg border p-3" />
              </label>
              <label className="space-y-1 text-sm font-medium">
                {t.description}
                <input value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border p-3" />
              </label>
              <label className="space-y-1 text-sm font-medium">
                {t.reference}
                <input value={reference} onChange={(e) => setReference(e.target.value)} className="w-full rounded-lg border p-3" />
              </label>
              <label className="flex items-center gap-2 self-end rounded-lg bg-slate-50 p-3 text-sm">
                <input type="checkbox" checked={linkCashbook} onChange={(e) => setLinkCashbook(e.target.checked)} disabled={!isAdmin} />
                {t.linked}
              </label>
              <div className="flex flex-wrap gap-2 md:col-span-2 xl:col-span-3">
                <button disabled={saving} className="rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white disabled:opacity-50">
                  {saving ? t.loading : editing ? t.update : t.save}
                </button>
                {editing && (
                  <button type="button" onClick={() => { setEditing(null); setAmount(""); setDescription(""); setReference(""); }} className="rounded-lg border px-5 py-3">
                    {t.cancel}
                  </button>
                )}
              </div>
            </form>
          </section>
        )}

        {isAdmin && (
          <section className="rounded-2xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold">{t.openingSettings}</h2>
            <form onSubmit={saveOpening} className="grid gap-3 md:grid-cols-3">
              <input required min="0" step="0.01" type="number" value={openingAmount} onChange={(e) => setOpeningAmount(e.target.value)} className="rounded-lg border p-3" />
              <input required value={openingReason} onChange={(e) => setOpeningReason(e.target.value)} placeholder={t.reason} className="rounded-lg border p-3" />
              <button disabled={saving} className="rounded-lg bg-slate-800 px-4 py-3 font-semibold text-white disabled:opacity-50">{t.openingSave}</button>
            </form>
          </section>
        )}

        <section className="rounded-2xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{t.history}</h2>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <label>{t.from} <input type="date" value={from} onChange={(e) => { setLoading(true); setFrom(e.target.value); }} className="rounded-lg border p-2" /></label>
              <label>{t.to} <input type="date" value={to} onChange={(e) => { setLoading(true); setTo(e.target.value); }} className="rounded-lg border p-2" /></label>
            </div>
          </div>

          {loading ? <p className="py-8 text-center text-slate-500">{t.loading}</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-3">{t.date}</th>
                    <th className="p-3">{t.type}</th>
                    <th className="p-3">{t.description}</th>
                    <th className="p-3 text-right">{t.amount}</th>
                    <th className="p-3">{t.action}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data?.entries.length ? data.entries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50">
                      <td className="p-3 whitespace-nowrap">{new Date(entry.entryDate).toLocaleDateString(isBn ? "bn-BD" : "en-GB", { timeZone: "Asia/Dhaka" })}</td>
                      <td className="p-3">
                        <span className={`rounded-full px-2 py-1 text-xs font-semibold ${entry.entryType === "DEPOSIT" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                          {entry.entryType === "DEPOSIT" ? t.deposit : t.withdrawal}
                        </span>
                      </td>
                      <td className="p-3">
                        {entry.description}
                        <div className="text-xs text-slate-400">{entry.createdBy?.name || ""}</div>
                        {entry.isCheque && (
                          <div className={`mt-1 text-xs font-semibold ${entry.isCleared ? "text-emerald-700" : "text-amber-700"}`}>
                            {entry.isCleared ? t.clearedCheque : t.pendingCheque}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-right font-semibold">৳ {format(Number(entry.amount))}</td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-2">
                          {entry.isCheque && !entry.isCleared && (isAdmin || permissions.canClearBankCheques) && (
                            <button
                              onClick={() => clearCheque(entry.id)}
                              disabled={clearingId === entry.id}
                              className="font-semibold text-emerald-700 hover:underline disabled:opacity-50"
                            >
                              {clearingId === entry.id ? t.loading : t.clearCheque}
                            </button>
                          )}
                          {canEdit && <button onClick={() => startEdit(entry)} className="text-blue-700 hover:underline">{t.edit}</button>}
                          {canDelete && <button onClick={() => deleteEntry(entry.id)} className="text-red-600 hover:underline">{t.delete}</button>}
                        </div>
                      </td>
                    </tr>
                  )) : <tr><td colSpan={5} className="p-8 text-center text-slate-500">{t.empty}</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {isAdmin && Boolean(data?.adminAdjustmentEntries?.length) && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
            <h2 className="mb-2 text-lg font-semibold text-amber-900">
              Historical adjustment records
            </h2>
            <p className="mb-4 text-sm text-amber-800">
              These legacy balance-adjustment records are excluded from normal Bankbook balances.
              Review each record before deleting it.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="bg-amber-100 text-amber-900">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Description</th>
                    <th className="p-3 text-right">Amount</th>
                    <th className="p-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-amber-200">
                  {data?.adminAdjustmentEntries?.map((entry) => (
                    <tr key={entry.id}>
                      <td className="p-3 whitespace-nowrap">
                        {new Date(entry.entryDate).toLocaleDateString(
                          isBn ? "bn-BD" : "en-GB",
                          { timeZone: "Asia/Dhaka" }
                        )}
                      </td>
                      <td className="p-3">
                        {entry.entryType === "DEPOSIT" ? t.deposit : t.withdrawal}
                      </td>
                      <td className="p-3">{entry.description}</td>
                      <td className="p-3 text-right font-semibold">
                        {format(Number(entry.amount))}
                      </td>
                      <td className="p-3">
                        <button
                          onClick={() => deleteEntry(entry.id)}
                          className="font-semibold text-red-700 hover:underline"
                        >
                          {t.delete}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {bankAccountsVisible && (
          <section className="rounded-2xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">
                  {isBn ? "\u09AC\u09CD\u09AF\u09BE\u0982\u0995 \u0986\u0995\u09BE\u0989\u09A8\u09CD\u099F\u09C7\u09B0 \u09A4\u09A5\u09CD\u09AF" : "Bank Details"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {isBn ? "\u09AC\u09C7\u09AA\u09BE\u09B0\u09BF \u0993 \u09AA\u09BE\u0987\u0995\u09BE\u09B0\u09A6\u09C7\u09B0 \u09AC\u09CD\u09AF\u09BE\u0982\u0995 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F" : "Bank accounts belonging to Beparis and Paikars"}
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-600">
                {bankAccounts.length} {isBn ? "\u099F\u09BF \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F" : "accounts"}
              </span>
            </div>

            {bankAccountError && (
              <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {bankAccountError}
              </div>
            )}

            {bankAccountMessage && (
              <div role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
                {bankAccountMessage}
              </div>
            )}

            {isAdmin && (
              <form onSubmit={saveBankAccount} className="mb-6 rounded-xl border border-[#e7e1d5] bg-[#fbfaf7] p-4">
                <h3 className="mb-4 font-semibold">
                  {bankAccountEditing
                    ? (isBn ? "\u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u098F\u09A1\u09BF\u099F \u0995\u09B0\u09C1\u09A8" : "Edit Bank Account")
                    : (isBn ? "\u09A8\u09A4\u09C1\u09A8 \u09AC\u09CD\u09AF\u09BE\u0982\u0995 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09AF\u09CB\u0997 \u0995\u09B0\u09C1\u09A8" : "Add Bank Account")}
                </h3>

                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <label className="space-y-1 text-sm font-medium">
                    {isBn ? "\u09AE\u09BE\u09B2\u09BF\u0995\u09C7\u09B0 \u09A7\u09B0\u09A8" : "Owner Type"}
                    <SearchableSelect
                      value={ownerType}
                      onChange={(value) => {
                        setOwnerType(value as "BEPARI" | "PAIKAR");
                        setOwnerId("");
                      }}
                      options={[
                        { value: "BEPARI", label: isBn ? "\u09AC\u09C7\u09AA\u09BE\u09B0\u09BF" : "Bepari" },
                        { value: "PAIKAR", label: isBn ? "\u09AA\u09BE\u0987\u0995\u09BE\u09B0" : "Paikar" },
                      ]}
                      placeholder={isBn ? "\u09AE\u09BE\u09B2\u09BF\u0995\u09C7\u09B0 \u09A7\u09B0\u09A8" : "Owner Type"}
                      searchPlaceholder={isBn ? "\u09A7\u09B0\u09A8 \u0996\u09C1\u0981\u099C\u09C1\u09A8..." : "Search owner type..."}
                      emptyMessage={isBn ? "\u0995\u09CB\u09A8\u09CB \u09A7\u09B0\u09A8 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF" : "No owner type found"}
                    />
                  </label>

                  <label className="space-y-1 text-sm font-medium">
                    {isBn ? "\u09AE\u09BE\u09B2\u09BF\u0995\u09C7\u09B0 \u09A8\u09BE\u09AE" : "Owner Name"}
                    <select
                      required
                      value={ownerId}
                      onChange={(e) => setOwnerId(e.target.value)}
                      className="w-full rounded-lg border bg-white p-3"
                    >
                      <option value="">{isBn ? "\u09AE\u09BE\u09B2\u09BF\u0995 \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09A8 \u0995\u09B0\u09C1\u09A8" : "Select owner"}</option>
                      {availableOwners.map((owner) => (
                        <option key={owner.id} value={owner.id}>{owner.name}</option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-sm font-medium">
                    {isBn ? "\u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F\u09C7\u09B0 \u09A8\u09BE\u09AE" : "Account Name"}
                    <input required maxLength={150} value={accountName} onChange={(e) => setAccountName(e.target.value)} className="w-full rounded-lg border p-3" />
                  </label>

                  <label className="space-y-1 text-sm font-medium">
                    {isBn ? "\u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09A8\u09AE\u09CD\u09AC\u09B0" : "Account Number"}
                    <input required maxLength={100} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} className="w-full rounded-lg border p-3" />
                  </label>

                  <label className="space-y-1 text-sm font-medium">
                    {isBn ? "\u09AC\u09CD\u09AF\u09BE\u0982\u0995\u09C7\u09B0 \u09A8\u09BE\u09AE" : "Bank Name"}
                    <input required maxLength={150} value={bankName} onChange={(e) => setBankName(e.target.value)} className="w-full rounded-lg border p-3" />
                  </label>

                  <label className="space-y-1 text-sm font-medium">
                    {isBn ? "\u09B6\u09BE\u0996\u09BE\u09B0 \u09A8\u09BE\u09AE" : "Branch Name"}
                    <input required maxLength={150} value={branchName} onChange={(e) => setBranchName(e.target.value)} className="w-full rounded-lg border p-3" />
                  </label>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={bankAccountSaving}
                    className="rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white disabled:opacity-50"
                  >
                    {bankAccountSaving
                      ? (isBn ? "\u09B8\u0982\u09B0\u0995\u09CD\u09B7\u09A3 \u09B9\u099A\u09CD\u099B\u09C7..." : "Saving...")
                      : (bankAccountEditing
                        ? (isBn ? "\u0986\u09AA\u09A1\u09C7\u099F \u0995\u09B0\u09C1\u09A8" : "Update Account")
                        : (isBn ? "\u09B8\u09C2\u09B0\u0995\u09CD\u09B7\u09BF\u09A4 \u0995\u09B0\u09C1\u09A8" : "Save Account"))}
                  </button>
                  {bankAccountEditing && (
                    <button type="button" onClick={resetBankAccountForm} className="rounded-lg border px-5 py-3">
                      {isBn ? "\u09AC\u09BE\u09A4\u09BF\u09B2" : "Cancel"}
                    </button>
                  )}
                </div>
              </form>
            )}

            {bankAccountsLoading ? (
              <p className="py-8 text-center text-slate-500">{t.loading}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left text-sm">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="p-3">{isBn ? "\u09A7\u09B0\u09A8" : "Type"}</th>
                      <th className="p-3">{isBn ? "\u09AE\u09BE\u09B2\u09BF\u0995" : "Owner"}</th>
                      <th className="p-3">{isBn ? "\u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F\u09C7\u09B0 \u09A8\u09BE\u09AE" : "Account Name"}</th>
                      <th className="p-3">{isBn ? "\u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09A8\u09AE\u09CD\u09AC\u09B0" : "Account Number"}</th>
                      <th className="p-3">{isBn ? "\u09AC\u09CD\u09AF\u09BE\u0982\u0995" : "Bank"}</th>
                      <th className="p-3">{isBn ? "\u09B6\u09BE\u0996\u09BE" : "Branch"}</th>
                      {isAdmin && <th className="p-3">{t.action}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {bankAccounts.length ? bankAccounts.map((account) => (
                      <tr key={account.id} className="hover:bg-slate-50">
                        <td className="p-3">{account.bepari ? (isBn ? "\u09AC\u09C7\u09AA\u09BE\u09B0\u09BF" : "Bepari") : (isBn ? "\u09AA\u09BE\u0987\u0995\u09BE\u09B0" : "Paikar")}</td>
                        <td className="p-3 font-medium">{account.bepari?.name || account.paikar?.name || "—"}</td>
                        <td className="p-3">{account.accountName}</td>
                        <td className="p-3 font-mono">{account.accountNumber}</td>
                        <td className="p-3">{account.bankName}</td>
                        <td className="p-3">{account.branchName}</td>
                        {isAdmin && (
                          <td className="p-3">
                            <div className="flex gap-3">
                              <button type="button" onClick={() => editBankAccount(account)} className="font-semibold text-blue-700 hover:underline">{t.edit}</button>
                              <button type="button" onClick={() => deleteBankAccount(account.id)} className="font-semibold text-red-600 hover:underline">{t.delete}</button>
                            </div>
                          </td>
                        )}
                      </tr>
                    )) : (
                      <tr>
                        <td colSpan={isAdmin ? 7 : 6} className="p-8 text-center text-slate-500">
                          {isBn ? "\u0995\u09CB\u09A8\u09CB \u09AC\u09CD\u09AF\u09BE\u0982\u0995 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09AF\u09CB\u0997 \u0995\u09B0\u09BE \u09B9\u09DF\u09A8\u09BF" : "No bank accounts added yet."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}