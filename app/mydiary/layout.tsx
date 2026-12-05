import Link from "next/link";
import Image from "next/image";
import { Suspense, type ReactNode } from "react";
import { GlobalSearch } from "./_components/controls";
import { notebook } from "./_lib/model";
import { notebookMember } from "./_lib/preview";
import { getSupabaseConfig } from "../_supabase/config";
import { snapshotScope } from "./_lib/scope";
import {
  NotebookSync,
  OnlineIndicator,
  SnapshotWarning,
} from "./_components/sync";
import "../../public/mydiary.css";

export const metadata = {
  title: { absolute: "myDiary" },
  manifest: "/mydiary.webmanifest",
};

export default async function NotebookLayout({
  children,
}: {
  children: ReactNode;
}) {
  const member = await notebookMember();
  const scope = snapshotScope(getSupabaseConfig()!.url, member.userId);
  return (
    <div className="mydiary" lang="en">
      <Suspense>
        <NotebookSync scope={scope}>
          <header className="md-header">
            <div className="md-width">
              <div className="md-brand">
                <Link href={notebook + "/home"} aria-label="Rajan Kirana Home">
                  <Image
                    alt="Rajan Kirana"
                    src="/rajan-kirana-logo.webp"
                    width={112}
                    height={48}
                    unoptimized
                  />
                </Link>
                <OnlineIndicator />
              </div>
              <Suspense>
                <GlobalSearch />
              </Suspense>
            </div>
          </header>
          <main id="main" className="md-width md-main">
            <SnapshotWarning />
            {children}
          </main>
          <nav className="md-bottom" aria-label="Notebook">
            <Link href={notebook + "/home"}>Home</Link>
            <Link href={notebook}>Products</Link>
            <Link href={notebook + "/settings"}>Settings</Link>
          </nav>
        </NotebookSync>
      </Suspense>
    </div>
  );
}
