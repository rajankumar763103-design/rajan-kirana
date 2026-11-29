import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "./_catalogue/components";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Rajan Kirana", template: "%s | Rajan Kirana" },
  description:
    "Wholesale and retail kirana catalogue in Bhupatti Chowk, Madhubani, Bihar.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
