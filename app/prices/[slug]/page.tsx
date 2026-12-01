import { notFound } from "next/navigation";
import { requirePermission } from "../../_catalogue/access";
import { getProduct, localized } from "../../_catalogue/data";
import { getLanguage, messages } from "../../_catalogue/language";
import { displayName } from "../../_catalogue/names";
import {
  canonicalSales,
  kindClass,
  priceKinds,
  priceLabel,
  saleLabel,
  variantName,
  wholesaleSales,
} from "../../_catalogue/register";
import { saveRegisterForm } from "../../_catalogue/register-action";
import type { PriceSlot } from "../../_catalogue/register-action";
import {
  AmountInput,
  PriceForm,
  PriceProductLink,
} from "../../_catalogue/register-form";

export default async function QuickPrices({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await requirePermission("prices");
  const [{ slug }, language] = await Promise.all([params, getLanguage()]);
  const product = await getProduct(slug);
  if (!product) notFound();
  const t = messages[language];
  const groups = product.variants.map((variant) => {
    const sales = canonicalSales(variant.sales, variant.base_unit_id);
    const groups = priceKinds.map((kind) => ({
      kind,
      sales:
        kind === "wholesale_price"
          ? wholesaleSales(variant, true)
          : [
              sales.find((sale) => sale.price?.[kind] != null) ??
                sales.find(
                  (sale) =>
                    sale.unit_id === variant.base_unit_id && !sale.pack_slot,
                ),
            ].filter((sale) => sale !== undefined),
    }));
    return { variant, groups };
  });
  const slots: PriceSlot[] = groups.flatMap(({ variant, groups }) =>
    groups.flatMap(({ kind, sales }) =>
      sales.map((sale) => ({
        key: `${sale.id}-${kind}`,
        kind,
        sale,
        variantId: variant.id,
      })),
    ),
  );
  const action = saveRegisterForm.bind(null, { language, slug, slots });
  return (
    <main id="main" className="site-width">
      <PriceProductLink slug={slug} language={language} />
      <h1>{t.quickPrice}</h1>
      <p className="product-meta">
        {displayName(
          localized(product.name_en, product.name_hi)[language],
          language,
        )}
      </p>
      {slots.length ? (
        <PriceForm action={action} language={language}>
          <p className="muted">{t.missingHelp}</p>
          {groups.map(({ variant, groups }) => (
            <section className="pack edit-prices" key={variant.id}>
              <h2>{variantName(variant, language)}</h2>
              {groups
                .filter(({ sales }) => sales.length)
                .map(({ kind, sales }) => (
                  <section
                    className={`price-card ${kindClass[kind]}`}
                    key={kind}
                  >
                    <h3>{priceLabel(kind, language)}</h3>
                    <div className="price-form-grid">
                      {sales.map((sale) => (
                        <AmountInput
                          key={sale.id}
                          name={`${sale.id}-${kind}.amount`}
                          amount={sale.price?.[kind]}
                          label={saleLabel(sale, variant, kind)}
                        />
                      ))}
                    </div>
                  </section>
                ))}
            </section>
          ))}
        </PriceForm>
      ) : (
        <p className="empty">{t.noPacks}</p>
      )}
    </main>
  );
}
