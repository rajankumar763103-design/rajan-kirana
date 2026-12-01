import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "../../_catalogue/access";
import { setProductArchived } from "../../_catalogue/actions";
import {
  getProduct,
  listCategories,
  listUnits,
  localized,
} from "../../_catalogue/data";
import { getLanguage, messages } from "../../_catalogue/language";
import { displayName } from "../../_catalogue/names";
import {
  canonicalSales,
  variantName,
  wholesaleSales,
} from "../../_catalogue/register";
import { saveRegisterForm } from "../../_catalogue/register-action";
import type { PriceSlot } from "../../_catalogue/register-action";
import {
  PriceProductLink,
  ProductEditor,
} from "../../_catalogue/register-form";
import { requireMember } from "../../_catalogue/access";

export default async function EditPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<{ variant?: string; category?: string }>;
}) {
  await requirePermission("edit");
  const [{ slug }, query, lang, categories, units, member] = await Promise.all([
    params,
    searchParams,
    getLanguage(),
    listCategories(),
    listUnits(),
    requireMember(),
  ]);
  if ((slug?.length ?? 0) > 1) notFound();
  const key = slug?.[0];
  const product = key ? ((await getProduct(key)) ?? undefined) : undefined;
  if (key && !product) notFound();
  const adding = Boolean(product && query.variant === "new");
  const variant =
    adding || !product
      ? undefined
      : query.variant
        ? product.variants.find((item) => item.id === query.variant)
        : product.variants[0];
  if (!adding && product && query.variant && !variant) notFound();
  const sorted = variant
    ? canonicalSales(variant.sales, variant.base_unit_id)
    : [];
  const slots: PriceSlot[] = [
    ...(["mrp", "retail_price"] as const).map((kind) => ({
      key: kind,
      kind,
      sale: sorted.find((sale) => sale.price?.[kind] != null),
      editableUnit: true,
    })),
    ...(variant
      ? wholesaleSales(variant, false).map((sale) => ({
          key: sale.id,
          kind: "wholesale_price" as const,
          sale,
          editableUnit: true,
        }))
      : []),
  ];
  const action = saveRegisterForm.bind(null, {
    language: lang,
    slug: key,
    product: product && {
      id: product.id,
      slug: product.slug,
      category_id: product.category_id,
      name_en: product.name_en,
      name_hi: product.name_hi,
    },
    variant: variant && {
      id: variant.id,
      size_value: variant.size_value,
      size_unit_id: variant.size_unit_id,
      label_en: variant.label_en,
      label_hi: variant.label_hi,
    },
    writeProduct: !adding,
    writeVariant: true,
    slots,
    newWholesale: true,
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
          product={product}
          variant={variant}
          categories={categories}
          units={units}
          slots={slots}
          canPrice={member.prices}
          addVariant={adding}
          defaultCategory={
            categories.find((item) => item.slug === query.category)?.id
          }
        />
      )}
      {key && !adding && (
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
