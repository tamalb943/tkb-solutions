import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";
function isTransactionConflict(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2034"
  );
}

async function getAdmin() {
  const user = await getCurrentUserProfile();

  if (!user || user.role !== "ADMIN" || !user.isActive) {
    return null;
  }

  return user;
}

export async function GET() {
  try {
    const user = await getAdmin();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Admin access required." },
        { status: 403 }
      );
    }

    const settings = await prisma.businessSetting.findFirst();

    return NextResponse.json({
      success: true,
      data: settings || {
        businessName: "M/s Tapan Kumar Barua",
        openingCashBalance: 0,
        openingBankBalance: 0,
        historicalSalesEditingEnabled: true,
        historicalSalesRequireApproval: true,
      },
    });
  } catch (error) {
    console.error("Settings GET error:", error);

    return NextResponse.json(
      { success: false, error: "Unable to load settings." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getAdmin();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Admin access required." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, error: "Invalid request data." },
        { status: 400 }
      );
    }

    const businessName =
      typeof body.businessName === "string"
        ? body.businessName.trim()
        : undefined;

    const openingCashBalance = body.openingCashBalance;
    const openingBankBalance = body.openingBankBalance;

    const historicalSalesEditingEnabled =
      body.historicalSalesEditingEnabled;
    const historicalSalesRequireApproval =
      body.historicalSalesRequireApproval;

    const reason =
      typeof body.reason === "string" ? body.reason.trim() : "";

    if (reason.length > 500) {
      return NextResponse.json(
        { success: false, error: "Reason cannot exceed 500 characters." },
        { status: 400 }
      );
    }

    if (
      businessName !== undefined &&
      (!businessName || businessName.length > 150)
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid business name." },
        { status: 400 }
      );
    }

    for (const value of [openingCashBalance, openingBankBalance]) {
      if (
        value !== undefined &&
        (typeof value !== "number" ||
          !Number.isFinite(value) ||
          value < 0 ||
          value > 999999999999.99 ||
          Math.abs(value * 100 - Math.round(value * 100)) > 1e-7)
      ) {
        return NextResponse.json(
          { success: false, error: "Invalid opening balance." },
          { status: 400 }
        );
      }
    }

    for (const value of [
      historicalSalesEditingEnabled,
      historicalSalesRequireApproval,
    ]) {
      if (value !== undefined && typeof value !== "boolean") {
        return NextResponse.json(
          { success: false, error: "Invalid historical sales setting." },
          { status: 400 }
        );
      }
    }

    if (
      (openingCashBalance !== undefined ||
        openingBankBalance !== undefined) &&
      reason.length < 5
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "A reason of at least 5 characters is required.",
        },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.businessSetting.findFirst();

      if (
        openingCashBalance !== undefined ||
        openingBankBalance !== undefined
      ) {
        const closingExists = await tx.dailyClosing.count();

        if (closingExists > 0) {
          throw new Error("OPENING_BALANCE_LOCKED");
        }
      }

      const oldData = existing
        ? {
            businessName: existing.businessName,
            openingCashBalance: Number(existing.openingCashBalance),
            openingBankBalance: Number(existing.openingBankBalance),
            historicalSalesEditingEnabled:
              existing.historicalSalesEditingEnabled,
            historicalSalesRequireApproval:
              existing.historicalSalesRequireApproval,
          }
        : null;

      const settings = existing
        ? await tx.businessSetting.update({
            where: { id: existing.id },
            data: {
              ...(businessName !== undefined && { businessName }),
              ...(openingCashBalance !== undefined && {
                openingCashBalance,
              }),
              ...(openingBankBalance !== undefined && {
                openingBankBalance,
              }),
              ...(historicalSalesEditingEnabled !== undefined && {
                historicalSalesEditingEnabled,
              }),
              ...(historicalSalesRequireApproval !== undefined && {
                historicalSalesRequireApproval,
              }),
            },
          })
        : await tx.businessSetting.create({
            data: {
              businessName:
                businessName || "M/s Tapan Kumar Barua",
              openingCashBalance: openingCashBalance ?? 0,
              openingBankBalance: openingBankBalance ?? 0,
              historicalSalesEditingEnabled:
                historicalSalesEditingEnabled ?? true,
              historicalSalesRequireApproval:
                historicalSalesRequireApproval ?? true,
            },
          });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "UPDATE",
          entity: "BusinessSetting",
          entityId: settings.id,
          oldData: oldData ?? undefined,
          newData: {
            businessName: settings.businessName,
            openingCashBalance: Number(settings.openingCashBalance),
            openingBankBalance: Number(settings.openingBankBalance),
            historicalSalesEditingEnabled:
              settings.historicalSalesEditingEnabled,
            historicalSalesRequireApproval:
              settings.historicalSalesRequireApproval,
          },
          description: reason || "Business settings updated",
        },
      });

      return settings;
    }, {
      isolationLevel: "Serializable",
    });

    return NextResponse.json({
      success: true,
      data: result,
      message: "Settings updated successfully.",
    });
  } catch (error) {
    console.error("Settings PATCH error:", error);
    if (isTransactionConflict(error)) {
      return NextResponse.json(
        {
          success: false,
          error: "Settings changed concurrently. Refresh and try again.",
        },
        { status: 409 }
      );
    }

    if (
      error instanceof Error &&
      error.message === "OPENING_BALANCE_LOCKED"
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Opening balances are locked after daily closing has started.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { success: false, error: "Unable to update settings." },
      { status: 500 }
    );
  }
}
