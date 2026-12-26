import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";
import { Prisma } from "@/app/generated/prisma/client";

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const settings = await prisma.businessSetting.findFirst();

    const historicalSalesEditingEnabled =
      settings?.historicalSalesEditingEnabled ?? true;

    const historicalSalesRequireApproval =
      settings?.historicalSalesRequireApproval ?? true;

    const params = request.nextUrl.searchParams;
    const from = params.get("from");
    const to = params.get("to");
    const paikarId = params.get("paikarId");
    const bepariId = params.get("bepariId");
    const fishTypeId = params.get("fishTypeId");
    const status = params.get("status");
    const search = params.get("search")?.trim() || "";

    const page = Math.max(1, Number(params.get("page")) || 1);
    const pageSize = 20;

    const where: Prisma.SaleWhereInput = {};

    if (from) {
      const date = new Date(`${from}T00:00:00.000Z`);
      if (Number.isNaN(date.getTime())) {
        return NextResponse.json({ error: "Invalid start date" }, { status: 400 });
      }
      where.saleDate = { ...((where.saleDate as object) || {}), gte: date };
    }

    if (to) {
      const date = new Date(`${to}T00:00:00.000Z`);
      if (Number.isNaN(date.getTime())) {
        return NextResponse.json({ error: "Invalid end date" }, { status: 400 });
      }
      date.setUTCDate(date.getUTCDate() + 1);
      where.saleDate = { ...((where.saleDate as object) || {}), lt: date };
    }

    if (paikarId) where.paikarId = paikarId;
    if (bepariId) where.bepariId = bepariId;
    if (fishTypeId) where.fishTypeId = fishTypeId;

    if (status === "pending") where.isComplete = false;
    if (status === "completed") where.isComplete = true;

    if (search) {
      where.OR = [
        { paikar: { name: { contains: search, mode: "insensitive" } } },
        { bepari: { name: { contains: search, mode: "insensitive" } } },
        { fishType: { name: { contains: search, mode: "insensitive" } } },
      ];
    }

    const [sales, total, summarySales, pendingCount] = await Promise.all([
      prisma.sale.findMany({
        where,
        include: {
          paikar: { select: { id: true, name: true } },
          bepari: { select: { id: true, name: true } },
          fishType: { select: { id: true, name: true } },
          bags: { orderBy: { bagNumber: "asc" } },
        },
        orderBy: [{ saleDate: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.sale.count({ where }),
      prisma.sale.findMany({
        where,
        select: {
          totalKg: true,
          finalWeight: true,
          grossAmount: true,
          finalTotalAmount: true,
          commissionAmount: true,
          paikarId: true,
          paikar: { select: { id: true, name: true } },
        },
      }),
      prisma.sale.count({
        where: {
          ...where,
          isComplete: false,
        },
      }),
    ]);

    const totalKg = summarySales.reduce(
      (sum, sale) => sum + Number(sale.finalWeight ?? sale.totalKg ?? 0),
      0
    );

    const totalSalesValue = summarySales.reduce(
      (sum, sale) => sum + Number(sale.finalTotalAmount ?? sale.grossAmount ?? 0),
      0
    );

    const totalCommission = summarySales.reduce(
      (sum, sale) => sum + Number(sale.commissionAmount || 0),
      0
    );
    const paikarGroups = new Map<string, {
      id: string;
      name: string;
      count: number;
      totalKg: number;
      totalSales: number;
    }>();

    for (const sale of summarySales) {
      const current = paikarGroups.get(sale.paikarId) ?? {
        id: sale.paikarId,
        name: sale.paikar.name,
        count: 0,
        totalKg: 0,
        totalSales: 0,
      };

      current.count += 1;
      current.totalKg += Number(sale.finalWeight ?? sale.totalKg ?? 0);
      current.totalSales += Number(sale.finalTotalAmount ?? sale.grossAmount ?? 0);

      paikarGroups.set(sale.paikarId, current);
    }

    const paikarSummary = Array.from(paikarGroups.values())
      ;

    const pagination = {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    };

    if (user.role === "SALES" || user.role === "STAFF") {
      const safeSales = sales.map((sale) => ({
        id: sale.id,
        saleDate: sale.saleDate,
        totalKg: sale.totalKg,
        isComplete: sale.isComplete,
        paikar: sale.paikar,
        bepari: sale.bepari,
        fishType: sale.fishType,
        bags: sale.bags.map((bag) => ({
          id: bag.id,
          bagNumber: bag.bagNumber,
          weightKg: bag.weightKg,
        })),
      }));

      return NextResponse.json({
        sales: safeSales,
        userRole: user.role,
        permissions: {
          canDeleteSales: false,
          canEditSales: false,
          historicalSalesEditingEnabled,
          historicalSalesRequireApproval,
        },
        summary: {
          totalKg: totalKg,
          pendingCount,
          totalCount: total,
        },
        pagination,
      });
    }

    return NextResponse.json({
      sales,
      userRole: user.role,
      permissions: {
        canDeleteSales:
          user.role === "ADMIN" || user.canDeleteSales === true,
        canEditSales:
          user.role === "ADMIN" || user.canEditSales === true,
        historicalSalesEditingEnabled,
        historicalSalesRequireApproval,
      },
      summary: {
        totalKg: totalKg,
        grossAmount: totalSalesValue,
        commissionAmount: totalCommission,
        paikarSummary,
        pendingCount,
        totalCount: total,
      },
      pagination,
    });
  } catch (error) {
    console.error("Sales API error:", error);
    return NextResponse.json(
      { error: "Could not load sales records" },
      { status: 500 }
    );
  }
}
