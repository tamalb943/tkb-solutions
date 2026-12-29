import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";
import { requirePermission } from "@/lib/permissions";
import { Prisma } from "@/app/generated/prisma/client";

export const dynamic = "force-dynamic";

function getDhakaDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user || user.role !== "ADMIN" || !user.isActive) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const status = request.nextUrl.searchParams.get("status") || "PENDING";

    if (!["PENDING", "APPROVED", "REJECTED", "ALL"].includes(status)) {
      return NextResponse.json(
        { error: "Invalid request status." },
        { status: 400 }
      );
    }

    const requests = await prisma.changeRequest.findMany({
      where: {
        entity: "Sale",
        ...(status !== "ALL" && {
          status: status as "PENDING" | "APPROVED" | "REJECTED",
        }),
      },
      include: {
        requestedBy: {
          select: { id: true, name: true, email: true },
        },
        reviewedBy: {
          select: { id: true, name: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ requests });
  } catch (error) {
    console.error("Change request list error:", error);

    return NextResponse.json(
      { error: "Unable to load change requests." },
      { status: 500 }
    );
  }
}
export async function POST(request: NextRequest) {
  try {
    const auth = await requirePermission("canEditSales");

    if (auth.response) return auth.response;

    if (!auth.user || auth.user.role !== "MANAGEMENT") {
      return NextResponse.json(
        { error: "Only authorised Management users can submit change requests." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const reason =
      typeof body.reason === "string" ? body.reason.trim() : "";

    if (reason.length < 5 || reason.length > 1000) {
      return NextResponse.json(
        { error: "A reason between 5 and 1000 characters is required." },
        { status: 400 }
      );
    }

    if (!body.saleId || typeof body.saleId !== "string") {
      return NextResponse.json(
        { error: "A valid sale ID is required." },
        { status: 400 }
      );
    }

    const settings = await prisma.businessSetting.findFirst();

    if (settings?.historicalSalesEditingEnabled === false) {
      return NextResponse.json(
        { error: "Historical sales editing is currently disabled by Admin." },
        { status: 403 }
      );
    }

    if (settings?.historicalSalesRequireApproval === false) {
      return NextResponse.json(
        { error: "Approval is disabled. Use the direct sales editing endpoint." },
        { status: 409 }
      );
    }

    const sale = await prisma.sale.findUnique({
      where: { id: body.saleId },
      include: {
        dailyTukka: true,
        bags: { orderBy: { bagNumber: "asc" } },
        invoiceItems: {
          include: { invoice: { select: { status: true } } },
        },
        paymentAllocations: { select: { id: true } },
      },
    });

    if (!sale) {
      return NextResponse.json(
        { error: "Sale not found." },
        { status: 404 }
      );
    }

    const businessDate = sale.dailyTukka.date.toISOString().slice(0, 10);

    if (businessDate >= getDhakaDate()) {
      return NextResponse.json(
        { error: "Approval requests are only required for previous-day sales." },
        { status: 400 }
      );
    }

    if (sale.invoiceItems.some((item) => item.invoice.status !== "VOID")) {
      return NextResponse.json(
        { error: "This sale is linked to an active invoice and cannot be edited." },
        { status: 409 }
      );
    }

    if (sale.paymentAllocations.length > 0) {
      return NextResponse.json(
        { error: "This sale has allocated payments and cannot be edited." },
        { status: 409 }
      );
    }

    const paikarId = body.paikarId ?? sale.paikarId;
    const bepariId = body.bepariId ?? sale.bepariId;
    const fishTypeId = body.fishTypeId ?? sale.fishTypeId;

    const weights =
      body.bags !== undefined
        ? Array.isArray(body.bags)
          ? body.bags.map(Number)
          : []
        : sale.bags.map((bag) => Number(bag.weightKg));

    const ratePerKg = Number(body.ratePerKg ?? sale.ratePerKg);

    const totalBostaWeight = Number(
      body.totalBostaWeight ?? sale.totalBostaWeight
    );

    const totalBostaPrice = Number(
      body.totalBostaPrice ?? sale.totalBostaPrice
    );
    const motBostarShongkha = Number(
      body.motBostarShongkha ?? sale.motBostarShongkha ?? 0
    );

    if (
      !Array.isArray(weights) ||
      weights.length === 0 ||
      weights.some((weight: number) => !Number.isFinite(weight) || weight <= 0)
    ) {
      return NextResponse.json(
        { error: "Enter valid positive bag weights." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(ratePerKg) || ratePerKg <= 0) {
      return NextResponse.json(
        { error: "A valid sale rate is required." },
        { status: 400 }
      );
    }

    if (
      !Number.isFinite(totalBostaWeight) ||
      totalBostaWeight < 0 ||
      !Number.isFinite(totalBostaPrice) ||
      totalBostaPrice < 0 ||
      !Number.isInteger(motBostarShongkha) ||
      motBostarShongkha < 0
    ) {
      return NextResponse.json(
        { error: "Bosta weight and price must be valid non-negative numbers." },
        { status: 400 }
      );
    }

    const totalKg = weights.reduce(
      (sum: number, weight: number) => sum + weight,
      0
    );

    if (totalBostaWeight >= totalKg) {
      return NextResponse.json(
        { error: "Bosta weight must be less than total measured weight." },
        { status: 400 }
      );
    }

    const [paikar, bepari, fishType] = await Promise.all([
      prisma.paikar.findFirst({
        where: { id: paikarId, isActive: true },
        select: { id: true },
      }),
      prisma.bepari.findFirst({
        where: { id: bepariId, isActive: true },
        select: { id: true },
      }),
      prisma.fishType.findFirst({
        where: {
          id: fishTypeId,
          OR: [{ isActive: true }, { id: sale.fishTypeId }],
        },
        select: { id: true },
      }),
    ]);

    if (!paikar || !bepari || !fishType) {
      return NextResponse.json(
        { error: "Customer, supplier or fish type not found." },
        { status: 404 }
      );
    }

    const proposedData = {
      paikarId,
      bepariId,
      fishTypeId,
      bags: weights,
      ratePerKg,
      totalBostaWeight,
      totalBostaPrice,
      motBostarShongkha,
    } as Prisma.InputJsonObject;

    const oldData = {
      paikarId: sale.paikarId,
      bepariId: sale.bepariId,
      fishTypeId: sale.fishTypeId,
      bags: sale.bags.map((bag) => ({
        bagNumber: bag.bagNumber,
        weightKg: Number(bag.weightKg),
      })),
      ratePerKg: sale.ratePerKg === null ? null : Number(sale.ratePerKg),
      totalBostaWeight: Number(sale.totalBostaWeight),
      totalBostaPrice: Number(sale.totalBostaPrice),
      motBostarShongkha: sale.motBostarShongkha,
    } as Prisma.InputJsonObject;

    const result = await prisma.$transaction(async (tx) => {
      const pending = await tx.changeRequest.findFirst({
        where: {
          entity: "Sale",
          entityId: sale.id,
          status: "PENDING",
        },
        select: { id: true },
      });

      if (pending) {
        throw new Error("PENDING_REQUEST_EXISTS");
      }

      return tx.changeRequest.create({
        data: {
          entity: "Sale",
          entityId: sale.id,
          action: "UPDATE",
          reason,
          oldData,
          proposedData,
          requestedById: auth.user!.id,
        },
        select: {
          id: true,
          entity: true,
          entityId: true,
          action: true,
          status: true,
          reason: true,
          createdAt: true,
        },
      });
    });

    return NextResponse.json(
      {
        message: "Sales change request submitted for Admin approval.",
        request: result,
      },
      { status: 201 }
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "PENDING_REQUEST_EXISTS"
    ) {
      return NextResponse.json(
        { error: "A pending change request already exists for this sale." },
        { status: 409 }
      );
    }

    console.error("Sales change request error:", error);

    return NextResponse.json(
      { error: "Unable to submit sales change request." },
      { status: 500 }
    );
  }
}
