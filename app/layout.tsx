import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./mobile-display-mode.css";
import "./novyra-luxury.css";
import "./novyra-completion.css";
import "./novyra-reference-final.css";
export const metadata: Metadata = { title: "Homa AI — هوش مالی و حسابداری", description: "Homa AI؛ هوشمندی در هر تصمیم مالی. مدیریت درآمد، هزینه و حساب‌های شخصی.", applicationName: "Homa AI" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#123b63" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="fa"><body>{children}</body></html>; }
