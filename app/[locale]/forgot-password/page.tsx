"use client";

import { useState } from "react";
import { useLocale } from "next-intl";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const locale = useLocale();
  const supabase = createClient();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    const redirectTo = `${window.location.origin}/${locale}/reset-password`;

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });

    setLoading(false);

    if (error) {
      setError(error.message);
      return;
    }

    setMessage(
      locale === "bn"
        ? "Password reset link আপনার ইমেইলে পাঠানো হয়েছে।"
        : "Password reset link has been sent to your email."
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#f5f7fa] p-5">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        <h1 className="text-2xl font-bold text-[#17243a]">
          {locale === "bn" ? "পাসওয়ার্ড রিসেট" : "Reset Password"}
        </h1>
        <p className="mt-3 mb-6 text-sm text-gray-500">
          {locale === "bn"
            ? "আপনার অ্যাকাউন্টের ইমেইল ঠিকানা লিখুন।"
            : "Enter your account email address to receive a reset link."}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className="w-full rounded-lg border border-gray-300 p-3"
          />

          {message && <p className="text-sm text-green-700">{message}</p>}
          {error && <p className="text-sm text-red-600">{error}</p>}

          <button
            disabled={loading}
            className="w-full rounded-lg bg-[#17243a] p-3 font-semibold text-white disabled:opacity-50"
          >
            {loading
              ? "Sending..."
              : locale === "bn"
                ? "Reset Link পাঠান"
                : "Send Reset Link"}
          </button>
        </form>

        <Link
          href={`/${locale}/login`}
          className="mt-6 block text-center text-sm text-[#17243a] underline"
        >
          {locale === "bn" ? "Login-এ ফিরে যান" : "Back to Login"}
        </Link>
      </div>
    </main>
  );
}