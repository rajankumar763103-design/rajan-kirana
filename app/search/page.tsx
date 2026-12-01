import Link from "next/link";
import { SearchForm } from "../_catalogue/components";
import { listCategories, pageNumber } from "../_catalogue/data";
import { getLanguage, messages } from "../_catalogue/language";
import { Listing } from "../_catalogue/listing";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; page?: string }>;
}) {
  const [language, params, categories] = await Promise.all([
    getLanguage(),
    searchParams,
    listCategories(),
  ]);
  const text = messages[language];
  const category = categories.find((c) => c.slug === params.category);
  const query =
    typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  return (
    <main id="main" className="site-width">
      <Link
        className="back-link"
        href={category ? `/catalogue/${category.slug}` : "/"}
      >
        ← {category?.name[language] ?? text.catalogue}
      </Link>
      <h1>{text.search}</h1>
      <SearchForm language={language} category={category} query={query} />
      <Listing
        path="/search"
        page={pageNumber(params.page)}
        language={language}
        category={category?.slug}
        query={query}
        search
      />
    </main>
  );
}
