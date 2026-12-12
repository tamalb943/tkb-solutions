import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

type RouteContext = { params: Promise<{ id: string }> };

function hasInvoiceManagementAccess(user: { role: string } | null | undefined) {
  return !!user && (user.role === "ADMIN" || user.role === "MANAGEMENT");
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const user = await getCurrentUserProfile();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!hasInvoiceManagementAccess(user)) {
      return NextResponse.json({ error: "Only Admin and Management can delete invoices." }, { status: 403 });
    }

    const { id } = await params;
    const invoice = await prisma.bepariInvoice.findUnique({
      where: { id },
      include: {
        bepari: { select: { id: true, name: true } },
        items: { select: { saleId: true, amount: true } },
        payments: { select: { id: true, amount: true, status: true } },
      },
    });
    if (!invoice || invoice.deletedAt) {
      return NextResponse.json({ error: "Active invoice not found." }, { status: 404 });
    }
    if (invoice.payments.length > 0) {
      return NextResponse.json(
        { error: "This invoice has linked payments. Reconcile the payments before deleting the invoice." },
        { status: 409 }
      );
    }

    const oldData = {
      invoiceNumber: invoice.invoiceNumber,
      bepariId: invoice.bepariId,
      bepariName: invoice.bepari.name,
      invoiceType: invoice.invoiceType,
      status: invoice.status,
      grossAmount: Number(invoice.grossAmount),
      netPayable: Number(invoice.netPayable),
      saleIds: invoice.items.map((item) => item.saleId),
    };

    await prisma.$transaction(async (tx) => {
      await tx.bepariInvoice.update({
        where: { id: invoice.id },
        data: { deletedAt: new Date(), deletedById: user.id },
      });
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "DELETE",
          entity: "BepariInvoice",
          entityId: invoice.id,
          description: `Bepari invoice ${invoice.invoiceNumber} moved to Trash`,
          oldData,
          newData: { deletedAt: new Date().toISOString() },
        },
      });
    });
    return NextResponse.json({ success: true, message: "Invoice moved to Trash." });
  } catch (error) {
    console.error("Bepari invoice DELETE error:", error);
    return NextResponse.json({ error: "Unable to move invoice to Trash." }, { status: 500 });
  }
}

export async function PATCH(_request: Request, { params }: RouteContext) {
  try {
    const user = await getCurrentUserProfile();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!hasInvoiceManagementAccess(user)) {
      return NextResponse.json({ error: "Only Admin and Management can restore invoices." }, { status: 403 });
    }

    const { id } = await params;
    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.bepariInvoice.findUnique({
        where: { id },
        include: { items: { select: { saleId: true } } },
      });
      if (!invoice || !invoice.deletedAt) throw new Error("TRASH_INVOICE_NOT_FOUND");

      const saleIds = invoice.items.map((item) => item.saleId);
      const conflicts = await tx.bepariInvoiceItem.findMany({
        where: {
          saleId: { in: saleIds },
          invoice: { deletedAt: null, status: { not: "VOID" } },
        },
        select: { saleId: true },
      });
      if (conflicts.length > 0) throw new Error("SALES_ALREADY_INVOICED");

      await tx.bepariInvoice.update({
        where: { id },
        data: { deletedAt: null, deletedById: null },
      });
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "RESTORE",
          entity: "BepariInvoice",
          entityId: invoice.id,
          description: `Bepari invoice ${invoice.invoiceNumber} restored from Trash`,
          oldData: { deletedAt: invoice.deletedAt.toISOString() },
          newData: { invoiceNumber: invoice.invoiceNumber, saleIds },
        },
      });
      return { invoiceNumber: invoice.invoiceNumber };
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "TRASH_INVOICE_NOT_FOUND") return NextResponse.json({ error: "Trashed invoice not found." }, { status: 404 });
    if (message === "SALES_ALREADY_INVOICED") return NextResponse.json({ error: "One or more sales are already linked to another active invoice. Resolve the conflict before restoring." }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2034") return NextResponse.json({ error: "Another invoice operation changed the selected sales. Refresh and try again." }, { status: 409 });
    console.error("Bepari invoice PATCH error:", error);
    return NextResponse.json({ error: "Unable to restore invoice." }, { status: 500 });
  }
}