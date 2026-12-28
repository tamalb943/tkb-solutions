import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function bdStart(date: string) {
  return new Date(`${date}T00:00:00+06:00`);
}

function utcDate(date: string) {
  return new Date(`${date}T00:00:00.000Z`);
}

function bdToday() {
  return new Date(Date.now() + 6 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

function money(value: unknown) {
  return Number(value || 0);
}

function isTransactionConflict(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2034"
  );
}

// GET: Daily summary or archived closing records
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

    const date = request.nextUrl.searchParams.get("date");

    if (date) {
      if (!validDate(date)) {
        return NextResponse.json({ error: "Invalid date." }, { status: 400 });
      }

      const start = bdStart(date);
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

      const [setting, totalsRows, dailyTukka, archive] =
        await Promise.all([
          prisma.businessSetting.findFirst(),
          prisma.$queryRaw<Array<{
            previousIncome: unknown;
            previousExpense: unknown;
            currentIncome: unknown;
            currentExpense: unknown;
          }>>`
            SELECT
              COALESCE(SUM("amount") FILTER (
                WHERE "entryType" = 'INCOME' AND "entryDate" < ${start}
              ), 0) AS "previousIncome",
              COALESCE(SUM("amount") FILTER (
                WHERE "entryType" = 'EXPENSE' AND "entryDate" < ${start}
              ), 0) AS "previousExpense",
              COALESCE(SUM("amount") FILTER (
                WHERE "entryType" = 'INCOME'
                  AND "entryDate" >= ${start} AND "entryDate" < ${end}
              ), 0) AS "currentIncome",
              COALESCE(SUM("amount") FILTER (
                WHERE "entryType" = 'EXPENSE'
                  AND "entryDate" >= ${start} AND "entryDate" < ${end}
              ), 0) AS "currentExpense"
            FROM "CashbookEntry"
            WHERE "entryDate" < ${end}
          `,
          prisma.dailyTukka.findUnique({
            where: { date: utcDate(date) },
            select: { isClosed: true, closedAt: true },
          }),
          prisma.dailyClosing.findUnique({
            where: { date: utcDate(date) },
            include: { closedBy: { select: { name: true } } },
          }),
        ]);

      const totals = totalsRows[0];

      const opening =
        money(setting?.openingCashBalance) +
        money(totals?.previousIncome) -
        money(totals?.previousExpense);

      const income = money(totals?.currentIncome);
      const expenses = money(totals?.currentExpense);

      return NextResponse.json({
        success: true,
        userRole: user.role,
        data: {
          date,
          openingBalance: opening,
          totalIncome: income,
          totalExpense: expenses,
          closingBalance: opening + income - expenses,
          isClosed: dailyTukka?.isClosed ?? false,
          closedAt: dailyTukka?.closedAt ?? null,
          archive,
        },
      });
    }

    const archives = await prisma.dailyClosing.findMany({
      include: { closedBy: { select: { name: true } } },
      orderBy: { date: "desc" },
      take: 60,
    });

    return NextResponse.json({
      success: true,
        userRole: user.role,
      data: archives,
    });
  } catch (error) {
    console.error("Daily Closing GET:", error);
    return NextResponse.json(
      { error: "Unable to load Daily Closing data." },
      { status: 500 }
    );
  }
}

// POST: Close a business day
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "ADMIN" && !user.canPerformDailyClosing) {
      return NextResponse.json(
        { error: "You do not have permission to close the day." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const date = String(body.date || bdToday());
    const notes = body.notes ? String(body.notes).trim() : null;

    if (!validDate(date) || date > bdToday()) {
      return NextResponse.json(
        { error: "A valid current or past date is required." },
        { status: 400 }
      );
    }

    const start = bdStart(date);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    const day = utcDate(date);

    const result = await prisma.$transaction(async (tx) => {
      const daily = await tx.dailyTukka.upsert({
        where: { date: day },
        create: { date: day },
        update: {},
      });

      if (daily.isClosed) {
        throw new Error("ALREADY_CLOSED");
      }

      const [setting, totalsRows, existingArchive] =
        await Promise.all([
          tx.businessSetting.findFirst(),
          tx.$queryRaw<Array<{
            previousIncome: unknown;
            previousExpense: unknown;
            currentIncome: unknown;
            currentExpense: unknown;
          }>>`
            SELECT
              COALESCE(SUM("amount") FILTER (
                WHERE "entryType" = 'INCOME' AND "entryDate" < ${start}
              ), 0) AS "previousIncome",
              COALESCE(SUM("amount") FILTER (
                WHERE "entryType" = 'EXPENSE' AND "entryDate" < ${start}
              ), 0) AS "previousExpense",
              COALESCE(SUM("amount") FILTER (
                WHERE "entryType" = 'INCOME'
                  AND "entryDate" >= ${start} AND "entryDate" < ${end}
              ), 0) AS "currentIncome",
              COALESCE(SUM("amount") FILTER (
                WHERE "entryType" = 'EXPENSE'
                  AND "entryDate" >= ${start} AND "entryDate" < ${end}
              ), 0) AS "currentExpense"
            FROM "CashbookEntry"
            WHERE "entryDate" < ${end}
          `,
          tx.dailyClosing.findUnique({ where: { date: day } }),
        ]);

      const totals = totalsRows[0];

      const opening =
        money(setting?.openingCashBalance) +
        money(totals?.previousIncome) -
        money(totals?.previousExpense);

      const income = money(totals?.currentIncome);
      const expenses = money(totals?.currentExpense);

      const closing = opening + income - expenses;

      const archive = await tx.dailyClosing.upsert({
        where: { date: day },
        create: {
          date: day,
          cashBalance: closing.toFixed(2),
          totalIncome: income.toFixed(2),
          totalExpense: expenses.toFixed(2),
          notes,
          closedById: user.id,
        },
        update: {
          cashBalance: closing.toFixed(2),
          totalIncome: income.toFixed(2),
          totalExpense: expenses.toFixed(2),
          notes,
          closedById: user.id,
          closedAt: new Date(),
        },
      });

      await tx.dailyTukka.update({
        where: { id: daily.id },
        data: { isClosed: true, closedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "CLOSE",
          entity: "DailyClosing",
          entityId: archive.id,
          description: `Business day ${date} closed by ${user.name}.`,
          oldData: existingArchive
            ? {
                cashBalance: Number(existingArchive.cashBalance),
                totalIncome: Number(existingArchive.totalIncome),
                totalExpense: Number(existingArchive.totalExpense),
              }
            : undefined,
          newData: {
            date,
            openingBalance: opening,
            totalIncome: income,
            totalExpense: expenses,
            cashBalance: closing,
            notes,
          },
        },
      });

      return {
        date,
        openingBalance: opening,
        totalIncome: income,
        totalExpense: expenses,
        cashBalance: closing,
        archive,
      };
    }, { isolationLevel: "Serializable" });

    return NextResponse.json(
      { success: true, message: "Business day closed successfully.", data: result },
      { status: 201 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const conflict = isTransactionConflict(error);
    console.error("Daily Closing POST:", error);

    return NextResponse.json(
      {
        error: message === "ALREADY_CLOSED"
          ? "This business day is already closed."
          : conflict ? "Another operation changed this business day. Refresh and try again." : "Unable to close the business day.",
      },
      { status: message === "ALREADY_CLOSED" || conflict ? 409 : 500 }
    );
  }
}

// PATCH: Admin-only reopening
export async function PATCH(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only Admin can reopen a closed day." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const date = String(body.date || "");
    const reason = String(body.reason || "").trim();

    if (!validDate(date) || !reason) {
      return NextResponse.json(
        { error: "A valid date and reopen reason are required." },
        { status: 400 }
      );
    }

    const day = utcDate(date);

    await prisma.$transaction(async (tx) => {
      const daily = await tx.dailyTukka.findUnique({
        where: { date: day },
      });

      if (!daily || !daily.isClosed) {
        throw new Error("DAY_NOT_CLOSED");
      }

      const archive = await tx.dailyClosing.findUnique({
        where: { date: day },
      });

      await tx.dailyTukka.update({
        where: { id: daily.id },
        data: { isClosed: false, closedAt: null },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "REOPEN",
          entity: "DailyClosing",
          entityId: archive?.id || daily.id,
          description: `Business day ${date} reopened. Reason: ${reason}`,
          oldData: {
            isClosed: true,
            cashBalance: archive ? Number(archive.cashBalance) : null,
          },
          newData: { isClosed: false, reason },
        },
      });
    }, { isolationLevel: "Serializable" });

    return NextResponse.json({
      success: true,
      message: "Business day reopened successfully.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const conflict = isTransactionConflict(error);
    console.error("Daily Closing PATCH:", error);

    return NextResponse.json(
      {
        error: message === "DAY_NOT_CLOSED"
          ? "This business day is not currently closed."
          : conflict ? "Another operation changed this business day. Refresh and try again." : "Unable to reopen the business day.",
      },
      { status: message === "DAY_NOT_CLOSED" || conflict ? 409 : 500 }
    );
  }
}


// DELETE: Admin-only permanent deletion of a daily closing archive
export async function DELETE(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only Admin can permanently delete closing records." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const id = String(body.id || "").trim();

    if (!id) {
      return NextResponse.json(
        { error: "A valid closing record ID is required." },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      const archive = await tx.dailyClosing.findUnique({
        where: { id },
      });

      if (!archive) {
        throw new Error("CLOSING_NOT_FOUND");
      }

      const reopened = await tx.dailyTukka.updateMany({
        where: { date: archive.date },
        data: {
          isClosed: false,
          closedAt: null,
        },
      });

      if (reopened.count !== 1) {
        throw new Error("DAILY_TUKKA_NOT_FOUND");
      }

      await tx.dailyClosing.delete({
        where: { id: archive.id },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "DELETE",
          entity: "DailyClosing",
          entityId: archive.id,
          description: `Daily closing for ${archive.date.toISOString().slice(0, 10)} permanently deleted by ${user.name}.`,
          oldData: {
            date: archive.date.toISOString().slice(0, 10),
            cashBalance: Number(archive.cashBalance),
            totalIncome: Number(archive.totalIncome),
            totalExpense: Number(archive.totalExpense),
            notes: archive.notes,
            closedById: archive.closedById,
          },
          newData: Prisma.DbNull,
        },
      });
    }, { isolationLevel: "Serializable" });

    return NextResponse.json({
      success: true,
      message: "Daily closing permanently deleted.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const conflict = isTransactionConflict(error);
    console.error("Daily Closing DELETE:", error);

    return NextResponse.json(
      {
        error: message === "CLOSING_NOT_FOUND"
          ? "Closing record not found."
          : conflict ? "Another operation changed this business day. Refresh and try again." : "Unable to delete the daily closing record.",
      },
      { status: message === "CLOSING_NOT_FOUND" ? 404 : conflict ? 409 : 500 }
    );
  }
}