import Link from "next/link";
import {
  PreviewNotice,
  ProductList,
  SearchForm,
} from "../_catalogue/components";
import { catalogue } from "../_catalogue/data";

export const metadata = { title: "Search" };

type Props = {
  searchParams: Promise<{
    q?: string | string[];
    category?: string | string[];
  }>;
};

export default async function SearchPage({ searchParams }: Props) {
  const params = await searchParams;
  const query =
    typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const [categories, category] = await Promise.all([
    catalogue.listCategories(),
    typeof params.category === "string"
      ? catalogue.getCategory(params.category)
      : undefined,
  ]);
  const products = await catalogue.listProducts({
    query,
    category: category?.slug,
  });

  return (
    <main id="main" className="site-width interior">
      <nav className="trail" aria-label="Breadcrumb">
        <Link href={category ? `/catalogue/${category.slug}` : "/"}>
          {category?.name ?? "Catalogue"}
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Search</span>
      </nav>
      <h1>{category ? `Search ${category.name}` : "Search the catalogue"}</h1>
      <SearchForm query={query} category={category} />
      <section className="section" aria-labelledby="results-title">
        <h2 id="results-title">Search results</h2>
        <p className="results-count">
          {products.length} {products.length === 1 ? "product" : "products"}
          {query && (
            <>
              {" "}
              for <strong>“{query}”</strong>
            </>
          )}
        </p>
        {products.length > 0 ? (
          <>
            <PreviewNotice />
            <ProductList products={products} categories={categories} />
          </>
        ) : (
          <div className="empty">
            <p>No matches. Try another name, brand, or local spelling.</p>
            <Link
              href={category ? `/catalogue/${category.slug}` : "/#categories"}
            >
              Browse {category?.name ?? "categories"}
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
