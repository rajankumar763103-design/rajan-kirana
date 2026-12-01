import Link from "next/link";
import { CategoryGrid, SearchForm } from "./_catalogue/components";
import { listCategories } from "./_catalogue/data";
import { getLanguage, messages } from "./_catalogue/language";
import { requireMember } from "./_catalogue/access";

export default async function Home() {
  const [language, categories, member] = await Promise.all([
    getLanguage(),
    listCategories(),
    requireMember(),
  ]);
  const t = messages[language];
  return (
    <main id="main" className="site-width home">
      <h1>{t.catalogue}</h1>
      <SearchForm language={language} />
      {(member.edit || member.prices) && (
        <div className="home-actions">
          {member.edit && (
            <Link className="primary-button" href="/edit">
              ＋ {t.addProduct}
            </Link>
          )}
          {member.prices && (
            <Link className="secondary-button" href="/prices">
              {t.updatePrices}
            </Link>
          )}
        </div>
      )}
      <section
        id="categories"
        className="section"
        aria-labelledby="categories-title"
      >
        <h2 id="categories-title">{t.categories}</h2>
        <CategoryGrid language={language} categories={categories} />
      </section>
    </main>
  );
}
