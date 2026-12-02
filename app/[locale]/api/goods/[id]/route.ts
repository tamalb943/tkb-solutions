import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission("canManageGoods");

    if (auth.response) {
      return auth.response;
    }

    const { id } = await params;

    const result = await prisma.$transaction(async (tx) => {
      // Use the same row lock as the Goods Return API.
      await tx.$queryRaw`
        SELECT "id"
        FROM "GoodsReceipt"
        WHERE "id" = ${id}
        FOR UPDATE
      `;

      const receipt = await tx.goodsReceipt.findUnique({
        where: { id },
        select: {
          id: true,
          ownerType: true,
          bepariId: true,
          paikarId: true,
          fishTypeId: true,
          receivedAt: true,
          sacksReceived: true,
          cratesReceived: true,
          basketsReceived: true,
          weightKg: true,
          notes: true,
        },
      });

      if (!receipt) {
        return { status: "not-found" as const };
      }

      const returnCount = await tx.goodsReturn.count({
        where: { goodsReceiptId: id },
      });

      if (returnCount > 0) {
        return { status: "has-returns" as const, returnCount };
      }

      await tx.auditLog.create({
        data: {
          userId: auth.user!.id,
          action: "DELETE",
          entity: "GoodsReceipt",
          entityId: receipt.id,
          description: `Goods receipt deleted: ${receipt.id}`,
          oldData: {
            ownerType: receipt.ownerType,
            bepariId: receipt.bepariId,
            paikarId: receipt.paikarId,
            fishTypeId: receipt.fishTypeId,
            receivedAt: receipt.receivedAt.toISOString(),
            sacksReceived: receipt.sacksReceived,
            cratesReceived: receipt.cratesReceived,
            basketsReceived: receipt.basketsReceived,
            weightKg: receipt.weightKg?.toString() ?? null,
            notes: receipt.notes,
          },
          newData: {},
        },
      });

      await tx.goodsReceipt.delete({
        where: { id },
      });

      return { status: "deleted" as const };
    });

    if (result.status === "not-found") {
      return NextResponse.json(
        { error: "Goods receipt not found" },
        { status: 404 }
      );
    }

    if (result.status === "has-returns") {
      return NextResponse.json(
        {
          error: "Cannot delete this goods receipt because container return history is linked to it.",
          returnCount: result.returnCount,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Goods receipt deleted successfully",
    });
  } catch (error) {
    console.error("Goods receipt deletion error:", error);

    return NextResponse.json(
      { error: "Could not delete goods receipt" },
      { status: 500 }
    );
  }
}
