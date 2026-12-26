import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

export async function getCurrentUserProfile() {
  const started = performance.now();

  const supabase = await createClient();
  const clientReady = performance.now();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  const authFinished = performance.now();

  if (error || !user) {
    console.error("[AUTH DEBUG] Supabase user missing:", {
      hasUser: !!user,
      error: error?.message ?? null,
    });
    console.info("[PERF] auth", {
      clientMs: Math.round(clientReady - started),
      supabaseAuthMs: Math.round(authFinished - clientReady),
    });
    return null;
  }

  const profile = await prisma.userProfile.findUnique({
    where: { id: user.id },
  });

  const profileFinished = performance.now();

  console.info(
    `[PERF] auth clientMs=${Math.round(clientReady - started)}ms supabaseAuthMs=${Math.round(authFinished - clientReady)}ms profileQueryMs=${Math.round(profileFinished - authFinished)}ms totalMs=${Math.round(profileFinished - started)}ms`
  );

  if (!profile || !profile.isActive) {
    console.error("[AUTH DEBUG] User profile unavailable:", {
      profileFound: !!profile,
      isActive: profile?.isActive ?? null,
    });
    return null;
  }

  return profile;
}
