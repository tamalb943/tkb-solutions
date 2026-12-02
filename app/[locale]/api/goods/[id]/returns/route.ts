import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requirePermission("canManageGoods", { allowSales: true });

    if (auth.response) {
      return auth.response;
    }

    const { id } = await params;

    let body: Record<string, unknown>;

    try {
      const parsed: unknown = await request.json();

      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
      }

      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
    }

    const parseQuantity = (value: unknown): number | null => {
      if (value === undefined || value === null || value === "") return 0;

      if (typeof value !== "string" && typeof value !== "number") return null;

      const parsed = Number(value);

      if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 2147483647) {
        return null;
      }

      return parsed;
    };

    const sacksReturned = parseQuantity(body.sacksReturned);
    const cratesReturned = parseQuantity(body.cratesReturned);
    const basketsReturned = parseQuantity(body.basketsReturned);

    if (
      sacksReturned === null ||
      cratesReturned === null ||
      basketsReturned === null ||
      (sacksReturned === 0 && cratesReturned === 0 && basketsReturned === 0)
    ) {
      return NextResponse.json(
        { error: "Enter valid return quantities" },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      // Lock the parent receipt so concurrent returns for this receipt run sequentially.
      await tx.$queryRaw`
        SELECT "id"
        FROM "GoodsReceipt"
        WHERE "id" = ${id}
        FOR UPDATE
      `;

      const receipt = await tx.goodsReceipt.findUnique({
        where: { id },
        include: { returns: true },
      });

      if (!receipt) {
        return { error: "Goods receipt not found", status: 404 as const };
      }

      const returned = receipt.returns.reduce(
        (total, item) => ({
          sacks: total.sacks + item.sacksReturned,
          crates: total.crates + item.cratesReturned,
          baskets: total.baskets + item.basketsReturned,
        }),
        { sacks: 0, crates: 0, baskets: 0 }
      );

      const remaining = {
        sacks: receipt.sacksReceived - returned.sacks,
        crates: receipt.cratesReceived - returned.crates,
        baskets: receipt.basketsReceived - returned.baskets,
      };

      if (
        sacksReturned > remaining.sacks ||
        cratesReturned > remaining.crates ||
        basketsReturned > remaining.baskets
      ) {
        return {
          error: "Return quantity exceeds containers currently held",
          status: 400 as const,
        };
      }

      const goodsReturn = await tx.goodsReturn.create({
        data: {
          goodsReceiptId: id,
          sacksReturned,
          cratesReturned,
          basketsReturned,
        },
      });

      return { goodsReturn };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json(result.goodsReturn, { status: 201 });
  } catch (error) {
    console.error("Container return error:", error);
    return NextResponse.json(
      { error: "Could not record container return" },
      { status: 500 }
    );
  }
}
