import Link from "next/link";
import Image from "next/image";
import { Suspense, type ReactNode } from "react";
import { AddButton } from "./_components/controls";
import { notebook } from "./_lib/model";
import { notebookMember } from "./_lib/preview";
import { getSupabaseConfig } from "../_supabase/config";
import { snapshotScope } from "./_lib/scope";
import { OnlineIndicator, SnapshotWarning } from "./_components/sync";
import {
  GlobalSearch,
  LocalBrowse,
  LocalBrowseContent,
} from "./_components/local-browse";
import { NotebookRates, RateChanges } from "./_components/inline-rates";
import "../../public/mydiary.css";

export const metadata = {
  title: { absolute: "myDiary" },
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
        <NotebookRates key={scope} scope={scope}>
          <LocalBrowse admin={member.admin}>
            <header className="md-header">
              <div className="md-width">
                <div className="md-brand">
                  <Link
                    prefetch={false}
                    href={notebook + "/home"}
                    aria-label="Rajan Kirana Home"
                  >
                    <Image
                      alt="Rajan Kirana"
                      src="/rajan-kirana-logo.webp"
                      width={112}
                      height={48}
                      unoptimized
                    />
                  </Link>
                  <div className="md-header-actions">
                    <OnlineIndicator />
                    <AddButton />
                  </div>
                </div>
                <Suspense>
                  <GlobalSearch />
                </Suspense>
              </div>
            </header>
            <main id="main" className="md-width md-main">
              <SnapshotWarning />
              <LocalBrowseContent>{children}</LocalBrowseContent>
            </main>
            <RateChanges />
            <nav className="md-bottom" aria-label="Notebook">
              <Link prefetch={false} href={notebook + "/home"}>
                Home
              </Link>
              <Link prefetch={false} href={notebook}>
                Products
              </Link>
              <Link prefetch={false} href={notebook + "/settings"}>
                Settings
              </Link>
            </nav>
          </LocalBrowse>
        </NotebookRates>
      </Suspense>
    </div>
  );
}
