import Link from "next/link";
import { ProductSection, SearchForm } from "../_catalogue/components";
import { catalogue } from "../_catalogue/data";
import { getLanguage, messages } from "../_catalogue/language";

type Props = {
  searchParams: Promise<{
    q?: string | string[];
    category?: string | string[];
  }>;
};

export async function generateMetadata() {
  return { title: messages[await getLanguage()].search };
}

export default async function SearchPage({ searchParams }: Props) {
  const [language, params] = await Promise.all([getLanguage(), searchParams]);
  const text = messages[language];
  const query =
    typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const category =
    typeof params.category === "string"
      ? await catalogue.getCategory(params.category)
      : undefined;
  const products = await catalogue.listProducts({
    query,
    category: category?.slug,
  });

  return (
    <main id="main" className="site-width">
      <Link
        className="back-link"
        href={category ? `/catalogue/${category.slug}` : "/"}
      >
        <span aria-hidden="true">←</span>
        {category?.name[language] ?? text.catalogue}
      </Link>
      <h1>{text.search}</h1>
      <SearchForm query={query} category={category} language={language} />
      <ProductSection
        products={products}
        language={language}
        heading={text.results}
        empty={text.noMatches}
      />
    </main>
  );
}
