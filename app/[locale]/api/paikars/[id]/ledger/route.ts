import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "ADMIN" && user.role !== "MANAGEMENT") {
      return NextResponse.json(
        { error: "Forbidden: insufficient permissions" },
        { status: 403 }
      );
    }

    const { id } = await params;

    const paikar = await prisma.paikar.findFirst({
      where: { id, isActive: true },
      include: {
        sales: {
          include: {
            fishType: true,
            bepari: true,
            bags: true,
          },
          orderBy: { saleDate: "desc" },
        },
        payments: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!paikar) {
      return NextResponse.json({ error: "Paikar not found" }, { status: 404 });
    }

    const openingBalance = Number(paikar.openingBalance || 0);

    const sales = paikar.sales.map((sale) => ({
      ...sale,
      totalKg: Number(sale.totalKg || 0),
      ratePerKg: sale.ratePerKg === null ? null : Number(sale.ratePerKg),
      grossAmount: Number(sale.grossAmount || 0),
      commissionAmount: Number(sale.commissionAmount || 0),
      netPayable: Number(sale.netPayable || 0),
    }));

    const payments = paikar.payments.map((payment) => ({
      ...payment,
      amount: Number(payment.amount || 0),
    }));

    const totalSales = sales
      .filter((sale) => sale.isComplete)
      .reduce((sum, sale) => sum + sale.grossAmount, 0);

    // Payments remain recorded even when a cheque is pending clearance.
    // Bounced cheques are not silently deleted from the ledger.
    const totalPayments = payments.reduce(
      (sum, payment) => sum + payment.amount,
      0
    );

    return NextResponse.json({
      userRole: user.role,
      paikar: {
        id: paikar.id,
        name: paikar.name,
        shopName: paikar.shopName,
        phone: paikar.phone,
        address: paikar.address,
        openingBalance,
      },
      summary: {
        openingBalance,
        totalSales,
        totalPayments,
        outstanding: openingBalance + totalSales - totalPayments,
      },
      sales,
      payments,
    });
  } catch (error) {
    console.error("Paikar ledger error:", error);
    return NextResponse.json(
      { error: "Could not load paikar ledger" },
      { status: 500 }
    );
  }
}
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await request.json();
    const amount = body.openingBalance;

    if (
      typeof amount !== "number" ||
      !Number.isFinite(amount) ||
      amount < 0 ||
      amount > 999999999999.99 ||
      Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7
    ) {
      return NextResponse.json(
        { error: "Enter a valid non-negative amount with up to 2 decimal places." },
        { status: 400 }
      );
    }

    const existing = await prisma.paikar.findFirst({
      where: { id, isActive: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Paikar not found." },
        { status: 404 }
      );
    }

    const oldBalance = Number(existing.openingBalance);
    const updated = await prisma.$transaction(async (tx) => {
      const paikar = await tx.paikar.update({
        where: { id },
        data: { openingBalance: amount },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "UPDATE",
          entity: "Paikar",
          entityId: id,
          description: `Opening balance updated for Paikar ${existing.name}.`,
          oldData: { openingBalance: oldBalance },
          newData: { openingBalance: amount },
        },
      });

      return paikar;
    });

    return NextResponse.json({
      success: true,
      openingBalance: Number(updated.openingBalance),
    });
  } catch (error) {
    console.error("Paikar opening balance update error:", error);
    return NextResponse.json(
      { error: "Could not update opening balance." },
      { status: 500 }
    );
  }
}
