import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";
import { requirePermission } from "@/lib/permissions";

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const search = request.nextUrl.searchParams.get("search") || "";

    const paikars = await prisma.paikar.findMany({
      where: {
        ...(user.role === "ADMIN" ? {} : { isActive: true }),
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { shopName: { contains: search, mode: "insensitive" } },
          { phone: { contains: search } },
        ],
      },
      orderBy: { name: "asc" },
    });

    if (user.role !== "ADMIN" && user.role !== "MANAGEMENT") {
      const safePaikars = paikars.map((paikar) => ({
        id: paikar.id,
        name: paikar.name,
        shopName: paikar.shopName,
        phone: paikar.phone,
        address: paikar.address,
        isActive: paikar.isActive,
      }));

      return NextResponse.json({
        paikars: safePaikars,
        userRole: user.role,
        permissions: {
          canAddPaikars: false,
        },
      });
    }

    const paikarIds = paikars.map((paikar) => paikar.id);

    const [salesTotals, paymentTotals] = paikarIds.length
      ? await Promise.all([
          prisma.sale.groupBy({
            by: ["paikarId"],
            where: {
              paikarId: { in: paikarIds },
              isComplete: true,
            },
            _sum: { grossAmount: true },
          }),
          prisma.paikarPayment.groupBy({
            by: ["paikarId"],
            where: { paikarId: { in: paikarIds } },
            _sum: { amount: true },
          }),
        ])
      : [[], []];

    const salesByPaikar = new Map(
      salesTotals.map((item) => [
        item.paikarId,
        Number(item._sum.grossAmount || 0),
      ])
    );

    const paymentsByPaikar = new Map(
      paymentTotals.map((item) => [
        item.paikarId,
        Number(item._sum.amount || 0),
      ])
    );

    const enrichedPaikars = paikars.map((paikar) => {
      const openingBalance = Number(paikar.openingBalance || 0);
      const totalSales = salesByPaikar.get(paikar.id) || 0;
      const totalPayments = paymentsByPaikar.get(paikar.id) || 0;

      return {
        ...paikar,
        openingBalance,
        outstanding: openingBalance + totalSales - totalPayments,
      };
    });

    return NextResponse.json({
      paikars: enrichedPaikars,
      userRole: user.role,
      permissions: {
        canAddPaikars: user.role === "ADMIN" || user.canAddPaikars === true,
      },
    });
  } catch (error) {
    console.error("Paikar fetch error:", error);
    return NextResponse.json(
      { error: "Unable to fetch Paikar accounts." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requirePermission("canAddPaikars");

    if (auth.response) {
      return auth.response;
    }

    const body = await request.json();

    const name = String(body.name || "").trim();
    const shopName = String(body.shopName || "").trim();
    const phone = String(body.phone || "").trim();
    const address = String(body.address || "").trim();
    const openingBalance = Number(body.openingBalance ?? 0);

    if (!name) {
      return NextResponse.json(
        { error: "Customer name is required." },
        { status: 400 }
      );
    }

    if (
      !Number.isFinite(openingBalance) ||
      openingBalance < 0 ||
      openingBalance > 999999999999.99 ||
      Math.abs(openingBalance * 100 - Math.round(openingBalance * 100)) > 1e-7
    ) {
      return NextResponse.json(
        { error: "Opening balance must be a valid non-negative amount with up to 2 decimal places." },
        { status: 400 }
      );
    }

    const paikar = await prisma.paikar.create({
      data: {
        name,
        shopName: shopName || null,
        phone: phone || null,
        address: address || null,
        openingBalance,
      },
    });

    return NextResponse.json(paikar, { status: 201 });
  } catch (error) {
    console.error("Paikar creation error:", error);
    return NextResponse.json(
      { error: "Unable to create Paikar account." },
      { status: 500 }
    );
  }
}
export async function PATCH(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = await request.json();
    const id = String(body.id || "").trim();

    if (!id) {
      return NextResponse.json({ error: "Paikar ID is required." }, { status: 400 });
    }

    const isNameUpdate = typeof body.name === "string";
    const isStatusUpdate = typeof body.isActive === "boolean";

    if (!isNameUpdate && !isStatusUpdate) {
      return NextResponse.json(
        { error: "A new name or active status is required." },
        { status: 400 }
      );
    }

    if (isNameUpdate && !body.name.trim()) {
      return NextResponse.json(
        { error: "Paikar name cannot be empty." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.paikar.findUnique({ where: { id } });

      if (!existing) {
        throw new Error("PAIKAR_NOT_FOUND");
      }

      const updated = await tx.paikar.update({
        where: { id },
        data: isNameUpdate
          ? { name: body.name.trim() }
          : { isActive: body.isActive },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "UPDATE",
          entity: "Paikar",
          entityId: id,
          description: isNameUpdate
            ? `Paikar name changed: ${existing.name} → ${updated.name}`
            : `Paikar ${body.isActive ? "activated" : "deactivated"}: ${existing.name}`,
          oldData: {
            name: existing.name,
            isActive: existing.isActive,
          },
          newData: {
            name: updated.name,
            isActive: updated.isActive,
          },
        },
      });

      return updated;
    });

    return NextResponse.json({ success: true, paikar: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    console.error("Paikar update error:", error);

    return NextResponse.json(
      {
        error: message === "PAIKAR_NOT_FOUND"
          ? "Paikar account not found."
          : "Unable to update Paikar.",
      },
      { status: message === "PAIKAR_NOT_FOUND" ? 404 : 500 }
    );
  }
}
export async function DELETE(request: NextRequest) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const id = request.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Paikar ID is required." }, { status: 400 });
    }

    await prisma.$transaction(async (tx) => {
      const paikar = await tx.paikar.findUnique({ where: { id } });
      if (!paikar) throw new Error("PAIKAR_NOT_FOUND");

      const [salesCount, receiptsCount, paymentsCount] = await Promise.all([
        tx.sale.count({ where: { paikarId: id } }),
        tx.goodsReceipt.count({ where: { paikarId: id } }),
        tx.paikarPayment.count({ where: { paikarId: id } }),
      ]);

      if (salesCount > 0 || receiptsCount > 0 || paymentsCount > 0) {
        throw new Error("PAIKAR_HAS_HISTORY");
      }

      if (Number(paikar.openingBalance) !== 0) {
        throw new Error("PAIKAR_HAS_BALANCE");
      }

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "DELETE",
          entity: "Paikar",
          entityId: id,
          description: `Paikar permanently deleted: ${paikar.name}`,
          oldData: {
            name: paikar.name,
            shopName: paikar.shopName,
            phone: paikar.phone,
            address: paikar.address,
            openingBalance: Number(paikar.openingBalance),
            isActive: paikar.isActive,
          },
        },
      });

      await tx.paikar.delete({ where: { id } });
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    console.error("Paikar permanent delete error:", error);

    const errorMessages: Record<string, string> = {
      PAIKAR_NOT_FOUND: "Paikar account not found.",
      PAIKAR_HAS_HISTORY: "Cannot permanently delete this Paikar because sales, goods receipt, or payment history exists. Deactivate the account instead.",
      PAIKAR_HAS_BALANCE: "Cannot permanently delete this Paikar because its opening balance is not zero.",
    };

    const status =
      message === "PAIKAR_NOT_FOUND" ? 404 :
      message === "PAIKAR_HAS_HISTORY" || message === "PAIKAR_HAS_BALANCE" ? 409 : 500;

    return NextResponse.json(
      { error: errorMessages[message] || "Unable to permanently delete Paikar." },
      { status }
    );
  }
}
