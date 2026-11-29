import Link from "next/link";
import { getLanguage, messages } from "./_catalogue/language";

export default async function NotFound() {
  const text = messages[await getLanguage()];
  return (
    <main id="main" className="site-width">
      <h1>{text.unavailable}</h1>
      <p className="empty not-found-message">{text.unavailableMessage}</p>
      <Link className="back-link" href="/#categories">
        <span aria-hidden="true">←</span>
        {text.categories}
      </Link>
    </main>
  );
}
