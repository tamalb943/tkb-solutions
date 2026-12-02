import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";
import { requirePermission } from "@/lib/permissions";

export async function GET() {
  try {
    const user = await getCurrentUserProfile();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const receipts = await prisma.goodsReceipt.findMany({
      include: {
        bepari: {
          select: { id: true, name: true, phone: true, address: true },
        },
        paikar: {
          select: { id: true, name: true, phone: true, address: true },
        },
        fishType: true,
        returns: true,
      },
      orderBy: { receivedAt: "desc" },
    });

    const canDeleteGoods =
      user.role === "ADMIN" ||
      (user.role === "MANAGEMENT" && user.canManageGoods === true);

    return NextResponse.json(receipts, {
      headers: {
        "X-Can-Delete-Goods": String(canDeleteGoods),
      },
    });
  } catch (error) {
    console.error("Goods receipt fetch error:", error);
    return NextResponse.json(
      { error: "Could not load goods receipts" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requirePermission("canManageGoods", { allowSales: true });
    if (auth.response) {
      return auth.response;
    }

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

    const ownerType = body.ownerType;
    const bepariId = ownerType === "BEPARI" ? body.ownerId as string : null;
    const paikarId = ownerType === "PAIKAR" ? body.ownerId as string : null;

    if (
      !["BEPARI", "PAIKAR"].includes(String(ownerType)) ||
      typeof body.ownerId !== "string" ||
      !body.ownerId.trim() ||
      typeof body.fishTypeId !== "string" ||
      !body.fishTypeId.trim()
    ) {
      return NextResponse.json(
        { error: "Owner and fish type are required" },
        { status: 400 }
      );
    }

    const ownerExists =
      ownerType === "BEPARI"
        ? await prisma.bepari.findFirst({ where: { id: bepariId!, isActive: true } })
        : await prisma.paikar.findFirst({ where: { id: paikarId!, isActive: true } });

    if (!ownerExists) {
      return NextResponse.json({ error: "Owner not found" }, { status: 404 });
    }

    const fishType = await prisma.fishType.findFirst({
      where: { id: body.fishTypeId, isActive: true },
    });

    if (!fishType) {
      return NextResponse.json({ error: "Fish type not found" }, { status: 404 });
    }

    const parseContainerCount = (value: unknown): number | null => {
      if (
        (typeof value !== "string" && typeof value !== "number") ||
        String(value).trim() === ""
      ) {
        return null;
      }

      const parsed = Number(value);

      if (
        !Number.isSafeInteger(parsed) ||
        parsed < 0 ||
        parsed > 2147483647
      ) {
        return null;
      }

      return parsed;
    };

    const sacksReceived = parseContainerCount(body.sacksReceived);
    const cratesReceived = parseContainerCount(body.cratesReceived);
    const basketsReceived = parseContainerCount(body.basketsReceived);

    if (
      sacksReceived === null ||
      cratesReceived === null ||
      basketsReceived === null
    ) {
      return NextResponse.json(
        { error: "Container counts must be non-negative whole numbers within the allowed range" },
        { status: 400 }
      );
    }

    let weightKg: number | null = null;

    if (body.weightKg !== "" && body.weightKg !== null && body.weightKg !== undefined) {
      const weightInput = String(body.weightKg).trim();

      if (!/^\d{1,11}(\.\d{1,3})?$/.test(weightInput)) {
        return NextResponse.json(
          { error: "Weight must be non-negative and have no more than 3 decimal places" },
          { status: 400 }
        );
      }

      weightKg = Number(weightInput);

      if (!Number.isFinite(weightKg) || weightKg > 99999999999.999) {
        return NextResponse.json({ error: "Invalid weight" }, { status: 400 });
      }
    }

    if (sacksReceived + cratesReceived + basketsReceived === 0 && !weightKg) {
      return NextResponse.json(
        { error: "Enter at least one container count or a weight" },
        { status: 400 }
      );
    }

    let receivedAt = new Date();

    if (body.date !== undefined && body.date !== null && body.date !== "") {
      if (typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
        return NextResponse.json({ error: "Invalid receipt date" }, { status: 400 });
      }

      const parsedDate = new Date(`${body.date}T00:00:00.000Z`);

      if (
        Number.isNaN(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== body.date
      ) {
        return NextResponse.json({ error: "Invalid receipt date" }, { status: 400 });
      }

      receivedAt = parsedDate;
    }
    const receipt = await prisma.goodsReceipt.create({
      data: {
        ownerType: ownerType as "BEPARI" | "PAIKAR",
        bepariId,
        paikarId,
        fishTypeId: body.fishTypeId,
        receivedAt,
        sacksReceived,
        cratesReceived,
        basketsReceived,
        weightKg,
      },
      include: {
        bepari: {
          select: { id: true, name: true, phone: true, address: true },
        },
        paikar: {
          select: { id: true, name: true, phone: true, address: true },
        },
        fishType: true,
      },
    });

    return NextResponse.json(receipt, { status: 201 });
  } catch (error) {
    console.error("Goods receipt creation error:", error);
    return NextResponse.json(
      { error: "Could not record goods receipt" },
      { status: 500 }
    );
  }
}
