import Image from "next/image";
import Link from "next/link";
import type { Category, Product, Variant } from "./types";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="site-width header-inner">
        <Link className="brand" href="/">
          <Image
            src="/rajan-kirana-logo.webp"
            alt=""
            width={70}
            height={39}
            unoptimized
          />
          <span>Rajan Kirana</span>
        </Link>
        <nav aria-label="Main navigation">
          <Link href="/#categories">Categories</Link>
          <Link href="/#products">Products</Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-width footer-inner">
        <strong>Rajan Kirana</strong>
        <span>Bhupatti Chowk, Madhubani, Bihar</span>
      </div>
    </footer>
  );
}

export function SearchForm({
  query = "",
  category,
}: {
  query?: string;
  category?: Category;
}) {
  return (
    <form className="search-form" role="search" action="/search" method="get">
      {category && (
        <input type="hidden" name="category" value={category.slug} />
      )}
      <label className="sr-only" htmlFor="catalogue-query">
        {category
          ? `Search products in ${category.name}`
          : "Search by English or Hindi name, brand, or alias"}
      </label>
      <span className="search-icon" aria-hidden="true" />
      <input
        id="catalogue-query"
        type="search"
        name="q"
        defaultValue={query}
        maxLength={120}
        placeholder={category ? `Search ${category.name}` : "Name or brand"}
      />
      <button type="submit">Search</button>
    </form>
  );
}

export function CategoryGrid({
  categories,
}: {
  categories: readonly Category[];
}) {
  return (
    <ul className="category-grid">
      {categories.map((category) => (
        <li key={category.slug}>
          <Link className="category-card" href={`/catalogue/${category.slug}`}>
            <span className="category-icon" aria-hidden="true">
              {category.icon}
            </span>
            <span className="category-names">
              <strong>{category.name}</strong>
              <span lang="hi">{category.hindiName}</span>
            </span>
            <span className="chevron" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function PreviewNotice() {
  return (
    <p className="preview-notice">
      Demo catalogue. Product names, prices and availability are for
      illustration only.
    </p>
  );
}

export function ProductList({
  products,
  categories,
}: {
  products: readonly Product[];
  categories: readonly Category[];
}) {
  return (
    <ul className="product-grid">
      {products.map((product) => {
        const category = categories.find(
          (item) => item.slug === product.category,
        );
        return (
          <li key={product.slug}>
            <Link className="product-card" href={`/product/${product.slug}`}>
              <div className="product-card-top">
                <span className="category-icon" aria-hidden="true">
                  {category?.icon}
                </span>
                {product.unverified && (
                  <span className="status">Unverified</span>
                )}
              </div>
              <h3>{product.name}</h3>
              <p className="hindi-name" lang="hi">
                {product.hindiName}
              </p>
              <p className="product-byline">{product.brand}</p>
              <div className="product-card-bottom">
                <span>
                  {product.variants.length === 0
                    ? "No pack details"
                    : `${product.variants.length} ${product.variants.length === 1 ? "pack" : "packs"}`}
                </span>
                <span className="chevron" aria-hidden="true" />
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function VariantCard({ variant }: { variant: Variant }) {
  const prices = [
    { label: "MRP", value: variant.mrp },
    { label: "Retail", value: variant.retail },
    { label: "Wholesale", value: variant.wholesale },
  ];

  return (
    <article className="variant-card">
      <header>
        <div>
          <h3>{variant.label}</h3>
          <p>{variant.size ?? "Size unavailable"}</p>
        </div>
        {variant.unverified && <span className="status">Unverified pack</span>}
      </header>
      <dl>
        {prices.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className={value === null ? "missing" : undefined}>
              {value === null ? "Price unavailable" : inr.format(value)}
            </dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
