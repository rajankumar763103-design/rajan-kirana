import Link from "next/link";
import { notFound } from "next/navigation";
import { PackDetails } from "../../_catalogue/components";
import { getProduct, localized, priceHistory } from "../../_catalogue/data";
import { getLanguage, messages } from "../../_catalogue/language";
import { priceKinds } from "../../_catalogue/register";
import { displayName } from "../../_catalogue/names";
import { requireMember } from "../../_catalogue/access";

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [{ slug }, language, member] = await Promise.all([
    params,
    getLanguage(),
    requireMember(),
  ]);
  const product = await getProduct(slug);
  if (!product) notFound();
  const text = messages[language];
  const hasPrices = product.variants.some((variant) =>
    variant.sales.some((sale) =>
      priceKinds.some((kind) => sale.price?.[kind] != null),
    ),
  );
  const edits = member.history ? await priceHistory(slug) : [];
  const showPrice = (value: number | null) =>
    value === null ? text.priceUnavailable : `₹${value}`;
  return (
    <main id="main" className="site-width">
      <Link className="back-link" href={`/catalogue/${product.category.slug}`}>
        ← {product.category.name[language]}
      </Link>
      <div className="section-heading">
        <h1>
          {displayName(
            localized(product.name_en, product.name_hi)[language],
            language,
          )}
        </h1>
      </div>
      <p className="product-meta">
        {localized(product.brand_en, product.brand_hi)[language]}
      </p>
      <div className="home-actions">
        {member.prices && hasPrices && (
          <Link className="primary-button" href={`/prices/${slug}`}>
            {text.quickPrice}
          </Link>
        )}
        {member.edit && (
          <Link className="secondary-button" href={`/edit/${slug}`}>
            {text.editProduct}
          </Link>
        )}
      </div>
      <section className="section" aria-labelledby="packs-title">
        <h2 id="packs-title">{text.packs}</h2>
        {product.variants.length > 0 ? (
          <div className="pack-list">
            {product.variants.map((variant) => (
              <PackDetails
                key={variant.id}
                variant={variant}
                language={language}
                priceLink={member.prices ? `/prices/${slug}` : undefined}
              />
            ))}
          </div>
        ) : (
          <p className="empty">{text.noPacks}</p>
        )}
      </section>
      {edits.length > 0 && (
        <details className="section">
          <summary>{text.priceHistory}</summary>
          <ul className="pack-list">
            {edits.map((edit) => {
              const sale = product.variants
                .flatMap((v) => v.sales)
                .find((s) => s.id === edit.variant_selling_unit_id);
              return (
                <li key={edit.id} className="pack">
                  <p>
                    {new Intl.DateTimeFormat(
                      language === "hi" ? "hi-IN" : "en-IN",
                      {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: "Asia/Kolkata",
                      },
                    ).format(new Date(edit.changed_at))}{" "}
                    {sale?.unit.name.en}
                  </p>
                  {[
                    [text.mrp, edit.previous_mrp, edit.new_mrp],
                    [
                      text.retail,
                      edit.previous_retail_price,
                      edit.new_retail_price,
                    ],
                    [
                      text.wholesale,
                      edit.previous_wholesale_price,
                      edit.new_wholesale_price,
                    ],
                  ]
                    .filter(([, old, next]) => old !== next)
                    .map(([label, old, next]) => (
                      <p key={String(label)}>
                        {label} {showPrice(old as number | null)} →{" "}
                        {showPrice(next as number | null)}
                      </p>
                    ))}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </main>
  );
}
