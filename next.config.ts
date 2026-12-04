import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.0.110"],
  turbopack: {
    root: process.cwd(),
  },
  outputFileTracingIncludes: {
    "/*": [
      "./app/generated/prisma/libquery_engine-rhel-openssl-3.0.x.so.node",
    ],
  },
};

export default withNextIntl(nextConfig);