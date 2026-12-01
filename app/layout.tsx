import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteHeader } from "./_catalogue/components";
import { getLanguage, messages } from "./_catalogue/language";
import { shopAccess } from "./_catalogue/access";
import { MainNav } from "./_catalogue/navigation";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const text = messages[await getLanguage()];
  return {
    title: { default: text.shopName, template: `%s | ${text.shopName}` },
    description: text.description,
  };
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [language, member] = await Promise.all([getLanguage(), shopAccess()]);
  const text = messages[language];
  return (
    <html lang={language}>
      <body>
        <a className="skip-link" href="#main">
          {text.skipToContent}
        </a>
        <SiteHeader language={language} />
        {children}
        {member.status === "active" && <MainNav language={language} />}
        <footer className="site-width site-footer">{text.location}</footer>
      </body>
    </html>
  );
}
