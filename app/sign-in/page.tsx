import Link from "next/link";
import { getLanguage, messages } from "../_catalogue/language";
import { signIn } from "../_supabase/actions";
import { SessionForm } from "../_offline/bridge";
import { getSupabaseConfig } from "../_supabase/config";

type Props = {
  searchParams: Promise<{ error?: string; reset?: string; sessions?: string }>;
};

export async function generateMetadata() {
  return { title: messages[await getLanguage()].signIn };
}

export default async function SignInPage({ searchParams }: Props) {
  const [language, params] = await Promise.all([getLanguage(), searchParams]);
  const text = messages[language];

  return (
    <main id="main" className="site-width">
      <section className="auth-panel" aria-labelledby="auth-title">
        <h1 id="auth-title">{text.staffSignIn}</h1>
        {params.reset === "1" && (
          <p role="status">
            {language === "hi"
              ? "पासवर्ड बदल गया। अब साइन इन करें।"
              : "Password changed. Sign in with the new password."}
          </p>
        )}
        {params.reset === "1" && params.sessions === "review" && (
          <p role="alert">
            {language === "hi"
              ? "मालिक से बाकी फोन के लॉगिन जाँचने को कहें।"
              : "Ask the owner to review sessions on the other phones."}
          </p>
        )}
        {getSupabaseConfig() ? (
          <SessionForm className="auth-form" action={signIn} reason="login">
            <label htmlFor="email">{text.email}</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              maxLength={254}
              required
            />
            <label htmlFor="password">{text.password}</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              maxLength={1024}
              required
            />
            {params.error === "credentials" && (
              <p role="alert">{text.signInError}</p>
            )}
            <button className="auth-button" type="submit">
              {text.signIn}
            </button>
          </SessionForm>
        ) : (
          <p className="auth-message">{text.authUnavailable}</p>
        )}
        <Link className="back-link section" href="/reset-password">
          {language === "hi" ? "पासवर्ड भूल गए?" : "Forgot password?"}
        </Link>
      </section>
    </main>
  );
}
