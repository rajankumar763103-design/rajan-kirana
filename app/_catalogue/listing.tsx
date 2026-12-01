import Link from "next/link";
import { ProductSection } from "./components";
import { listProducts } from "./data";
import { messages } from "./language";
import type { Language } from "./types";

export async function Listing({
  language,
  page,
  path,
  category = null,
  query = "",
  search = false,
}: {
  language: Language;
  page: number;
  path: string;
  category?: string | null;
  query?: string;
  search?: boolean;
}) {
  const { items, more } = await listProducts(query, category, page);
  const text = messages[language];
  function link(n: number) {
    const params = new URLSearchParams();
    if (search) {
      params.set("q", query);
      if (category) params.set("category", category);
    }
    if (n > 1) params.set("page", String(n));
    return params.size ? `${path}?${params}` : path;
  }
  return (
    <>
      <ProductSection
        products={items}
        language={language}
        heading={search ? text.results : text.products}
        empty={search ? text.noMatches : text.noProducts}
      />
      {(page > 1 || more) && (
        <nav className="catalogue-links" aria-label={text.products}>
          {page > 1 && <Link href={link(page - 1)}>{text.previousPage}</Link>}
          {more && page < 1000 && (
            <Link href={link(page + 1)}>{text.nextPage}</Link>
          )}
        </nav>
      )}
    </>
  );
}
