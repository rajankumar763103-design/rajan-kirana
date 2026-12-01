import Link from "next/link";
import { requirePermission } from "../../_catalogue/access";
import { brandDefaults } from "../../_catalogue/data";
import { getLanguage, messages } from "../../_catalogue/language";
import { saveBrandDefault } from "../../_catalogue/register-action";
import { AmountInput, PriceForm } from "../../_catalogue/register-form";

export default async function BrandDefaultsPage() {
  await requirePermission("admin");
  const [language, defaults] = await Promise.all([
    getLanguage(),
    brandDefaults(),
  ]);
  const t = messages[language];
  return (
    <main id="main" className="site-width">
      <Link className="back-link" href="/staff">
        ← {t.settings}
      </Link>
      <h1>{t.brandDefaults}</h1>
      <p className="muted">{t.brandHelp}</p>
      <PriceForm action={saveBrandDefault} language={language}>
        <div className="basic-fields">
          <label>
            {t.brandInput}
            <input name="brand" maxLength={120} list="known-brands" required />
          </label>
          <datalist id="known-brands">
            {defaults.map((entry) => (
              <option value={entry.brand} key={entry.brand_key} />
            ))}
          </datalist>
          <AmountInput name="discount" label={t.discount} places={4} />
        </div>
      </PriceForm>
      <ul className="section">
        {defaults
          .filter((item) => item.discount != null)
          .map((item) => (
            <li key={item.brand_key}>
              {item.brand} · {item.discount}%
            </li>
          ))}
      </ul>
    </main>
  );
}
