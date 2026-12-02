import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getCommissionFallback, isLalIchaFishType } from "@/lib/commission";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission("canEditSales");

    if (auth.response) return auth.response;

    if (!auth.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();

    const sale = await prisma.sale.findUnique({
      where: { id },
      include: {
        fishType: true,
        paikar: true,
        bepari: true,
        dailyTukka: true,
        bags: { orderBy: { bagNumber: "asc" } },
        invoiceItems: {
          include: { invoice: { select: { status: true } } },
        },
        paymentAllocations: { select: { id: true } },
      },
    });

    if (!sale) {
      return NextResponse.json({ error: "Sale not found." }, { status: 404 });
    }

    if (sale.dailyTukka.isClosed) {
      return NextResponse.json(
        { error: "This Tukka day is closed." },
        { status: 409 }
      );
    }

    if (sale.invoiceItems.some((item) => item.invoice.status !== "VOID")) {
      return NextResponse.json(
        { error: "This sale is already included in an active invoice and cannot be edited." },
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

    const weights = body.bags !== undefined
      ? (Array.isArray(body.bags) ? body.bags.map(Number) : [])
      : sale.bags.map((bag) => Number(bag.weightKg));

    if (
      weights.length === 0 ||
      weights.some((weight: number) => !Number.isFinite(weight) || weight <= 0)
    ) {
      return NextResponse.json(
        { error: "Enter valid positive bag weights." },
        { status: 400 }
      );
    }

    const rate = Number(body.ratePerKg ?? sale.ratePerKg);

    if (!Number.isFinite(rate) || rate <= 0) {
      return NextResponse.json(
        { error: "A valid sale rate is required." },
        { status: 400 }
      );
    }

    const totalBostaWeight = Number(
      body.totalBostaWeight ?? sale.totalBostaWeight
    );
    const totalBostaPrice = Number(
      body.totalBostaPrice ?? sale.totalBostaPrice
    );

    if (
      !Number.isFinite(totalBostaWeight) ||
      totalBostaWeight < 0 ||
      !Number.isFinite(totalBostaPrice) ||
      totalBostaPrice < 0
    ) {
      return NextResponse.json(
        { error: "Bosta weight and price must be valid non-negative numbers." },
        { status: 400 }
      );
    }

    const [paikar, bepari, fishType] = await Promise.all([
      prisma.paikar.findFirst({
        where: { id: paikarId, isActive: true },
      }),
      prisma.bepari.findFirst({
        where: { id: bepariId, isActive: true },
      }),
      prisma.fishType.findFirst({ where: { id: fishTypeId, OR: [{ isActive: true }, { id: sale.fishTypeId }] } }),
    ]);

    if (!paikar || !bepari || !fishType) {
      return NextResponse.json(
        { error: "Customer, supplier or fish type not found." },
        { status: 404 }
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

    const finalWeight = Number((totalKg - totalBostaWeight).toFixed(3));

    const isLalIcha = isLalIchaFishType(fishType.name);

    const commissionTier = await prisma.commissionTier.findFirst({
      where: {
        fishTypeId: isLalIcha ? fishTypeId : null,
        minPrice: { lte: rate },
        OR: [
          { maxPrice: { gte: rate } },
          { maxPrice: null },
        ],
      },
      orderBy: { minPrice: "desc" },
    });

    const commissionPerKg = commissionTier
      ? Number(commissionTier.commissionPerKg)
      : getCommissionFallback(fishType.name, rate, sale.createdAt);

    if (commissionPerKg === null) {
      return NextResponse.json(
        { error: "No commission rate is configured for this sale price." },
        { status: 400 }
      );
    }

    const grossAmount = Number((finalWeight * rate).toFixed(2));
    const finalTotalAmount = Number((grossAmount + totalBostaPrice).toFixed(2));
    const commissionAmount = Number((finalWeight * commissionPerKg).toFixed(2));
    const netPayable = Number((finalTotalAmount - commissionAmount).toFixed(2));

    if (netPayable < 0) {
      return NextResponse.json(
        { error: "Commission cannot exceed the final sale amount." },
        { status: 400 }
      );
    }

    const oldData = {
      paikarId: sale.paikarId,
      bepariId: sale.bepariId,
      fishTypeId: sale.fishTypeId,
      bags: sale.bags.map((bag) => ({
        bagNumber: bag.bagNumber,
        weightKg: Number(bag.weightKg),
      })),
      totalKg: Number(sale.totalKg),
      totalBostaWeight: Number(sale.totalBostaWeight),
      totalBostaPrice: Number(sale.totalBostaPrice),
      finalWeight: Number(sale.finalWeight),
      ratePerKg: sale.ratePerKg === null ? null : Number(sale.ratePerKg),
      grossAmount: sale.grossAmount === null ? null : Number(sale.grossAmount),
      finalTotalAmount: sale.finalTotalAmount === null ? null : Number(sale.finalTotalAmount),
      commissionAmount: sale.commissionAmount === null ? null : Number(sale.commissionAmount),
      netPayable: sale.netPayable === null ? null : Number(sale.netPayable),
    };

    const updatedSale = await prisma.$transaction(async (tx) => {
      const updated = await tx.sale.update({
        where: { id },
        data: {
          paikarId,
          bepariId,
          fishTypeId,
          totalKg,
          totalBostaWeight,
          totalBostaPrice,
          finalWeight,
          ratePerKg: rate,
          grossAmount,
          finalTotalAmount,
          commissionPerKg,
          commissionAmount,
          netPayable,
          isComplete: true,
          bags: {
            deleteMany: {},
            create: weights.map((weight: number, index: number) => ({
              bagNumber: index + 1,
              weightKg: weight,
            })),
          },
        },
        include: {
          fishType: true,
          paikar: true,
          bepari: true,
          bags: { orderBy: { bagNumber: "asc" } },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: auth.user!.id,
          action: "UPDATE",
          entity: "Sale",
          entityId: id,
          description: `Tukka sale ${id} edited`,
          oldData,
          newData: {
            paikarId,
            bepariId,
            fishTypeId,
            bags: weights.map((weight: number, index: number) => ({
              bagNumber: index + 1,
              weightKg: weight,
            })),
            totalKg,
            totalBostaWeight,
            totalBostaPrice,
            finalWeight,
            ratePerKg: rate,
            grossAmount,
            finalTotalAmount,
            commissionPerKg,
            commissionAmount,
            netPayable,
          },
        },
      });

      return updated;
    });

    return NextResponse.json({
      message: "Sale updated and calculations recalculated.",
      sale: updatedSale,
    });
  } catch (error) {
    console.error("Update Tukka sale error:", error);
    return NextResponse.json(
      { error: "Unable to update sale." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission("canDeleteSales");

    if (auth.response) return auth.response;


    const { id } = await params;

    const sale = await prisma.sale.findUnique({
      where: { id },
      include: {
        dailyTukka: true,
        paikar: true,
        bepari: true,
        fishType: true,
        bags: { orderBy: { bagNumber: "asc" } },
        invoiceItems: {
          include: { invoice: { select: { status: true } } },
        },
        paikarInvoiceItems: { select: { id: true } },
        paymentAllocations: { select: { id: true } },
      },
    });

    if (!sale) {
      return NextResponse.json(
        { error: "Sale not found." },
        { status: 404 }
      );
    }

    if (sale.dailyTukka.isClosed) {
      return NextResponse.json(
        { error: "This Tukka day is closed. Sale cannot be deleted." },
        { status: 409 }
      );
    }

    if (sale.invoiceItems.length > 0) {
      return NextResponse.json(
        { error: "This sale is linked to an invoice. Remove the invoice link before deleting." },
        { status: 409 }
      );
    }

    if (sale.paikarInvoiceItems.length > 0) {
      return NextResponse.json(
        { error: "This sale is linked to a Paikar invoice. Remove or void the Paikar invoice before deleting." },
        { status: 409 }
      );
    }

    if (sale.paymentAllocations.length > 0) {
      return NextResponse.json(
        { error: "This sale has allocated payments and cannot be deleted." },
        { status: 409 }
      );
    }

    const oldData = {
      paikarId: sale.paikarId,
      paikarName: sale.paikar.name,
      bepariId: sale.bepariId,
      bepariName: sale.bepari.name,
      fishTypeId: sale.fishTypeId,
      fishTypeName: sale.fishType.name,
      totalKg: Number(sale.totalKg),
      totalBostaWeight: Number(sale.totalBostaWeight),
      totalBostaPrice: Number(sale.totalBostaPrice),
      finalWeight: Number(sale.finalWeight),
      ratePerKg: sale.ratePerKg === null ? null : Number(sale.ratePerKg),
      grossAmount: sale.grossAmount === null ? null : Number(sale.grossAmount),
      finalTotalAmount: sale.finalTotalAmount === null ? null : Number(sale.finalTotalAmount),
      commissionAmount: sale.commissionAmount === null ? null : Number(sale.commissionAmount),
      netPayable: sale.netPayable === null ? null : Number(sale.netPayable),
      bags: sale.bags.map((bag) => ({
        bagNumber: bag.bagNumber,
        weightKg: Number(bag.weightKg),
      })),
    };

    await prisma.$transaction(async (tx) => {
      await tx.auditLog.create({
        data: {
          userId: auth.user!.id,
          action: "DELETE",
          entity: "Sale",
          entityId: id,
          description: `Tukka sale ${id} deleted`,
          oldData,
          newData: {},
        },
      });

      await tx.sale.update({
        where: { id },
        data: {
          bags: { deleteMany: {} },
        },
      });

      await tx.sale.delete({
        where: { id },
      });
    });

    return NextResponse.json({
      message: "Sale and its bag records deleted successfully.",
    });
  } catch (error) {
    console.error("Delete Tukka sale error:", error);

    return NextResponse.json(
      { error: "Unable to delete sale." },
      { status: 500 }
    );
  }
}
