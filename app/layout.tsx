import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { SiteHeader } from "./_catalogue/components";
import { getLanguage, messages } from "./_catalogue/language";
import { shopAccess } from "./_catalogue/access";
import { MainNav } from "./_catalogue/navigation";
import { DiaryBridge } from "./_offline/bridge";
import { notebookMode } from "./_supabase/notebook";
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
  const [language, member, mode] = await Promise.all([
    getLanguage(),
    shopAccess(),
    notebookMode(),
  ]);
  const text = messages[language];
  return (
    <html lang={language}>
      <head>
        <link
          rel="manifest"
          href={
            mode.kind === "disabled"
              ? "/diary.webmanifest"
              : "/mydiary.webmanifest"
          }
          crossOrigin="use-credentials"
        />
      </head>
      <body>
        <a className="skip-link" href="#main">
          {text.skipToContent}
        </a>
        <DiaryBridge language={language} member={member.status === "active"} />
        <SiteHeader language={language} />
        {member.status === "active" && mode.kind !== "disabled" && (
          <div className="site-width notebook-preview-link">
            <Link href="/mydiary">Search myDiary products</Link>
          </div>
        )}
        {children}
        {member.status === "active" && <MainNav language={language} />}
        <footer className="site-width site-footer">{text.location}</footer>
      </body>
    </html>
  );
}
