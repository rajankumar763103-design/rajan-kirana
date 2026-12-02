import Link from "next/link";
import { notFound } from "next/navigation";
import {
  brandDefaults,
  getProduct,
  listUnits,
  localized,
  productRates,
} from "../../_catalogue/data";
import { getLanguage, messages } from "../../_catalogue/language";
import { displayName } from "../../_catalogue/names";
import { variantName } from "../../_catalogue/register";
import { saveRegisterForm } from "../../_catalogue/register-action";
import {
  PriceForm,
  PriceProductLink,
  PurchaseFields,
} from "../../_catalogue/register-form";

export default async function QuickRates({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ variant?: string }>;
}) {
  const [{ slug }, { variant: id }, language, units, defaults] =
    await Promise.all([
      params,
      searchParams,
      getLanguage(),
      listUnits(),
      brandDefaults(),
    ]);
  const [product, rates] = await Promise.all([
    getProduct(slug),
    productRates(slug),
  ]);
  if (!product) notFound();
  const variant = id
    ? product.variants.find((item) => item.id === id)
    : product.variants[0];
  if (id && !variant) notFound();
  const rate = rates.find((item) => item.variant_id === variant?.id);
  const brands = [product.brand_en, product.brand_hi].map((value) =>
    value?.trim().normalize("NFC").toLowerCase(),
  );
  const discount = defaults.find((item) =>
    brands.includes(item.brand_key),
  )?.discount;
  const t = messages[language];
  const action = saveRegisterForm.bind(null, {
    language,
    slug,
    variantId: variant?.id,
    rate,
  });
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
      {product.variants.length > 1 && (
        <nav className="variant-tabs" aria-label={t.packs}>
          {product.variants.map((item) => (
            <Link
              href={`/prices/${slug}?variant=${item.id}`}
              key={item.id}
              aria-current={variant?.id === item.id ? "page" : undefined}
            >
              {variantName(item, language)}
            </Link>
          ))}
        </nav>
      )}
      {variant ? (
        <PriceForm key={variant.id} action={action} language={language}>
          <PurchaseFields
            rate={rate}
            units={units}
            language={language}
            defaultDiscount={discount}
            defaultMode={product.category.purchaseMode}
            compact
          />
        </PriceForm>
      ) : (
        <p className="empty">{t.noPacks}</p>
      )}
    </main>
  );
}
