import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission();

    if (auth.response) return auth.response;

    if (!auth.user || auth.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Only Admin can delete an invoice." }, { status: 403 });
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

    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    }

    if (invoice.payments.length > 0) {
      return NextResponse.json(
        { error: "এই ইনভয়েসের সঙ্গে পেমেন্ট যুক্ত আছে। পেমেন্ট সমন্বয় না করে ইনভয়েস মুছবেন না।" },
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
      items: invoice.items.map((item) => ({
        saleId: item.saleId,
        amount: Number(item.amount),
      })),
    };

    await prisma.$transaction(async (tx) => {
      await tx.auditLog.create({
        data: {
          userId: auth.user!.id,
          action: "DELETE",
          entity: "BepariInvoice",
          entityId: invoice.id,
          description: `Bepari invoice ${invoice.invoiceNumber} deleted`,
          oldData,
          newData: {},
        },
      });

      await tx.bepariInvoiceItem.deleteMany({ where: { invoiceId: invoice.id } });
      await tx.bepariInvoice.delete({ where: { id: invoice.id } });
    });

    return NextResponse.json({ success: true, message: "Invoice deleted successfully." });
  } catch (error) {
    console.error("Bepari invoice DELETE error:", error);
    return NextResponse.json({ error: "Unable to delete invoice." }, { status: 500 });
  }
}