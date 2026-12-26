import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";

export async function POST(request: Request) {
  try {
    const auth = await requirePermission("canDeleteSales");

    if (auth.response) return auth.response;

    if (!auth.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    const rawIds: unknown[] = Array.isArray(body?.ids) ? body.ids : [];

    const ids = Array.from(
      new Set(
        rawIds.filter(
          (id): id is string =>
            typeof id === "string" && id.trim().length > 0
        )
      )
    );

    if (ids.length === 0 || ids.length > 100) {
      return NextResponse.json(
        { error: "Select between 1 and 100 sales." },
        { status: 400 }
      );
    }

    const sales = await prisma.sale.findMany({
      where: { id: { in: ids } },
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

    if (sales.length !== ids.length) {
      return NextResponse.json(
        { error: "One or more selected sales were not found. Nothing was deleted." },
        { status: 404 }
      );
    }

    const blockedSales: string[] = [];

    for (const sale of sales) {
      if (sale.dailyTukka.isClosed && auth.user.role !== "ADMIN") {
        blockedSales.push(`${sale.id}: Tukka day is closed`);
      } else if (sale.invoiceItems.length > 0) {
        blockedSales.push(`${sale.id}: Linked to an invoice`);
      } else if (sale.paikarInvoiceItems.length > 0) {
        blockedSales.push(`${sale.id}: Linked to a Paikar invoice`);
      } else if (sale.paymentAllocations.length > 0) {
        blockedSales.push(`${sale.id}: Has allocated payments`);
      }
    }

    if (blockedSales.length > 0) {
      return NextResponse.json(
        {
          error: "Some selected sales cannot be deleted. Nothing was deleted.",
          blockedSales,
        },
        { status: 409 }
      );
    }

    await prisma.$transaction(
      async (tx) => {
        for (const sale of sales) {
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

          await tx.auditLog.create({
            data: {
              userId: auth.user!.id,
              action: "DELETE",
              entity: "Sale",
              entityId: sale.id,
              description: `Tukka sale ${sale.id} deleted through bulk delete`,
              oldData,
              newData: {},
            },
          });

          await tx.sale.update({
            where: { id: sale.id },
            data: {
              bags: { deleteMany: {} },
            },
          });

          await tx.sale.delete({
            where: { id: sale.id },
          });
        }
      },
      { timeout: 30000 }
    );

    return NextResponse.json({
      message: "Selected sales deleted successfully.",
      deletedCount: sales.length,
    });
  } catch (error) {
    console.error("Bulk delete sales error:", error);

    return NextResponse.json(
      { error: "Unable to delete selected sales." },
      { status: 500 }
    );
  }
}
