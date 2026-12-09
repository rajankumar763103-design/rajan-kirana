"use client";

import Link from "next/link";
import { signOut } from "../../_supabase/actions";
import { SessionForm } from "../../_offline/bridge";
import { SyncDetails } from "./sync";

export function SettingsContent({ admin }: { admin: boolean }) {
  return (
    <>
      <h1>Settings</h1>
      <SyncDetails />
      <nav className="md-settings" aria-label="Settings links">
        {admin && (
          <>
            <Link prefetch={false} href="/mydiary/settings/categories">
              Manage Categories
            </Link>
            <Link prefetch={false} href="/mydiary/settings/remove">
              Remove Products
            </Link>
            <Link prefetch={false} href="/mydiary/settings/import-export">
              Import / Export
            </Link>
          </>
        )}
        <Link prefetch={false} href="/reset-password">
          Change Password
        </Link>
      </nav>
      <SessionForm action={signOut} reason="logout">
        <button className="md-outline">Sign Out</button>
      </SessionForm>
    </>
  );
}
