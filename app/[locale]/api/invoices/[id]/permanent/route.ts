import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

type RouteContext = { params: Promise<{ id: string }> };

function bdDateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function dayStart(date: Date) {
  const key = bdDateKey(date);
  return new Date(`${key}T00:00:00.000Z`);
}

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
      const invoice = await tx.bepariInvoice.findFirst({
        where: { id, deletedAt: { not: null } },
        include: {
          bepari: { select: { id: true, name: true } },
          items: { select: { saleId: true } },
          payments: true,
        },
      });

      if (!invoice) throw new Error("TRASH_INVOICE_NOT_FOUND");

      // Validate every directly linked payment and its exact ledger counterpart.
      const deletedLedgerIds: { entity: string; id: string }[] = [];

      for (const payment of invoice.payments) {
        const key = bdDateKey(payment.paymentDate);
        const day = await tx.dailyTukka.findUnique({
          where: { date: dayStart(payment.paymentDate) },
          select: { isClosed: true },
        });

        if (day?.isClosed) throw new Error("DAY_CLOSED");

        const description = `Payment to ${invoice.bepari.name} - Invoice ${invoice.invoiceNumber}`;

        if (payment.method === "CASH") {
          const cash = await tx.cashbookEntry.findMany({
            where: {
              reference: payment.id,
              entryType: "EXPENSE",
              description,
            },
          });
          const bank = await tx.bankbookEntry.findMany({
            where: {
              reference: payment.id,
              entryType: "WITHDRAWAL",
              description,
            },
          });

          if (
            cash.length !== 1 ||
            bank.length !== 0 ||
            cash[0].method !== "CASH" ||
            Number(cash[0].amount) !== Number(payment.amount) ||
            bdDateKey(cash[0].entryDate) !== key
          ) throw new Error("LEDGER_MISMATCH");

          deletedLedgerIds.push({ entity: "CashbookEntry", id: cash[0].id });
          await tx.cashbookEntry.delete({ where: { id: cash[0].id } });
        } else {
          const bank = await tx.bankbookEntry.findMany({
            where: {
              reference: payment.id,
              entryType: "WITHDRAWAL",
              description,
            },
          });
          const cash = await tx.cashbookEntry.findMany({
            where: {
              reference: payment.id,
              entryType: "EXPENSE",
              description,
            },
          });

          if (
            bank.length !== 1 ||
            cash.length !== 0 ||
            Number(bank[0].amount) !== Number(payment.amount) ||
            bdDateKey(bank[0].entryDate) !== key
          ) throw new Error("LEDGER_MISMATCH");

          deletedLedgerIds.push({ entity: "BankbookEntry", id: bank[0].id });
          await tx.bankbookEntry.delete({ where: { id: bank[0].id } });
        }

        await tx.auditLog.deleteMany({
          where: { entity: "BepariPayment", entityId: payment.id },
        });
        await tx.bepariPayment.delete({ where: { id: payment.id } });
      }

      const saleIds = [...new Set(invoice.items.map((item) => item.saleId))];

      await tx.bepariInvoiceItem.deleteMany({
        where: { invoiceId: invoice.id },
      });

      // Delete only sales that are no longer referenced by any invoice/payment
      // and whose business day is not closed.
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

        if (bepariLinks || paikarLinks || allocations) continue;

        await tx.auditLog.deleteMany({
          where: { entity: "Sale", entityId: saleId },
        });
        await tx.sale.delete({ where: { id: saleId } });
      }

      await tx.auditLog.deleteMany({
        where: { entity: "BepariInvoice", entityId: invoice.id },
      });

      for (const entry of deletedLedgerIds) {
        await tx.auditLog.deleteMany({
          where: { entity: entry.entity, entityId: entry.id },
        });
      }

      await tx.bepariInvoice.delete({ where: { id: invoice.id } });

      return {
        invoiceNumber: invoice.invoiceNumber,
        deletedPayments: invoice.payments.length,
      };
    }, { isolationLevel: "Serializable" });

    return NextResponse.json({
      success: true,
      message: "Invoice permanently deleted.",
      ...result,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    const errors: Record<string, [number, string]> = {
      TRASH_INVOICE_NOT_FOUND: [404, "Only invoices in Trash can be permanently deleted."],
      DAY_CLOSED: [409, "A related business day is closed. No changes were made."],
      LEDGER_MISMATCH: [409, "A linked payment ledger entry is missing, mismatched or ambiguous. No changes were made."],
    };

    if (errors[message]) {
      return NextResponse.json(
        { error: errors[message][1] },
        { status: errors[message][0] }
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

    console.error("Bepari permanent invoice deletion error:", error);
    return NextResponse.json(
      { error: "Unable to permanently delete Bepari invoice." },
      { status: 500 }
    );
  }
}