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

    const beparis = await prisma.bepari.findMany({
      where: {
        isActive: true,
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { phone: { contains: search } },
        ],
      },
      orderBy: { name: "asc" },
    });

    const responseBeparis =
      user.role === "ADMIN" || user.role === "MANAGEMENT"
        ? beparis
        : beparis.map((bepari) => ({
            id: bepari.id,
            name: bepari.name,
            phone: bepari.phone,
            address: bepari.address,
            isActive: bepari.isActive,
          }));

    return NextResponse.json({
      beparis: responseBeparis,
      userRole: user.role,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to fetch Bepari accounts." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requirePermission("canAddBeparis");

    if (auth.response) {
      return auth.response;
    }

    const body = await request.json();

    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim();
    const address = String(body.address || "").trim();
    const notes = String(body.notes || "").trim();
    const openingBalance = Number(body.openingBalance ?? 0);

    if (!name) {
      return NextResponse.json(
        { error: "Bepari name is required." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(openingBalance) || openingBalance < 0 || openingBalance > 999999999999.99 || Math.abs(openingBalance * 100 - Math.round(openingBalance * 100)) > 1e-7) {
      return NextResponse.json(
        { error: "Opening balance must be a valid non-negative amount." },
        { status: 400 }
      );
    }

    const bepari = await prisma.bepari.create({
      data: {
        name,
        phone: phone || null,
        address: address || null,
        notes: notes || null,
        openingBalance,
      },
    });

    return NextResponse.json(bepari, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Unable to create Bepari account." },
      { status: 500 }
    );
  }
}