import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "../../_catalogue/access";
import { setProductArchived } from "../../_catalogue/actions";
import {
  brandDefaults,
  getProduct,
  listCategories,
  listUnits,
  localized,
  productRates,
} from "../../_catalogue/data";
import { getLanguage, messages } from "../../_catalogue/language";
import { displayName } from "../../_catalogue/names";
import { variantName } from "../../_catalogue/register";
import { saveRegisterForm } from "../../_catalogue/register-action";
import {
  PriceProductLink,
  ProductEditor,
} from "../../_catalogue/register-form";

export default async function EditPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<{ variant?: string; category?: string }>;
}) {
  const [{ slug }, query, lang, categories, units, member, defaults] =
    await Promise.all([
      params,
      searchParams,
      getLanguage(),
      listCategories(),
      listUnits(),
      requireMember(),
      brandDefaults(),
    ]);
  if ((slug?.length ?? 0) > 1) notFound();
  const key = slug?.[0];
  const [product, rates] = key
    ? await Promise.all([getProduct(key), productRates(key)])
    : [null, []];
  if (key && !product) notFound();
  const adding = Boolean(product && query.variant === "new");
  const variant =
    adding || !product
      ? undefined
      : query.variant
        ? product.variants.find((item) => item.id === query.variant)
        : product.variants[0];
  if (!adding && product && query.variant && !variant) notFound();
  const rate = rates.find((item) => item.variant_id === variant?.id);
  const action = saveRegisterForm.bind(null, {
    language: lang,
    slug: key,
    product: product ?? undefined,
    variant,
    rate,
    writeProduct: !adding,
    writeVariant: true,
  });
  const t = messages[lang];
  return (
    <main id="main" className="site-width">
      {key && <PriceProductLink slug={key} language={lang} />}
      <h1>{adding ? t.addVariant : product ? t.editProduct : t.addProduct}</h1>
      {adding && product && (
        <p className="product-meta">
          {displayName(localized(product.name_en, product.name_hi)[lang], lang)}
        </p>
      )}
      {product && !adding && product.variants.length > 0 && (
        <nav className="variant-tabs" aria-label={t.packs}>
          {product.variants.length > 1 &&
            product.variants.map((item) => (
              <Link
                href={`/edit/${key}?variant=${item.id}`}
                aria-current={variant?.id === item.id ? "page" : undefined}
                key={item.id}
              >
                {variantName(item, lang)}
              </Link>
            ))}
          <Link href={`/edit/${key}?variant=new`}>＋ {t.addVariant}</Link>
        </nav>
      )}
      {!units.length && !variant ? (
        <p className="empty">{t.noUnits}</p>
      ) : (
        <ProductEditor
          key={`${key}-${variant?.id}-${adding}-${lang}`}
          action={action}
          language={lang}
          product={product ?? undefined}
          variant={variant}
          categories={categories}
          units={units}
          rate={rate}
          defaults={defaults}
          addVariant={adding}
          defaultCategory={
            categories.find((item) => item.slug === query.category)?.id
          }
        />
      )}
      {key && !adding && member.admin && (
        <details className="section archive-control">
          <summary>{t.archiveProduct}</summary>
          <p>{t.archiveHelp}</p>
          <form action={setProductArchived.bind(null, key, true)}>
            <button className="small-action" type="submit">
              {t.archive}
            </button>
          </form>
        </details>
      )}
    </main>
  );
}
