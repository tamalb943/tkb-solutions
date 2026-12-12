import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";
import { requirePermission } from "@/lib/permissions";

const PORTERAGE_RATE = 0.90;

function amount(value: unknown): number {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number) || number < 0) {
    throw new Error("INVALID_EXPENSE_AMOUNT");
  }
  return Math.round(number * 100) / 100;
}

function dateFilter(from: string | null, to: string | null) {
  if (from && to && from > to) throw new Error("INVALID_DATE_RANGE");

  return {
    ...(from || to ? {
      saleDate: {
        ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
        ...(to ? {
          lt: new Date(new Date(`${to}T00:00:00.000Z`).getTime() + 86400000),
        } : {}),
      },
    } : {}),
  };
}

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "ADMIN" && user.role !== "MANAGEMENT") {
      return NextResponse.json(
        { error: "Forbidden: invoice access is restricted to Admin and Management." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const bepariId = searchParams.get("bepariId");
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const trash = searchParams.get("trash") === "1";

    const beparis = await prisma.bepari.findMany({
      where: { isActive: true },
      select: { id: true, name: true, phone: true },
      orderBy: { name: "asc" },
    });

    const invoices = await prisma.bepariInvoice.findMany({
      where: { ...(bepariId ? { bepariId } : {}), deletedAt: trash ? { not: null } : null },
      include: {
        bepari: { select: { id: true, name: true, phone: true } },
        items: {
          include: {
            sale: {
              include: {
                fishType: true,
                paikar: true,
                bags: true,
              },
            },
          },
        },
        payments: true,
      },
      orderBy: { issuedAt: "desc" },
    });

    const sales = bepariId
      ? await prisma.sale.findMany({
          where: {
            bepariId,
            isComplete: true,
            grossAmount: { not: null },
            commissionAmount: { not: null },
            netPayable: { not: null },
            ...dateFilter(from, to),
          },
          include: {
            paikar: true,
            bepari: true,
            fishType: true,
            bags: true,
            invoiceItems: {
              include: { invoice: { select: { status: true, deletedAt: true } } },
            },
          },
          orderBy: { saleDate: "asc" },
        })
      : [];

    const eligibleSales = sales.filter(
      (sale) => !sale.invoiceItems.some((item) => item.invoice.deletedAt === null && item.invoice.status !== "VOID")
    );

    const canCreateInvoices =
      user.role === "ADMIN" ||
      (user.role === "MANAGEMENT" && user.canCreateInvoices === true);

    return NextResponse.json(
      { beparis, invoices, eligibleSales },
      { headers: { "X-Can-Create-Invoices": String(canCreateInvoices) } }
    );
  } catch (error) {
    console.error("Invoice GET error:", error);
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json(
      { error: message === "INVALID_DATE_RANGE"
        ? "Start date cannot be after end date"
        : "Failed to load invoice data" },
      { status: message === "INVALID_DATE_RANGE" ? 400 : 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requirePermission("canCreateInvoices");

    if (auth.response) {
      return auth.response;
    }

    if (!auth.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = auth.user;

    const body = await request.json();
    const { bepariId, invoiceType, saleIds, from, to, notes } = body;

    if (!bepariId || !["FULL", "PARTIAL"].includes(invoiceType)) {
      return NextResponse.json(
        { error: "Bepari and valid invoice type are required" },
        { status: 400 }
      );
    }

    const selectedIds = Array.isArray(saleIds)
      ? [...new Set(saleIds.filter((id: unknown) => typeof id === "string"))]
      : [];

    if (invoiceType === "PARTIAL" && selectedIds.length === 0) {
      return NextResponse.json(
        { error: "Select at least one sale for a partial invoice" },
        { status: 400 }
      );
    }

    const rentAmount = amount(body.rentAmount);
    const marketAmount = amount(body.marketAmount);
    const advanceAmount = amount(body.advanceAmount);
    const donationAmount = amount(body.donationAmount);
    const unpaidAmount = amount(body.unpaidAmount);

    const result = await prisma.$transaction(async (tx) => {
      const bepari = await tx.bepari.findFirst({
        where: { id: bepariId, isActive: true },
        select: { id: true },
      });

      if (!bepari) throw new Error("BEpari_NOT_FOUND");

      const candidates = await tx.sale.findMany({
        where: {
          bepariId,
          isComplete: true,
          grossAmount: { not: null },
          commissionAmount: { not: null },
          netPayable: { not: null },
          ...(invoiceType === "PARTIAL" ? { id: { in: selectedIds } } : {}),
          ...dateFilter(
            typeof from === "string" ? from : null,
            typeof to === "string" ? to : null
          ),
        },
        include: {
          invoiceItems: {
            include: { invoice: { select: { status: true, deletedAt: true } } },
          },
        },
      });

      const eligible = candidates.filter(
        (sale) => !sale.invoiceItems.some((item) => item.invoice.deletedAt === null && item.invoice.status !== "VOID")
      );

      if (invoiceType === "PARTIAL" && eligible.length !== selectedIds.length) {
        throw new Error("SALES_NOT_ELIGIBLE");
      }

      if (eligible.length === 0) throw new Error("NO_ELIGIBLE_SALES");

      const grossAmount = Math.round(
        eligible.reduce((sum, sale) => sum + Number(sale.grossAmount) + Number(sale.totalBostaPrice ?? 0), 0) * 100
      ) / 100;

      const commission = Math.round(
        eligible.reduce((sum, sale) => sum + Number(sale.commissionAmount), 0) * 100
      ) / 100;

      const totalKg = eligible.reduce(
        (sum, sale) => sum + Number(sale.finalWeight), 0
      );

      const porterageAmount = Math.round(totalKg * PORTERAGE_RATE * 100) / 100;

      const totalExpenses = Math.round((
        commission +
        porterageAmount +
        rentAmount +
        marketAmount +
        advanceAmount +
        donationAmount +
        unpaidAmount
      ) * 100) / 100;

      const netPayable = Math.round((grossAmount - totalExpenses) * 100) / 100;

      if (netPayable < 0) throw new Error("EXPENSES_EXCEED_SALES");

      const now = new Date();
      const dateCode = now.toISOString().slice(0, 10).replace(/-/g, "");
      const invoiceNumber = `TKB-INV-${dateCode}-${randomUUID().slice(0, 6).toUpperCase()}`;

      const invoice = await tx.bepariInvoice.create({
        data: {
          invoiceNumber,
          bepariId,
          invoiceType,
          status: "ISSUED",
          grossAmount: grossAmount.toFixed(2),
          commission: commission.toFixed(2),
          porterageAmount: porterageAmount.toFixed(2),
          rentAmount: rentAmount.toFixed(2),
          marketAmount: marketAmount.toFixed(2),
          advanceAmount: advanceAmount.toFixed(2),
          donationAmount: donationAmount.toFixed(2),
          unpaidAmount: unpaidAmount.toFixed(2),
          netPayable: netPayable.toFixed(2),
          notes: typeof notes === "string" ? notes : null,
          createdById: user.id,
          items: {
            create: eligible.map((sale) => ({
              saleId: sale.id,
              amount: Number(sale.netPayable).toFixed(2),
            })),
          },
        },
        include: {
          bepari: true,
          items: {
            include: {
              sale: { include: { fishType: true, paikar: true, bags: true } },
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "CREATE",
          entity: "BepariInvoice",
          entityId: invoice.id,
          description: `Invoice ${invoiceNumber} created`,
          newData: {
            invoiceNumber,
            bepariId,
            invoiceType,
            grossAmount,
            commission,
            porterageAmount,
            rentAmount,
            marketAmount,
            advanceAmount,
            donationAmount,
            unpaidAmount,
            totalExpenses,
            netPayable,
            totalKg,
            saleCount: eligible.length,
          },
        },
      });

      return invoice;
    }, { isolationLevel: "Serializable" });

    return NextResponse.json({ success: true, invoice: result }, { status: 201 });
  } catch (error) {
    console.error("Invoice POST error:", error);
    const message = error instanceof Error ? error.message : "";

    if (message === "BEpari_NOT_FOUND") {
      return NextResponse.json({ error: "Bepari not found" }, { status: 404 });
    }
    if (message === "SALES_NOT_ELIGIBLE") {
      return NextResponse.json(
        { error: "One or more selected sales are already invoiced or ineligible" },
        { status: 409 }
      );
    }
    if (message === "NO_ELIGIBLE_SALES") {
      return NextResponse.json({ error: "No eligible completed sales found" }, { status: 400 });
    }
    if (message === "INVALID_EXPENSE_AMOUNT") {
      return NextResponse.json({ error: "Expense amounts must be valid non-negative numbers" }, { status: 400 });
    }
    if (message === "INVALID_DATE_RANGE") {
      return NextResponse.json({ error: "Start date cannot be after end date" }, { status: 400 });
    }
    if (message === "EXPENSES_EXCEED_SALES") {
      return NextResponse.json({ error: "Total expenses cannot exceed gross sales" }, { status: 400 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2034") {
      return NextResponse.json({ error: "Another invoice operation changed the selected sales. Refresh and try again." }, { status: 409 });
    }

    return NextResponse.json({ error: "Failed to create invoice" }, { status: 500 });
  }
}