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
    const trash = searchParams.get("trash") === "1";

    const [paikars, invoices, sales] = await Promise.all([
      prisma.paikar.findMany({
        where: { isActive: true },
        select: { id: true, name: true, shopName: true, phone: true, address: true },
        orderBy: { name: "asc" },
      }),
      prisma.paikarInvoice.findMany({
        where: { ...(paikarId ? { paikarId } : {}), deletedAt: trash ? { not: null } : null },
        include: {
          paikar: { select: { id: true, name: true, shopName: true, phone: true, address: true } },
          items: {
            orderBy: { saleDate: "asc" },
            include: {
              sale: {
                include: {
                  bepari: { select: { id: true, name: true } },
                  bags: { select: { id: true, bagNumber: true, weightKg: true, indicator: true }, orderBy: { bagNumber: "asc" } },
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
                  bags: { select: { id: true, bagNumber: true, weightKg: true, indicator: true }, orderBy: { bagNumber: "asc" } },
          paikarInvoiceItems: { include: { invoice: { select: { status: true, deletedAt: true } } } },
        },
        orderBy: { saleDate: "asc" },
      }) : Promise.resolve([]),
    ]);

    const eligibleSales = sales.filter(
      (sale) => !sale.paikarInvoiceItems.some((item) => item.invoice.deletedAt === null && item.invoice.status !== "VOID")
    );
    const canManageInvoices = user.role === "ADMIN" || user.role === "MANAGEMENT";
    const canCreateInvoices = user.role === "ADMIN" || (user.role === "MANAGEMENT" && user.canCreateInvoices === true);

    return NextResponse.json(
      { paikars, invoices, eligibleSales },
      { headers: { "X-Can-Manage-Invoices": String(canManageInvoices), "X-Can-Create-Invoices": String(canCreateInvoices) } }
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
                  bags: { select: { id: true, bagNumber: true, weightKg: true, indicator: true }, orderBy: { bagNumber: "asc" } },
          paikarInvoiceItems: { include: { invoice: { select: { status: true, deletedAt: true } } } },
        },
      });

      const eligible = candidates.filter(
        (sale) => !sale.paikarInvoiceItems.some((item) => item.invoice.deletedAt === null && item.invoice.status !== "VOID")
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
                  bags: { select: { id: true, bagNumber: true, weightKg: true, indicator: true }, orderBy: { bagNumber: "asc" } },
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
    }, { isolationLevel: "Serializable" });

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
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2034") {
      return NextResponse.json({ error: "Another invoice operation changed the selected sales. Refresh and try again." }, { status: 409 });
    }
    return NextResponse.json({ error: "Failed to create Paikar invoice" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (user.role !== "ADMIN" && user.role !== "MANAGEMENT") {
      return NextResponse.json({ error: "Only Admin and Management can delete invoices." }, { status: 403 });
    }
    const invoiceId = new URL(request.url).searchParams.get("id");
    if (!invoiceId) return NextResponse.json({ error: "Invoice ID is required" }, { status: 400 });

    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.paikarInvoice.findUnique({
        where: { id: invoiceId },
        select: { id: true, invoiceNumber: true, paikarId: true, totalAmount: true, deletedAt: true },
      });
      if (!invoice || invoice.deletedAt) throw new Error("INVOICE_NOT_FOUND");
      const deletedAt = new Date();
      await tx.paikarInvoice.update({ where: { id: invoiceId }, data: { deletedAt, deletedById: user.id } });
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "DELETE",
          entity: "PaikarInvoice",
          entityId: invoice.id,
          description: `Paikar invoice ${invoice.invoiceNumber} moved to Trash`,
          oldData: { invoiceNumber: invoice.invoiceNumber, paikarId: invoice.paikarId, totalAmount: Number(invoice.totalAmount) },
          newData: { deletedAt: deletedAt.toISOString() },
        },
      });
      return { invoiceNumber: invoice.invoiceNumber };
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "INVOICE_NOT_FOUND") return NextResponse.json({ error: "Active invoice not found" }, { status: 404 });
    console.error("Paikar invoice DELETE error:", error);
    return NextResponse.json({ error: "Failed to move Paikar invoice to Trash" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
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
        { error: "Only Admin and Management can restore invoices." },
        { status: 403 }
      );
    }

    const invoiceId = new URL(request.url).searchParams.get("id");

    if (!invoiceId) {
      return NextResponse.json(
        { error: "Invoice ID is required." },
        { status: 400 }
      );
    }

    let result: { invoiceNumber: string } | null = null;

    // Retry serialization conflicts caused by concurrent operations.
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        result = await prisma.$transaction(
          async (tx) => {
            const invoice = await tx.paikarInvoice.findUnique({
              where: { id: invoiceId },
              include: {
                items: {
                  select: { saleId: true },
                },
              },
            });

            if (!invoice || !invoice.deletedAt) {
              throw new Error("TRASH_INVOICE_NOT_FOUND");
            }

            const saleIds = [
              ...new Set(invoice.items.map((item) => item.saleId)),
            ];

            if (saleIds.length > 0) {
              const conflicts = await tx.paikarInvoiceItem.findMany({
                where: {
                  saleId: { in: saleIds },
                  invoiceId: { not: invoice.id },
                  invoice: {
                    deletedAt: null,
                    status: { not: "VOID" },
                  },
                },
                select: {
                  saleId: true,
                  invoice: {
                    select: {
                      invoiceNumber: true,
                    },
                  },
                },
              });

              if (conflicts.length > 0) {
                const invoiceNumbers = [
                  ...new Set(
                    conflicts.map((item) => item.invoice.invoiceNumber)
                  ),
                ];

                throw new Error(
                  `SALES_ALREADY_INVOICED:${invoiceNumbers.join(", ")}`
                );
              }
            }

            const restored = await tx.paikarInvoice.updateMany({
              where: {
                id: invoice.id,
                deletedAt: { not: null },
              },
              data: {
                deletedAt: null,
                deletedById: null,
              },
            });

            if (restored.count !== 1) {
              throw new Error("RESTORE_STATE_CHANGED");
            }

            await tx.auditLog.create({
              data: {
                userId: user.id,
                action: "RESTORE",
                entity: "PaikarInvoice",
                entityId: invoice.id,
                description:
                  `Paikar invoice ${invoice.invoiceNumber} restored from Trash`,
                oldData: {
                  deletedAt: invoice.deletedAt.toISOString(),
                },
                newData: {
                  invoiceNumber: invoice.invoiceNumber,
                  saleIds,
                },
              },
            });

            return {
              invoiceNumber: invoice.invoiceNumber,
            };
          },
          {
            isolationLevel: "Serializable",
          }
        );

        break;
      } catch (error) {
        const code =
          typeof error === "object" &&
          error !== null &&
          "code" in error
            ? (error as { code?: string }).code
            : undefined;

        if (code === "P2034" && attempt < 3) {
          await new Promise((resolve) =>
            setTimeout(resolve, 150 * attempt)
          );
          continue;
        }

        throw error;
      }
    }

    if (!result) {
      throw new Error("RESTORE_RETRY_EXHAUSTED");
    }

    return NextResponse.json({
      success: true,
      ...result,
    });

  } catch (error) {
    const message =
      error instanceof Error ? error.message : "";

    if (message === "TRASH_INVOICE_NOT_FOUND") {
      return NextResponse.json(
        { error: "Trashed invoice not found. Refresh the page." },
        { status: 404 }
      );
    }

    if (message.startsWith("SALES_ALREADY_INVOICED:")) {
      const invoiceNumbers = message.split(":")[1];

      return NextResponse.json(
        {
          error:
            `Cannot restore this invoice because some sales are already included in active invoice(s): ${invoiceNumbers}. Resolve those invoice conflicts first.`,
        },
        { status: 409 }
      );
    }

    if (message === "RESTORE_STATE_CHANGED") {
      return NextResponse.json(
        { error: "The invoice changed during restoration. Refresh and try again." },
        { status: 409 }
      );
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error
    ) {
      const code = (error as { code?: string }).code;

      if (code === "P2034") {
        return NextResponse.json(
          {
            error:
              "The database is busy with another invoice operation. Refresh and try again.",
          },
          { status: 409 }
        );
      }

      if (code === "P2003") {
        return NextResponse.json(
          {
            error:
              "A related accounting record prevents restoration. No changes were made.",
          },
          { status: 409 }
        );
      }
    }

        console.error("Paikar invoice PATCH error:", {
      message,
      code:
        typeof error === "object" && error !== null && "code" in error
          ? (error as { code?: string }).code
          : undefined,
      meta:
        typeof error === "object" && error !== null && "meta" in error
          ? (error as { meta?: unknown }).meta
          : undefined,
      error,
    });

    return NextResponse.json(
      { error: "Failed to restore Paikar invoice. Check the server error log." },
      { status: 500 }
    );
  }
}
