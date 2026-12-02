"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const locale = useLocale();
  const router = useRouter();
  const supabase = createClient();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function checkSession() {
      const { data, error } = await supabase.auth.getSession();

      if (error || !data.session) {
        setError(
          locale === "bn"
            ? "Reset session পাওয়া যায়নি। নতুন করে Password Reset Link নিন।"
            : "Password reset session not found. Request a new reset link."
        );
      } else {
        setReady(true);
      }
    }

    checkSession();
  }, [supabase, locale]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (password.length < 8) {
      setError(
        locale === "bn"
          ? "Password কমপক্ষে ৮ অক্ষরের হতে হবে।"
          : "Password must be at least 8 characters."
      );
      return;
    }

    if (password !== confirmPassword) {
      setError(
        locale === "bn"
          ? "দুটি Password মিলছে না।"
          : "Passwords do not match."
      );
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.updateUser({ password });

    setLoading(false);

    if (error) {
      setError(error.message);
      return;
    }

    setMessage(
      locale === "bn"
        ? "Password সফলভাবে পরিবর্তন হয়েছে। Login page-এ নেওয়া হচ্ছে..."
        : "Password updated successfully. Redirecting to login..."
    );

    await supabase.auth.signOut();

    setTimeout(() => {
      router.replace(`/${locale}/login`);
    }, 1500);
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#f5f7fa] p-5">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        <h1 className="text-2xl font-bold text-[#17243a]">
          {locale === "bn" ? "নতুন Password সেট করুন" : "Set New Password"}
        </h1>

        <p className="mt-3 mb-6 text-sm text-gray-500">
          {locale === "bn"
            ? "আপনার নতুন Password লিখুন।"
            : "Enter your new account password."}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={locale === "bn" ? "নতুন Password" : "New Password"}
            className="w-full rounded-lg border border-gray-300 p-3"
          />

          <input
            type="password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder={
              locale === "bn" ? "Password নিশ্চিত করুন" : "Confirm Password"
            }
            className="w-full rounded-lg border border-gray-300 p-3"
          />

          {message && <p className="text-sm text-green-700">{message}</p>}
          {error && <p className="text-sm text-red-600">{error}</p>}

          <button
            disabled={!ready || loading}
            className="w-full rounded-lg bg-[#17243a] p-3 font-semibold text-white disabled:opacity-50"
          >
            {loading
              ? "Updating..."
              : locale === "bn"
                ? "Password পরিবর্তন করুন"
                : "Update Password"}
          </button>
        </form>
      </div>
    </main>
  );
}