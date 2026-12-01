import Link from "next/link";
import { CategoryGrid, SearchForm } from "./_catalogue/components";
import { catalogueCounts, listCategories, pageNumber } from "./_catalogue/data";
import { getLanguage, messages } from "./_catalogue/language";
import { Listing } from "./_catalogue/listing";
import { requireMember } from "./_catalogue/access";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const [language, categories, member, params, counts] = await Promise.all([
    getLanguage(),
    listCategories(),
    requireMember(),
    searchParams,
    catalogueCounts(),
  ]);
  const text = messages[language];
  return (
    <main id="main" className="site-width">
      <div className="section-heading">
        <h1>{text.catalogue}</h1>
        {member.edit && (
          <Link className="back-link" href="/manage">
            {text.addProduct}
          </Link>
        )}
      </div>
      <p className="product-meta">
        {text.products}: {counts.products} · {text.packs}: {counts.variants}
      </p>
      <SearchForm language={language} />
      <section
        id="categories"
        className="section"
        aria-labelledby="categories-title"
      >
        <div className="section-heading">
          <h2 id="categories-title">{text.categories}</h2>
          {member.edit && (
            <Link className="back-link" href="/manage/categories">
              {text.manageCategories}
            </Link>
          )}
        </div>
        <CategoryGrid categories={categories} language={language} />
      </section>
      <Listing path="/" page={pageNumber(params.page)} language={language} />
    </main>
  );
}
