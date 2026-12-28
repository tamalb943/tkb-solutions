import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

function bdStart(date: string) {
  return new Date(`${date}T00:00:00+06:00`);
}

function money(value: unknown) {
  return Number(value || 0);
}

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "ADMIN" && user.role !== "MANAGEMENT") {
      return NextResponse.json(
        { error: "Forbidden: financial access restricted." },
        { status: 403 }
      );
    }

    const now = new Date();
    const today = new Date(now.getTime() + 6 * 60 * 60 * 1000)
      .toISOString().slice(0, 10);

    const from = request.nextUrl.searchParams.get("from") || today;
    const to = request.nextUrl.searchParams.get("to") || today;
    const start = bdStart(from);
    const endExclusive = new Date(bdStart(to).getTime() + 86400000);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(endExclusive.getTime()) ||
      start >= endExclusive
    ) {
      return NextResponse.json({ error: "Invalid date range." }, { status: 400 });
    }

    const setting = await prisma.businessSetting.findFirst();

    const [period, previous, entries, pendingEntries] = await Promise.all([
      prisma.bankbookEntry.groupBy({
        by: ["entryType"],
        where: { entryDate: { gte: start, lt: endExclusive } },
        _sum: { amount: true },
      }),
      prisma.bankbookEntry.groupBy({
        by: ["entryType"],
        where: { entryDate: { lt: start } },
        _sum: { amount: true },
      }),
      prisma.bankbookEntry.findMany({
        where: { entryDate: { gte: start, lt: endExclusive } },
        include: { createdBy: { select: { name: true } } },
        orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
        take: 500,
      }),
      prisma.bankbookEntry.findMany({
        where: {
          isCleared: false,
          reference: { not: null },
          entryDate: { lt: endExclusive },
        },
        select: { reference: true, entryType: true, amount: true, entryDate: true, transferGroupId: true },
      }),
    ]);

    // Only exclude entries that match exactly one PAID cheque payment,
    // including the expected direction and amount. Manual entries remain included.
    const chequeReferences = [...new Set(
      [...pendingEntries, ...entries]
        .map((entry) => entry.reference)
        .filter((value): value is string => Boolean(value))
    )];
    const [chequeBepariPayments, chequePaikarPayments] = chequeReferences.length
      ? await Promise.all([
          prisma.bepariPayment.findMany({
            where: { id: { in: chequeReferences }, method: "CHEQUE", status: "PAID" },
            select: { id: true, amount: true, status: true },
          }),
          prisma.paikarPayment.findMany({
            where: { receiptNumber: { in: chequeReferences }, method: "CHEQUE", status: "PAID" },
            select: { id: true, receiptNumber: true, amount: true, status: true },
          }),
        ])
      : [[], []];
    const bepariChequeByReference = new Map(chequeBepariPayments.map((payment) => [payment.id, payment]));
    const paikarChequeByReference = new Map(
      chequePaikarPayments
        .filter((payment) => payment.receiptNumber)
        .map((payment) => [payment.receiptNumber as string, payment])
    );
    const isValidChequeEntry = (entry: {
      reference: string | null;
      transferGroupId?: string | null;
      entryType: string;
      amount: unknown;
    }) => {
      if (!entry.reference || entry.transferGroupId) return false;
      const bepariPayment = bepariChequeByReference.get(entry.reference);
      const paikarPayment = paikarChequeByReference.get(entry.reference);
      if (Boolean(bepariPayment) === Boolean(paikarPayment)) return false;
      const payment = bepariPayment || paikarPayment;
      const expectedType = bepariPayment ? "WITHDRAWAL" : "DEPOSIT";
      return Boolean(
        payment &&
        entry.entryType === expectedType &&
        Math.round(Number(entry.amount) * 100) === Math.round(Number(payment.amount) * 100)
      );
    };
    const pendingBeforeOrDuring = pendingEntries.filter((entry) => isValidChequeEntry(entry));
    const pendingPrevious = pendingBeforeOrDuring.filter((entry) => entry.entryDate < start);
    const pendingCurrent = pendingBeforeOrDuring.filter((entry) => entry.entryDate >= start && entry.entryDate < endExclusive);

    const openingBank = money(setting?.openingBankBalance);
    const previousDeposits = money(
      previous.find((x) => x.entryType === "DEPOSIT")?._sum.amount
    );
    const previousWithdrawals = money(
      previous.find((x) => x.entryType === "WITHDRAWAL")?._sum.amount
    );
    const deposits = money(
      period.find((x) => x.entryType === "DEPOSIT")?._sum.amount
    );
    const withdrawals = money(
      period.find((x) => x.entryType === "WITHDRAWAL")?._sum.amount
    );
    const pendingAmount = (items: typeof pendingBeforeOrDuring, type: "DEPOSIT" | "WITHDRAWAL") =>
      items.filter((entry) => entry.entryType === type).reduce((sum, entry) => sum + money(entry.amount), 0);
    const adjustedPreviousDeposits = previousDeposits - pendingAmount(pendingPrevious, "DEPOSIT");
    const adjustedPreviousWithdrawals = previousWithdrawals - pendingAmount(pendingPrevious, "WITHDRAWAL");
    const adjustedDeposits = deposits - pendingAmount(pendingCurrent, "DEPOSIT");
    const adjustedWithdrawals = withdrawals - pendingAmount(pendingCurrent, "WITHDRAWAL");

    const openingBalance = openingBank + adjustedPreviousDeposits - adjustedPreviousWithdrawals;
    const closingBalance = openingBalance + adjustedDeposits - adjustedWithdrawals;

    return NextResponse.json({
      success: true,
      userRole: user.role,
      permissions: {
        canAddBankDeposit: user.role === "ADMIN" || user.canAddBankDeposit,
        canAddBankWithdrawal: user.role === "ADMIN" || user.canAddBankWithdrawal,
        canEditBankbook: user.role === "ADMIN" || user.canEditBankbook,
        canDeleteBankbook: user.role === "ADMIN" || user.canDeleteBankbook,
        canClearBankCheques: user.role === "ADMIN" || (user.role === "MANAGEMENT" && user.canClearBankCheques),
      },
      data: {
        from,
        to,
        baseOpeningBankBalance: openingBank,
        openingBalance,
        deposits: adjustedDeposits,
        withdrawals: adjustedWithdrawals,
        closingBalance,
        entries: entries.map((entry) => ({
          ...entry,
          isCheque: isValidChequeEntry(entry),
        })),
      },
    });
  } catch (error) {
    console.error("Bankbook GET:", error);
    return NextResponse.json(
      { error: "Unable to load bankbook." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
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
        { error: "Forbidden: insufficient permissions" },
        { status: 403 }
      );
    }

    const body = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid request data." }, { status: 400 });
    }

    const entryType = String(body.entryType || "");
    const rawAmount = String(body.amount ?? "").trim();
    const amount = Number(rawAmount);

    if (!["DEPOSIT", "WITHDRAWAL"].includes(entryType)) {
      return NextResponse.json({ error: "Invalid transaction type." }, { status: 400 });
    }

    if (
      !/^\d+(?:\.\d{1,2})?$/.test(rawAmount) ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 999999999999.99
    ) {
      return NextResponse.json({ error: "Enter a valid amount (maximum 2 decimal places)." }, { status: 400 });
    }

    let entryDate = new Date();

    if (body.entryDate !== undefined && body.entryDate !== null && body.entryDate !== "") {
      const dateValue = String(body.entryDate);

      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
        return NextResponse.json({ error: "Invalid date." }, { status: 400 });
      }

      entryDate = new Date(`${dateValue}T12:00:00+06:00`);

      if (
        Number.isNaN(entryDate.getTime()) ||
        entryDate.toISOString().slice(0, 10) !== dateValue
      ) {
        return NextResponse.json({ error: "Invalid date." }, { status: 400 });
      }
    }

    const allowed =
      user.role === "ADMIN" ||
      (entryType === "DEPOSIT" && user.canAddBankDeposit) ||
      (entryType === "WITHDRAWAL" && user.canAddBankWithdrawal);

    if (!allowed) {
      return NextResponse.json(
        { error: "You do not have permission for this transaction." },
        { status: 403 }
      );
    }

    const description = String(body.description || "").trim() ||
      (entryType === "DEPOSIT" ? "Bank deposit" : "Bank withdrawal");
    const reference = body.reference ? String(body.reference).trim() : null;

    if (description.length > 200) {
      return NextResponse.json({ error: "Description cannot exceed 200 characters." }, { status: 400 });
    }

    if (reference && reference.length > 100) {
      return NextResponse.json({ error: "Reference cannot exceed 100 characters." }, { status: 400 });
    }
    const linkCashbook = body.linkCashbook !== false;

    if (!linkCashbook && user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only Admin can record a bank transaction without linking Cashbook." },
        { status: 403 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const bdDate = new Date(entryDate.getTime() + 21600000)
        .toISOString().slice(0, 10);

      const day = await tx.dailyTukka.findUnique({
        where: { date: new Date(`${bdDate}T00:00:00.000Z`) },
        select: { isClosed: true },
      });

      if (day?.isClosed) throw new Error("DAY_CLOSED");

      const transferGroupId = linkCashbook ? randomUUID() : null;

      const bankEntry = await tx.bankbookEntry.create({
        data: {
          entryType: entryType as "DEPOSIT" | "WITHDRAWAL",
          amount: amount.toFixed(2),
          description,
          reference,
          entryDate,
          transferGroupId,
          createdById: user.id,
        },
      });

      let cashEntry = null;

      if (linkCashbook) {
        cashEntry = await tx.cashbookEntry.create({
          data: {
            entryType: entryType === "DEPOSIT" ? "EXPENSE" : "INCOME",
            amount: amount.toFixed(2),
            method: "BANK_TRANSFER",
            description: `${entryType === "DEPOSIT" ? "Cash deposited into bank" : "Cash withdrawn from bank"}: ${description}`,
            reference,
            transferGroupId,
            entryDate,
            createdById: user.id,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "CREATE",
          entity: "BankbookEntry",
          entityId: bankEntry.id,
          description: `Bank ${entryType.toLowerCase()} of ${amount.toFixed(2)} recorded.`,
          newData: {
            entryType,
            amount,
            description,
            reference,
            entryDate: entryDate.toISOString(),
            transferGroupId,
            cashbookEntryId: cashEntry?.id || null,
          },
        },
      });

      return { bankEntry, cashEntry };
    }, { isolationLevel: "Serializable" });

    return NextResponse.json(
      { success: true, ...result },
      { status: 201 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const isConflict = typeof error === "object" && error !== null && "code" in error && error.code === "P2034";

    console.error("Bankbook POST:", error);

    return NextResponse.json(
      {
        error: isConflict ? "Another bankbook update occurred. Please try again." : message === "DAY_CLOSED"
          ? "This business day is closed. Reopen it before recording entries."
          : "Unable to save bankbook transaction.",
      },
      { status: isConflict || message === "DAY_CLOSED" ? 409 : 500 }
    );
  }
}
export async function PATCH(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();

    // Dedicated cheque-clearance action. ADMIN is always allowed; MANAGEMENT
    // requires the explicit canClearBankCheques permission.
    if (body.action === "clear-cheque") {
      if (user.role !== "ADMIN" && !(user.role === "MANAGEMENT" && user.canClearBankCheques)) {
        return NextResponse.json({ error: "Cheque clearance permission required." }, { status: 403 });
      }
      const chequeId = String(body.id || "").trim();
      if (!chequeId) return NextResponse.json({ error: "Entry ID is required." }, { status: 400 });

      const cleared = await prisma.$transaction(async (tx) => {
        const entry = await tx.bankbookEntry.findUnique({ where: { id: chequeId } });
        if (!entry) throw new Error("ENTRY_NOT_FOUND");
        if (entry.isCleared) throw new Error("CHEQUE_ALREADY_CLEARED");
        if (!entry.reference || entry.transferGroupId) throw new Error("INVALID_CHEQUE_LINK");

        const [bepariPayment, paikarPayment] = await Promise.all([
          tx.bepariPayment.findUnique({
            where: { id: entry.reference },
            select: { id: true, amount: true, method: true, status: true },
          }),
          tx.paikarPayment.findUnique({
            where: { receiptNumber: entry.reference },
            select: { id: true, receiptNumber: true, amount: true, method: true, status: true },
          }),
        ]);
        if (Boolean(bepariPayment) === Boolean(paikarPayment)) throw new Error("INVALID_CHEQUE_LINK");
        const linkedEntryCount = await tx.bankbookEntry.count({
          where: { reference: entry.reference },
        });
        if (linkedEntryCount !== 1) throw new Error("INVALID_CHEQUE_LINK");

        const payment = bepariPayment || paikarPayment;
        const expectedType = bepariPayment ? "WITHDRAWAL" : "DEPOSIT";
        if (!payment || payment.method !== "CHEQUE" || payment.status !== "PAID" || entry.entryType !== expectedType) {
          throw new Error("INVALID_CHEQUE_LINK");
        }
        if (Math.round(Number(entry.amount) * 100) !== Math.round(Number(payment.amount) * 100)) {
          throw new Error("CHEQUE_AMOUNT_MISMATCH");
        }

        const updateResult = await tx.bankbookEntry.updateMany({
          where: { id: chequeId, isCleared: false },
          data: { isCleared: true },
        });
        if (updateResult.count !== 1) throw new Error("CHEQUE_ALREADY_CLEARED");

        await tx.auditLog.create({
          data: {
            userId: user.id,
            action: "UPDATE",
            entity: "BankbookEntry",
            entityId: chequeId,
            description: `Cheque cleared by ${user.name}.`,
            oldData: { isCleared: false, entryType: entry.entryType, amount: Number(entry.amount), reference: entry.reference },
            newData: { isCleared: true, paymentType: bepariPayment ? "BepariPayment" : "PaikarPayment", paymentId: payment.id },
          },
        });
        return { id: chequeId, isCleared: true };
      }, { isolationLevel: "Serializable" });
      return NextResponse.json({ success: true, entry: cleared, message: "Cheque cleared successfully." });
    }

    // Admin-only target balance adjustment.
    // Preserve the original opening balance and all DailyClosing records.
    if (!body.id) {
      if (user.role !== "ADMIN") {
        return NextResponse.json({ error: "Admin access required." }, { status: 403 });
      }

      const targetBalance = Number(body.openingBankBalance);
      const reason = String(body.reason || "").trim();

      if (!Number.isFinite(targetBalance) || targetBalance < 0 || !reason) {
        return NextResponse.json(
          { error: "Valid target balance and reason are required." },
          { status: 400 }
        );
      }

      const adjustmentDate = new Date();

      const result = await prisma.$transaction(async (tx) => {
        const setting = await tx.businessSetting.findFirst();

        const totals = await tx.bankbookEntry.groupBy({
          by: ["entryType"],
          where: { entryDate: { lte: adjustmentDate } },
          _sum: { amount: true },
        });
        const unclearedEntries = await tx.bankbookEntry.findMany({
          where: { entryDate: { lte: adjustmentDate }, isCleared: false, reference: { not: null } },
          select: { reference: true, entryType: true, amount: true, transferGroupId: true },
        });
        const references = [...new Set(unclearedEntries.map((entry) => entry.reference).filter((value): value is string => Boolean(value)))];
        const [bepariCheques, paikarCheques] = references.length
          ? await Promise.all([
              tx.bepariPayment.findMany({ where: { id: { in: references }, method: "CHEQUE", status: "PAID" }, select: { id: true, amount: true } }),
              tx.paikarPayment.findMany({ where: { receiptNumber: { in: references }, method: "CHEQUE", status: "PAID" }, select: { receiptNumber: true, amount: true } }),
            ])
          : [[], []];
        const bepariByReference = new Map(bepariCheques.map((payment) => [payment.id, payment]));
        const paikarByReference = new Map(
          paikarCheques.filter((payment) => payment.receiptNumber).map((payment) => [payment.receiptNumber as string, payment])
        );
        const validPending = unclearedEntries.filter((entry) => {
          if (!entry.reference || entry.transferGroupId) return false;
          const bepariPayment = bepariByReference.get(entry.reference);
          const paikarPayment = paikarByReference.get(entry.reference);
          if (Boolean(bepariPayment) === Boolean(paikarPayment)) return false;
          const payment = bepariPayment || paikarPayment;
          const expectedType = bepariPayment ? "WITHDRAWAL" : "DEPOSIT";
          return Boolean(
            payment &&
            entry.entryType === expectedType &&
            Math.round(Number(entry.amount) * 100) === Math.round(Number(payment.amount) * 100)
          );
        });
        const pendingDeposits = validPending.filter((entry) => entry.entryType === "DEPOSIT").reduce((sum, entry) => sum + money(entry.amount), 0);
        const pendingWithdrawals = validPending.filter((entry) => entry.entryType === "WITHDRAWAL").reduce((sum, entry) => sum + money(entry.amount), 0);

        const openingBalance = money(setting?.openingBankBalance);
        const deposits = money(totals.find((x) => x.entryType === "DEPOSIT")?._sum.amount) - pendingDeposits;
        const withdrawals = money(totals.find((x) => x.entryType === "WITHDRAWAL")?._sum.amount) - pendingWithdrawals;

        const currentBalance = openingBalance + deposits - withdrawals;
        const difference = Number((targetBalance - currentBalance).toFixed(2));

        let adjustment = null;

        if (Math.abs(difference) >= 0.01) {
          adjustment = await tx.bankbookEntry.create({
            data: {
              entryType: difference > 0 ? "DEPOSIT" : "WITHDRAWAL",
              amount: Math.abs(difference).toFixed(2),
              description: `Admin balance adjustment: ${reason}`,
              reference: "ADMIN_BALANCE_ADJUSTMENT",
              entryDate: adjustmentDate,
              transferGroupId: null,
              createdById: user.id,
            },
          });

          await tx.auditLog.create({
            data: {
              userId: user.id,
              action: "CREATE",
              entity: "BankbookEntry",
              entityId: adjustment.id,
              description: `Bank balance adjusted from ${currentBalance.toFixed(2)} to ${targetBalance.toFixed(2)}. Reason: ${reason}`,
              oldData: { currentBalance },
              newData: {
                targetBalance,
                adjustmentAmount: Math.abs(difference),
                adjustmentType: difference > 0 ? "DEPOSIT" : "WITHDRAWAL",
                reason,
                entryDate: adjustmentDate.toISOString(),
              },
            },
          });
        }

        return {
          currentBalance,
          targetBalance,
          adjustmentAmount: Math.abs(difference),
          adjustmentType: difference === 0 ? null : difference > 0 ? "DEPOSIT" : "WITHDRAWAL",
          adjustment,
        };
      }, { isolationLevel: "Serializable" });

      return NextResponse.json({
        success: true,
        ...result,
        message: result.adjustment
          ? "Bank balance adjusted successfully."
          : "The bank balance already matches the target. No transaction was needed.",
      });
    }
    if (user.role !== "ADMIN" && !(user.role === "MANAGEMENT" && user.canEditBankbook)) {
      return NextResponse.json({ error: "Edit permission required." }, { status: 403 });
    }

    const id = String(body.id);
    const amount = Number(body.amount);
    const entryType = String(body.entryType || "");
    const description = String(body.description || "").trim();
    const entryDate = body.entryDate
      ? new Date(`${body.entryDate}T12:00:00+06:00`)
      : new Date();

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !["DEPOSIT", "WITHDRAWAL"].includes(entryType) ||
      !description ||
      Number.isNaN(entryDate.getTime())
    ) {
      return NextResponse.json({ error: "Invalid transaction details." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.bankbookEntry.findUnique({ where: { id } });
      if (!existing) throw new Error("ENTRY_NOT_FOUND");
      if (existing.reference) {
        const [linkedBepariPayment, linkedPaikarPayment] = await Promise.all([
          tx.bepariPayment.findUnique({ where: { id: existing.reference }, select: { id: true } }),
          tx.paikarPayment.findUnique({ where: { receiptNumber: existing.reference }, select: { id: true } }),
        ]);
        if (linkedBepariPayment || linkedPaikarPayment) throw new Error("PAYMENT_LINKED_ENTRY");
      }

      const dateKey = (date: Date) =>
        new Date(date.getTime() + 21600000).toISOString().slice(0, 10);

      const oldKey = dateKey(existing.entryDate);
      const newKey = dateKey(entryDate);

      const days = await tx.dailyTukka.findMany({
        where: {
          date: {
            in: [
              new Date(`${oldKey}T00:00:00.000Z`),
              new Date(`${newKey}T00:00:00.000Z`),
            ],
          },
          isClosed: true,
        },
        select: { id: true },
      });

      if (days.length) throw new Error("DAY_CLOSED");

      const updated = await tx.bankbookEntry.update({
        where: { id },
        data: {
          entryType: entryType as "DEPOSIT" | "WITHDRAWAL",
          amount: amount.toFixed(2),
          description,
          reference: body.reference ? String(body.reference).trim() : null,
          entryDate,
        },
      });

      let cashEntry = null;

      if (existing.transferGroupId) {
        cashEntry = await tx.cashbookEntry.findFirst({
          where: { transferGroupId: existing.transferGroupId },
        });

        if (!cashEntry) throw new Error("LINKED_ENTRY_MISSING");

        await tx.cashbookEntry.update({
          where: { id: cashEntry.id },
          data: {
            entryType: entryType === "DEPOSIT" ? "EXPENSE" : "INCOME",
            amount: amount.toFixed(2),
            description: `${entryType === "DEPOSIT" ? "Cash deposited into bank" : "Cash withdrawn from bank"}: ${description}`,
            reference: body.reference ? String(body.reference).trim() : null,
            entryDate,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "UPDATE",
          entity: "BankbookEntry",
          entityId: id,
          description: "Bankbook transaction updated.",
          oldData: {
            entryType: existing.entryType,
            amount: Number(existing.amount),
            description: existing.description,
            entryDate: existing.entryDate.toISOString(),
          },
          newData: {
            entryType,
            amount,
            description,
            entryDate: entryDate.toISOString(),
            cashbookEntryId: cashEntry?.id || null,
          },
        },
      });

      return updated;
    }, { isolationLevel: "Serializable" });

    return NextResponse.json({ success: true, entry: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const isConflict = typeof error === "object" && error !== null && "code" in error && error.code === "P2034";
    console.error("Bankbook PATCH:", error);

    return NextResponse.json(
      {
        error: isConflict ? "Another bankbook update occurred. Please try again." : message === "DAY_CLOSED"
          ? "This business day is closed."
          : message === "ENTRY_NOT_FOUND"
            ? "Bankbook entry not found."
            : message === "PAYMENT_LINKED_ENTRY"
              ? "This entry belongs to a payment. Edit or delete the payment from its original payment screen."
              : message === "CHEQUE_ALREADY_CLEARED"
                ? "This cheque has already been cleared."
                : message === "INVALID_CHEQUE_LINK"
                  ? "This entry is not a valid linked cheque payment."
                  : message === "CHEQUE_AMOUNT_MISMATCH"
                    ? "Bankbook amount does not match the linked payment. No changes made."
                    : message === "OPENING_BALANCE_LOCKED"
                      ? "Opening bank balance is locked because daily closing records exist."
                      : "Unable to update bankbook.",
      },
      {
        status: isConflict ? 409 : ["DAY_CLOSED", "OPENING_BALANCE_LOCKED", "PAYMENT_LINKED_ENTRY", "CHEQUE_ALREADY_CLEARED", "INVALID_CHEQUE_LINK", "CHEQUE_AMOUNT_MISMATCH"].includes(message)
          ? (message === "ENTRY_NOT_FOUND" ? 404 : 409)
          : message === "ENTRY_NOT_FOUND" ? 404 : 500,
      }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "ADMIN" && !(user.role === "MANAGEMENT" && user.canDeleteBankbook)) {
      return NextResponse.json({ error: "Delete permission required." }, { status: 403 });
    }

    const id = request.nextUrl.searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Entry ID is required." }, { status: 400 });
    }

    await prisma.$transaction(async (tx) => {
      const entry = await tx.bankbookEntry.findUnique({ where: { id } });
      if (!entry) throw new Error("ENTRY_NOT_FOUND");
      if (entry.reference) {
        const [linkedBepariPayment, linkedPaikarPayment] = await Promise.all([
          tx.bepariPayment.findUnique({ where: { id: entry.reference }, select: { id: true } }),
          tx.paikarPayment.findUnique({ where: { receiptNumber: entry.reference }, select: { id: true } }),
        ]);
        if (linkedBepariPayment || linkedPaikarPayment) throw new Error("PAYMENT_LINKED_ENTRY");
      }

      const dateKey = new Date(entry.entryDate.getTime() + 21600000)
        .toISOString().slice(0, 10);

      const day = await tx.dailyTukka.findUnique({
        where: { date: new Date(`${dateKey}T00:00:00.000Z`) },
        select: { isClosed: true },
      });

      if (day?.isClosed) throw new Error("DAY_CLOSED");

      let cashEntry = null;

      if (entry.transferGroupId) {
        cashEntry = await tx.cashbookEntry.findFirst({
          where: { transferGroupId: entry.transferGroupId },
        });

        if (!cashEntry) throw new Error("LINKED_ENTRY_MISSING");

        const cashDateKey = new Date(cashEntry.entryDate.getTime() + 21600000)
          .toISOString().slice(0, 10);

        const cashDay = await tx.dailyTukka.findUnique({
          where: { date: new Date(`${cashDateKey}T00:00:00.000Z`) },
          select: { isClosed: true },
        });

        if (cashDay?.isClosed) throw new Error("DAY_CLOSED");

        await tx.cashbookEntry.delete({ where: { id: cashEntry.id } });
      }

      await tx.bankbookEntry.delete({ where: { id } });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "DELETE",
          entity: "BankbookEntry",
          entityId: id,
          description: "Bankbook transaction deleted.",
          oldData: {
            entryType: entry.entryType,
            amount: Number(entry.amount),
            description: entry.description,
            transferGroupId: entry.transferGroupId,
            cashbookEntryId: cashEntry?.id || null,
          },
        },
      });
    }, { isolationLevel: "Serializable" });

    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const isConflict = typeof error === "object" && error !== null && "code" in error && error.code === "P2034";

    console.error("Bankbook DELETE:", error);

    return NextResponse.json(
      {
        error: isConflict
          ? "Another bankbook update occurred. Please try again."
          : message === "DAY_CLOSED"
            ? "This business day is closed."
            : message === "ENTRY_NOT_FOUND"
              ? "Bankbook entry not found."
              : message === "PAYMENT_LINKED_ENTRY"
                ? "This entry belongs to a payment. Delete the payment from its original payment screen."
                : "Unable to delete bankbook entry.",
      },
      {
        status: isConflict || message === "DAY_CLOSED" || message === "LINKED_ENTRY_MISSING" || message === "PAYMENT_LINKED_ENTRY"
          ? 409
          : message === "ENTRY_NOT_FOUND" ? 404 : 500
      }
    );
  }
}