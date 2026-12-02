"use client";
import Image from "next/image";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Login");
  const common = useTranslations("Common");
  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function changeLanguage() {
    const nextLocale = locale === "bn" ? "en" : "bn";
    router.push(`/${nextLocale}/login`);
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setLoading(false);

    if (error) {
      setError(t("error"));
      return;
    }

    router.push(`/${locale}/dashboard`);
    router.refresh();
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#f7f5ef] p-5">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={changeLanguage}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-[#17243a] hover:bg-gray-100"
          >
            {locale === "bn" ? common("english") : common("bangla")}
          </button>
        </div>

        <div className="mb-8 text-center">
          <div className="mb-4 flex items-center justify-center gap-3">
          <Image src="/tkb-logo-transparent.png" alt="TKB Logo" width={96} height={96} className="h-24 w-24 shrink-0 rounded-xl object-contain" priority />
          <div
            className="flex flex-col items-start justify-center font-sans leading-none"
            style={{ fontFamily: "Helvetica, Arial, sans-serif" }}
          >
            <h1
  className="text-[42px] font-semibold tracking-wide"
  style={{ color: "#17243a", fontFamily: "Helvetica, Arial, sans-serif" }}
>
  TKB
</h1>
            <span className="mt-0.5 text-[17px] font-normal tracking-[0.12em] text-[#d6b36a]">
              SOLUTIONS
            </span>
          </div>
          </div>
          <p className="mt-2 text-sm text-gray-500">
            {common("appName")}
          </p>
          <p className="mt-6 text-xl font-semibold text-[#17243a]">
            {t("title")}
          </p>
          <p className="mt-2 text-sm text-gray-500">
            {t("subtitle")}
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              {t("email")}
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("emailPlaceholder")}
              className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-[#c49a45]"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              {t("password")}
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("passwordPlaceholder")}
              className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-[#c49a45]"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#17243a] p-3 font-semibold text-white hover:bg-[#263b5b] disabled:opacity-50"
          >
            {loading ? t("loading") : t("submit")}
          </button>
        </form>

        <div className="mt-4 text-center">
          <a
            href={`/${locale}/forgot-password`}
            className="text-sm text-[#17243a] underline"
          >
            {locale === "bn" ? "পাসওয়ার্ড ভুলে গেছেন?" : "Forgot Password?"}
          </a>
        </div>
        <p className="mt-8 text-center text-xs text-gray-400">
          M/s Tapan Kumar Barua
        </p>
      </div>
    </main>
  );
}
