import Image from "next/image";
import Link from "next/link";
import { messages, setLanguage } from "./language";
import { localized } from "./data";
import type { Category, Language, ProductItem, Variant } from "./types";

export function SiteHeader({ language }: { language: Language }) {
  const text = messages[language];
  const switchLanguage = setLanguage.bind(
    null,
    language === "en" ? "hi" : "en",
  );
  return (
    <header className="site-header">
      <div className="site-width header-inner">
        <Link className="brand" href="/">
          <Image
            src="/rajan-kirana-logo.webp"
            alt=""
            width={68}
            height={38}
            unoptimized
          />
          <span>{text.shopName}</span>
        </Link>
        <div className="header-actions">
          <Link className="staff-link" href="/staff">
            {text.staffArea}
          </Link>
          <form action={switchLanguage}>
            <button
              className="language-button"
              type="submit"
              aria-label={text.switchLabel}
            >
              {text.switchTo}
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}

export function SearchForm({
  language,
  query = "",
  category,
}: {
  language: Language;
  query?: string;
  category?: Category;
}) {
  const text = messages[language];
  return (
    <form className="search-form" role="search" action="/search" method="get">
      {category && (
        <input type="hidden" name="category" value={category.slug} />
      )}
      <label className="sr-only" htmlFor="catalogue-query">
        {text.searchLabel}
      </label>
      <input
        id="catalogue-query"
        type="search"
        name="q"
        defaultValue={query}
        maxLength={120}
        placeholder={text.searchPlaceholder}
      />
      <button type="submit">{text.search}</button>
    </form>
  );
}

export function CategoryGrid({
  categories,
  language,
}: {
  categories: readonly Category[];
  language: Language;
}) {
  return (
    <ul className="category-grid">
      {categories.map((category) => (
        <li key={category.slug}>
          <Link className="category-link" href={`/catalogue/${category.slug}`}>
            {category.name[language]}
            <span className="chevron" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ProductSection({
  products,
  language,
  heading,
  empty,
}: {
  products: readonly ProductItem[];
  language: Language;
  heading: string;
  empty: string;
}) {
  return (
    <section className="section" aria-labelledby="product-list-title">
      <div className="section-heading">
        <h2 id="product-list-title">{heading}</h2>
      </div>
      {products.length > 0 ? (
        <ul className="product-list">
          {products.map((product) => (
            <li key={product.slug}>
              <Link className="product-row" href={`/product/${product.slug}`}>
                <span className="product-info">
                  <strong>{product.name[language]}</strong>
                  <span>{product.brand[language]}</span>
                </span>
                <span className="chevron" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">{empty}</p>
      )}
    </section>
  );
}

const money = Object.fromEntries(
  ["en", "hi"].map((language) => [
    language,
    new Intl.NumberFormat(`${language}-IN`, {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }),
  ]),
);

export function PackDetails({
  variant,
  language,
}: {
  variant: Variant;
  language: Language;
}) {
  const text = messages[language];
  return (
    <article className="pack">
      <header className="pack-heading">
        <div>
          <h3>
            {localized(variant.label_en, variant.label_hi)[language] ||
              text.pack}
          </h3>
          <p>
            {variant.size_value !== null && variant.sizeUnit
              ? `${variant.size_value} ${variant.sizeUnit.name[language]}`
              : text.sizeUnavailable}
          </p>
        </div>
      </header>
      {variant.sales.map((sale) => (
        <section className="sale-panel" key={sale.id}>
          <h4>
            {sale.unit.name[language]}
            {sale.unit_id !== variant.base_unit_id &&
              (sale.base_quantity === null
                ? ` · ${text.conversionUnknown}`
                : ` · ${sale.base_quantity} ${variant.baseUnit.name[language]}`)}
          </h4>
          <dl className="prices">
            {[
              { label: text.mrp, value: sale.price?.mrp },
              { label: text.retail, value: sale.price?.retail_price },
              { label: text.wholesale, value: sale.price?.wholesale_price },
            ].map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className={value == null ? "missing" : undefined}>
                  {value == null
                    ? text.priceUnavailable
                    : money[language].format(value)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </article>
  );
}
