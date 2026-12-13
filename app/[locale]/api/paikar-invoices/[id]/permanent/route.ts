import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

type RouteContext = { params: Promise<{ id: string }> };

function hasAccess(role: string) {
  return role === "ADMIN" || role === "MANAGEMENT";
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!hasAccess(user.role)) {
      return NextResponse.json(
        { error: "Only Admin and Management can permanently delete invoices." },
        { status: 403 }
      );
    }

    const { id } = await params;

    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.paikarInvoice.findFirst({
        where: { id, deletedAt: { not: null } },
        include: {
          paikar: { select: { id: true, name: true } },
          items: { select: { saleId: true } },
        },
      });

      if (!invoice) throw new Error("TRASH_INVOICE_NOT_FOUND");

      const saleIds = [...new Set(invoice.items.map((item) => item.saleId))];

      // Remove only this invoice's links. Other invoices remain untouched.
      await tx.paikarInvoiceItem.deleteMany({
        where: { invoiceId: invoice.id },
      });

      let deletedSales = 0;

      for (const saleId of saleIds) {
        const sale = await tx.sale.findUnique({
          where: { id: saleId },
          select: {
            id: true,
            dailyTukka: { select: { isClosed: true } },
          },
        });

        if (!sale || sale.dailyTukka.isClosed) continue;

        const [bepariLinks, paikarLinks, allocations] = await Promise.all([
          tx.bepariInvoiceItem.count({ where: { saleId } }),
          tx.paikarInvoiceItem.count({ where: { saleId } }),
          tx.paikarPaymentAllocation.count({ where: { saleId } }),
        ]);

        // A Sale shared with another invoice or payment allocation is retained.
        if (bepariLinks || paikarLinks || allocations) continue;

        await tx.auditLog.deleteMany({
          where: { entity: "Sale", entityId: saleId },
        });
        await tx.sale.delete({ where: { id: saleId } });
        deletedSales += 1;
      }

      // Paikar payments are not directly linked to this invoice.
      // Do not delete them or their ledger entries.
      await tx.auditLog.deleteMany({
        where: { entity: "PaikarInvoice", entityId: invoice.id },
      });

      await tx.paikarInvoice.delete({ where: { id: invoice.id } });

      return {
        invoiceNumber: invoice.invoiceNumber,
        deletedSales,
      };
    }, { isolationLevel: "Serializable" });

    return NextResponse.json({
      success: true,
      message: "Paikar invoice permanently deleted.",
      ...result,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    if (message === "TRASH_INVOICE_NOT_FOUND") {
      return NextResponse.json(
        { error: "Only invoices in Trash can be permanently deleted." },
        { status: 404 }
      );
    }

    if (typeof error === "object" && error !== null && "code" in error) {
      const code = (error as { code?: string }).code;
      if (code === "P2034" || code === "P2003") {
        return NextResponse.json(
          { error: "A related record changed or prevents deletion. No changes were made." },
          { status: 409 }
        );
      }
    }

    console.error("Paikar permanent invoice deletion error:", error);
    return NextResponse.json(
      { error: "Unable to permanently delete Paikar invoice." },
      { status: 500 }
    );
  }
}