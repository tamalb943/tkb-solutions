"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "next-intl";
import AppSidebar from "@/components/layout/app-sidebar";

type Role = "MANAGEMENT" | "SALES" | "STAFF";

type StaffMember = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  canPerformDailyClosing: boolean;
  canAddBankDeposit: boolean;
  canAddBankWithdrawal: boolean;
  canEditBankbook: boolean;
  canDeleteBankbook: boolean;
  canClearBankCheques: boolean;
  canAddBeparis: boolean;
  canEditBeparis: boolean;
  canDeleteBeparis: boolean;
  canAddPaikars: boolean;
  canManageGoods: boolean;
  canAddSales: boolean;
  canEditSales: boolean;
  canDeleteSales: boolean;
  canCreateInvoices: boolean;
  canRecordPaikarPayments: boolean;
  canRecordBepariPayments: boolean;
  canDeletePaikarPayments: boolean;
  canEditPaikarPayments: boolean;
  canDeleteBepariPayments: boolean;
  canEditBepariPayments: boolean;
  canAddCashIncome: boolean;
  canAddCashExpense: boolean;
  canEditCashbook: boolean;
  canDeleteCashbook: boolean;
  createdAt: string;
};

const permissions = [
  { key: "canPerformDailyClosing", en: "Daily Closing", bn: "দৈনিক হিসাব বন্ধ" },
  { key: "canAddBankDeposit", en: "Add Bank Deposit", bn: "ব্যাংক জমা" },
  { key: "canAddBankWithdrawal", en: "Add Bank Withdrawal", bn: "ব্যাংক উত্তোলন" },
  { key: "canEditBankbook", en: "Edit Bankbook", bn: "ব্যাংকবুক সম্পাদনা" },
  { key: "canDeleteBankbook", en: "Delete Bankbook", bn: "ব্যাংকবুক মুছে ফেলা" },
  { key: "canClearBankCheques", en: "Clear Bank Cheques", bn: "চেক ক্লিয়ার করার অনুমতি" },
  { key: "canAddBeparis", en: "Add Parties", bn: "পার্টি যোগ করুন" },
  { key: "canEditBeparis", en: "Edit Parties", bn: "পার্টির তথ্য সম্পাদনা" },
  { key: "canDeleteBeparis", en: "Delete Parties", bn: "পার্টি মুছে ফেলুন" },
  { key: "canAddPaikars", en: "Add Paikars", bn: "পাইকার যোগ করুন" },
  { key: "canManageGoods", en: "Manage Goods", bn: "\u09AA\u09A3\u09CD\u09AF \u09AC\u09CD\u09AF\u09AC\u09B8\u09CD\u09A5\u09BE\u09AA\u09A8\u09BE" },
  { key: "canAddSales", en: "Add Sales", bn: "বিক্রয় যোগ করুন" },
  { key: "canEditSales", en: "Edit Sales", bn: "বিক্রয় সম্পাদনা" },
  { key: "canDeleteSales", en: "Delete Sales", bn: "\u09AC\u09BF\u0995\u09CD\u09B0\u09AF\u09BC \u09AE\u09C1\u099B\u09C7 \u09AB\u09C7\u09B2\u09C1\u09A8" },
  { key: "canCreateInvoices", en: "Create Invoices", bn: "চালান তৈরি করুন" },
  { key: "canRecordPaikarPayments", en: "Record Paikar Payments", bn: "পাইকারের পেমেন্ট নথিভুক্ত করুন" },
  { key: "canEditBepariPayments", en: "Edit Party Payments", bn: "Edit Party Payments" },
  { key: "canDeleteBepariPayments", en: "Delete Party Payments", bn: "Delete Party Payments" },
  { key: "canEditPaikarPayments", en: "Edit Paikar Payments", bn: "Edit Paikar Payments" },
  { key: "canDeletePaikarPayments", en: "Delete Paikar Payments", bn: "Delete Paikar Payments" },
  { key: "canRecordBepariPayments", en: "Record Party Payments", bn: "পার্টির পেমেন্ট নথিভুক্ত করুন" },
  { key: "canAddCashIncome", en: "Add Cash Income", bn: "নগদ আয় যোগ করুন" },
  { key: "canAddCashExpense", en: "Add Cash Expense", bn: "নগদ খরচ যোগ করুন" },
  { key: "canEditCashbook", en: "Edit Cashbook", bn: "নগদ খাতা সম্পাদনা" },
  { key: "canDeleteCashbook", en: "Delete Cashbook", bn: "নগদ খাতা মুছে ফেলুন" },] as const;

type PermissionKey = (typeof permissions)[number]["key"];

const permissionGroups = [
  {
    titleEn: "Daily Operations",
    titleBn: "দৈনিক কার্যক্রম",
    keys: ["canPerformDailyClosing"] as const,
  },
  {
    titleEn: "Banking & Bankbook",
    titleBn: "ব্যাংক ও ব্যাংকবুক",
    keys: [
      "canAddBankDeposit",
      "canAddBankWithdrawal",
      "canEditBankbook",
      "canDeleteBankbook",
      "canClearBankCheques",
    ] as const,
  },
  {
    titleEn: "Parties & Customers",
    titleBn: "পার্টি ও কাস্টমার",
    keys: [
      "canAddBeparis",
      "canEditBeparis",
      "canDeleteBeparis",
      "canAddPaikars",
    ] as const,
  },
  {
    titleEn: "Goods & Sales",
    titleBn: "মাল ও বিক্রয়",
    keys: [
      "canManageGoods",
      "canAddSales",
      "canEditSales",
      "canDeleteSales",
      "canCreateInvoices",
    ] as const,
  },
  {
    titleEn: "Payments",
    titleBn: "পেমেন্ট",
    keys: [
      "canRecordPaikarPayments",
      "canRecordBepariPayments",
      "canEditPaikarPayments",
      "canDeletePaikarPayments",
      "canEditBepariPayments",
      "canDeleteBepariPayments",
    ] as const,
  },
  {
    titleEn: "Cashbook",
    titleBn: "নগদ হিসাব",
    keys: [
      "canAddCashIncome",
      "canAddCashExpense",
      "canEditCashbook",
      "canDeleteCashbook",
    ] as const,
  },
] as const;

export default function StaffPage() {
  const locale = useLocale();
  const bn = locale === "bn";

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"MANAGEMENT" | "SALES">("SALES");

  const api = `/${locale}/api/staff`;

  const loadStaff = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(api, { cache: "no-store" });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to load staff.");
      }

      setStaff(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load staff.");
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void Promise.resolve().then(loadStaff);
  }, [loadStaff]);

  async function sendRequest(method: "POST" | "PATCH", body: Record<string, unknown>) {
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(api, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Request failed.");
      }

      setMessage(bn ? "পরিবর্তন সফলভাবে সংরক্ষিত হয়েছে।" : "Changes saved successfully.");
      await loadStaff();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function createStaff(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const success = await sendRequest("POST", {
      name,
      email,
      password,
      role,
    });

    if (success) {
      setName("");
      setEmail("");
      setPassword("");
      setRole("SALES");
    }
  }

  async function updateAccount(member: StaffMember, action: string, extra: Record<string, unknown> = {}) {
    await sendRequest("PATCH", {
      id: member.id,
      action,
      ...extra,
    });
  }

  async function deleteAccount(member: StaffMember) {
    const confirmed = window.confirm(
      bn
        ? `আপনি কি নিশ্চিতভাবে ${member.name}-এর অ্যাকাউন্ট মুছে ফেলতে চান? এই কাজটি আর ফিরিয়ে আনা যাবে না।`
        : `Permanently delete ${member.name}'s account? This action cannot be undone.`
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(api, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: member.id }),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to delete staff account.");
      }

      setStaff((current) => current.filter((item) => item.id !== member.id));
      setMessage(
        bn
          ? "কর্মীর অ্যাকাউন্ট সফলভাবে মুছে ফেলা হয়েছে।"
          : "Staff account deleted successfully."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete staff account.");
    } finally {
      setSaving(false);
    }
  }

  async function changeEmail(member: StaffMember) {
    const newEmail = window.prompt(
      bn ? "নতুন ইমেইল লিখুন:" : "Enter the new email:",
      member.email
    );

    if (newEmail && newEmail.trim() !== member.email) {
      await updateAccount(member, "update-email", { email: newEmail.trim() });
    }
  }

  async function resetPassword(member: StaffMember) {
    const newPassword = window.prompt(
      bn ? "নতুন পাসওয়ার্ড লিখুন (কমপক্ষে ৮ অক্ষর):" : "Enter new password (minimum 8 characters):"
    );

    if (newPassword) {
      await updateAccount(member, "reset-password", { password: newPassword });
    }
  }

  async function changeRole(member: StaffMember, newRole: "MANAGEMENT" | "SALES") {
    if (member.role === newRole) return;

    if (!window.confirm(bn ? "এই কর্মীর পদবি পরিবর্তন করবেন?" : "Change this staff member's role?")) {
      return;
    }

    await updateAccount(member, "update-role", { role: newRole });
  }

  async function togglePermission(member: StaffMember, key: PermissionKey) {
    await updateAccount(member, "update-permissions", {
      [key]: !member[key],
    });
  }

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
      <div className="min-w-0 flex-1 p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">
              {bn ? "কর্মী ব্যবস্থাপনা" : "Staff Management"}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {bn ? "কর্মীদের অ্যাকাউন্ট, পদবি ও অনুমতি নিয়ন্ত্রণ করুন।" : "Manage staff accounts, roles and permissions."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/${bn ? "en" : "bn"}/staff`}
              className="rounded-lg border border-[#c49a45] bg-white px-4 py-2 text-sm font-semibold text-[#17243a] hover:bg-[#fbf8f0]"
            >
              {bn ? "English" : "বাংলা"}
            </a>
          </div>
        </header>

        {error && (
          <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</div>
        )}
        {message && (
          <div className="rounded-lg bg-green-50 p-4 text-sm text-green-700">{message}</div>
        )}

        <section className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-bold">
            {bn ? "নতুন কর্মী অ্যাকাউন্ট তৈরি করুন" : "Create Staff Account"}
          </h2>

          <form onSubmit={createStaff} className="grid gap-4 md:grid-cols-2">
            <label className="text-sm font-medium">
              {bn ? "নাম" : "Full Name"}
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#e7e1d5] bg-white px-3 py-2.5 focus:border-[#c49a45] focus:outline-none focus:ring-2 focus:ring-[#c49a45]/20"
                placeholder="Staff name"
              />
            </label>

            <label className="text-sm font-medium">
              Email
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#e7e1d5] bg-white px-3 py-2.5 focus:border-[#c49a45] focus:outline-none focus:ring-2 focus:ring-[#c49a45]/20"
                placeholder="staff@example.com"
              />
            </label>

            <label className="text-sm font-medium">
              {bn ? "পাসওয়ার্ড" : "Password"}
              <input
                required
                type="password"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#e7e1d5] bg-white px-3 py-2.5 focus:border-[#c49a45] focus:outline-none focus:ring-2 focus:ring-[#c49a45]/20"
                placeholder="Minimum 8 characters"
              />
            </label>

            <label className="text-sm font-medium">
              {bn ? "কর্মীর পদবি" : "Staff Role"}
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as "MANAGEMENT" | "SALES")}
                className="mt-1 w-full rounded-lg border border-[#e7e1d5] bg-white px-3 py-2.5 focus:border-[#c49a45] focus:outline-none focus:ring-2 focus:ring-[#c49a45]/20"
              >
                <option value="SALES">{bn ? "বিক্রয় কর্মী" : "Sales Staff"}</option>
                <option value="MANAGEMENT">{bn ? "ব্যবস্থাপনা কর্মী" : "Management Staff"}</option>
              </select>
            </label>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#17243a] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? (bn ? "সংরক্ষণ হচ্ছে..." : "Saving...") : bn ? "অ্যাকাউন্ট তৈরি করুন" : "Create Account"}
              </button>
            </div>
          </form>
          <p className="mt-3 text-xs text-slate-500">
            {bn
              ? "শুধুমাত্র অ্যাডমিন পাসওয়ার্ড নির্ধারণ ও পরিবর্তন করতে পারবেন।"
              : "Only Admin can set or reset staff passwords."}
          </p>
        </section>

        <section className="overflow-hidden rounded-xl border border-[#e7e1d5] bg-white shadow-sm">
          <div className="border-b border-[#eee8dc] px-5 py-4">
            <h2 className="font-bold">{bn ? "কর্মীদের তালিকা" : "Staff Accounts"}</h2>
            <p className="mt-1 text-xs text-slate-500">
              {bn ? "মোট কর্মী" : "Total staff"}: {staff.length}
            </p>
          </div>

          {loading ? (
            <p className="p-8 text-center text-sm text-slate-500">{bn ? "লোড হচ্ছে..." : "Loading..."}</p>
          ) : staff.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              {bn ? "কোনো কর্মী অ্যাকাউন্ট পাওয়া যায়নি।" : "No staff accounts found."}
            </p>
          ) : (
            <div className="space-y-3 p-3 sm:p-4">
              {staff.map((member) => (
                <div key={member.id} className="space-y-5 rounded-xl border border-[#e7e1d5] bg-white p-4 shadow-sm transition duration-200 hover:border-[#d8c69f] hover:shadow-md sm:p-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                    <div>
                      <h3 className="font-bold">{member.name}</h3>
                      <p className="mt-1 break-all text-sm text-slate-500">{member.email}</p>
                      <div className="mt-2 flex flex-wrap gap-2 text-xs">
                        <span className={`rounded-full px-2 py-1 ${member.isActive ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                          {member.isActive ? (bn ? "সক্রিয়" : "Active") : (bn ? "নিষ্ক্রিয়" : "Inactive")}
                        </span>
                        <span className="rounded-full bg-blue-50 px-2 py-1 text-blue-700">
                          {member.role}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <button
                      disabled={saving}
                      onClick={() => updateAccount(member, "set-active", { isActive: !member.isActive })}
                      className={`rounded-lg border px-4 py-2.5 text-xs font-bold shadow-sm transition hover:shadow disabled:opacity-50 ${member.isActive ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100" : "border-green-200 bg-green-600 text-white hover:bg-green-700"}`}
                    >
                      {member.isActive
                        ? (bn ? "নিষ্ক্রিয় করুন" : "Deactivate")
                        : (bn ? "সক্রিয় করুন" : "Activate")}
                    </button>
                    <button
                      disabled={saving}
                      onClick={() => deleteAccount(member)}
                      className="rounded-lg border border-red-200 bg-white px-4 py-2.5 text-xs font-semibold text-red-600 shadow-sm transition hover:border-red-400 hover:bg-red-50 disabled:opacity-50"
                    >
                      {bn ? "অ্যাকাউন্ট মুছে ফেলুন" : "Delete Account"}
                    </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      disabled={saving}
                      onClick={() => changeEmail(member)}
                      className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#e7e1d5] bg-white px-4 py-2.5 text-xs font-semibold text-[#17243a] shadow-sm transition hover:border-[#c49a45] hover:bg-[#fbf8f0] disabled:opacity-50"
                    >
                      {bn ? "ইমেইল পরিবর্তন" : "Change Email"}
                    </button>
                    <button
                      disabled={saving}
                      onClick={() => resetPassword(member)}
                      className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#e7e1d5] bg-white px-4 py-2.5 text-xs font-semibold text-[#17243a] shadow-sm transition hover:border-[#c49a45] hover:bg-[#fbf8f0] disabled:opacity-50"
                    >
                      {bn ? "পাসওয়ার্ড পরিবর্তন" : "Reset Password"}
                    </button>
                    <select
                      value={member.role === "STAFF" ? "SALES" : member.role}
                      disabled={saving}
                      onChange={(e) => changeRole(member, e.target.value as "MANAGEMENT" | "SALES")}
                      className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#e7e1d5] bg-white px-4 py-2.5 text-xs font-semibold text-[#17243a] shadow-sm transition hover:border-[#c49a45] hover:bg-[#fbf8f0] disabled:opacity-50"
                    >
                      <option value="SALES">{bn ? "বিক্রয় কর্মী" : "Sales Staff"}</option>
                      <option value="MANAGEMENT">{bn ? "ব্যবস্থাপনা কর্মী" : "Management Staff"}</option>
                    </select>
                  </div>

                  {member.role === "MANAGEMENT" && (
                    <div className="space-y-4 rounded-xl border border-[#e7e1d5] bg-[#f8f9fb] p-4 sm:p-5">
                      <h4 className="mb-3 text-sm font-bold">
                        {bn ? "ব্যবস্থাপনা সংক্রান্ত অনুমতি" : "Management Permissions"}
                      </h4>
                      <div className="grid gap-3 xl:grid-cols-2">
                        {permissionGroups.map((group) => (
                          <div
                            key={group.titleEn}
                            className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4"
                          >
                            <h5 className="mb-3 border-b border-slate-100 pb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                              {bn ? group.titleBn : group.titleEn}
                            </h5>

                            <div className="grid gap-3 sm:grid-cols-2">
                              {group.keys.map((key) => {
                                const permission = permissions.find(
                                  (item) => item.key === key
                                );

                                if (!permission) return null;

                                const allowed = member[key];

                                return (
                                  <label
                                    key={key}
                                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm transition ${
                                      allowed
                                        ? "border-[#c49a45]/40 bg-[#fbf8f0]"
                                        : "border-slate-100 bg-slate-50 hover:bg-slate-100"
                                    } ${!member.isActive ? "cursor-not-allowed opacity-50" : ""}`}
                                  >
                                    <span className="min-w-0 text-slate-700">
                                      {bn ? permission.bn : permission.en}
                                    </span>

                                    <span className="relative inline-flex shrink-0 items-center">
                                      <input
                                        type="checkbox"
                                        checked={allowed}
                                        disabled={saving || !member.isActive}
                                        onChange={() => togglePermission(member, key)}
                                        className="peer sr-only"
                                      />
                                      <span
                                        className={`relative h-6 w-11 rounded-full transition-colors ${
                                          allowed ? "bg-[#b18a3e]" : "bg-slate-300"
                                        }`}
                                      >
                                        <span
                                          className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-transform ${
                                            allowed ? "translate-x-6" : "translate-x-1"
                                          }`}
                                        />
                                      </span>
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <p className="text-xs text-slate-500">
          {bn
            ? "শুধুমাত্র অ্যাডমিন কর্মীদের অ্যাকাউন্ট, ইমেইল, পাসওয়ার্ড, পদবি ও অনুমতি পরিবর্তন করতে পারবেন।"
            : "Only Admin can manage staff accounts, email, passwords, roles and permissions."}
        </p>
      </div>
      </div>
    </main>
  );
}