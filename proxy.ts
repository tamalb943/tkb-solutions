import { NextRequest, NextResponse } from "next/server";
import createMiddleware from "next-intl/middleware";
import { createServerClient } from "@supabase/ssr";
import { routing } from "./i18n/routing";

const handleI18nRouting = createMiddleware(routing);

export async function proxy(request: NextRequest) {
  const response = handleI18nRouting(request);
  const pathname = request.nextUrl.pathname;

  // API routes must enforce authentication independently.
  if (/^\/(?:en|bn)\/api(?:\/|$)/.test(pathname)) {
    return response;
  }

  const locale = routing.locales.includes(
    pathname.split("/")[1] as (typeof routing.locales)[number]
  )
    ? pathname.split("/")[1]
    : routing.defaultLocale;

  const isPublicRoute =
    /^\/(?:en|bn)\/(?:login|forgot-password|reset-password)(?:\/|$)/.test(
      pathname
    );

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if ((!user || error) && !isPublicRoute) {
    const loginUrl = new URL(`/${locale}/login`, request.url);
    const redirectResponse = NextResponse.redirect(loginUrl);

    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });

    return redirectResponse;
  }

  return response;
}

export const config = {
  matcher: [
    "/",
    "/(bn|en)/:path*",
    "/((?!api|_next|_vercel|.*\\..*).*)",
  ],
};