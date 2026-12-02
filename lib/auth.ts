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

  console.info("[PERF] auth", {
    clientMs: Math.round(clientReady - started),
    supabaseAuthMs: Math.round(authFinished - clientReady),
    profileQueryMs: Math.round(profileFinished - authFinished),
    totalMs: Math.round(profileFinished - started),
  });

  if (!profile || !profile.isActive) {
    return null;
  }

  return profile;
}