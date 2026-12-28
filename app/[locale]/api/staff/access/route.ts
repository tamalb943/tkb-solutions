import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const requestStarted = performance.now();
    const supabase = await createClient();
    const clientReady = performance.now();

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    const authFinished = performance.now();

    if (error || !user) {
      return NextResponse.json(
        { isAdmin: false },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const profile = await prisma.userProfile.findUnique({
      where: { id: user.id },
      select: {
        role: true,
        isActive: true,
      },
    });

    const profileFinished = performance.now();

    console.info("[PERF] staff-access", {
      clientMs: Math.round(clientReady - requestStarted),
      supabaseAuthMs: Math.round(authFinished - clientReady),
      profileQueryMs: Math.round(profileFinished - authFinished),
      totalMs: Math.round(profileFinished - requestStarted),
    });

    if (!profile || !profile.isActive) {
      return NextResponse.json(
        { isAdmin: false },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { isAdmin: profile.role === "ADMIN" },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Staff access check failed:", error);

    return NextResponse.json(
      { isAdmin: false },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
