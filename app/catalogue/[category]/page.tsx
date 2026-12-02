import Link from "next/link";
import { notFound } from "next/navigation";
import { SearchForm } from "../../_catalogue/components";
import { listCategories, pageNumber } from "../../_catalogue/data";
import { getLanguage, messages } from "../../_catalogue/language";
import { Listing } from "../../_catalogue/listing";

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ category: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const [{ category: slug }, query, categories, language] = await Promise.all([
    params,
    searchParams,
    listCategories(),
    getLanguage(),
  ]);
  const category = categories.find((c) => c.slug === slug);
  if (!category) notFound();
  return (
    <main id="main" className="site-width">
      <Link className="back-link" href="/#categories">
        ← {messages[language].categories}
      </Link>
      <div className="section-heading">
        <h1>{category.name[language]}</h1>
        <Link
          className="primary-button"
          href={`/edit?category=${category.slug}`}
        >
          {messages[language].addProduct}
        </Link>
      </div>
      <SearchForm language={language} category={category} />
      <Listing
        path={`/catalogue/${slug}`}
        page={pageNumber(query.page)}
        language={language}
        category={slug}
      />
    </main>
  );
}
