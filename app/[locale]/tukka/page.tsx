"use client";

import { useCallback, useEffect, useId, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import AppSidebar from "@/components/layout/app-sidebar";

type Person = { id: string; name: string };
type Fish = { id: string; name: string };
type BagInput = { weight: string; indicator: "B" | "P" | "K" | "H" | "T" };

type Sale = {
  id: string;
  totalKg: number | string;
  totalBostaWeight?: number | string;
  totalBostaPrice?: number | string;
  motBostarShongkha?: number | string;
  finalWeight?: number | string;
  finalTotalAmount?: number | string | null;
  ratePerKg?: number | string | null;
  grossAmount?: number | string | null;
  commissionAmount?: number | string | null;
  netPayable?: number | string | null;
 isComplete: boolean;
  paikar: Person;
  bepari: Person;
  fishType: Fish;
  bags: Array<{ id: string; bagNumber: number; weightKg: number | string; indicator?: string | null }>;
};

type DailyData = {
  id: string;
  date: string;
  isClosed: boolean;
  sales: Sale[];
} | null;

function localDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getBangladeshDate(dateString: string, isBn: boolean) {
  const date = new Date(`${dateString}T12:00:00`);
  const gregorianYear = date.getFullYear();

  const newYear = new Date(gregorianYear, 3, 14);
  const banglaYear =
    date >= newYear ? gregorianYear - 593 : gregorianYear - 594;

  const startYear =
    date >= newYear ? gregorianYear : gregorianYear - 1;

  const start = new Date(startYear, 3, 14);
  const dayNumber = Math.floor(
    (date.getTime() - start.getTime()) / 86400000
  );

  const nextGregorianYear = startYear + 1;
  const isLeapYear =
    (nextGregorianYear % 4 === 0 && nextGregorianYear % 100 !== 0) ||
    nextGregorianYear % 400 === 0;

  const months = [
    ["বৈশাখ", "Boishakh", 31],
    ["জ্যৈষ্ঠ", "Joishtho", 31],
    ["আষাঢ়", "Ashar", 31],
    ["শ্রাবণ", "Srabon", 31],
    ["ভাদ্র", "Bhadro", 31],
    ["আশ্বিন", "Ashwin", 31],
    ["কার্তিক", "Kartik", 30],
    ["অগ্রহায়ণ", "Agrahayan", 30],
    ["পৌষ", "Poush", 30],
    ["মাঘ", "Magh", 30],
    ["ফাল্গুন", "Falgun", isLeapYear ? 30 : 29],
    ["চৈত্র", "Chaitra", 30],
  ] as const;

  let remainingDays = dayNumber;

  for (const [bn, en, length] of months) {
    if (remainingDays < length) {
      const day = remainingDays + 1;
      const formatter = new Intl.NumberFormat("bn-BD");

      return isBn
        ? `${formatter.format(day)} ${bn} ${formatter.format(banglaYear)}`
        : `${day} ${en} ${banglaYear}`;
    }

    remainingDays -= length;
  }

  return "";
}
type SearchableOption = { id: string; name: string };

function SearchableDropdown({
  options,
  value,
  onChange,
  placeholder,
  inputClass,
  isBn,
}: {
  options: SearchableOption[];
  value: string;
  onChange: (id: string) => void;
  placeholder: string;
  inputClass: string;
  isBn: boolean;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const listboxId = useId();

  const selected = options.find((item) => item.id === value);
  const filtered = options.filter((item) =>
    item.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  );

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <input
        type="text"
        className={inputClass}
        value={query || selected?.name || ""}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        aria-autocomplete="list"
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          onChange("");
          setOpen(true);
        }}
      />

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-lg border border-[#e7e1d5] bg-white py-1 shadow-lg"
        >
          {filtered.length > 0 ? (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={item.id === value}
                className="block w-full px-3 py-2 text-left text-sm text-slate-800 hover:bg-amber-50 focus:bg-amber-50 focus:outline-none"
                onClick={() => {
                  onChange(item.id);
                  setQuery("");
                  setOpen(false);
                }}
              >
                {item.name}
              </button>
            ))
          ) : (
            <p className="px-3 py-2 text-sm text-slate-500">
              {isBn ? "কোনো মিল পাওয়া যায়নি" : "No matching results"}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function TukkaPage() {
  const params = useParams();
  const locale = params.locale as string;
  const isBn = locale === "bn";

  const [date, setDate] = useState(localDate());
  const [daily, setDaily] = useState<DailyData>(null);
  const [userRole, setUserRole] = useState<string>("");
  const [canAddSale, setCanAddSale] = useState(false);
  const [canEditSale, setCanEditSale] = useState(false);
  const [canDeleteSale, setCanDeleteSale] = useState(false);
  const [paikars, setPaikars] = useState<Person[]>([]);
  const [beparis, setBeparis] = useState<Person[]>([]);
  const [fishTypes, setFishTypes] = useState<Fish[]>([]);
  const [bags, setBags] = useState<BagInput[]>([{ weight: "", indicator: "B" }]);
  const [paikarId, setPaikarId] = useState("");
  const [bepariId, setBepariId] = useState("");
  const [fishTypeId, setFishTypeId] = useState("");
  const [rate, setRate] = useState("");
  const [totalBostaWeight, setTotalBostaWeight] = useState("0");
  const [totalBostaPrice, setTotalBostaPrice] = useState("0");
  const [motBostarShongkha, setMotBostarShongkha] = useState("0");
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const t = {
    title: isBn ? "দৈনিক টুকা ও বিক্রয়" : "Daily Sales",
    subtitle: isBn ? "প্রতিদিনের মাছ বিক্রির হিসাব লিখুন" : "Record daily fish sales",
    date: isBn ? "তারিখ" : "Date",
    add: isBn ? "নতুন বিক্রয় এন্ট্রি" : "New Sales Entry",
    customer: isBn ? "পাইকার / কাস্টমার" : "Customer / Paikar",
    supplier: isBn ? "পার্টি" : "Party / Supplier",
    fish: isBn ? "মাছের ধরন" : "Fish Type",
    bag: isBn ? "ওজন (কেজি)" : "Weight (kg)",
    addBag: isBn ? "আরেকটি বস্তা যোগ করুন" : "Add Another Bag",
    removeBag: isBn ? "বাদ দিন" : "Remove",
    rate: isBn ? "বিক্রয় দর / কেজি (ঐচ্ছিক)" : "Selling Rate / kg (Optional)",
    save: editingSale
      ? (isBn ? "পরিবর্তন সংরক্ষণ করুন" : "Update Sale")
      : (isBn ? "বিক্রয় সংরক্ষণ করুন" : "Save Sale"),
    edit: isBn ? "সম্পাদনা" : "Edit",
    print: isBn ? "প্রিন্ট" : "Print",
    delete: isBn ? "মুছে ফেলুন" : "Delete",
    deleteConfirm: isBn ? "আপনি কি এই সম্পূর্ণ বিক্রয়টি মুছে ফেলতে চান? এই কাজটি ফিরিয়ে আনা যাবে না।" : "Are you sure you want to delete this entire sale? This cannot be undone.",
    deleteSuccess: isBn ? "বিক্রয়টি সফলভাবে মুছে ফেলা হয়েছে।" : "Sale deleted successfully.",
    deleteFailed: isBn ? "বিক্রয়টি মুছে ফেলা যায়নি।" : "Could not delete sale.",
    cancelEdit: isBn ? "সম্পাদনা বাতিল" : "Cancel Edit",
    deductedWeight: isBn ? "বাদ দেওয়া বস্তার ওজন" : "Bosta Weight Deducted",
    netFishWeight: isBn ? "নিট মাছের ওজন" : "Net Fish Weight",
    saving: isBn ? "সংরক্ষণ হচ্ছে..." : "Saving...",
    history: isBn ? "আজকের বিক্রয় তালিকা" : "Daily Sales",
    totalKg: isBn ? "মোট বিক্রিত কেজি" : "Total Kg Sold",
    totalSales: isBn ? "মোট বিক্রয় মূল্য" : "Total Sales Value",
    commission: isBn ? "মোট কমিশন" : "Total Commission",
    pending: isBn ? "দর অপেক্ষমাণ" : "Rate Pending",
    complete: isBn ? "সম্পূর্ণ" : "Complete",
    incomplete: isBn ? "অসম্পূর্ণ" : "Incomplete",
    empty: isBn ? "আজকের কোনো বিক্রয় নেই" : "No sales recorded for this day",
    loading: isBn ? "লোড হচ্ছে..." : "Loading...",
    success: isBn ? "বিক্রয় সংরক্ষিত হয়েছে" : "Sale saved successfully",
    failed: isBn ? "বিক্রয় সংরক্ষণ করা যায়নি" : "Could not save sale",
    closed: isBn ? "এই দিনের টুক্কা বন্ধ করা হয়েছে" : "Sales for this date are closed",
    day: isBn ? "বার" : "Day",
    banglaDate: isBn ? "বাংলা তারিখ" : "Bangla Calendar Date",
    bags: isBn ? "ওজন" : "Weight",
    amount: isBn ? "মোট টাকা" : "Gross Amount",
    status: isBn ? "অবস্থা" : "Status",
    required: isBn ? "সব প্রয়োজনীয় তথ্য পূরণ করুন" : "Complete all required fields",
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const results = await Promise.allSettled([
        fetch(`/${locale}/api/tukka?date=${date}`),
        fetch(`/${locale}/api/paikars`),
        fetch(`/${locale}/api/beparis`),
        fetch(`/${locale}/api/fish-types`),
      ]);

      const readData = async (result: PromiseSettledResult<Response>) => {
        if (result.status !== "fulfilled" || !result.value.ok) {
          return null;
        }
        return result.value.json().catch(() => null);
      };

      const [dailyData, paikarData, bepariData, fishData] =
        await Promise.all(results.map(readData));

      setDaily(dailyData?.daily ?? null);
      setUserRole(dailyData?.userRole ?? "");
      setCanAddSale(dailyData?.permissions?.canAddSales === true);
      setCanEditSale(dailyData?.permissions?.canEditSales === true);
      setCanDeleteSale(dailyData?.permissions?.canDeleteSales === true);
      setPaikars(
        Array.isArray(paikarData) ? paikarData : paikarData?.paikars ?? []
      );
      setBeparis(
        Array.isArray(bepariData) ? bepariData : bepariData?.beparis ?? []
      );
      setFishTypes(Array.isArray(fishData) ? fishData : []);

      if (paikarData === null || bepariData === null) {
        setError(t.failed);
      }
    } catch {
      setError(t.failed);
    } finally {
      setLoading(false);
    }
  }, [locale, date, t.failed]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadData();
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [loadData]);

  async function submitSale(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!paikarId || !bepariId || !fishTypeId || bags.some((bag) => !bag.weight || Number(bag.weight) <= 0 || !["B", "P", "K", "H", "T"].includes(bag.indicator))) {
      setError(t.required);
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        editingSale
          ? `/${locale}/api/tukka/${editingSale.id}/rate`
          : `/${locale}/api/tukka`,
        {
        method: editingSale ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          paikarId,
          bepariId,
          fishTypeId,
          bags: bags.map((bag) => ({ weight: bag.weight, indicator: bag.indicator })),
          ratePerKg: rate,
          totalBostaWeight,
          totalBostaPrice,
          motBostarShongkha,
        }),
      });

      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || t.failed);

      setPaikarId("");
      setBepariId("");
      setFishTypeId("");
      setBags([{ weight: "", indicator: "B" }]);
      setRate("");
      setTotalBostaWeight("0");
      setTotalBostaPrice("0");
      setEditingSale(null);

      await loadData();
      alert(t.success);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.failed);
    } finally {
      setSaving(false);
    }
  }

  const canViewFinancial = userRole === "ADMIN" || userRole === "MANAGEMENT";
  const sales = daily?.sales ?? [];
  const pendingCount = sales.filter((sale) => !sale.isComplete).length;
  const totalKg = sales.reduce((sum, sale) => sum + Number(sale.finalWeight ?? sale.totalKg ?? 0), 0);
  const totalSales = sales.reduce((sum, sale) => sum + Number(sale.finalTotalAmount ?? sale.grossAmount ?? 0), 0);
  const totalCommission = sales.reduce((sum, sale) => sum + Number(sale.commissionAmount || 0), 0);

  const money = (value: number) =>
    `৳${value.toLocaleString(isBn ? "bn-BD" : "en-IN", { maximumFractionDigits: 2 })}`;

  const printSale = (sale: Sale) => {
    const popup = window.open("", "_blank", "width=850,height=950");

    if (!popup) {
      alert(isBn ? "প্রিন্ট উইন্ডো খুলতে পারেনি। Pop-up অনুমতি দিন।" : "Could not open print window. Allow pop-ups.");
      return;
    }

    const fmt = (value: number | string | null | undefined) =>
      Number(value ?? 0).toLocaleString(isBn ? "bn-BD" : "en-IN", {
        maximumFractionDigits: 2,
      });

    const safe = (value: string) =>
      value.replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

    const labels = isBn
      ? {
          title: "বিক্রয় রসিদ",
          date: "তারিখ",
          customer: "পাইকার / কাস্টমার",
          supplier: "বেপারী",
          fish: "মাছের ধরন",
          measured: "মোট বিক্রিত ওজন",
          deducted: "বাদ দেওয়া বস্তার ওজন",
          netWeight: "নিট মাছের ওজন",
          rate: "বিক্রয় দর / কেজি",
          fishAmount: "মাছের দাম",
          bostaPrice: "বস্তার দাম",
          total: "মোট টাকা",
          commission: "কমিশন",
          payable: "নিট পাওনা",
          signature: "গ্রহণকারীর স্বাক্ষর",
          business: "M/s Tapan Kumar Barua",
        }
      : {
          title: "Sales Receipt",
          date: "Date",
          customer: "Customer / Paikar",
          supplier: "Bepari",
          fish: "Fish Type",
          measured: "Total Measured Weight",
          deducted: "Bosta Weight Deducted",
          netWeight: "Net Fish Weight",
          rate: "Selling Rate / kg",
          fishAmount: "Fish Amount",
          bostaPrice: "Bosta Price",
          total: "Total Amount",
          commission: "Commission",
          payable: "Net Payable",
          signature: "Receiver's Signature",
          business: "M/s Tapan Kumar Barua",
        };

    const rows = [
      [labels.date, date],
      [labels.customer, sale.paikar.name],
      [labels.supplier, sale.bepari.name],
      [labels.fish, sale.fishType.name],
      [labels.measured, `${fmt(sale.totalKg)} ${isBn ? "কেজি" : "kg"}`],
      [labels.deducted, `${fmt(sale.totalBostaWeight)} ${isBn ? "কেজি" : "kg"}`],
      [labels.netWeight, `${fmt(sale.finalWeight ?? sale.totalKg)} ${isBn ? "কেজি" : "kg"}`],
      [labels.rate, sale.ratePerKg == null ? "—" : money(Number(sale.ratePerKg))],
      [labels.fishAmount, sale.grossAmount == null ? "—" : money(Number(sale.grossAmount))],
      [labels.bostaPrice, money(Number(sale.totalBostaPrice ?? 0))],
      [labels.total, sale.finalTotalAmount == null && sale.grossAmount == null
        ? "—" : money(Number(sale.finalTotalAmount ?? sale.grossAmount))],
      [labels.commission, sale.commissionAmount == null ? "—" : money(Number(sale.commissionAmount))],
      [labels.payable, sale.netPayable == null ? "—" : money(Number(sale.netPayable))],
    ];

    const tableRows = rows.map(([label, value]) =>
      `<tr><th>${safe(label)}</th><td>${safe(String(value))}</td></tr>`
    ).join("");

    popup.document.write(`
      <!DOCTYPE html>
      <html lang="${isBn ? "bn" : "en"}">
      <head>
        <meta charset="UTF-8">
        <title>${safe(labels.title)}</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            color: #14243a;
            padding: 35px;
            max-width: 750px;
            margin: auto;
          }
          h1, h2 { text-align: center; }
          h1 { font-size: 25px; margin-bottom: 5px; }
          h2 { font-size: 19px; margin-bottom: 25px; }
          table { width: 100%; border-collapse: collapse; }
          th, td {
            border: 1px solid #d5dbe3;
            padding: 12px;
            text-align: left;
          }
          th { width: 45%; background: #f1f4f8; }
          .signature {
            margin-top: 65px;
            display: flex;
            justify-content: flex-end;
          }
          .signature span {
            border-top: 1px solid #333;
            padding-top: 8px;
            min-width: 180px;
            text-align: center;
          }
          @media print {
            body { padding: 0; }
          }
        </style>
      </head>
      <body>
        <h1>${safe(labels.business)}</h1>
        <h2>${safe(labels.title)}</h2>
        <table>${tableRows}</table>
        <div class="signature">
          <span>${safe(labels.signature)}</span>
        </div>
      </body>
      </html>
    `);

    popup.document.close();
    popup.focus();
    setTimeout(() => popup.print(), 300);
  };

  const gregorian = new Date(`${date}T12:00:00`);
  const englishDate = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(gregorian);

  const banglaDate = getBangladeshDate(date, isBn);

  const inputClass =
    "w-full rounded-lg border border-[#e7e1d5] bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100";

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
      <div className="min-w-0 flex-1 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#17243a]">{t.title}</h1>
            <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/bn/tukka" className={`rounded-lg border px-4 py-2 text-sm ${isBn ? "bg-[#17243a] text-white" : "bg-white"}`}>বাংলা</Link>
            <Link href="/en/tukka" className={`rounded-lg border px-4 py-2 text-sm ${!isBn ? "bg-[#17243a] text-white" : "bg-white"}`}>English</Link>
          </div>
        </header>

        <section className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-sm text-slate-600">{t.date}</label>
              <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">{t.day}</p>
              <p className="mt-1 font-semibold text-[#17243a]">{englishDate}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">{t.banglaDate}</p>
              <p className="mt-1 font-semibold text-[#17243a]">{banglaDate}</p>
            </div>
          </div>
          {daily?.isClosed && (
            <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm font-medium text-amber-800">{t.closed}</p>
          )}
        </section>

        <section className={`grid gap-4 ${canViewFinancial ? "sm:grid-cols-3" : "sm:grid-cols-3"}`}>
          <div className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{t.totalKg}</p>
            <p className="mt-2 text-2xl font-bold text-[#17243a]">{totalKg.toLocaleString(isBn ? "bn-BD" : "en-IN")} kg</p>
          </div>
          {canViewFinancial ? (
            <>
              <div className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">{t.totalSales}</p>
                <p className="mt-2 text-2xl font-bold text-[#17243a]">{money(totalSales)}</p>
              </div>
              <div className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">{t.commission}</p>
                <p className="mt-2 text-2xl font-bold text-amber-600">{money(totalCommission)}</p>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">{t.pending}</p>
                <p className="mt-2 text-2xl font-bold text-amber-600">{pendingCount}</p>
              </div>
              <div className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">{isBn ? "মোট রেকর্ড" : "Total Records"}</p>
                <p className="mt-2 text-2xl font-bold text-[#17243a]">{sales.length}</p>
              </div>
            </>
          )}
        </section>

        {(canAddSale || (editingSale !== null && canEditSale)) && (
        <section className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-[#17243a]">
            {editingSale ? (isBn ? "বিক্রয় সম্পাদনা করুন" : "Edit Sale") : t.add}
          </h2>

          <form onSubmit={submitSale} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <SearchableDropdown
                options={paikars}
                value={paikarId}
                onChange={setPaikarId}
                placeholder={t.customer}
                inputClass={inputClass}
                isBn={isBn}
              />

              <SearchableDropdown
                options={beparis}
                value={bepariId}
                onChange={setBepariId}
                placeholder={t.supplier}
                inputClass={inputClass}
                isBn={isBn}
              />

              <SearchableDropdown
                options={fishTypes}
                value={fishTypeId}
                onChange={setFishTypeId}
                placeholder={t.fish}
                inputClass={inputClass}
                isBn={isBn}
              />
            </div>

            <div className="space-y-3">
              <h3 className="font-medium text-[#17243a]">{t.bags}</h3>
              {bags.map((bag, index) => (
                <div key={index} className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="mb-1 block text-xs text-slate-500">{t.bag} {index + 1}</label>
                    <input
                      className={inputClass}
                      type="number"
                      min="0.001"
                      step="0.001"
                      value={bag.weight}
                      onChange={(e) => setBags((current) => current.map((item, i) => i === index ? { ...item, weight: e.target.value } : item))}
                      required
                    />
                  </div>
                  <div className="w-24">
                    <label className="mb-1 block text-xs text-slate-500">{isBn ? "ধরন" : "Type"}</label>
                    <select
                      className={inputClass}
                      value={bag.indicator}
                      onChange={(e) => setBags((current) => current.map((item, i) => i === index ? { ...item, indicator: e.target.value as BagInput["indicator"] } : item))}
                    >
                      <option value="B">B</option>
                      <option value="P">P</option>
                      <option value="K">K</option>
                      <option value="H">H</option>
                      <option value="T">T</option>
                    </select>
                  </div>
                  {bags.length > 1 && (
                    <button type="button" onClick={() => setBags((current) => current.filter((_, i) => i !== index))} className="rounded-lg border border-red-200 px-3 py-3 text-sm text-red-600">
                      {t.removeBag}
                    </button>
                  )}
                </div>
              ))}
              <button type="button" onClick={() => setBags((current) => [...current, { weight: "", indicator: "B" }])} className="rounded-lg border border-amber-300 px-4 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50">
                + {t.addBag}
              </button>
              <p className="text-sm font-semibold text-[#17243a]">
                {isBn ? "মোট ওজন" : "Total Weight"}: {bags.reduce((sum, bag) => sum + (Number(bag.weight) || 0), 0).toLocaleString(isBn ? "bn-BD" : "en-IN")} kg
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
                            <div>
                <label className="mb-1 block text-sm text-slate-600">
                  {isBn ? "\u09ae\u09cb\u099f \u09ac\u09b8\u09cd\u09a4\u09be\u09b0 \u09b8\u0982\u0996\u09cd\u09af\u09be" : "Total Number of Bosta"}
                </label>
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  step="1"
                  value={motBostarShongkha}
                  onChange={(e) => setMotBostarShongkha(e.target.value)}
                  placeholder="0"
                />
              </div>
<div>
                <label className="mb-1 block text-sm text-slate-600">
                  {isBn ? "মোট বস্তার ওজন (কেজি)" : "Total Bosta Weight (kg)"}
                </label>
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  step="0.001"
                  value={totalBostaWeight}
                  onChange={(e) => setTotalBostaWeight(e.target.value)}
                  placeholder="0"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm text-slate-600">
                  {isBn ? "মোট বস্তার দাম (৳)" : "Total Bosta Price (৳)"}
                </label>
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  step="0.01"
                  value={totalBostaPrice}
                  onChange={(e) => setTotalBostaPrice(e.target.value)}
                  placeholder="0"
                />
              </div>
            </div>

            <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              {isBn ? "মাপা মোট ওজন" : "Measured Weight"}:{" "}
              {bags.reduce((sum, bag) => sum + (Number(bag.weight) || 0), 0).toLocaleString(isBn ? "bn-BD" : "en-IN")} kg
              {" · "}
              {isBn ? "বস্তার ওজন বাদে" : "After Bosta Deduction"}:{" "}
              {Math.max(
                0,
                bags.reduce((sum, bag) => sum + (Number(bag.weight) || 0), 0) -
                (Number(totalBostaWeight) || 0)
              ).toLocaleString(isBn ? "bn-BD" : "en-IN")} kg
            </div>

            {canEditSale && (
              <div className="max-w-sm">
                <label className="mb-1 block text-sm text-slate-600">{t.rate}</label>
                <input className={inputClass} type="number" min="0.01" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} placeholder={isBn ? "দর পরে যোগ করা যাবে" : "Can be entered after bidding"} />
              </div>
            )}

            {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

            <div className="flex flex-wrap gap-2">
              {((editingSale && canEditSale) || (!editingSale && canAddSale)) && (
                <button type="submit" disabled={saving || daily?.isClosed} className="rounded-lg bg-[#17243a] px-6 py-3 text-sm font-semibold text-white hover:bg-[#203956] disabled:opacity-50">
                  {saving ? t.saving : t.save}
                </button>
              )}
              {editingSale && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingSale(null);
                    setPaikarId("");
                    setBepariId("");
                    setFishTypeId("");
                    setBags([{ weight: "", indicator: "B" }]);
                    setRate("");
                    setTotalBostaWeight("0");
                    setTotalBostaPrice("0");
                    setMotBostarShongkha("0");
                    setError("");
                  }}
                  className="rounded-lg border border-slate-300 px-6 py-3 text-sm font-medium text-slate-700"
                >
                  {t.cancelEdit}
                </button>
              )}
            </div>
          </form>
        </section>
        )}

        <section className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-[#17243a]">{t.history}</h2>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">{t.loading}</p>
          ) : sales.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">{t.empty}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1250px] text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="p-3">{t.customer}</th>
                    <th className="p-3">{t.supplier}</th>
                    <th className="p-3">{t.fish}</th>
                    <th className="p-3">{t.totalKg}</th>
                    <th className="p-3">{t.deductedWeight}</th>
                    <th className="p-3">{t.netFishWeight}</th>
                    {canViewFinancial && <th className="p-3">{t.rate}</th>}
                    {canViewFinancial && <th className="p-3">{t.amount}</th>}
                    {canEditSale && <th className="p-3">{isBn ? "দর যোগ করুন" : "Rate Action"}</th>}
                    <th className="p-3">{t.status}</th>
                    {canEditSale && <th className="p-3">{t.edit}</th>}
                    {canViewFinancial && <th className="p-3">{t.print}</th>}
                    {canDeleteSale && <th className="p-3">{t.delete}</th>}
                  </tr>
                </thead>
                <tbody>
                  {sales.map((sale) => (
                    <tr key={sale.id} className="border-b border-slate-100">
                      <td className="p-3 font-medium">{sale.paikar.name}</td>
                      <td className="p-3">{sale.bepari.name}</td>
                      <td className="p-3">{sale.fishType.name}</td>
                      <td className="p-3">{Number(sale.totalKg).toLocaleString(isBn ? "bn-BD" : "en-IN")} kg</td>
                      <td className="p-3">{Number(sale.totalBostaWeight ?? 0).toLocaleString(isBn ? "bn-BD" : "en-IN")} kg</td>
                      <td className="p-3">{Number(sale.finalWeight ?? sale.totalKg).toLocaleString(isBn ? "bn-BD" : "en-IN")} kg</td>
                      {canViewFinancial && <td className="p-3">{sale.ratePerKg == null ? "—" : money(Number(sale.ratePerKg))}</td>}
                      {canViewFinancial && <td className="p-3">{sale.finalTotalAmount == null && sale.grossAmount == null ? "—" : money(Number(sale.finalTotalAmount ?? sale.grossAmount))}</td>}
                      {canEditSale && <td className="p-3">
                        {!sale.isComplete ? (
                          <button
                            type="button"
                            disabled={daily?.isClosed}
                            onClick={async () => {
                              const enteredRate = window.prompt(
                                isBn ? "প্রতি কেজির বিক্রয় দর লিখুন:" : "Enter sale rate per kg:"
                              );
                              if (enteredRate === null || enteredRate.trim() === "") return;

                              const response = await fetch(
                                `/${locale}/api/tukka/${sale.id}/rate`,
                                {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ ratePerKg: enteredRate }),
                                }
                              );

                              const result = await response.json();
                              if (!response.ok) {
                                window.alert(result.error || "Unable to save rate.");
                                return;
                              }

                              window.alert(isBn ? "বিক্রয় দর সংরক্ষিত হয়েছে।" : "Sale rate saved successfully.");
                              window.location.reload();
                            }}
                            className="rounded-lg bg-[#17243a] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            {isBn ? "দর যোগ করুন" : "Enter Rate"}
                          </button>
                        ) : (
                          <span className="text-xs text-emerald-700">
                            {isBn ? "সংরক্ষিত" : "Saved"}
                          </span>
                        )}
                      </td>}
                      <td className="p-3">
                        <span className={`rounded-full px-2 py-1 text-xs font-medium ${sale.isComplete ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                          {sale.isComplete ? t.complete : t.pending}
                        </span>
                      </td>
                      {canEditSale && <td className="p-3">
                        <button
                          type="button"
                          disabled={daily?.isClosed}
                          onClick={() => {
                            setEditingSale(sale);
                            setPaikarId(sale.paikar.id);
                            setBepariId(sale.bepari.id);
                            setFishTypeId(sale.fishType.id);
                            setBags(
                              sale.bags.length
                                ? sale.bags.sort((a, b) => a.bagNumber - b.bagNumber).map((bag) => ({
                                  weight: String(bag.weightKg),
                                  indicator: (bag.indicator || "B") as BagInput["indicator"],
                                }))
                                : [{ weight: String(sale.totalKg), indicator: "B" as const }]
                            );
                            setRate(sale.ratePerKg == null ? "" : String(sale.ratePerKg));
                            setTotalBostaWeight(String(sale.totalBostaWeight ?? 0));
                            setTotalBostaPrice(String(sale.totalBostaPrice ?? 0));
                            setMotBostarShongkha(String(sale.motBostarShongkha ?? 0));
                            setError("");
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                        >
                          {t.edit}
                        </button>
                      </td>}
                      {canViewFinancial && <td className="p-3">
                        <button
                          type="button"
                          onClick={() => printSale(sale)}
                          className="rounded-lg border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                        >
                          {t.print}
                        </button>
                      </td>}
                      {canDeleteSale && <td className="p-3">
                        <button
                          type="button"
                          disabled={daily?.isClosed}
                          onClick={async () => {
                            if (!window.confirm(t.deleteConfirm)) return;

                            try {
                              const response = await fetch(
                                `/${locale}/api/tukka/${sale.id}/rate`,
                                { method: "DELETE" }
                              );

                              const result = await response.json().catch(() => null);

                              if (!response.ok) {
                                window.alert(result?.error || t.deleteFailed);
                                return;
                              }

                              if (editingSale?.id === sale.id) {
                                setEditingSale(null);
                                setPaikarId("");
                                setBepariId("");
                                setFishTypeId("");
                                setBags([{ weight: "", indicator: "B" }]);
                                setRate("");
                                setTotalBostaWeight("0");
                                setTotalBostaPrice("0");
                    setMotBostarShongkha("0");
                              }

                              await loadData();
                              window.alert(t.deleteSuccess);
                            } catch {
                              window.alert(t.deleteFailed);
                            }
                          }}
                          className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          {t.delete}
                        </button>
                      </td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      </div>
    </main>
  );
}