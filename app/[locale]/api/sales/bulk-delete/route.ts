import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";

function isTransactionConflict(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2034"
  );
}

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

    if (rawIds.length === 0 || rawIds.length > 100) {
      return NextResponse.json(
        { error: "Select between 1 and 100 sales." },
        { status: 400 }
      );
    }

    if (
      !rawIds.every(
        (id) => typeof id === "string" && id.trim().length > 0
      )
    ) {
      return NextResponse.json(
        { error: "All selected sale IDs must be valid." },
        { status: 400 }
      );
    }

    const ids = Array.from(
      new Set(rawIds.map((id) => (id as string).trim()))
    );

    if (ids.length === 0 || ids.length > 100) {
      return NextResponse.json(
        { error: "Select between 1 and 100 valid sales." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        const sales = await tx.sale.findMany({
          where: { id: { in: ids } },
          include: {
            dailyTukka: true,
            paikar: true,
            bepari: true,
            fishType: true,
            bags: { orderBy: { bagNumber: "asc" } },
            invoiceItems: {
              include: {
                invoice: { select: { status: true } },
              },
            },
            paikarInvoiceItems: {
              select: { id: true },
            },
            paymentAllocations: {
              select: { id: true },
            },
          },
        });

        if (sales.length !== ids.length) {
          return {
            status: "NOT_FOUND" as const,
          };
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
          return {
            status: "BLOCKED" as const,
            blockedSales,
          };
        }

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
            ratePerKg:
              sale.ratePerKg === null ? null : Number(sale.ratePerKg),
            grossAmount:
              sale.grossAmount === null ? null : Number(sale.grossAmount),
            finalTotalAmount:
              sale.finalTotalAmount === null
                ? null
                : Number(sale.finalTotalAmount),
            commissionAmount:
              sale.commissionAmount === null
                ? null
                : Number(sale.commissionAmount),
            netPayable:
              sale.netPayable === null ? null : Number(sale.netPayable),
            bags: sale.bags.map((bag) => ({
              bagNumber: bag.bagNumber,
              weightKg: Number(bag.weightKg),
            })),
          };

          await tx.auditLog.create({
            data: {
              userId: auth.user.id,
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

        return {
          status: "SUCCESS" as const,
          deletedCount: sales.length,
        };
      },
      {
        timeout: 30000,
        isolationLevel: "Serializable",
      }
    );

    if (result.status === "NOT_FOUND") {
      return NextResponse.json(
        {
          error:
            "One or more selected sales were not found. Nothing was deleted.",
        },
        { status: 404 }
      );
    }

    if (result.status === "BLOCKED") {
      return NextResponse.json(
        {
          error:
            "Some selected sales cannot be deleted. Nothing was deleted.",
          blockedSales: result.blockedSales,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      message: "Selected sales deleted successfully.",
      deletedCount: result.deletedCount,
    });
  } catch (error) {
    console.error("Bulk delete sales error:", error);

    if (isTransactionConflict(error)) {
      return NextResponse.json(
        {
          error:
            "Another operation changed these sales or their business day. Refresh and try again.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: "Unable to delete selected sales." },
      { status: 500 }
    );
  }
}