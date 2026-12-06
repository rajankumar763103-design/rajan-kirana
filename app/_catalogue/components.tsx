import Image from "next/image";
import Link from "next/link";
import { messages, setLanguage } from "./language";
import { displayName } from "./names";
import { RateSummary } from "./purchase-summary";
import type { Language, ProductItem } from "./types";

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
                  {product.brand[language] && (
                    <span>{product.brand[language]}</span>
                  )}
                  <RateSummary rates={product.rates} language={language} />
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
