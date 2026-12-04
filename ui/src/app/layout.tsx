import type { Metadata } from "next";
import { I18nProvider } from "@/i18n/I18nProvider";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import "./globals.css";

export const metadata: Metadata = {
  title: "VigiLoop – check a suspicious message",
  description: "Hackathon prototype: honest scam checks and community early warnings for TCS members.",
  icons: { icon: "/brand/tcs_logo_online_rgb_round_2024_110px.png" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <I18nProvider>
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </I18nProvider>
      </body>
    </html>
  );
}
