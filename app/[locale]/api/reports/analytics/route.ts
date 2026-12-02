import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

function money(value: unknown) {
  return Number(value || 0);
}

function bdDateKey(date: Date) {
  return new Date(date.getTime() + 6 * 60 * 60 * 1000)
    .toISOString().slice(0, 10);
}

function bdStart(date: string) {
  return new Date(`${date}T00:00:00+06:00`);
}

function saleDateStart(date: string) {
  return new Date(`${date}T00:00:00.000Z`);
}

function addOneDay(date: Date) {
  return new Date(date.getTime() + 86400000);
}

function validDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(bdStart(value).getTime()) &&
    bdDateKey(bdStart(value)) === value;
}

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!["ADMIN", "MANAGEMENT"].includes(user.role)) {
      return NextResponse.json(
        { error: "Forbidden." },
        { status: 403 }
      );
    }

    const now = new Date();
    const today = bdDateKey(now);
    const defaultFrom = bdDateKey(
      new Date(bdStart(today).getTime() - 29 * 86400000)
    );

    const from = request.nextUrl.searchParams.get("from") || defaultFrom;
    const to = request.nextUrl.searchParams.get("to") || today;

    if (!validDate(from) || !validDate(to) || from > to) {
      return NextResponse.json(
        { error: "Invalid date range." },
        { status: 400 }
      );
    }

    // Sales use UTC-midnight business dates.
    const salesStart = saleDateStart(from);
    const salesEnd = addOneDay(saleDateStart(to));

    // Payments and financial entries use actual timestamps in Bangladesh time.
    const financialStart = bdStart(from);
    const financialEnd = addOneDay(bdStart(to));

    const [
      sales,
      paikars,
      paikarSales,
      paikarPayments,
      beparis,
      invoices,
      bepariPayments,
      cashbookEntries,
      cashBepariPayments,
    ] = await Promise.all([
      prisma.sale.findMany({
        where: {
          isComplete: true,
          saleDate: { gte: salesStart, lt: salesEnd },
        },
        select: {
          id: true,
          saleDate: true,
          totalKg: true,
          grossAmount: true,
          commissionAmount: true,
          netPayable: true,
          ratePerKg: true,
          paikarId: true,
          bepariId: true,
          fishTypeId: true,
          paikar: { select: { name: true } },
          bepari: { select: { name: true } },
          fishType: { select: { name: true } },
        },
        orderBy: { saleDate: "asc" },
      }),

      prisma.paikar.findMany({
        where: { isActive: true },
        select: { id: true, name: true, openingBalance: true },
      }),

      prisma.sale.groupBy({
        by: ["paikarId"],
        where: { isComplete: true },
        _sum: { grossAmount: true },
      }),

      prisma.paikarPayment.groupBy({
        by: ["paikarId"],
        where: { status: "PAID" },
        _sum: { amount: true },
      }),

      prisma.bepari.findMany({
        where: { isActive: true },
        select: { id: true, name: true, openingBalance: true },
      }),

      prisma.bepariInvoice.groupBy({
        by: ["bepariId"],
        where: { status: "ISSUED" },
        _sum: { netPayable: true },
      }),

      prisma.bepariPayment.findMany({
        where: { status: "PAID" },
        select: {
          id: true,
          bepariId: true,
          invoiceId: true,
          amount: true,
          method: true,
          paymentDate: true,
        },
      }),

      prisma.cashbookEntry.findMany({
        where: {
          entryType: "EXPENSE",
          entryDate: { gte: financialStart, lt: financialEnd },
        },
        select: {
          id: true,
          amount: true,
          method: true,
          reference: true,
          entryDate: true,
          description: true,
        },
      }),

      prisma.bepariPayment.findMany({
        where: {
          status: "PAID",
          method: "CASH",
          paymentDate: { gte: financialStart, lt: financialEnd },
        },
        select: { id: true },
      }),
    ]);

    // Sales KPIs for the selected period.
    const totalSales = sales.reduce(
      (sum, sale) => sum + money(sale.grossAmount), 0
    );

    const totalCommission = sales.reduce(
      (sum, sale) => sum + money(sale.commissionAmount), 0
    );

    const totalKg = sales.reduce(
      (sum, sale) => sum + money(sale.totalKg), 0
    );

    // Daily sales trend.
    const dailyMap = new Map<string, {
      sales: number;
      commission: number;
      kg: number;
    }>();

    for (const sale of sales) {
      const date = sale.saleDate.toISOString().slice(0, 10);
      const current = dailyMap.get(date) || {
        sales: 0,
        commission: 0,
        kg: 0,
      };

      current.sales += money(sale.grossAmount);
      current.commission += money(sale.commissionAmount);
      current.kg += money(sale.totalKg);
      dailyMap.set(date, current);
    }

    const dailyTrend = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, values]) => ({ date, ...values }));

    // Fish-wise sales and commission.
    const fishMap = new Map<string, {
      fishType: string;
      sales: number;
      commission: number;
      kg: number;
    }>();

    for (const sale of sales) {
      const key = sale.fishTypeId;
      const current = fishMap.get(key) || {
        fishType: sale.fishType.name,
        sales: 0,
        commission: 0,
        kg: 0,
      };

      current.sales += money(sale.grossAmount);
      current.commission += money(sale.commissionAmount);
      current.kg += money(sale.totalKg);
      fishMap.set(key, current);
    }

    const fishPerformance = Array.from(fishMap.values())
      .sort((a, b) => b.commission - a.commission);

    // Paikar outstanding balances: opening balance + completed sales - paid payments.
    const paikarSalesMap = new Map(
      paikarSales.map((item) => [
        item.paikarId,
        money(item._sum.grossAmount),
      ])
    );

    const paikarPaymentMap = new Map(
      paikarPayments.map((item) => [
        item.paikarId,
        money(item._sum.amount),
      ])
    );

    const paikarBalances = paikars.map((paikar) => {
      const salesValue = paikarSalesMap.get(paikar.id) || 0;
      const payments = paikarPaymentMap.get(paikar.id) || 0;
      const opening = money(paikar.openingBalance);

      return {
        name: paikar.name,
        openingBalance: opening,
        sales: salesValue,
        payments,
        outstanding: opening + salesValue - payments,
      };
    }).sort((a, b) => b.outstanding - a.outstanding);

    // Bepari outstanding: opening balance + issued invoices - invoice-linked payments.
    const issuedInvoiceMap = new Map(
      invoices.map((invoice) => [
        invoice.bepariId,
        money(invoice._sum.netPayable),
      ])
    );

    const issuedInvoiceIds = new Set(
      (await prisma.bepariInvoice.findMany({
        where: { status: "ISSUED" },
        select: { id: true },
      })).map((invoice) => invoice.id)
    );

    const bepariPaidMap = new Map<string, number>();
    const bepariAdvanceMap = new Map<string, number>();

    for (const payment of bepariPayments) {
      const amount = money(payment.amount);

      if (payment.invoiceId && issuedInvoiceIds.has(payment.invoiceId)) {
        bepariPaidMap.set(
          payment.bepariId,
          (bepariPaidMap.get(payment.bepariId) || 0) + amount
        );
      } else if (!payment.invoiceId) {
        bepariAdvanceMap.set(
          payment.bepariId,
          (bepariAdvanceMap.get(payment.bepariId) || 0) + amount
        );
      }
    }

    const bepariBalances = beparis.map((bepari) => {
      const opening = money(bepari.openingBalance);
      const invoiceTotal = issuedInvoiceMap.get(bepari.id) || 0;
      const payments = bepariPaidMap.get(bepari.id) || 0;
      const advances = bepariAdvanceMap.get(bepari.id) || 0;

      return {
        name: bepari.name,
        openingBalance: opening,
        invoices: invoiceTotal,
        invoicePayments: payments,
        advances,
        outstanding: opening + invoiceTotal - payments,
      };
    }).sort((a, b) => b.outstanding - a.outstanding);

    // Exclude supplier payments and bank-transfer movements from operating expenses.
    const supplierPaymentReferences = new Set(
      cashBepariPayments.map((payment) => payment.id)
    );

    const operatingExpenses = cashbookEntries
      .filter((entry) =>
        entry.method !== "BANK_TRANSFER" &&
        !(entry.reference && supplierPaymentReferences.has(entry.reference))
      );

    const expenseTotal = operatingExpenses.reduce(
      (sum, entry) => sum + money(entry.amount), 0
    );

    // Period Paikar sales leaderboard.
    const paikarPerformanceMap = new Map<string, {
      name: string;
      sales: number;
      kg: number;
      commission: number;
    }>();

    for (const sale of sales) {
      const current = paikarPerformanceMap.get(sale.paikarId) || {
        name: sale.paikar.name,
        sales: 0,
        kg: 0,
        commission: 0,
      };

      current.sales += money(sale.grossAmount);
      current.kg += money(sale.totalKg);
      current.commission += money(sale.commissionAmount);
      paikarPerformanceMap.set(sale.paikarId, current);
    }

    const topPaikars = Array.from(paikarPerformanceMap.values())
      .sort((a, b) => b.sales - a.sales)
      .slice(0, 10);

    const topBeparisMap = new Map<string, {
      name: string;
      sales: number;
      kg: number;
    }>();

    for (const sale of sales) {
      const current = topBeparisMap.get(sale.bepariId) || {
        name: sale.bepari.name,
        sales: 0,
        kg: 0,
      };

      current.sales += money(sale.grossAmount);
      current.kg += money(sale.totalKg);
      topBeparisMap.set(sale.bepariId, current);
    }

    const topBeparis = Array.from(topBeparisMap.values())
      .sort((a, b) => b.sales - a.sales)
      .slice(0, 10);

    return NextResponse.json({
      success: true,
      period: { from, to },
      summary: {
        totalSales,
        totalCommission,
        totalKg,
        operatingExpenses: expenseTotal,
        commissionAfterOperatingExpenses: totalCommission - expenseTotal,
        completedSalesCount: sales.length,
      },
      charts: {
        dailyTrend,
        fishPerformance,
        topPaikars,
        topBeparis,
      },
      balances: {
        paikarOutstanding: paikarBalances,
        bepariOutstanding: bepariBalances,
      },
      expenseDetails: {
        total: expenseTotal,
        count: operatingExpenses.length,
      },
    });
  } catch (error) {
    console.error("Report analytics API:", error);
    return NextResponse.json(
      { error: "Unable to generate report analytics." },
      { status: 500 }
    );
  }
}