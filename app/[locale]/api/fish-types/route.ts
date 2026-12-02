import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const includeInactive =
      new URL(request.url).searchParams.get("includeInactive") === "true" &&
      user.role === "ADMIN";

    const fishTypes = await prisma.fishType.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: { name: "asc" },
    });

    return NextResponse.json(fishTypes);
  } catch (error) {
    console.error("Fish type fetch error:", error);
    return NextResponse.json({ error: "Could not load fish types" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }

    const body = await request.json();
    const name = String(body.name || "").trim();

    if (!name || name.length > 100) {
      return NextResponse.json({ error: "Name must be 1-100 characters" }, { status: 400 });
    }

    const existing = await prisma.fishType.findFirst({
      where: { name: { equals: name, mode: "insensitive" } },
    });

    if (existing) {
      if (!existing.isActive) {
        const restored = await prisma.fishType.update({
          where: { id: existing.id },
          data: { isActive: true },
        });
        return NextResponse.json(restored);
      }

      return NextResponse.json({ error: "This fish type already exists" }, { status: 409 });
    }

    const fishType = await prisma.fishType.create({
      data: { name, isActive: true },
    });

    return NextResponse.json(fishType, { status: 201 });
  } catch (error) {
    console.error("Fish type creation error:", error);
    return NextResponse.json({ error: "Could not create fish type" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUserProfile();

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }

    const body = await request.json();
    const id = String(body.id || "");
    const name = typeof body.name === "string" ? body.name.trim() : undefined;
    const isActive = body.isActive;

    if (!id || (name === undefined && typeof isActive !== "boolean")) {
      return NextResponse.json({ error: "Invalid update data" }, { status: 400 });
    }

    if (name !== undefined) {
      if (!name || name.length > 100) {
        return NextResponse.json({ error: "Name must be 1-100 characters" }, { status: 400 });
      }

      const duplicate = await prisma.fishType.findFirst({
        where: {
          name: { equals: name, mode: "insensitive" },
          NOT: { id },
        },
      });

      if (duplicate) {
        return NextResponse.json({ error: "This fish name already exists" }, { status: 409 });
      }
    }

    const data: { name?: string; isActive?: boolean } = {};
    if (name !== undefined) data.name = name;
    if (typeof isActive === "boolean") data.isActive = isActive;

    const fishType = await prisma.fishType.update({
      where: { id },
      data,
    });

    return NextResponse.json(fishType);
  } catch (error) {
    console.error("Fish type update error:", error);
    return NextResponse.json({ error: "Could not update fish type" }, { status: 500 });
  }
}
