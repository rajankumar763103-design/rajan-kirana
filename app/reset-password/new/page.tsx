import Link from "next/link";
import { getLanguage } from "../../_catalogue/language";
import RecoveryForm from "./recovery-form";

export default async function NewPasswordPage() {
  const hindi = (await getLanguage()) === "hi";
  return (
    <main id="main" className="site-width">
      <section className="auth-panel">
        <h1>{hindi ? "नया पासवर्ड" : "New password"}</h1>
        <p>{hindi ? "कम से कम 12 अक्षर रखें।" : "Use at least 12 characters."}</p>
        <RecoveryForm hindi={hindi} />
        <Link className="back-link section" href="/reset-password">
          {hindi ? "नया रीसेट लिंक मँगाएँ" : "Request a new link"}
        </Link>
      </section>
    </main>
  );
}
