import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(
  _request: Request,
  { params }: RouteContext
) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (user.role !== "ADMIN" && user.role !== "MANAGEMENT") {
      return NextResponse.json(
        { error: "Only Admin and Management can permanently delete invoices." },
        { status: 403 }
      );
    }

    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { error: "Invoice ID is required." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.paikarInvoice.findFirst({
        where: {
          id,
          deletedAt: { not: null },
        },
        select: {
          id: true,
          invoiceNumber: true,
          items: {
            select: { id: true },
          },
        },
      });

      if (!invoice) {
        throw new Error("TRASH_INVOICE_NOT_FOUND");
      }

      // Delete only this invoice's item relationships.
      const deletedItems = await tx.paikarInvoiceItem.deleteMany({
        where: { invoiceId: invoice.id },
      });

      // Preserve original Tukka sales, bags and payment allocations.
      // They are independent accounting records.

      await tx.auditLog.deleteMany({
        where: {
          entity: "PaikarInvoice",
          entityId: invoice.id,
        },
      });

      await tx.paikarInvoice.delete({
        where: { id: invoice.id },
      });

      return {
        invoiceNumber: invoice.invoiceNumber,
        deletedItems: deletedItems.count,
      };
    });

    return NextResponse.json({
      success: true,
      message: "Paikar invoice permanently deleted.",
      ...result,
    });

  } catch (error) {
    const message =
      error instanceof Error ? error.message : "";

    if (message === "TRASH_INVOICE_NOT_FOUND") {
      return NextResponse.json(
        { error: "Only invoices in Trash can be permanently deleted." },
        { status: 404 }
      );
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error
    ) {
      const code = (error as { code?: string }).code;

      if (code === "P2034" || code === "P2003") {
        return NextResponse.json(
          {
            error:
              "A related database record changed or prevents deletion. No changes were made. Refresh and retry.",
          },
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
