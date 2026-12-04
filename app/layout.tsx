import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./homa-signup.css";
import "./auth-refresh.css";
import "./homa-finance.css";
import "./homa-completion.css";
import "./homa-glass.css";
import "./transaction-sheet.css";
import "./homai-responsive.css";

export const metadata: Metadata = {
  title: "Homa AI — هوش مالی و حسابداری",
  description: "هوشمندی در هر تصمیم مالی.",
  applicationName: "Homa AI",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0c0d12",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fa" dir="rtl" translate="no">
      <body>{children}</body>
    </html>
  );
}
