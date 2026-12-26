import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/b612/400.css";
import "@fontsource/b612/700.css";
import "@fontsource/b612-mono/400.css";
import "@fontsource/b612-mono/700.css";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { SITE } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${SITE.name}: ${SITE.tagline}`, template: `%s | ${SITE.name}` },
  description: SITE.description,
};

export const viewport: Viewport = { themeColor: "#0a0c0c", colorScheme: "dark" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col">
        <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-primary focus:p-3 focus:text-primary-foreground">
          Skip to content
        </a>
        <SiteHeader />
        <main id="content" className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
