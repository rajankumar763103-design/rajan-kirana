import Link from "next/link";
import { requirePermission } from "../../_catalogue/access";
import { getLanguage } from "../../_catalogue/language";
import { headers } from "../../_backup/csv";
import { BackupForm } from "../../_backup/backup-form";

export default async function BackupPage() {
  await requirePermission("admin");
  const language = await getLanguage();
  const hindi = language === "hi";
  return (
    <main id="main" className="site-width">
      <Link className="back-link" href="/staff">
        {hindi ? "← सेटिंग्स" : "← Settings"}
      </Link>
      <h1>{hindi ? "बैकअप और CSV" : "Backup and CSV"}</h1>
      <div className="home-actions">
        <a className="primary-button" href="/api/backup-csv" download>
          {hindi ? "CSV डाउनलोड" : "Download CSV"}
        </a>
        <a
          className="secondary-button"
          href={`data:text/csv;charset=utf-8,${encodeURIComponent("\ufeff" + headers.join(",") + "\r\n")}`}
          download="rajan-import-template.csv"
        >
          {hindi ? "खाली टेम्पलेट" : "Blank template"}
        </a>
      </div>
      <p className="muted">
        {hindi
          ? "CSV निजी रखें। इसमें आज की जानकारी है। पुराना इतिहास पूरे डेटाबेस बैकअप में है।"
          : "Keep exports private. CSV contains the current catalogue. Use a database backup for history and full recovery."}
      </p>
      <section className="section">
        <h2>{hindi ? "CSV से नया सामान जोड़ें" : "Import new products"}</h2>
        <p className="muted">
          {hindi
            ? "पहले फ़ाइल जाँचें। पहले से दर्ज सामान और भाव सुरक्षित रहेंगे।"
            : "Preview the file first. Existing products and rates are protected."}
        </p>
        <BackupForm language={language} />
      </section>
    </main>
  );
}
