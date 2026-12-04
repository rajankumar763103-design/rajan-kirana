import Link from "next/link";
import Image from "next/image";
import { Suspense, type ReactNode } from "react";
import { GlobalSearch } from "./_components/controls";
import { notebook } from "./_lib/model";
import { notebookMember } from "./_lib/preview";
import "./notebook.css";

export const metadata = { title: { absolute: "myDiary" } };

export default async function NotebookLayout({
  children,
}: {
  children: ReactNode;
}) {
  await notebookMember();
  return (
    <div className="mydiary" lang="en">
      <header className="md-header">
        <div className="md-width">
          <div className="md-brand">
            <Link href={notebook} aria-label="Rajan Kirana products">
              <Image
                alt="Rajan Kirana"
                src="/rajan-kirana-logo.webp"
                width={112}
                height={48}
                unoptimized
              />
            </Link>
            <nav aria-label="Notebook">
              <Link href={notebook}>Products</Link>
              <Link href="/staff">Settings</Link>
            </nav>
          </div>
          <Suspense>
            <GlobalSearch />
          </Suspense>
        </div>
      </header>
      <main id="main" className="md-width md-main">
        {children}
      </main>
    </div>
  );
}
