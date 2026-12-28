import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";
import { requirePermission } from "@/lib/permissions";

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
    const bdToday = new Date(now.getTime() + 6 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const from = request.nextUrl.searchParams.get("from") || bdToday;
    const to = request.nextUrl.searchParams.get("to") || bdToday;

    const start = bdStart(from);
    const endExclusive = new Date(bdStart(to).getTime() + 24 * 60 * 60 * 1000);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(endExclusive.getTime()) ||
      start >= endExclusive
    ) {
      return NextResponse.json({ error: "Invalid date range." }, { status: 400 });
    }

    const setting = await prisma.businessSetting.findFirst();
    const openingCash = money(setting?.openingCashBalance);

    const [period, entries] = await Promise.all([
      prisma.cashbookEntry.groupBy({
        by: ["entryType"],
        where: { entryDate: { gte: start, lt: endExclusive } },
        _sum: { amount: true },
      }),
      prisma.cashbookEntry.findMany({
        where: { entryDate: { gte: start, lt: endExclusive } },
        include: {
          createdBy: { select: { name: true } },
        },
        orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
        take: 500,
      }),
    ]);

    const todayStart = bdStart(bdToday);
    const tomorrowStart = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);

    const todayTotals = await prisma.cashbookEntry.groupBy({
      by: ["entryType"],
      where: { entryDate: { gte: todayStart, lt: tomorrowStart } },
      _sum: { amount: true },
    });

    const todayIncome = money(
      todayTotals.find((item) => item.entryType === "INCOME")?._sum.amount
    );
    const todayExpenses = money(
      todayTotals.find((item) => item.entryType === "EXPENSE")?._sum.amount
    );

    const allBefore = await prisma.cashbookEntry.groupBy({
      by: ["entryType"],
      where: { entryDate: { lt: start } },
      _sum: { amount: true },
    });

    const previousIncome = money(
      allBefore.find((item) => item.entryType === "INCOME")?._sum.amount
    );
    const previousExpense = money(
      allBefore.find((item) => item.entryType === "EXPENSE")?._sum.amount
    );

    const periodIncome = money(
      period.find((item) => item.entryType === "INCOME")?._sum.amount
    );
    const periodExpense = money(
      period.find((item) => item.entryType === "EXPENSE")?._sum.amount
    );

    const openingBalance = openingCash + previousIncome - previousExpense;
    const closingBalance = openingBalance + periodIncome - periodExpense;

    return NextResponse.json({
      success: true,
      userRole: user.role,
      permissions: {
        canAddCashExpense: user.role === "ADMIN" || user.canAddCashExpense,
        canEditCashbook: user.role === "ADMIN" || user.canEditCashbook,
        canDeleteCashbook: user.role === "ADMIN" || user.canDeleteCashbook,
      },
      data: {
        from,
        to,
        openingBalance,
        baseOpeningCashBalance: openingCash,
        income: periodIncome,
        expenses: periodExpense,
        todayIncome,
        todayExpenses,
        closingBalance,
        entries,
      },
    });
  } catch (error) {
    console.error("Cashbook GET:", error);
    return NextResponse.json(
      { error: "Unable to load cashbook." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const currentUser = await getCurrentUserProfile();

    if (!currentUser) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (currentUser.role === "SALES") {
      return NextResponse.json(
        { error: "Forbidden: insufficient permissions" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const entryType = String(body.entryType || "");
    const amount = Number(body.amount);
    const description = String(body.description || "").trim();
    const entryDate = body.entryDate
      ? new Date(`${body.entryDate}T12:00:00+06:00`)
      : new Date();

    if (!["INCOME", "EXPENSE"].includes(entryType)) {
      return NextResponse.json({ error: "Invalid entry type." }, { status: 400 });
    }
    const auth = await requirePermission(
      entryType === "INCOME" ? "canAddCashIncome" : "canAddCashExpense"
    );

    if (auth.response) return auth.response;

    if (!auth.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = auth.user;

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Enter a valid amount." }, { status: 400 });
    }

    if (!description) {
      return NextResponse.json({ error: "Description is required." }, { status: 400 });
    }

    if (Number.isNaN(entryDate.getTime())) {
      return NextResponse.json({ error: "Invalid date." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const bdDate = new Date(entryDate.getTime() + 6 * 60 * 60 * 1000)
        .toISOString().slice(0, 10);
      const day = await tx.dailyTukka.findUnique({
        where: { date: new Date(`${bdDate}T00:00:00.000Z`) },
        select: { isClosed: true },
      });

      if (day?.isClosed) throw new Error("DAY_CLOSED");

      const entry = await tx.cashbookEntry.create({
        data: {
          entryType: entryType as "INCOME" | "EXPENSE",
          amount: amount.toFixed(2),
          method: "CASH",
          description,
          reference: body.reference ? String(body.reference).trim() : null,
          entryDate,
          createdById: user.id,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "CREATE",
          entity: "CashbookEntry",
          entityId: entry.id,
          description: `Cash ${entryType.toLowerCase()} of ${amount.toFixed(2)} recorded`,
          newData: {
            entryType,
            amount,
            description,
            reference: body.reference || null,
            entryDate: entryDate.toISOString(),
          },
        },
      });

      return entry;
    });

    return NextResponse.json(
      { success: true, entry: result },
      { status: 201 }
    );
  } catch (error) {
    console.error("Cashbook POST:", error);
    return NextResponse.json(
      {
        error: error instanceof Error && error.message === "DAY_CLOSED"
          ? "This business day is closed. Reopen it before recording entries."
          : "Unable to save cashbook entry.",
      },
      {
        status: error instanceof Error && error.message === "DAY_CLOSED" ? 409 : 500,
      }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();

    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (body.id) {
      const auth = await requirePermission("canEditCashbook");
      if (auth.response) return auth.response;
    } else if (user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Admin access required for opening balance changes." },
        { status: 403 }
      );
    }

    // Edit an existing manual Cashbook entry
    if (body.id) {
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
        !["INCOME", "EXPENSE"].includes(entryType) ||
        !description ||
        Number.isNaN(entryDate.getTime())
      ) {
        return NextResponse.json(
          { error: "Invalid entry details." },
          { status: 400 }
        );
      }

      const result = await prisma.$transaction(async (tx) => {
        const existing = await tx.cashbookEntry.findUnique({
          where: { id },
        });

        if (!existing) throw new Error("ENTRY_NOT_FOUND");
        const oldKey = new Date(existing.entryDate.getTime() + 21600000).toISOString().slice(0,10); const newKey = new Date(entryDate.getTime() + 21600000).toISOString().slice(0,10); const [oldDay,newDay] = await Promise.all([tx.dailyTukka.findUnique({where:{date:new Date(oldKey+"T00:00:00.000Z")},select:{isClosed:true}}),tx.dailyTukka.findUnique({where:{date:new Date(newKey+"T00:00:00.000Z")},select:{isClosed:true}})]); if(oldDay?.isClosed || newDay?.isClosed) throw new Error("DAY_CLOSED");

        const [bepariPayment, paikarPayment] = await Promise.all([
          tx.bepariPayment.findFirst({
            where: { id: existing.reference || "" },
          }),
          tx.paikarPayment.findFirst({
            where: { receiptNumber: existing.reference || "" },
          }),
        ]);

        if (bepariPayment || paikarPayment) {
          throw new Error("LINKED_PAYMENT");
        }

        const updated = await tx.cashbookEntry.update({
          where: { id },
          data: {
            entryType: entryType as "INCOME" | "EXPENSE",
            amount: amount.toFixed(2),
            description,
            reference: body.reference
              ? String(body.reference).trim()
              : null,
            entryDate,
          },
        });

        await tx.auditLog.create({
          data: {
            userId: user.id,
            action: "UPDATE",
            entity: "CashbookEntry",
            entityId: id,
            description: "Manual Cashbook entry updated",
            oldData: {
              entryType: existing.entryType,
              amount: Number(existing.amount),
              description: existing.description,
              reference: existing.reference,
            },
            newData: {
              entryType,
              amount,
              description,
              reference: body.reference || null,
            },
          },
        });

        return updated;
      });

      return NextResponse.json({ success: true, entry: result });
    }

    // Update opening cash balance
    const amount = Number(body.openingCashBalance);

    if (!Number.isFinite(amount) || amount < 0) {
      return NextResponse.json(
        { error: "Enter a valid non-negative opening balance." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const closingExists = await tx.dailyClosing.count();

      if (closingExists > 0) {
        throw new Error("OPENING_BALANCE_LOCKED");
      }

      const existing = await tx.businessSetting.findFirst();

      const setting = existing
        ? await tx.businessSetting.update({
            where: { id: existing.id },
            data: { openingCashBalance: amount.toFixed(2) },
          })
        : await tx.businessSetting.create({
            data: { openingCashBalance: amount.toFixed(2) },
          });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: existing ? "UPDATE" : "CREATE",
          entity: "BusinessSetting",
          entityId: setting.id,
          description: `Opening cash balance set to ${amount.toFixed(2)}`,
          oldData: existing
            ? { openingCashBalance: Number(existing.openingCashBalance) }
            : undefined,
          newData: { openingCashBalance: amount },
        },
      });

      return setting;
    }, {
      isolationLevel: "Serializable",
    });

    return NextResponse.json({
      success: true,
      openingCashBalance: Number(result.openingCashBalance),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    console.error("Cashbook PATCH:", error);

    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2034") {
      return NextResponse.json(
        { error: "Cashbook changed concurrently. Refresh and try again." },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        error:
          message === "OPENING_BALANCE_LOCKED" ? "Opening cash balance is locked because daily closing records already exist." : message === "DAY_CLOSED" ? "This business day is closed. Reopen it before changing entries." : message === "LINKED_PAYMENT"
            ? "This entry is linked to a payment. Edit the original payment instead."
            : message === "ENTRY_NOT_FOUND"
              ? "Cashbook entry not found."
              : "Unable to update cashbook.",
      },
      {
        status:
          message === "OPENING_BALANCE_LOCKED" ? 409 : message === "DAY_CLOSED" ? 409 : message === "ENTRY_NOT_FOUND" ? 404 :
          message === "LINKED_PAYMENT" ? 400 : 500,
      }
    );
  }
}
export async function DELETE(request: NextRequest) {
  try {
    const auth = await requirePermission("canDeleteCashbook");

    if (auth.response) {
      return auth.response;
    }

    if (!auth.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = auth.user;

    const idsParam = request.nextUrl.searchParams.get("ids");

    if (idsParam) {
      const ids = [...new Set(idsParam.split(",").map((id) => id.trim()).filter(Boolean))];

      if (!ids.length || ids.length > 500) {
        return NextResponse.json({ error: "Select between 1 and 500 entries." }, { status: 400 });
      }

      await prisma.$transaction(async (tx) => {
        for (const entryId of ids) {
          const entry = await tx.cashbookEntry.findUnique({ where: { id: entryId } });
          if (!entry) throw new Error("ENTRY_NOT_FOUND");

          const dayKey = new Date(entry.entryDate.getTime() + 21600000).toISOString().slice(0, 10);
          const closedDay = await tx.dailyTukka.findUnique({
            where: { date: new Date(dayKey + "T00:00:00.000Z") },
            select: { isClosed: true },
          });
          if (closedDay?.isClosed) throw new Error("DAY_CLOSED");

          const [bepariPayment, paikarPayment] = await Promise.all([
            tx.bepariPayment.findFirst({ where: { id: entry.reference || "" } }),
            tx.paikarPayment.findFirst({ where: { receiptNumber: entry.reference || "" } }),
          ]);
          if (bepariPayment || paikarPayment) throw new Error("LINKED_PAYMENT");

          await tx.cashbookEntry.delete({ where: { id: entryId } });

          await tx.auditLog.create({
            data: {
              userId: user.id,
              action: "DELETE",
              entity: "CashbookEntry",
              entityId: entryId,
              description: "Manual Cashbook entry deleted (bulk)",
              oldData: {
                entryType: entry.entryType,
                amount: Number(entry.amount),
                description: entry.description,
                reference: entry.reference,
              },
            },
          });
        }
        },
        { maxWait: 10000, timeout: 20000 }
      );

      return NextResponse.json({ success: true, deletedCount: ids.length });
    }

    const id = request.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Entry ID is required." }, { status: 400 });
    }

    await prisma.$transaction(async (tx) => {
      const entry = await tx.cashbookEntry.findUnique({ where: { id } });
      if (!entry) throw new Error("ENTRY_NOT_FOUND"); const dayKey = new Date(entry.entryDate.getTime() + 21600000).toISOString().slice(0,10); const closedDay = await tx.dailyTukka.findUnique({where:{date:new Date(dayKey+"T00:00:00.000Z")},select:{isClosed:true}}); if(closedDay?.isClosed) throw new Error("DAY_CLOSED");

      const [bepariPayment, paikarPayment] = await Promise.all([
        tx.bepariPayment.findFirst({ where: { id: entry.reference || "" } }),
        tx.paikarPayment.findFirst({ where: { receiptNumber: entry.reference || "" } }),
      ]);

      if (bepariPayment || paikarPayment) throw new Error("LINKED_PAYMENT");

      await tx.cashbookEntry.delete({ where: { id } });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "DELETE",
          entity: "CashbookEntry",
          entityId: id,
          description: "Manual Cashbook entry deleted",
          oldData: {
            entryType: entry.entryType,
            amount: Number(entry.amount),
            description: entry.description,
            reference: entry.reference,
          },
        },
      });
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    return NextResponse.json(
      {
        error: message === "OPENING_BALANCE_LOCKED" ? "Opening cash balance is locked because daily closing records already exist." : message === "DAY_CLOSED" ? "This business day is closed. Reopen it before changing entries." : message === "LINKED_PAYMENT"
          ? "This entry is linked to a payment. Edit or delete the original payment instead."
          : message === "ENTRY_NOT_FOUND"
            ? "Cashbook entry not found."
            : "Unable to delete Cashbook entry.",
      },
      {
        status: message === "OPENING_BALANCE_LOCKED" ? 409 : message === "DAY_CLOSED" ? 409 : message === "ENTRY_NOT_FOUND" ? 404 :
          message === "LINKED_PAYMENT" ? 400 : 500,
      }
    );
  }
}
