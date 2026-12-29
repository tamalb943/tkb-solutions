"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import AppSidebar from "@/components/layout/app-sidebar";
import SearchableSelect from "@/components/ui/searchable-select";
type Person = { id: string; name: string; outstanding?: number | string };
type Fish = { id: string; name: string };

type Sale = {
  id: string;
  saleDate: string;
  totalKg: number | string;
  finalWeight?: number | string | null;
  finalTotalAmount?: number | string | null;
  ratePerKg?: number | string | null;
  grossAmount?: number | string | null;
  commissionAmount?: number | string | null;
  netPayable?: number | string | null;
  isComplete: boolean;
  paikar: Person;
  bepari: Person;
  fishType: Fish;
  bags: { id: string; bagNumber: number; weightKg: number | string }[];
  totalBostaWeight?: number | string | null;
  totalBostaPrice?: number | string | null;
  motBostarShongkha?: number | string | null;
};

type ChangeRequest = {
  id: string;
  reason: string;
  createdAt: string;
  requestedBy?: { name?: string };
  proposedData?: {
    paikarId?: string;
    bepariId?: string;
    fishTypeId?: string;
    bags?: number[];
    ratePerKg?: number;
    totalBostaWeight?: number;
    totalBostaPrice?: number;
    motBostarShongkha?: number;
  };
};

type Summary = {
  totalKg: number;
  grossAmount?: number;
  commissionAmount?: number;
  pendingCount: number;
  totalCount: number;
  paikarSummary?: {
    id: string;
    name: string;
    count: number;
    totalKg: number;
    totalSales: number;
  }[];
};

const emptySummary: Summary = {
  totalKg: 0,
  grossAmount: 0,
  commissionAmount: 0,
  pendingCount: 0,
  totalCount: 0,
};

function money(value: number | string | null, locale: string) {
  return `৳${Number(value || 0).toLocaleString(locale === "bn" ? "bn-BD" : "en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function dateLabel(value: string, locale: string) {
  return new Date(value).toLocaleDateString(locale === "bn" ? "bn-BD-u-ca-beng" : "en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function SalesPage() {
  const params = useParams();
  const locale = params.locale as string;
  const isBn = locale === "bn";
  const formatNumber = (value: number | string | null, options?: Intl.NumberFormatOptions) => Number(value || 0).toLocaleString(isBn ? "bn-BD" : "en-IN", options);

  const [sales, setSales] = useState<Sale[]>([]);
  const [summary, setSummary] = useState<Summary>(emptySummary);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [canDeleteSale, setCanDeleteSale] = useState(false);
  const [canEditSale, setCanEditSale] = useState(false);
  const [historicalSalesEditingEnabled, setHistoricalSalesEditingEnabled] = useState(false);
  const [historicalSalesRequireApproval, setHistoricalSalesRequireApproval] = useState(true);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [editPaikarId, setEditPaikarId] = useState("");
  const [editBepariId, setEditBepariId] = useState("");
  const [editFishTypeId, setEditFishTypeId] = useState("");
  const [editBagWeights, setEditBagWeights] = useState("");
  const [editRate, setEditRate] = useState("");
  const [editBostaWeight, setEditBostaWeight] = useState("");
  const [editBostaPrice, setEditBostaPrice] = useState("");
  const [editBostaCount, setEditBostaCount] = useState("");
  const [editReason, setEditReason] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [pendingRequests, setPendingRequests] = useState<ChangeRequest[]>([]);
  const [reviewingRequestId, setReviewingRequestId] = useState<string | null>(null);
  const canViewFinancial = userRole === "ADMIN" || userRole === "MANAGEMENT";
  const [paikars, setPaikars] = useState<Person[]>([]);
  const [beparis, setBeparis] = useState<Person[]>([]);
  const [fishTypes, setFishTypes] = useState<Fish[]>([]);

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [paikarId, setPaikarId] = useState("");
  const [bepariId, setBepariId] = useState("");
  const [fishTypeId, setFishTypeId] = useState("");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingSaleId, setDeletingSaleId] = useState<string | null>(null);
  const [selectedSaleIds, setSelectedSaleIds] = useState<string[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const t = {
    title: isBn ? "বিক্রয় ব্যবস্থাপনা" : "Sales Management",
    subtitle: isBn ? "সকল বিক্রয়ের হিসাব ও বিশ্লেষণ" : "View and analyse all recorded sales",
    totalSales: isBn ? "মোট বিক্রয়" : "Total Sales",
    totalKg: isBn ? "মোট বিক্রিত মাছ" : "Total Fish Sold",
    commission: isBn ? "মোট কমিশন" : "Total Commission",
    pending: isBn ? "দর অপেক্ষমাণ" : "Pending Rates",
    from: isBn ? "শুরুর তারিখ" : "From Date",
    to: isBn ? "শেষ তারিখ" : "To Date",
    paikar: isBn ? "পাইকার" : "Paikar / Customer",
    bepari: isBn ? "পার্টি" : "Party / Owner",
    fish: isBn ? "মাছের ধরন" : "Fish Type",
    all: isBn ? "সব" : "All",
    allStatus: isBn ? "সব অবস্থা" : "All Status",
    completed: isBn ? "সম্পূর্ণ" : "Completed",
    pendingStatus: isBn ? "দর বাকি" : "Rate Pending",
    search: isBn ? "নাম দিয়ে খুঁজুন..." : "Search names...",
    date: isBn ? "তারিখ" : "Date",
    customer: isBn ? "পাইকার" : "Paikar",
    supplier: isBn ? "পার্টি" : "Party",
    type: isBn ? "মাছ" : "Fish",
    weight: isBn ? "ওজন" : "Weight",
    rate: isBn ? "দর/কেজি" : "Rate/kg",
    amount: isBn ? "বিক্রয়মূল্য" : "Gross Amount",
    commissionCol: isBn ? "কমিশন" : "Commission",
    paikarBalance: isBn ? "পাইকারের বর্তমান ব্যালেন্স" : "Paikar's Current Balance",
    statusCol: isBn ? "অবস্থা" : "Status",
    empty: isBn ? "কোনো বিক্রয় পাওয়া যায়নি" : "No sales records found",
    loading: isBn ? "লোড হচ্ছে..." : "Loading sales...",
    previous: isBn ? "আগের" : "Previous",
    next: isBn ? "পরের" : "Next",
    page: isBn ? "পৃষ্ঠা" : "Page",
    reset: isBn ? "ফিল্টার মুছুন" : "Reset Filters",
    records: isBn ? "টি রেকর্ড" : "records",
    error: isBn ? "বিক্রয়ের তথ্য লোড করা যায়নি" : "Could not load sales records",
action: isBn ? "\u0995\u09be\u09b0\u09cd\u09af\u0995\u09b2\u09be\u09aa" : "Action",
delete: isBn ? "\u09ae\u09c1\u099b\u09c1\u09a8" : "Delete",
deleting: isBn ? "\u09ae\u09c1\u099b\u099b\u09c7\u002e\u002e\u002e" : "Deleting...",
deleteConfirm: isBn ? "\u0986\u09aa\u09a8\u09bf\u0020\u0995\u09bf\u0020\u09a8\u09bf\u09b6\u09cd\u099a\u09bf\u09a4\u09ad\u09be\u09ac\u09c7\u0020\u098f\u0987\u0020\u09ac\u09bf\u0995\u09cd\u09b0\u09df\u09c7\u09b0\u0020\u09b0\u09c7\u0995\u09b0\u09cd\u09a1\u099f\u09bf\u0020\u09ae\u09c1\u099b\u09c7\u0020\u09ab\u09c7\u09b2\u09a4\u09c7\u0020\u099a\u09be\u09a8\u003f\u0020\u098f\u0987\u0020\u0995\u09be\u099c\u0020\u09ab\u09bf\u09b0\u09bf\u09df\u09c7\u0020\u09a8\u09c7\u0993\u09df\u09be\u0020\u09af\u09be\u09ac\u09c7\u0020\u09a8\u09be\u0964" : "Are you sure you want to delete this sale? This action cannot be undone.",
deleteSuccess: isBn ? "\u09ac\u09bf\u0995\u09cd\u09b0\u09df\u099f\u09bf\u0020\u09ae\u09c1\u099b\u09c7\u0020\u09ab\u09c7\u09b2\u09be\u0020\u09b9\u09df\u09c7\u099b\u09c7\u0964" : "Sale deleted successfully.",
deleteError: isBn ? "\u09ac\u09bf\u0995\u09cd\u09b0\u09df\u099f\u09bf\u0020\u09ae\u09c1\u099b\u09c7\u0020\u09ab\u09c7\u09b2\u09be\u0020\u09af\u09be\u09df\u09a8\u09bf\u0964" : "Could not delete sale.",
  };

  const loadSales = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const query = new URLSearchParams({
        page: String(page),
        ...(from && { from }),
        ...(to && { to }),
        ...(paikarId && { paikarId }),
        ...(bepariId && { bepariId }),
        ...(fishTypeId && { fishTypeId }),
        ...(status !== "all" && { status }),
        ...(search.trim() && { search: search.trim() }),
      });

      const response = await fetch(`/${locale}/api/sales?${query.toString()}`);
      const data = await response.json();

      if (!response.ok) throw new Error(data?.error || t.error);

      setSelectedSaleIds([]);
      setSales(data.sales || []);
      setSummary(data.summary || emptySummary);
      setUserRole(data.userRole || null);
      setCanDeleteSale(data.permissions?.canDeleteSales === true);
      setCanEditSale(data.permissions?.canEditSales === true);
      setHistoricalSalesEditingEnabled(data.historicalSalesEditingEnabled === true);
      setHistoricalSalesRequireApproval(data.historicalSalesRequireApproval !== false);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.error);
    } finally {
      setLoading(false);
    }
  }, [locale, page, from, to, paikarId, bepariId, fishTypeId, status, search, t.error]);

  useEffect(() => {
    // Defer the request so loading/error state updates happen outside the effect's synchronous phase.
    void Promise.resolve().then(loadSales);
  }, [loadSales]);

  useEffect(() => {
    async function loadOptions() {
      try {
        const [p, b, f] = await Promise.all([
          fetch(`/${locale}/api/paikars`),
          fetch(`/${locale}/api/beparis`),
          fetch(`/${locale}/api/fish-types`),
        ]);

        const [pd, bd, fd] = await Promise.all([
          p.ok ? p.json() : [],
          b.ok ? b.json() : [],
          f.ok ? f.json() : [],
        ]);

        setPaikars(Array.isArray(pd) ? pd : pd.paikars || []);
        setBeparis(Array.isArray(bd) ? bd : bd.beparis || []);
        setFishTypes(Array.isArray(fd) ? fd : []);
      } catch {
        // Keep filters usable even if option lists fail.
      }
    }

    loadOptions();
  }, [locale]);

  async function deleteSale(sale: Sale) {
    if (!window.confirm(t.deleteConfirm)) return;

    setDeletingSaleId(sale.id);
    setError("");

    try {
      const response = await fetch(`/${locale}/api/tukka/${sale.id}/rate`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(data?.error || t.deleteError);
      }

      alert(t.deleteSuccess);
      await loadSales();
    } catch (err) {
      const message = err instanceof Error ? err.message : t.deleteError;
      setError(message);
      alert(message);
    } finally {
      setDeletingSaleId(null);
    }
  }

  async function bulkDeleteSales() {
    if (selectedSaleIds.length === 0 || bulkDeleting) return;

    const confirmed = window.confirm(
      isBn
        ? `${selectedSaleIds.length}টি বিক্রয় মুছে ফেলতে চান? এই কাজ ফিরিয়ে নেওয়া যাবে না।`
        : `Delete ${selectedSaleIds.length} selected sales? This action cannot be undone.`
    );

    if (!confirmed) return;

    setBulkDeleting(true);
    setError("");

    try {
      const response = await fetch(`/${locale}/api/sales/bulk-delete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedSaleIds }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const details = Array.isArray(data?.blockedSales)
          ? `\n${data.blockedSales.join("\n")}`
          : "";

        throw new Error((data?.error || t.deleteError) + details);
      }

      setSelectedSaleIds([]);

      alert(
        isBn
          ? `${data.deletedCount}টি বিক্রয় মুছে ফেলা হয়েছে।`
          : `${data.deletedCount} sales deleted successfully.`
      );

      await loadSales();
    } catch (err) {
      const message = err instanceof Error ? err.message : t.deleteError;
      setError(message);
      alert(message);
    } finally {
      setBulkDeleting(false);
    }
  }

  function openSaleEditor(sale: Sale) {
    setEditingSale(sale);
    setEditPaikarId(sale.paikar.id);
    setEditBepariId(sale.bepari.id);
    setEditFishTypeId(sale.fishType.id);
    setEditBagWeights(sale.bags.map((bag) => String(bag.weightKg)).join(", "));
    setEditRate(sale.ratePerKg == null ? "" : String(sale.ratePerKg));
    setEditBostaWeight(sale.totalBostaWeight == null ? "" : String(sale.totalBostaWeight));
    setEditBostaPrice(sale.totalBostaPrice == null ? "" : String(sale.totalBostaPrice));
    setEditBostaCount(String(sale.motBostarShongkha ?? 0));
    setEditReason("");
    setError("");
  }

  async function saveSaleEdit() {
    if (!editingSale || savingEdit) return;
    const bags = editBagWeights.split(",").map((value) => Number(value.trim()));
    if (!bags.length || bags.some((value) => !Number.isFinite(value) || value <= 0)) {
      setError(isBn ? "প্রতিটি বস্তার ওজন সঠিকভাবে লিখুন।" : "Enter a valid positive weight for every bag.");
      return;
    }
    const ratePerKg = Number(editRate);
    const totalBostaWeight = Number(editBostaWeight || 0);
    const totalBostaPrice = Number(editBostaPrice || 0);
    const motBostarShongkha = Number(editBostaCount || 0);
    if (!Number.isFinite(ratePerKg) || ratePerKg < 0 ||
        !Number.isFinite(totalBostaWeight) || totalBostaWeight < 0 ||
        !Number.isFinite(totalBostaPrice) || totalBostaPrice < 0 ||
        !Number.isInteger(motBostarShongkha) || motBostarShongkha < 0) {
      setError(isBn ? "দর এবং বস্তার তথ্য সঠিকভাবে লিখুন।" : "Enter valid rate and bag amount values.");
      return;
    }
    if (historicalSalesRequireApproval && userRole !== "ADMIN" && editReason.trim().length < 5) {
      setError(isBn ? "পরিবর্তনের কারণ কমপক্ষে ৫ অক্ষরের হতে হবে।" : "Please provide a reason of at least 5 characters.");
      return;
    }

    setSavingEdit(true);
    setError("");
    try {
      const payload = {
        saleId: editingSale.id,
        paikarId: editPaikarId,
        bepariId: editBepariId,
        fishTypeId: editFishTypeId,
        bags,
        ratePerKg,
        totalBostaWeight,
        totalBostaPrice,
        motBostarShongkha,
        reason: editReason.trim(),
      };
      const needsApproval = userRole !== "ADMIN" && historicalSalesRequireApproval;
      const response = await fetch(
        needsApproval ? `/${locale}/api/change-requests` : `/${locale}/api/tukka/${editingSale.id}/rate`,
        {
          method: needsApproval ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(needsApproval ? payload : {
            paikarId: payload.paikarId,
            bepariId: payload.bepariId,
            fishTypeId: payload.fishTypeId,
            bags: payload.bags,
            ratePerKg: payload.ratePerKg,
            totalBostaWeight: payload.totalBostaWeight,
            totalBostaPrice: payload.totalBostaPrice,
            motBostarShongkha: payload.motBostarShongkha,
          }),
        }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || (isBn ? "পরিবর্তন সংরক্ষণ করা যায়নি।" : "Could not save the sales changes."));
      setEditingSale(null);
      alert(needsApproval
        ? (isBn ? "পরিবর্তনের অনুরোধ অ্যাডমিনের অনুমোদনের জন্য পাঠানো হয়েছে।" : "Change request submitted for Admin approval.")
        : (isBn ? "বিক্রয়ের তথ্য আপডেট হয়েছে।" : "Sale updated successfully."));
      await loadSales();
      if (userRole === "ADMIN") await loadPendingRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : (isBn ? "সংরক্ষণ ব্যর্থ হয়েছে।" : "Save failed."));
    } finally {
      setSavingEdit(false);
    }
  }

  async function loadPendingRequests() {
    if (userRole !== "ADMIN") return;
    try {
      const response = await fetch(`/${locale}/api/change-requests?status=PENDING`);
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Could not load approval requests.");
      setPendingRequests(Array.isArray(data) ? data : data?.requests || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load approval requests.");
    }
  }

  async function reviewChangeRequest(id: string, decision: "APPROVED" | "REJECTED") {
    const reviewNote = decision === "REJECTED"
      ? window.prompt(isBn ? "প্রত্যাখ্যানের কারণ লিখুন:" : "Enter a rejection reason:")
      : "";
    if (decision === "REJECTED" && (!reviewNote || reviewNote.trim().length < 3)) return;
    setReviewingRequestId(id);
    setError("");
    try {
      const response = await fetch(`/${locale}/api/change-requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reviewNote: reviewNote?.trim() || "" }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Could not review this request.");
      await loadPendingRequests();
      await loadSales();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not review this request.");
    } finally {
      setReviewingRequestId(null);
    }
  }

  useEffect(() => {
    if (userRole === "ADMIN") void loadPendingRequests();
  }, [userRole, locale]);

  function resetFilters() {
    setFrom("");
    setTo("");
    setPaikarId("");
    setBepariId("");
    setFishTypeId("");
    setStatus("all");
    setSearch("");
    setPage(1);
  }

  const inputClass =
    "w-full rounded-lg border border-[#e5e7eb] bg-white px-3 py-2.5 text-sm text-[#17243a] outline-none focus:border-[#c49a45]";

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#17243a] md:flex">
      <AppSidebar />
      <div className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">{t.title}</h1>
            <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/bn/sales"
              className={`rounded-lg border px-4 py-2 text-sm font-semibold transition ${isBn ? "border-[#c49a45] bg-[#fbf5e8] text-[#8b6423]" : "border-[#e7e1d5] bg-white text-slate-600 hover:bg-[#fbf5e8]"}`}
            >
              বাংলা
            </Link>
            <Link
              href="/en/sales"
              className={`rounded-lg border px-4 py-2 text-sm font-semibold transition ${!isBn ? "border-[#c49a45] bg-[#fbf5e8] text-[#8b6423]" : "border-[#e7e1d5] bg-white text-slate-600 hover:bg-[#fbf5e8]"}`}
            >
              English
            </Link>
          </div>
        </header>

        {userRole === "ADMIN" && (
          <section className="mb-6 rounded-xl border border-amber-200 bg-white p-5 shadow-sm print:hidden">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-bold">{isBn ? "বিক্রয় পরিবর্তনের অনুমোদন" : "Sales Change Approvals"}</h2>
              <button type="button" onClick={() => void loadPendingRequests()} className="rounded-lg border px-3 py-1.5 text-xs font-semibold">
                {isBn ? "রিফ্রেশ" : "Refresh"}
              </button>
            </div>
            {pendingRequests.length === 0 ? (
              <p className="text-sm text-slate-500">{isBn ? "কোনো অপেক্ষমাণ অনুরোধ নেই।" : "No pending sales change requests."}</p>
            ) : (
              <div className="space-y-3">
                {pendingRequests.map((request) => (
                  <div key={request.id} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{request.requestedBy?.name || (isBn ? "ম্যানেজমেন্ট" : "Management")}</p>
                        <p className="text-xs text-slate-500">{new Date(request.createdAt).toLocaleString(isBn ? "bn-BD" : "en-GB")}</p>
                      </div>
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">PENDING</span>
                    </div>
                    <p className="mt-2 text-sm">{request.reason}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      {isBn ? "\u09aa\u09cd\u09b0\u09b8\u09cd\u09a4\u09be\u09ac\u09bf\u09a4 \u09ae\u09cb\u099f \u09ac\u09b8\u09cd\u09a4\u09be\u09b0 \u09b8\u0982\u0996\u09cd\u09af\u09be" : "Proposed total bosta count"}: {request.proposedData?.motBostarShongkha ?? "—"}
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button type="button" disabled={reviewingRequestId === request.id} onClick={() => void reviewChangeRequest(request.id, "APPROVED")} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                        {isBn ? "অনুমোদন" : "Approve"}
                      </button>
                      <button type="button" disabled={reviewingRequestId === request.id} onClick={() => void reviewChangeRequest(request.id, "REJECTED")} className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                        {isBn ? "প্রত্যাখ্যান" : "Reject"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {editingSale && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 print:hidden">
            <section className="my-6 w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold">{isBn ? "বিক্রয় সম্পাদনা" : "Edit historical sale"}</h2>
                <button type="button" onClick={() => setEditingSale(null)} className="rounded-lg border px-3 py-1.5 text-sm">{isBn ? "বন্ধ" : "Close"}</button>
              </div>
              <p className="mb-4 text-xs text-slate-500">{dateLabel(editingSale.saleDate, locale)} · {editingSale.paikar.name}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-600">{t.paikar}
                  <select value={editPaikarId} onChange={(event) => setEditPaikarId(event.target.value)} className={inputClass + " mt-1"}>
                    {paikars.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-600">{t.bepari}
                  <select value={editBepariId} onChange={(event) => setEditBepariId(event.target.value)} className={inputClass + " mt-1"}>
                    {beparis.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-600">{t.fish}
                  <select value={editFishTypeId} onChange={(event) => setEditFishTypeId(event.target.value)} className={inputClass + " mt-1"}>
                    {fishTypes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-600">{isBn ? "প্রতি কেজির দর" : "Rate per kg"}
                  <input type="number" min="0" step="0.01" value={editRate} onChange={(event) => setEditRate(event.target.value)} className={inputClass + " mt-1"} />
                </label>
                <label className="text-xs font-semibold text-slate-600 sm:col-span-2">{isBn ? "বস্তার ওজন (কমা দিয়ে আলাদা করুন)" : "Bag weights (comma-separated, kg)"}
                  <textarea rows={2} value={editBagWeights} onChange={(event) => setEditBagWeights(event.target.value)} className={inputClass + " mt-1"} />
                </label>
                <label className="text-xs font-semibold text-slate-600">{isBn ? "মোট বস্তার ওজন" : "Total bag weight"}
                  <input type="number" min="0" step="0.01" value={editBostaWeight} onChange={(event) => setEditBostaWeight(event.target.value)} className={inputClass + " mt-1"} placeholder="0" />
                </label>
                <label className="text-xs font-semibold text-slate-600">{isBn ? "মোট বস্তার মূল্য" : "Total bag price"}
                  <input type="number" min="0" step="0.01" value={editBostaPrice} onChange={(event) => setEditBostaPrice(event.target.value)} className={inputClass + " mt-1"} placeholder="0" />
                </label>
                <label className="text-xs font-semibold text-slate-600">{isBn ? "\u09ae\u09cb\u099f \u09ac\u09b8\u09cd\u09a4\u09be\u09b0 \u09b8\u0982\u0996\u09cd\u09af\u09be" : "Total number of bosta"}
                  <input type="number" min="0" step="1" value={editBostaCount} onChange={(event) => setEditBostaCount(event.target.value)} className={inputClass + " mt-1"} placeholder="0" />
                </label>
                {userRole !== "ADMIN" && historicalSalesRequireApproval && (
                  <label className="text-xs font-semibold text-slate-600 sm:col-span-2">{isBn ? "পরিবর্তনের কারণ (আবশ্যক)" : "Reason for change (required)"}
                    <textarea rows={3} value={editReason} onChange={(event) => setEditReason(event.target.value)} className={inputClass + " mt-1"} placeholder={isBn ? "কেন পরিবর্তন করা হচ্ছে..." : "Explain why this historical sale needs changing..."} />
                  </label>
                )}
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={() => setEditingSale(null)} className="rounded-lg border px-4 py-2 text-sm font-semibold">{isBn ? "বাতিল" : "Cancel"}</button>
                <button type="button" onClick={() => void saveSaleEdit()} disabled={savingEdit} className="rounded-lg bg-[#17243a] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                  {savingEdit ? (isBn ? "সংরক্ষণ হচ্ছে..." : "Saving...") : (userRole !== "ADMIN" && historicalSalesRequireApproval ? (isBn ? "অনুমোদনের জন্য পাঠান" : "Submit for approval") : (isBn ? "সংরক্ষণ করুন" : "Save changes"))}
                </button>
              </div>
            </section>
          </div>
        )}

        <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {(canViewFinancial
            ? [
                {
                  label: isBn ? "\u09AE\u09CB\u099F \u09AC\u09BF\u0995\u09CD\u09B0\u09BF\u09A4 \u0995\u09C7\u099C\u09BF" : "Total Kg Sold",
                  value: `${formatNumber(summary.totalKg, { maximumFractionDigits: 3 })} kg`,
                },
                {
                  label: isBn ? "\u09AE\u09CB\u099F \u09AC\u09BF\u0995\u09CD\u09B0\u09DF \u09AE\u09C2\u09B2\u09CD\u09AF" : "Total Sales Value",
                  value: money(summary.grossAmount ?? 0, locale),
                },
                {
                  label: isBn ? "\u09AE\u09CB\u099F \u0995\u09AE\u09BF\u09B6\u09A8" : "Total Commission",
                  value: money(summary.commissionAmount ?? 0, locale),
                  highlight: true,
                },
              ]
            : [
                {
                  label: t.totalKg,
                  value: `${formatNumber(summary.totalKg, { maximumFractionDigits: 3 })} kg`,
                },
                {
                  label: t.pending,
                  value: formatNumber(summary.pendingCount),
                },
                {
                  label: isBn ? "\u09AE\u09CB\u099F \u09B0\u09C7\u0995\u09B0\u09CD\u09A1" : "Total Records",
                  value: formatNumber(summary.totalCount),
                },
              ]
          ).map((card) => (
            <div key={card.label} className="rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">{card.label}</p>
              <p className={`mt-2 text-2xl font-bold tracking-tight ${"highlight" in card && card.highlight ? "text-amber-600" : "text-[#17243a]"}`}>
                {card.value}
              </p>
            </div>
          ))}
        </section>

        <section className="mb-6 rounded-xl border border-[#e7e1d5] bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold">{isBn ? "বিক্রয় খুঁজুন ও ফিল্টার করুন" : "Search & Filter Sales"}</h2>
            <button onClick={resetFilters} className="text-sm font-semibold text-[#9a7028] hover:underline">
              {t.reset}
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-semibold text-slate-500">
              {t.from}
              <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className={inputClass + " mt-1"} />
            </label>
            <label className="text-xs font-semibold text-slate-500">
              {t.to}
              <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className={inputClass + " mt-1"} />
            </label>
            <label className="text-xs font-semibold text-slate-500">
              {t.paikar}
              <SearchableSelect
                value={paikarId}
                onChange={(value) => { setPaikarId(value); setPage(1); }}
                options={[{ value: "", label: t.all }, ...paikars.map((p) => ({ value: p.id, label: p.name }))]}
                placeholder={t.all}
                searchPlaceholder={isBn ? "\u09AA\u09BE\u0987\u0995\u09BE\u09B0\u09C7\u09B0 \u09A8\u09BE\u09AE \u09B2\u09BF\u0996\u09C7 \u0996\u09C1\u0981\u099C\u09C1\u09A8..." : "Type Paikar name to search..."}
                emptyMessage={isBn ? "\u0995\u09CB\u09A8\u09CB \u09AA\u09BE\u0987\u0995\u09BE\u09B0 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF" : "No Paikar found"}
                className="mt-1"
              />
            </label>
            <label className="text-xs font-semibold text-slate-500">
              {t.bepari}
              <SearchableSelect
                value={bepariId}
                onChange={(value) => { setBepariId(value); setPage(1); }}
                options={[{ value: "", label: t.all }, ...beparis.map((b) => ({ value: b.id, label: b.name }))]}
                placeholder={t.all}
                searchPlaceholder={isBn ? "\u09AA\u09BE\u09B0\u09CD\u099F\u09BF\u09B0 \u09A8\u09BE\u09AE \u09B2\u09BF\u0996\u09C7 \u0996\u09C1\u0981\u099C\u09C1\u09A8..." : "Type party name to search..."}
                emptyMessage={isBn ? "\u0995\u09CB\u09A8\u09CB \u09AA\u09BE\u09B0\u09CD\u099F\u09BF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF" : "No party found"}
                className="mt-1"
              />
            </label>
            <label className="text-xs font-semibold text-slate-500">
              {t.fish}
              <select value={fishTypeId} onChange={(e) => { setFishTypeId(e.target.value); setPage(1); }} className={inputClass + " mt-1"}>
                <option value="">{t.all}</option>
                {fishTypes.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-500">
              {t.statusCol}
              <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className={inputClass + " mt-1"}>
                <option value="all">{t.allStatus}</option>
                <option value="completed">{t.completed}</option>
                <option value="pending">{t.pendingStatus}</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-500 sm:col-span-2">
              {t.search}
              <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder={t.search} className={inputClass + " mt-1"} />
            </label>
          </div>
        </section>

        <section className="sales-print-area overflow-hidden rounded-xl border border-[#e7e1d5] bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eee9df] px-5 py-4 print:hidden">
            <h2 className="font-bold">{isBn ? "সকল বিক্রয়ের তালিকা" : "All Sales Records"}</h2>
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500">{formatNumber(summary.totalCount)} {t.records}</span>
              <button type="button" onClick={() => window.print()} disabled={loading || sales.length === 0} className="rounded-lg bg-[#17243a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#263b5c] disabled:opacity-50 print:hidden">{isBn ? "প্রিন্ট করুন" : "Print"}</button>
            </div>
          </div>

          {error && <p className="m-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 print:hidden">{error}</p>}

          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">{t.loading}</div>
          ) : sales.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">{t.empty}</div>
          ) : (
            <>
              {canDeleteSale && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eee9df] px-4 py-3 print:hidden">
                  <span className="text-sm font-medium text-slate-600">
                    {isBn
                      ? `নির্বাচিত: ${selectedSaleIds.length}টি`
                      : `Selected: ${selectedSaleIds.length}`}
                  </span>
                  <button
                    type="button"
                    onClick={bulkDeleteSales}
                    disabled={selectedSaleIds.length === 0 || bulkDeleting || deletingSaleId !== null}
                    className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {bulkDeleting
                      ? (isBn ? "মুছে ফেলা হচ্ছে..." : "Deleting...")
                      : (isBn ? "নির্বাচিত বিক্রয় মুছুন" : "Delete Selected")}
                  </button>
                </div>
              )}
              <div className="overflow-x-auto print:hidden">
                <table className="w-full min-w-[1050px] text-left text-sm">
                  <thead className="bg-[#f8f6f0] text-xs text-slate-500">
                    <tr>
                      {canDeleteSale && (
                        <th className="px-4 py-3 print:hidden">
                          <input
                            type="checkbox"
                            aria-label={isBn ? "সব বিক্রয় নির্বাচন করুন" : "Select all sales"}
                            checked={sales.length > 0 && sales.every((sale) => selectedSaleIds.includes(sale.id))}
                            onChange={(event) => {
                              setSelectedSaleIds(
                                event.target.checked ? sales.map((sale) => sale.id) : []
                              );
                            }}
                            disabled={bulkDeleting || deletingSaleId !== null}
                            className="h-4 w-4 cursor-pointer accent-red-600"
                          />
                        </th>
                      )}
                      {[t.date, t.customer, t.supplier, t.type, t.weight, ...(canViewFinancial ? [t.rate, t.amount, t.commissionCol, t.paikarBalance] : []), t.statusCol, ...((canDeleteSale || canEditSale) ? [t.action] : [])].map((heading) => (
                        <th key={heading} className={`px-4 py-3 font-semibold ${heading === t.action || heading === t.statusCol || heading === t.commissionCol || heading === t.paikarBalance ? "print:hidden" : ""}`}>{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eee9df]">
                    {sales.map((sale) => (
                      <tr key={sale.id} className="hover:bg-[#fcfbf8]">
                        {canDeleteSale && (
                          <td className="px-4 py-4 print:hidden">
                            <input
                              type="checkbox"
                              aria-label={isBn ? "এই বিক্রয় নির্বাচন করুন" : "Select this sale"}
                              checked={selectedSaleIds.includes(sale.id)}
                              onChange={(event) => {
                                setSelectedSaleIds((current) =>
                                  event.target.checked
                                    ? [...current, sale.id]
                                    : current.filter((id) => id !== sale.id)
                                );
                              }}
                              disabled={bulkDeleting || deletingSaleId !== null}
                              className="h-4 w-4 cursor-pointer accent-red-600"
                            />
                          </td>
                        )}
                        <td className="whitespace-nowrap px-4 py-4">{dateLabel(sale.saleDate, locale)}</td>
                        <td className="px-4 py-4 font-medium">{sale.paikar.name}</td>
                        <td className="px-4 py-4">{sale.bepari.name}</td>
                        <td className="px-4 py-4">{sale.fishType.name}</td>
                        <td className="whitespace-nowrap px-4 py-4">{formatNumber(sale.finalWeight ?? sale.totalKg, { maximumFractionDigits: 3 })} kg</td>
                        {canViewFinancial && (
                          <>
                            <td className="whitespace-nowrap px-4 py-4">{sale.ratePerKg == null ? "—" : money(sale.ratePerKg, locale)}</td>
                            <td className="whitespace-nowrap px-4 py-4 font-medium">{money(sale.finalTotalAmount ?? sale.grossAmount ?? 0, locale)}</td>
                            <td className="whitespace-nowrap px-4 py-4 font-medium print:hidden">{money(sale.commissionAmount ?? 0, locale)}</td>
                            <td className="whitespace-nowrap px-4 py-4 font-semibold print:hidden">{money(paikars.find((paikar) => paikar.id === sale.paikar.id)?.outstanding ?? 0, locale)}</td>
                          </>
                        )}
                        <td className="px-4 py-4 print:hidden">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${sale.isComplete ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                            {sale.isComplete ? t.completed : t.pendingStatus}
                          </span>
                        </td>
                        {(canDeleteSale || canEditSale) && (<td className="whitespace-nowrap px-4 py-4 print:hidden">)
                            {canEditSale && historicalSalesEditingEnabled && (
                              <button
                                type="button"
                                onClick={() => openSaleEditor(sale)}
                                className="mr-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                              >
                                {isBn ? "সম্পাদনা" : "Edit"}
                              </button>
                            )}
                            {canDeleteSale && (
                              <button
                              type="button"
                              onClick={() => deleteSale(sale)}
                              disabled={deletingSaleId === sale.id}
                              className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {deletingSaleId === sale.id ? t.deleting : t.delete}
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-[#17243a] bg-[#f8f6f0]">
                    <tr className="font-bold">
                      <td colSpan={5} className="px-4 py-4">
                        {isBn ? "\u09AE\u09CB\u099F" : "TOTAL"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        {formatNumber(summary.totalKg, { maximumFractionDigits: 3 })} kg
                      </td>
                      {canViewFinancial && (
                        <>
                          <td className="px-4 py-4"></td>
                          <td className="whitespace-nowrap px-4 py-4">
                            {money(summary.grossAmount ?? 0, locale)}
                          </td>
                        </>
                      )}
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eee9df] px-5 py-4 print:hidden">
                <p className="text-xs text-slate-500">{t.page} {formatNumber(page)} / {formatNumber(totalPages)}</p>
                <div className="flex gap-2">
                  <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40">{t.previous}</button>
                  <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40">{t.next}</button>
                </div>
              </div>

              {canViewFinancial && (summary.paikarSummary?.length ?? 0) > 0 && (
                <section className="hidden print:block mt-8 break-inside-avoid">
                  <h3 className="mb-3 text-base font-bold text-[#17243a]">
                    {isBn ? "\u09AA\u09BE\u0987\u0995\u09BE\u09B0\u09AD\u09BF\u09A4\u09CD\u09A4\u09BF\u0995 \u09AC\u09BF\u0995\u09CD\u09B0\u09DF \u09B8\u09BE\u09B0\u09B8\u0982\u0995\u09CD\u09B7\u09C7\u09AA" : "Paikar-wise Sales Summary"}
                  </h3>
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b-2 border-slate-400">
                        <th className="px-3 py-2">{isBn ? "\u09AA\u09BE\u0987\u0995\u09BE\u09B0\u09C7\u09B0 \u09A8\u09BE\u09AE" : "Paikar Name"}</th>
                        <th className="px-3 py-2">{isBn ? "\u09AE\u09CB\u099F \u09B8\u09C7\u09B2 \u098F\u09A8\u09CD\u099F\u09CD\u09B0\u09BF" : "Total Sale Entries"}</th>
                        <th className="px-3 py-2">{isBn ? "\u09AE\u09CB\u099F \u0993\u099C\u09A8 (\u0995\u09C7\u099C\u09BF)" : "Total Weight (Kg)"}</th>
                        <th className="px-3 py-2">{isBn ? "\u09AE\u09CB\u099F \u09AC\u09BF\u0995\u09CD\u09B0\u09DF \u09AE\u09C2\u09B2\u09CD\u09AF" : "Total Sales Value"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.paikarSummary?.map((item) => (
                        <tr key={item.id} className="border-b border-slate-200">
                          <td className="px-3 py-2">{item.name}</td>
                          <td className="px-3 py-2">{formatNumber(item.count)}</td>
                          <td className="px-3 py-2">{formatNumber(item.totalKg, { maximumFractionDigits: 3 })} kg</td>
                          <td className="px-3 py-2">{money(item.totalSales, locale)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t-2 border-[#17243a] bg-[#f8f6f0] font-bold">
                      <tr>
                        <td className="px-3 py-3">{isBn ? "\u09B8\u09B0\u09CD\u09AC\u09AE\u09CB\u099F" : "GRAND TOTAL"}</td>
                        <td className="px-3 py-3">{formatNumber(summary.totalCount)}</td>
                        <td className="px-3 py-3">{formatNumber(summary.totalKg, { maximumFractionDigits: 3 })} kg</td>
                        <td className="px-3 py-3">{money(summary.grossAmount ?? 0, locale)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </section>
              )}
            </>
          )}
        </section>
      </div>
      </div>

      <style jsx global>{`
        @media print {
          @page { size: A4 landscape; margin: 10mm; }
          body * { visibility: hidden !important; }
          .sales-print-area, .sales-print-area * { visibility: visible !important; }
          .sales-print-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            overflow: visible !important;
            border: none !important;
            box-shadow: none !important;
            background: white !important;
          }
          .sales-print-area .overflow-x-auto { overflow: visible !important; }
          .sales-print-area table { width: 100% !important; min-width: 0 !important; font-size: 9pt !important; }
          .sales-print-area th, .sales-print-area td { padding: 6px !important; color: black !important; }
          .sales-print-area tr { break-inside: avoid; }
        }
      `}</style>
    </main>
  );
}
