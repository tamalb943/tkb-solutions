import { getCommissionFallback, isLalIchaFishType } from "@/lib/commission";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

async function getCommission(fishTypeId: string, fishName: string, rate: number) {
  const isLalIcha = isLalIchaFishType(fishName);

  const tier = await prisma.commissionTier.findFirst({
    where: {
      fishTypeId: isLalIcha ? fishTypeId : null,
      minPrice: { lte: rate },
      OR: [
        { maxPrice: null },
        { maxPrice: { gte: rate } },
      ],
    },
    orderBy: { minPrice: "desc" },
  });

  return tier ? Number(tier.commissionPerKg) : getCommissionFallback(fishName, rate);
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date") || new Date().toISOString().slice(0, 10);
    const date = new Date(`${dateParam}T00:00:00.000Z`);

    if (Number.isNaN(date.getTime())) {
      return NextResponse.json({ error: "Invalid date" }, { status: 400 });
    }

    const canViewFinancial =
      user.role === "ADMIN" || user.role === "MANAGEMENT";

    const permissions = {
      canAddSales:
        user.role === "ADMIN" ||
        (user.role === "MANAGEMENT" && user.canAddSales === true),
      canEditSales:
        user.role === "ADMIN" ||
        (user.role === "MANAGEMENT" && user.canEditSales === true),
      canDeleteSales:
        user.role === "ADMIN" ||
        (user.role === "MANAGEMENT" && user.canDeleteSales === true),
    };
    console.info("[DAILY TUKKA AUTH DEBUG]", {
      role: user.role,
      isActive: user.isActive,
      canAddSales: user.canAddSales,
      canEditSales: user.canEditSales,
      canDeleteSales: user.canDeleteSales,
      calculatedPermissions: permissions,
    });

    const dailyTukka = await prisma.dailyTukka.findUnique({
      where: { date },
      include: {
        sales: {
          include: {
            paikar: {
              select: { id: true, name: true },
            },
            bepari: {
              select: { id: true, name: true },
            },
            fishType: {
              select: { id: true, name: true },
            },
            bags: {
              select: { id: true, bagNumber: true, weightKg: true, indicator: true },
              orderBy: { bagNumber: "asc" },
            },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    const responseDaily = dailyTukka
      ? {
          ...dailyTukka,
          sales: canViewFinancial
            ? dailyTukka.sales
            : dailyTukka.sales.map((sale) => ({
                id: sale.id,
                saleDate: sale.saleDate,
                totalKg: sale.totalKg,
                totalBostaWeight: sale.totalBostaWeight,
                motBostarShongkha: sale.motBostarShongkha,
                finalWeight: sale.finalWeight,
                isComplete: sale.isComplete,
                paikar: sale.paikar,
                bepari: sale.bepari,
                fishType: sale.fishType,
                bags: sale.bags,
              })),
        }
      : null;

    return NextResponse.json({
      daily: responseDaily,
      userRole: user.role,
      permissions,
    });
  } catch (error) {
    console.error("Daily Tukka fetch error:", error);
    return NextResponse.json(
      { error: "Could not load daily sales" },
      { status: 500 }
    );
  }
}
export async function POST(request: Request) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (
      user.role !== "ADMIN" &&
      !(user.role === "MANAGEMENT" && user.canAddSales)
    ) {
      return NextResponse.json(
        { error: "You do not have permission to create sales." },
        { status: 403 }
      );
    }

    const body = await request.json();

    if (!body.date || !body.paikarId || !body.bepariId || !body.fishTypeId) {
      return NextResponse.json(
        { error: "Date, customer, supplier and fish type are required" },
        { status: 400 }
      );
    }

    if (!Array.isArray(body.bags) || body.bags.length === 0) {
      return NextResponse.json(
        { error: "Enter at least one bag weight" },
        { status: 400 }
      );
    }

    const date = new Date(`${body.date}T00:00:00.000Z`);

    if (Number.isNaN(date.getTime())) {
      return NextResponse.json({ error: "Invalid date" }, { status: 400 });
    }

    const bagEntries: { weight: number; indicator: string }[] = body.bags.map((value: unknown) => {
      if (typeof value === "object" && value !== null) {
        const entry = value as { weight?: unknown; indicator?: unknown };
        return {
          weight: Number(entry.weight),
          indicator: typeof entry.indicator === "string" ? entry.indicator.toUpperCase() : "B",
        };
      }
      return { weight: Number(value), indicator: "B" };
    });

    if (bagEntries.some((bag) =>
      !Number.isFinite(bag.weight) || bag.weight <= 0 ||
      !["B", "P", "K", "H", "T"].includes(bag.indicator)
    )) {
      return NextResponse.json(
        { error: "Each bag needs a valid weight and B, P, K, H or T indicator." },
        { status: 400 }
      );
    }

    const weights = bagEntries.map((bag) => bag.weight);

    if (weights.some((weight: number) => !Number.isFinite(weight) || weight <= 0)) {
      return NextResponse.json(
        { error: "Every bag must have a weight greater than zero" },
        { status: 400 }
      );
    }

    const rate =
      body.ratePerKg === "" || body.ratePerKg === null || body.ratePerKg === undefined
        ? null
        : Number(body.ratePerKg);

    if (
      rate !== null &&
      user.role !== "ADMIN" &&
      !(user.role === "MANAGEMENT" && user.canEditSales === true)
    ) {
      return NextResponse.json(
        { error: "You do not have permission to enter a selling rate." },
        { status: 403 }
      );
    }

    if (rate !== null && (!Number.isFinite(rate) || rate <= 0)) {
      return NextResponse.json({ error: "Invalid selling rate" }, { status: 400 });
    }

    const totalBostaWeight = Number(body.totalBostaWeight ?? 0);
    const totalBostaPrice = Number(body.totalBostaPrice ?? 0);
    const motBostarShongkha = Number(body.motBostarShongkha ?? 0);

    if (!Number.isInteger(motBostarShongkha) || motBostarShongkha < 0) {
      return NextResponse.json(
        { error: "Total bosta count must be a non-negative integer." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(totalBostaWeight) || totalBostaWeight < 0) {
      return NextResponse.json(
        { error: "Bosta weight must be zero or greater" },
        { status: 400 }
      );
    }

    if (!Number.isFinite(totalBostaPrice) || totalBostaPrice < 0) {
      return NextResponse.json(
        { error: "Bosta price must be zero or greater" },
        { status: 400 }
      );
    }

    const [paikar, bepari, fishType] = await Promise.all([
      prisma.paikar.findFirst({ where: { id: body.paikarId, isActive: true } }),
      prisma.bepari.findFirst({ where: { id: body.bepariId, isActive: true } }),
      prisma.fishType.findFirst({ where: { id: body.fishTypeId, isActive: true } }),
    ]);

    if (!paikar || !bepari || !fishType) {
      return NextResponse.json(
        { error: "Customer, supplier or fish type not found" },
        { status: 404 }
      );
    }

    const totalKg = weights.reduce(
      (sum: number, weight: number) => sum + weight,
      0
    );

    if (totalBostaWeight >= totalKg) {
      return NextResponse.json(
        { error: "Bosta weight must be less than total measured weight" },
        { status: 400 }
      );
    }

    const finalWeight = Number((totalKg - totalBostaWeight).toFixed(3));

    const daily = await prisma.dailyTukka.upsert({
      where: { date },
      create: { date },
      update: {},
    });

    if (daily.isClosed) {
      return NextResponse.json(
        { error: "This business day is permanently closed. New sales cannot be added." },
        { status: 403 }
      );
    }

    let commissionPerKg: number | null = null;
    let grossAmount: number | null = null;
    let finalTotalAmount: number | null = null;
    let commissionAmount: number | null = null;
    let netPayable: number | null = null;

    if (rate !== null) {
      commissionPerKg = await getCommission(body.fishTypeId, fishType.name, rate);

      grossAmount = Number((finalWeight * rate).toFixed(2));
      finalTotalAmount = Number((grossAmount + totalBostaPrice).toFixed(2));

      if (finalTotalAmount < 0) {
        return NextResponse.json(
          { error: "Bosta price cannot exceed the gross sale amount" },
          { status: 400 }
        );
      }

      commissionAmount = Number((finalWeight * commissionPerKg).toFixed(2));
      netPayable = Number((finalTotalAmount - commissionAmount).toFixed(2));

      if (netPayable < 0) {
        return NextResponse.json(
          { error: "Commission cannot exceed the final sale amount." },
          { status: 400 }
        );
      }
    }

    const sale = await prisma.sale.create({
      data: {
        dailyTukkaId: daily.id,
        paikarId: paikar.id,
        bepariId: bepari.id,
        fishTypeId: fishType.id,
        saleDate: date,
        totalKg,
        totalBostaWeight,
        totalBostaPrice,
        motBostarShongkha,
        finalWeight,
        ratePerKg: rate,
        grossAmount,
        finalTotalAmount,
        commissionPerKg,
        commissionAmount,
        netPayable,
        isComplete: rate !== null,
        createdById: user.id,
        bags: {
          create: bagEntries.map((bag, index) => ({
            bagNumber: index + 1,
            weightKg: bag.weight,
            indicator: bag.indicator,
          })),
        },
      },
      include: {
        paikar: true,
        bepari: true,
        fishType: true,
        bags: true,
      },
    });

    return NextResponse.json(sale, { status: 201 });
  } catch (error) {
    console.error("Sale creation error:", error);
    return NextResponse.json(
      { error: "Could not record sale" },
      { status: 500 }
    );
  }
}
