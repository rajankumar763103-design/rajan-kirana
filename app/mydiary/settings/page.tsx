import Link from "next/link";
import { signOut } from "../../_supabase/actions";
import { SessionForm } from "../../_offline/bridge";
import { SyncDetails } from "../_components/sync";
import { notebookMember } from "../_lib/preview";

export default async function Settings() {
  const { admin } = await notebookMember();
  return (
    <>
      <h1>Settings</h1>
      <SyncDetails />
      <nav className="md-settings" aria-label="Settings links">
        {admin && (
          <>
            <Link href="/mydiary/settings/categories">Manage Categories</Link>
            <Link href="/mydiary/settings/remove">Remove Products</Link>
            <Link href="/mydiary/settings/import-export">Import / Export</Link>
          </>
        )}
        <Link href="/reset-password">Change Password</Link>
      </nav>
      <SessionForm action={signOut} reason="logout">
        <button className="md-outline">Sign Out</button>
      </SessionForm>
    </>
  );
}
