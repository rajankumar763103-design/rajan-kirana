import Image from "next/image";
import Link from "next/link";
import { messages, setLanguage } from "./language";
import { displayName } from "./names";
import {
  canonicalSales,
  kindClass,
  priceKinds,
  priceLabel,
  saleLabel,
  variantName,
} from "./register";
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

export { SearchForm } from "./search-form";

const categoryDesign: Record<string, { icon: string; tone: string }> = {
  rasan: { icon: "🌾", tone: "wheat" },
  "daily-use": { icon: "🧺", tone: "mint" },
  tobacco: { icon: "🍃", tone: "sand" },
  "snacks-toffee": { icon: "🍬", tone: "peach" },
  cosmetics: { icon: "🧴", tone: "rose" },
  "pooja-samagri": { icon: "🪔", tone: "gold" },
  "general-items": { icon: "📦", tone: "blue" },
  "rakesh-masala": { icon: "🌶️", tone: "lavender" },
};

export function CategoryGrid({
  categories,
  language,
}: {
  categories: readonly Category[];
  language: Language;
}) {
  return (
    <ul className="category-grid">
      {categories.map((category) => {
        const design = categoryDesign[category.slug] ?? {
          icon: "📦",
          tone: "mint",
        };
        return (
          <li key={category.slug}>
            <Link
              className={`category-link tone-${design.tone}`}
              href={`/catalogue/${category.slug}`}
            >
              <span className="category-icon" aria-hidden="true">
                {design.icon}
              </span>
              <span>{category.name[language]}</span>
            </Link>
          </li>
        );
      })}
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
                  <strong>
                    {displayName(product.name[language], language)}
                  </strong>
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
  priceLink,
}: {
  variant: Variant;
  language: Language;
  priceLink?: string;
}) {
  const text = messages[language];
  const sales = canonicalSales(variant.sales, variant.base_unit_id);
  const groups = priceKinds
    .map((kind) => ({
      kind,
      sales: sales.filter((sale) => sale.price?.[kind] != null),
    }))
    .filter(({ sales }) => sales.length > 0);
  return (
    <article className="pack">
      <header className="pack-heading">
        <h3>{variantName(variant, language)}</h3>
      </header>
      {groups.length > 0 ? (
        <div className="price-display">
          {groups.map(({ kind, sales }) => (
            <section key={kind} className={`price-card ${kindClass[kind]}`}>
              <h4>{priceLabel(kind, language)}</h4>
              {sales.map((sale) => (
                <div className="price-line" key={sale.id}>
                  <strong>{money[language].format(sale.price![kind]!)}</strong>
                  <span>{saleLabel(sale, variant, kind)}</span>
                </div>
              ))}
            </section>
          ))}
        </div>
      ) : (
        priceLink && (
          <Link className="small-action" href={priceLink}>
            ＋ {text.addPrice}
          </Link>
        )
      )}
    </article>
  );
}
