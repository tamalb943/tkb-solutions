import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const requestStarted = performance.now();
    const user = await getCurrentUserProfile();
    const authFinished = performance.now();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const canViewAll = user.role === "ADMIN" || user.role === "MANAGEMENT";
    const requestedLimit = Number(request.nextUrl.searchParams.get("limit") || 30);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(50, Math.max(1, Math.floor(requestedLimit)))
      : 30;
    const cursor = request.nextUrl.searchParams.get("cursor") || null;

    const rows = await prisma.auditLog.findMany({
      where: canViewAll ? {} : { userId: user.id },
      select: {
        id: true,
        action: true,
        entity: true,
        description: true,
        createdAt: true,
        user: {
          select: {
            name: true,
            role: true,
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const activities = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore && activities.length > 0
      ? activities[activities.length - 1].id
      : null;

    console.info("[PERF] dashboard-activity", {
      authMs: Math.round(authFinished - requestStarted),
      databaseMs: Math.round(performance.now() - authFinished),
      totalMs: Math.round(performance.now() - requestStarted),
      returned: activities.length,
      hasMore,
    });

    return NextResponse.json({
      success: true,
      currentUser: {
        id: user.id,
        name: user.name,
        role: user.role,
      },
      canViewAll,
      activities,
      nextCursor,
      hasMore,
    });
  } catch (error) {
    console.error("Dashboard activity error:", error);
    return NextResponse.json(
      { error: "Unable to load activities" },
      { status: 500 }
    );
  }
}