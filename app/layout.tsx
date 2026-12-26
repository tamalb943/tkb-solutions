
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Noto_Sans_Bengali } from "next/font/google";

const notoBengali = Noto_Sans_Bengali({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-noto-sans-bengali",
});

export const metadata: Metadata = {
  title: "TKB Solutions",
  description: "M/S Tapan Kumar Barua Business Management System",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn" suppressHydrationWarning>
      <body className={notoBengali.variable}>{children}</body>
    </html>
  );
}
