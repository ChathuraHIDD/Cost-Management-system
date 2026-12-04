import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { ToastProvider } from "@/components/providers/toast";
import { ConfirmProvider } from "@/components/providers/confirm";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "BatteryLab · Solar Project Cost Management", template: "%s · BatteryLab" },
  description: "Internal solar project costing, approval and reporting system.",
  robots: { index: false, follow: false },
  applicationName: "BatteryLab CMS",
  authors: [{ name: "BatteryLab Digital", url: "mailto:batterylabdigital@gmail.com" }],
  creator: "BatteryLab Digital",
  appleWebApp: { capable: true, title: "BatteryLab", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0e" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={inter.variable}>
      <body className="font-sans">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
          <ToastProvider>
            <ConfirmProvider>{children}</ConfirmProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
