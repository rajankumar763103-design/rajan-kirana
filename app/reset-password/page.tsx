import Link from "next/link";
import { getLanguage, messages } from "../_catalogue/language";
import { requestRecovery } from "../_supabase/recovery";

export default async function RecoveryPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; unavailable?: string }>;
}) {
  const [lang, status] = await Promise.all([getLanguage(), searchParams]);
  const t = messages[lang],
    hi = lang === "hi";
  return (
    <main id="main" className="site-width">
      <section className="auth-panel">
        <h1>{hi ? "पासवर्ड रीसेट" : "Reset password"}</h1>
        {status.sent && (
          <p role="status">
            {hi
              ? "अगर यह ईमेल खाते में है, तो रीसेट लिंक के लिए इनबॉक्स और स्पैम देखें।"
              : "If this email belongs to an account, check the inbox and spam folder for a reset link."}
          </p>
        )}
        {status.unavailable && (
          <p role="alert">
            {hi
              ? "अभी ईमेल रीसेट उपलब्ध नहीं है। मालिक से बात करें।"
              : "Email recovery is unavailable. Contact the shop owner."}
          </p>
        )}
        <form action={requestRecovery} className="auth-form">
          <label htmlFor="recovery-email">{t.email}</label>
          <input
            id="recovery-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
          />
          <button className="auth-button" type="submit">
            {hi ? "रीसेट लिंक भेजें" : "Send reset link"}
          </button>
        </form>
        <Link className="back-link section" href="/sign-in">
          {t.signIn}
        </Link>
      </section>
    </main>
  );
}
