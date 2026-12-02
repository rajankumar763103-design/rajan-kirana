import Link from "next/link";
import { notFound } from "next/navigation";
import { getProduct, localized, productRates } from "../../_catalogue/data";
import { getLanguage, messages } from "../../_catalogue/language";
import { displayName } from "../../_catalogue/names";
import {
  formatMoney,
  purchaseBasis,
  registerDate,
  variantName,
} from "../../_catalogue/register";

export default async function ProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const [{ slug }, language, { saved }] = await Promise.all([
    params,
    getLanguage(),
    searchParams,
  ]);
  const [product, rates] = await Promise.all([
    getProduct(slug),
    productRates(slug),
  ]);
  if (!product) notFound();
  const t = messages[language];
  const brand = localized(product.brand_en, product.brand_hi)[language];
  return (
    <main id="main" className="site-width">
      {saved === "1" && (
        <p role="status" className="saved-feedback">
          {t.saved}
        </p>
      )}
      <Link
        className="back-link"
        href={`/diary.html?category=${product.category.slug}`}
      >
        ← {product.category.name[language]}
      </Link>
      <h1>
        {displayName(
          localized(product.name_en, product.name_hi)[language],
          language,
        )}
      </h1>
      {brand && <p className="product-meta">{brand}</p>}
      <div className="home-actions">
        <Link className="secondary-button" href={`/edit/${slug}`}>
          {t.editProduct}
        </Link>
      </div>
      <section className="section pack-list" aria-label={t.purchaseRate}>
        {product.variants.map((variant) => {
          const rate = rates.find((item) => item.variant_id === variant.id);
          const previous = rate?.previous;
          return (
            <article className="pack" key={variant.id}>
              <header className="pack-heading">
                <h2>{variantName(variant, language)}</h2>
              </header>
              {rate?.amount != null && (
                <section className="price-card purchase">
                  <h3>{t.purchaseRate}</h3>
                  <div className="price-line">
                    <strong>{formatMoney(rate.amount)}</strong>
                    {purchaseBasis(rate) && (
                      <span>/ {purchaseBasis(rate)}</span>
                    )}
                  </div>
                  {rate.unit_cost != null && rate.unit && (
                    <p className="muted">
                      {formatMoney(rate.unit_cost)} / {rate.unit}
                    </p>
                  )}
                  {rate.litre_cost != null && rate.unit !== "L" && (
                    <p className="muted">{formatMoney(rate.litre_cost)} / L</p>
                  )}
                  {rate.mode === "discount" &&
                    rate.mrp != null &&
                    rate.discount != null && (
                      <p className="muted">
                        {t.mrp} {formatMoney(rate.mrp)} · {rate.discount}%{" "}
                        {t.discountShort}
                      </p>
                    )}
                </section>
              )}
              {rate?.amount != null && (
                <dl className="rate-details">
                  {previous && (
                    <div>
                      <dt>{t.previousRate}</dt>
                      <dd>
                        {formatMoney(previous.amount)}
                        {purchaseBasis(previous) &&
                          ` / ${purchaseBasis(previous)}`}
                        <span className="muted">
                          {" "}
                          · {registerDate(previous.date, language)}
                        </span>
                      </dd>
                    </div>
                  )}
                  {rate.updated_at && (
                    <div>
                      <dt>{t.lastUpdated}</dt>
                      <dd>{registerDate(rate.updated_at, language)}</dd>
                    </div>
                  )}
                  {rate.mahajan && (
                    <div>
                      <dt>{t.supplier}</dt>
                      <dd>{rate.mahajan}</dd>
                    </div>
                  )}
                </dl>
              )}
              <Link
                className="small-action"
                href={`/prices/${slug}?variant=${variant.id}`}
              >
                {rate?.amount != null ? t.editRate : t.noRate}
              </Link>
            </article>
          );
        })}
        {!product.variants.length && <p className="empty">{t.noPacks}</p>}
      </section>
    </main>
  );
}
