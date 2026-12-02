import Link from "next/link";
import { redirect } from "next/navigation";
import { getLanguage, messages } from "../_catalogue/language";
import { signOut } from "../_supabase/actions";
import { SessionForm } from "../_offline/bridge";
import { createClient } from "../_supabase/server";

type Props = { searchParams: Promise<{ error?: string }> };

export async function generateMetadata() {
  return { title: messages[await getLanguage()].staffArea };
}

export default async function StaffPage({ searchParams }: Props) {
  const supabase = await createClient();
  if (!supabase) redirect("/sign-in");

  const { data, error: authError } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (authError || !userId) redirect("/sign-in");

  const [language, params, { data: member, error: memberError }] =
    await Promise.all([
      getLanguage(),
      searchParams,
      supabase
        .from("shop_members")
        .select("role")
        .eq("user_id", userId)
        .is("disabled_at", null)
        .maybeSingle(),
    ]);
  const text = messages[language];
  const role = member?.role;
  const roleLabel =
    role === "owner"
      ? text.ownerRole
      : role === "admin"
        ? text.adminRole
        : role === "staff"
          ? text.staffRole
          : null;
  const signedIn = !memberError && roleLabel;

  return (
    <main id="main" className="site-width">
      <section className="auth-panel" aria-labelledby="staff-title">
        <h1 id="staff-title">{text.settingsTitle}</h1>
        {signedIn ? (
          <div>
            <p className="auth-message">
              {text.signedInAs} <strong>{roleLabel}</strong>
            </p>
            {(role === "owner" || role === "admin") && (
              <nav className="settings-links" aria-label={text.settings}>
                <Link href="/manage/categories">{text.manageCategories}</Link>
                <Link href="/manage/units">{text.manageUnits}</Link>
                <Link href="/manage/backup">
                  {language === "hi" ? "बैकअप और CSV" : "Backup and CSV"}
                </Link>
                <Link href="/manage/brand-defaults">{text.brandDefaults}</Link>
                <Link href="/manage/archived">{text.archivedProducts}</Link>
              </nav>
            )}
          </div>
        ) : (
          <p className="auth-message" role="alert">
            {memberError ? text.staffUnavailable : text.staffDenied}
          </p>
        )}
        {params.error === "sign-out" && (
          <p className="auth-message" role="alert">
            {text.signOutError}
          </p>
        )}
        <SessionForm className="auth-message" action={signOut} reason="logout">
          <button className="auth-button" type="submit">
            {text.signOut}
          </button>
        </SessionForm>
      </section>
    </main>
  );
}
