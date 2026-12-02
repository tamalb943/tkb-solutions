import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUserProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const requestStarted = performance.now();
    const user = await getCurrentUserProfile();
    const authFinished = performance.now();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const canViewAll = user.role === "ADMIN" || user.role === "MANAGEMENT";

    const activities = await prisma.auditLog.findMany({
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
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    console.info("[PERF] dashboard-activity", {
      authMs: Math.round(authFinished - requestStarted),
      databaseMs: Math.round(performance.now() - authFinished),
      totalMs: Math.round(performance.now() - requestStarted),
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
    });
  } catch (error) {
    console.error("Dashboard activity error:", error);
    return NextResponse.json(
      { error: "Unable to load activities" },
      { status: 500 }
    );
  }
}
