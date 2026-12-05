import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";

type Context = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: NextRequest, context: Context) {
  const auth = await requirePermission("canEditBeparis");

  if (auth.response) return auth.response;
  if (!auth.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = auth.user;

  try {
    const { id } = await context.params;
    const body = await request.json();

    const existing = await prisma.bepari.findUnique({ where: { id } });

    if (!existing || !existing.isActive) {
      return NextResponse.json(
        { error: "Bepari account not found." },
        { status: 404 }
      );
    }

    const data: {
      name?: string;
      phone?: string | null;
      address?: string | null;
      notes?: string | null;
      openingBalance?: number;
    } = {};

    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name) {
        return NextResponse.json(
          { error: "Bepari name is required." },
          { status: 400 }
        );
      }
      data.name = name;
    }

    if (body.phone !== undefined) data.phone = String(body.phone).trim() || null;
    if (body.address !== undefined) data.address = String(body.address).trim() || null;
    if (body.notes !== undefined) data.notes = String(body.notes).trim() || null;

    if (body.openingBalance !== undefined) {
      const balance = Number(body.openingBalance);
      if (
        !Number.isFinite(balance) ||
        balance < 0 ||
        balance > 999999999999.99 ||
        Math.abs(balance * 100 - Math.round(balance * 100)) > 1e-7
      ) {
        return NextResponse.json(
          { error: "Enter a valid non-negative amount with up to 2 decimal places." },
          { status: 400 }
        );
      }
      data.openingBalance = balance;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.bepari.update({ where: { id }, data });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "UPDATE",
          entity: "Bepari",
          entityId: id,
          oldData: {
            name: existing.name,
            phone: existing.phone,
            address: existing.address,
            notes: existing.notes,
            openingBalance: existing.openingBalance.toString(),
          },
          newData: {
            name: result.name,
            phone: result.phone,
            address: result.address,
            notes: result.notes,
            openingBalance: result.openingBalance.toString(),
          },
          description: "Bepari account updated",
        },
      });

      return result;
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Bepari update error:", error);
    return NextResponse.json(
      { error: "Unable to update Bepari account." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  const auth = await requirePermission("canDeleteBeparis");

  if (auth.response) return auth.response;
  if (!auth.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = auth.user;

  try {
    const { id } = await context.params;

    const existing = await prisma.bepari.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            goodsReceipts: true,
            sales: true,
            invoices: true,
            payments: true,
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Bepari account not found." },
        { status: 404 }
      );
    }

    const linkedRecords =
      existing._count.goodsReceipts +
      existing._count.sales +
      existing._count.invoices +
      existing._count.payments;

    if (linkedRecords > 0) {
      return NextResponse.json(
        {
          error: "Cannot permanently delete this Bepari because sales, invoices, payments, or goods receipts are linked to this account.",
          linkedRecords,
        },
        { status: 409 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "DELETE",
          entity: "Bepari",
          entityId: id,
          oldData: {
            name: existing.name,
            phone: existing.phone,
            address: existing.address,
            openingBalance: existing.openingBalance.toString(),
            notes: existing.notes,
          },
          newData: {},
          description: `Bepari account permanently deleted: ${existing.name}`,
        },
      });

      await tx.bepari.delete({ where: { id } });
    });

    return NextResponse.json({
      success: true,
      message: "Bepari permanently deleted.",
    });
  } catch (error) {
    console.error("Bepari delete error:", error);
    return NextResponse.json(
      { error: "Unable to delete Bepari account." },
      { status: 500 }
    );
  }
}
