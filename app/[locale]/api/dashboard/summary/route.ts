import { NextResponse } from "next/server";
import { prisma, pgPool } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const measureQuery = async <T,>(name: string, query: Promise<T>): Promise<T> => {
      const started = performance.now();
      try {
        return await query;
      } finally {
        console.info(`[PERF] dashboard-query ${name}: ${Math.round(performance.now() - started)}ms`);
      }
    };

    const requestStarted = performance.now();
    const user = await getCurrentUserProfile();
    const authFinished = performance.now();
    console.info("[PERF] dashboard-summary authMs:", Math.round(authFinished - requestStarted));

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role === "SALES" || user.role === "STAFF") {
      // Bangladesh local day: UTC+6
      const now = new Date();
      const bdNow = new Date(now.getTime() + 6 * 60 * 60 * 1000);

      const startOfDay = new Date(Date.UTC(
        bdNow.getUTCFullYear(),
        bdNow.getUTCMonth(),
        bdNow.getUTCDate()
      ) - 6 * 60 * 60 * 1000);

      const endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);

      const operationalSales = await measureQuery("todaySales", prisma.sale.aggregate({
        where: {
          saleDate: { gte: startOfDay, lt: endOfDay },
          isComplete: true,
        },
        _sum: { totalKg: true },
        _count: { id: true },
      }));

      return NextResponse.json({
        success: true,
        userRole: user.role,
        data: {
          fishSold: Number(operationalSales._sum.totalKg ?? 0),
          todaySaleCount: operationalSales._count.id,
          updatedAt: new Date().toISOString(),
        },
      });
    }

    if (user.role !== "ADMIN" && user.role !== "MANAGEMENT") {
      return NextResponse.json(
        { error: "Forbidden." },
        { status: 403 }
      );
    }

    // Bangladesh local day: UTC+6
    const now = new Date();
    const bdNow = new Date(now.getTime() + 6 * 60 * 60 * 1000);

    const startOfDay = new Date(Date.UTC(
      bdNow.getUTCFullYear(),
      bdNow.getUTCMonth(),
      bdNow.getUTCDate()
    ) - 6 * 60 * 60 * 1000);

    const endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);

    console.info("[PERF] pg-pool before dashboard queries", {
      totalCount: pgPool.totalCount,
      idleCount: pgPool.idleCount,
      waitingCount: pgPool.waitingCount,
    });

    const databaseStarted = performance.now();
    const [
      todaySales,
      bepariSales,
      bepariBalances,
      bepariPayments,

      paikarPayments,
      paikarBalances,
      cashTotals,
      businessSettings,
    ] = await Promise.all([
      measureQuery("todaySales", prisma.sale.aggregate({
        where: {
          saleDate: { gte: startOfDay, lt: endOfDay },
          isComplete: true,
        },
        _sum: { grossAmount: true, totalKg: true },
        _count: { id: true },
      })),

      measureQuery("bepariSales", prisma.sale.aggregate({
        where: { isComplete: true },
        _sum: {
          grossAmount: true,
          commissionAmount: true,
        },
      })),

      measureQuery("bepariBalances", prisma.bepari.aggregate({
        _sum: { openingBalance: true },
      })),

      measureQuery("bepariPayments", prisma.bepariPayment.aggregate({
        where: { status: "PAID" },
        _sum: { amount: true },
      })),


      measureQuery("paikarPayments", prisma.paikarPayment.aggregate({
        where: { status: "PAID" },
        _sum: { amount: true },
      })),

      measureQuery("paikarBalances", prisma.paikar.aggregate({
        _sum: { openingBalance: true },
      })),

      measureQuery("cashTotals", prisma.cashbookEntry.groupBy({
        by: ["entryType"],
        where: { entryType: { in: ["INCOME", "EXPENSE"] } },
        _sum: { amount: true },
      })),

      measureQuery("businessSettings", prisma.businessSetting.findFirst()),
    ]);
    console.info("[PERF] pg-pool after dashboard queries", {
      totalCount: pgPool.totalCount,
      idleCount: pgPool.idleCount,
      waitingCount: pgPool.waitingCount,
    });

    console.info("[PERF] dashboard-summary databaseMs:", Math.round(performance.now() - databaseStarted));

    const number = (value: unknown) => Number(value ?? 0);

    const todayGrossSales = number(todaySales._sum.grossAmount);
    const todayFishSold = number(todaySales._sum.totalKg);

    const bepariPayable =
      number(bepariBalances._sum.openingBalance) +
      number(bepariSales._sum.grossAmount) -
      number(bepariSales._sum.commissionAmount) -
      number(bepariPayments._sum.amount);

    const paikarReceivable =
      number(bepariSales._sum.grossAmount) +
      number(paikarBalances._sum.openingBalance) -
      number(paikarPayments._sum.amount);

    const cashIncome = cashTotals.find(
      (entry) => entry.entryType === "INCOME"
    );

    const cashExpense = cashTotals.find(
      (entry) => entry.entryType === "EXPENSE"
    );

    const cashBalance =
      number(businessSettings?.openingCashBalance) +
      number(cashIncome?._sum.amount) -
      number(cashExpense?._sum.amount);

    return NextResponse.json({
      success: true,
      data: {
        todaySales: todayGrossSales,
        fishSold: todayFishSold,
        bepariPayable,
        paikarReceivable,
        cashBalance,
        todaySaleCount: todaySales._count.id,
        updatedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("Dashboard summary error:", error);
    return NextResponse.json(
      { error: "Failed to load dashboard summary" },
      { status: 500 }
    );
  }
}
