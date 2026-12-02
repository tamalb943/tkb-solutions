import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";
import { requirePermission } from "@/lib/permissions";

function dateFilter(from: string | null, to: string | null) {
  if (from && to && from > to) throw new Error("INVALID_DATE_RANGE");
  return {
    ...(from || to ? {
      saleDate: {
        ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
        ...(to ? { lt: new Date(new Date(`${to}T00:00:00.000Z`).getTime() + 86400000) } : {}),
      },
    } : {}),
  };
}

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    if (user.role !== "ADMIN" && user.role !== "MANAGEMENT") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const paikarId = searchParams.get("paikarId");
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    const [paikars, invoices, sales] = await Promise.all([
      prisma.paikar.findMany({
        where: { isActive: true },
        select: { id: true, name: true, shopName: true, phone: true, address: true },
        orderBy: { name: "asc" },
      }),
      prisma.paikarInvoice.findMany({
        where: paikarId ? { paikarId } : {},
        include: {
          paikar: { select: { id: true, name: true, shopName: true, phone: true, address: true } },
          items: {
            orderBy: { saleDate: "asc" },
            include: {
              sale: {
                include: {
                  bepari: { select: { id: true, name: true } },
                  bags: { select: { id: true } },
                },
              },
            },
          },
        },
        orderBy: { issuedAt: "desc" },
      }),
      paikarId ? prisma.sale.findMany({
        where: {
          paikarId,
          isComplete: true,
          ratePerKg: { not: null },
          finalTotalAmount: { not: null },
          ...dateFilter(from, to),
        },
        include: {
          fishType: { select: { name: true } },
          bepari: { select: { id: true, name: true } },
                  bags: { select: { id: true } },
          paikarInvoiceItems: { include: { invoice: { select: { status: true } } } },
        },
        orderBy: { saleDate: "asc" },
      }) : Promise.resolve([]),
    ]);

    const eligibleSales = sales.filter(
      (sale) => sale.paikarInvoiceItems.length === 0
    );
    const canManageInvoices =
      user.role === "ADMIN" ||
      (user.role === "MANAGEMENT" && user.canCreateInvoices === true);

    return NextResponse.json(
      { paikars, invoices, eligibleSales },
      { headers: { "X-Can-Manage-Invoices": String(canManageInvoices) } }
    );
  } catch (error) {
    console.error("Paikar invoice GET error:", error);
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json(
      { error: message === "INVALID_DATE_RANGE" ? "Start date cannot be after end date" : "Failed to load Paikar invoice data" },
      { status: message === "INVALID_DATE_RANGE" ? 400 : 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requirePermission("canCreateInvoices");
    if (auth.response) return auth.response;
    if (!auth.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const { paikarId, invoiceType, saleIds, from, to, notes } = body;
    if (!paikarId || !["FULL", "PARTIAL"].includes(invoiceType)) {
      return NextResponse.json({ error: "Paikar and valid invoice type are required" }, { status: 400 });
    }

    const selectedIds = Array.isArray(saleIds)
      ? [...new Set(saleIds.filter((id: unknown) => typeof id === "string"))]
      : [];
    if (invoiceType === "PARTIAL" && selectedIds.length === 0) {
      return NextResponse.json({ error: "Select at least one sale for a partial invoice" }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const paikar = await tx.paikar.findFirst({
        where: { id: paikarId, isActive: true },
        select: { id: true },
      });
      if (!paikar) throw new Error("PAIKAR_NOT_FOUND");

      const candidates = await tx.sale.findMany({
        where: {
          paikarId,
          isComplete: true,
          ratePerKg: { not: null },
          finalTotalAmount: { not: null },
          ...(invoiceType === "PARTIAL" ? { id: { in: selectedIds } } : {}),
          ...dateFilter(typeof from === "string" ? from : null, typeof to === "string" ? to : null),
        },
        include: {
          fishType: { select: { name: true } },
          bepari: { select: { id: true, name: true } },
                  bags: { select: { id: true } },
          paikarInvoiceItems: { include: { invoice: { select: { status: true } } } },
        },
      });

      const eligible = candidates.filter(
        (sale) => sale.paikarInvoiceItems.length === 0
      );
      if (invoiceType === "PARTIAL" && eligible.length !== selectedIds.length) {
        throw new Error("SALES_NOT_ELIGIBLE");
      }
      if (eligible.length === 0) throw new Error("NO_ELIGIBLE_SALES");

      const totalAmount = eligible.reduce(
        (sum, sale) => sum + Number(sale.finalTotalAmount || 0), 0
      );
      const roundedTotal = Math.round(totalAmount * 100) / 100;
      const now = new Date();
      const dateCode = now.toISOString().slice(0, 10).replace(/-/g, "");
      const invoiceNumber = `TKB-PAI-${dateCode}-${randomUUID().slice(0, 6).toUpperCase()}`;

      const invoice = await tx.paikarInvoice.create({
        data: {
          invoiceNumber,
          paikarId,
          invoiceType,
          status: "ISSUED",
          totalAmount: roundedTotal.toFixed(2),
          notes: typeof notes === "string" ? notes : null,
          createdById: auth.user!.id,
          items: {
            create: eligible.map((sale) => ({
              saleId: sale.id,
              fishName: sale.fishType.name,
              grossWeight: Number(sale.totalKg).toFixed(3),
              bostaWeight: Number(sale.totalBostaWeight).toFixed(3),
              netWeight: Number(sale.finalWeight).toFixed(3),
              ratePerKg: Number(sale.ratePerKg).toFixed(2),
              totalAmount: Number(sale.finalTotalAmount).toFixed(2),
              saleDate: sale.saleDate,
            })),
          },
        },
        include: {
          paikar: { select: { id: true, name: true, shopName: true, phone: true, address: true } },
          items: {
            orderBy: { saleDate: "asc" },
            include: {
              sale: {
                include: {
                  bepari: { select: { id: true, name: true } },
                  bags: { select: { id: true } },
                },
              },
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: auth.user!.id,
          action: "CREATE",
          entity: "PaikarInvoice",
          entityId: invoice.id,
          description: `Paikar invoice ${invoiceNumber} created`,
          newData: { invoiceNumber, paikarId, invoiceType, totalAmount: roundedTotal, saleCount: eligible.length },
        },
      });
      return invoice;
    });

    return NextResponse.json({ success: true, invoice: result }, { status: 201 });
  } catch (error) {
    console.error("Paikar invoice POST error:", error);
    const message = error instanceof Error ? error.message : "";
    if (message === "PAIKAR_NOT_FOUND") return NextResponse.json({ error: "Paikar not found" }, { status: 404 });
    if (message === "SALES_NOT_ELIGIBLE") return NextResponse.json({ error: "One or more selected sales are already invoiced or ineligible" }, { status: 409 });
    if (message === "NO_ELIGIBLE_SALES") return NextResponse.json({ error: "No eligible completed sales found" }, { status: 400 });
    if (message === "INVALID_DATE_RANGE") return NextResponse.json({ error: "Start date cannot be after end date" }, { status: 400 });
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2002") {
      return NextResponse.json({ error: "A selected sale has already been invoiced. Refresh and try again." }, { status: 409 });
    }
    return NextResponse.json({ error: "Failed to create Paikar invoice" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requirePermission("canCreateInvoices");
    if (auth.response) return auth.response;
    if (!auth.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const invoiceId = searchParams.get("id");
    if (!invoiceId) {
      return NextResponse.json({ error: "Invoice ID is required" }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.paikarInvoice.findUnique({
        where: { id: invoiceId },
        select: { id: true, invoiceNumber: true, paikarId: true, totalAmount: true },
      });
      if (!invoice) throw new Error("INVOICE_NOT_FOUND");

      // Remove only invoice-item links. The original Tukka Sale records remain untouched.
      await tx.paikarInvoiceItem.deleteMany({ where: { invoiceId } });

      await tx.auditLog.create({
        data: {
          userId: auth.user!.id,
          action: "DELETE",
          entity: "PaikarInvoice",
          entityId: invoice.id,
          description: `Paikar invoice ${invoice.invoiceNumber} deleted`,
          oldData: {
            invoiceNumber: invoice.invoiceNumber,
            paikarId: invoice.paikarId,
            totalAmount: Number(invoice.totalAmount),
          },
        },
      });

      await tx.paikarInvoice.delete({ where: { id: invoiceId } });
      return { invoiceNumber: invoice.invoiceNumber };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Paikar invoice DELETE error:", error);
    const message = error instanceof Error ? error.message : "";
    if (message === "INVOICE_NOT_FOUND") {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }
    return NextResponse.json({ error: "Failed to delete Paikar invoice" }, { status: 500 });
  }
}