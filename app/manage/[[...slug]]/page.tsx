import Link from "next/link";
import { notFound } from "next/navigation";
import { readResult, requireMember } from "../../_catalogue/access";
import {
  addAlias,
  archiveAlias,
  saveCategory,
  savePrices,
  saveProduct,
  saveSale,
  saveUnit,
  saveVariant,
  setProductArchived,
  setSaleArchived,
  setVariantArchived,
} from "../../_catalogue/actions";
import {
  getProduct,
  listCategories,
  listUnits,
  localized,
} from "../../_catalogue/data";
import { getLanguage, messages } from "../../_catalogue/language";
import type { Language, Unit, Variant } from "../../_catalogue/types";

function Field({
  name,
  label,
  value,
  step,
  required = false,
}: {
  name: string;
  label: string;
  value?: string | number | null;
  step?: "0.01" | "0.000001" | "1";
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={step ? "number" : "text"}
        step={step}
        min={step ? "0" : undefined}
        maxLength={250}
        defaultValue={value ?? ""}
        required={required}
      />
    </label>
  );
}

function UnitField({
  units,
  label,
  name,
  language,
  value,
  required = false,
}: {
  units: Unit[];
  label: string;
  name: string;
  language: Language;
  value?: string | null;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value ?? ""} required={required}>
        <option value="">—</option>
        {units.map((unit) => (
          <option key={unit.id} value={unit.id}>
            {unit.name[language]}
          </option>
        ))}
      </select>
    </label>
  );
}

function PackFields({
  variant,
  units,
  language,
}: {
  variant?: Variant;
  units: Unit[];
  language: Language;
}) {
  const t = messages[language];
  return (
    <>
      <Field name="label_en" label={t.packEn} value={variant?.label_en} />
      <Field name="label_hi" label={t.packHi} value={variant?.label_hi} />
      <Field
        name="size_value"
        label={t.size}
        value={variant?.size_value}
        step="0.000001"
      />
      <UnitField
        name="size_unit_id"
        label={t.sizeUnit}
        units={units}
        language={language}
        value={variant?.size_unit_id}
      />
      {variant ? (
        <p>
          {t.baseUnit} · {variant.baseUnit.name[language]}
        </p>
      ) : (
        <UnitField
          name="base_unit_id"
          label={t.baseUnit}
          units={units}
          language={language}
          required
        />
      )}
    </>
  );
}

type Props = {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<{ result?: string }>;
};
export default async function ManagePage({ params, searchParams }: Props) {
  const [{ slug }, query, language, member] = await Promise.all([
    params,
    searchParams,
    getLanguage(),
    requireMember(),
  ]);
  if ((slug?.length ?? 0) > 1) notFound();
  const key = slug?.[0];
  if (
    !key || ["units", "categories", "archived"].includes(key)
      ? !member.edit
      : !member.edit && !member.prices
  )
    notFound();
  const t = messages[language];
  const feedback =
    query.result === "saved" ? (
      <p role="status">{t.saved}</p>
    ) : query.result === "error" ? (
      <p role="alert">{t.saveError}</p>
    ) : null;
  const save = (
    <button className="auth-button" type="submit">
      {t.save}
    </button>
  );

  if (key === "units" || key === "categories" || key === "archived") {
    const archived =
      key === "archived"
        ? readResult(
            await member.db
              .from("products")
              .select("slug,name_en,name_hi")
              .not("archived_at", "is", null)
              .order("archived_at", { ascending: false })
              .limit(100),
          )
        : [];
    return (
      <main id="main" className="site-width">
        <Link className="back-link" href="/">
          {t.catalogue}
        </Link>
        <h1>
          {key === "units"
            ? t.manageUnits
            : key === "categories"
              ? t.manageCategories
              : t.archivedProducts}
        </h1>
        {feedback}
        {key === "units" && (
          <form className="auth-form pack" action={saveUnit}>
            <Field name="code" label={t.unitCode} required />
            <Field name="name_en" label={t.nameEn} required />
            <Field name="name_hi" label={t.nameHi} required />
            {save}
          </form>
        )}
        {key === "categories" &&
          (await listCategories()).map((category) => (
            <details key={category.id} className="pack section">
              <summary>{category.name[language]}</summary>
              <form
                className="auth-form"
                action={saveCategory.bind(null, category.id)}
              >
                <Field
                  name="name_en"
                  label={t.nameEn}
                  value={category.name.en}
                  required
                />
                <Field
                  name="name_hi"
                  label={t.nameHi}
                  value={category.name.hi}
                  required
                />
                <Field
                  name="sort_order"
                  label={t.sortOrder}
                  value={category.sortOrder}
                  step="1"
                  required
                />
                {save}
              </form>
            </details>
          ))}
        {key === "archived" && (
          <ul className="product-list section">
            {archived.map((row) => (
              <li key={row.slug}>
                <Link className="product-row" href={`/manage/${row.slug}`}>
                  {localized(row.name_en, row.name_hi)[language]}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    );
  }

  const [product, categories, units] = await Promise.all([
    key ? getProduct(key, member.edit) : null,
    member.edit ? listCategories() : [],
    member.edit ? listUnits() : [],
  ]);
  if (key && !product) notFound();
  return (
    <main id="main" className="site-width">
      <Link
        className="back-link"
        href={
          product && !product.archived_at ? `/product/${product.slug}` : "/"
        }
      >
        {t.back}
      </Link>
      <h1>
        {product
          ? localized(product.name_en, product.name_hi)[language]
          : t.addProduct}
      </h1>
      {feedback}
      {member.edit && (
        <form
          className="auth-form pack"
          action={saveProduct.bind(null, product?.slug ?? null)}
        >
          <Field name="name_en" label={t.nameEn} value={product?.name_en} />
          <Field name="name_hi" label={t.nameHi} value={product?.name_hi} />
          <Field name="brand_en" label={t.brandEn} value={product?.brand_en} />
          <Field name="brand_hi" label={t.brandHi} value={product?.brand_hi} />
          <label>
            {t.categories}
            <select
              name="category_id"
              defaultValue={product?.category_id ?? ""}
              required
            >
              <option value="">—</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name[language]}
                </option>
              ))}
            </select>
          </label>
          {save}
        </form>
      )}
      {member.edit && (
        <nav className="catalogue-links" aria-label={t.editProduct}>
          <Link href="/manage/units">{t.manageUnits}</Link>
          <Link href="/manage/archived">{t.archivedProducts}</Link>
        </nav>
      )}
      {product && (
        <>
          {member.edit && (
            <>
              <details className="pack section">
                <summary>{t.alias}</summary>
                <ul>
                  {product.aliases
                    .filter((a) => !a.archived_at)
                    .map((a) => (
                      <li className="section-heading" key={a.id}>
                        {a.alias}
                        <form
                          action={archiveAlias.bind(null, product.slug, a.id)}
                        >
                          <button className="language-button">
                            {t.archive}
                          </button>
                        </form>
                      </li>
                    ))}
                </ul>
                <form
                  className="auth-form"
                  action={addAlias.bind(null, product.slug, product.id)}
                >
                  <Field name="alias" label={t.alias} required />
                  {save}
                </form>
              </details>
              <details className="pack section">
                <summary>
                  {product.archived_at ? t.restore : t.archiveProduct}
                </summary>
                <p>{t.archiveHelp}</p>
                <form
                  action={setProductArchived.bind(
                    null,
                    product.slug,
                    !product.archived_at,
                  )}
                >
                  <button className="language-button">
                    {product.archived_at ? t.restore : t.archiveProduct}
                  </button>
                </form>
              </details>
            </>
          )}
          <section className="section" aria-labelledby="edit-packs">
            <h2 id="edit-packs">{t.packs}</h2>
            <div className="pack-list">
              {product.variants.map((variant) => (
                <details className="pack" key={variant.id}>
                  <summary>
                    {localized(variant.label_en, variant.label_hi)[language] ||
                      variant.baseUnit.name[language]}{" "}
                    {variant.size_value ?? ""}{" "}
                    {variant.sizeUnit?.name[language] ?? ""}{" "}
                    {variant.archived_at && t.archived}
                  </summary>
                  {member.edit && (
                    <>
                      <form
                        className="auth-form"
                        action={saveVariant.bind(
                          null,
                          product.slug,
                          product.id,
                          variant.id,
                        )}
                      >
                        <PackFields
                          language={language}
                          units={units}
                          variant={variant}
                        />
                        {save}
                      </form>
                      <form
                        className="section"
                        action={setVariantArchived.bind(
                          null,
                          product.slug,
                          variant.id,
                          !variant.archived_at,
                        )}
                      >
                        <button className="language-button">
                          {variant.archived_at ? t.restore : t.archivePack}
                        </button>
                      </form>
                    </>
                  )}
                  {variant.sales.map((sale) => (
                    <div className="sale-panel" key={sale.id}>
                      <h3>
                        {sale.unit.name[language]}{" "}
                        {sale.archived_at && t.archived}
                      </h3>
                      {member.prices && sale.price && (
                        <form
                          className="auth-form"
                          action={savePrices.bind(
                            null,
                            product.slug,
                            sale.id,
                            sale.price,
                          )}
                        >
                          <Field
                            name="mrp"
                            label={t.mrp}
                            step="0.01"
                            value={sale.price.mrp}
                          />
                          <Field
                            name="retail_price"
                            label={t.retail}
                            step="0.01"
                            value={sale.price.retail_price}
                          />
                          <Field
                            name="wholesale_price"
                            label={t.wholesale}
                            step="0.01"
                            value={sale.price.wholesale_price}
                          />
                          {save}
                        </form>
                      )}
                      {member.edit && sale.unit_id !== variant.base_unit_id && (
                        <>
                          <form
                            className="auth-form"
                            action={saveSale.bind(
                              null,
                              product.slug,
                              variant.id,
                              variant.base_unit_id,
                              sale.id,
                            )}
                          >
                            <Field
                              name="base_quantity"
                              label={t.conversion}
                              step="0.000001"
                              value={sale.base_quantity}
                            />
                            {save}
                          </form>
                          <form
                            className="section"
                            action={setSaleArchived.bind(
                              null,
                              product.slug,
                              sale.id,
                              !sale.archived_at,
                            )}
                          >
                            <button className="language-button">
                              {sale.archived_at ? t.restore : t.archiveUnit}
                            </button>
                          </form>
                        </>
                      )}
                    </div>
                  ))}
                  {member.edit && (
                    <details className="section">
                      <summary>{t.addSale}</summary>
                      <form
                        className="auth-form"
                        action={saveSale.bind(
                          null,
                          product.slug,
                          variant.id,
                          variant.base_unit_id,
                          null,
                        )}
                      >
                        <UnitField
                          name="unit_id"
                          label={t.saleUnit}
                          units={units.filter(
                            (unit) =>
                              !variant.sales.some((s) => s.unit_id === unit.id),
                          )}
                          language={language}
                          required
                        />
                        <Field
                          name="base_quantity"
                          label={t.conversion}
                          step="0.000001"
                        />
                        {save}
                      </form>
                    </details>
                  )}
                </details>
              ))}
              {member.edit && (
                <details className="pack">
                  <summary>{t.addPack}</summary>
                  <form
                    className="auth-form"
                    action={saveVariant.bind(
                      null,
                      product.slug,
                      product.id,
                      null,
                    )}
                  >
                    <PackFields units={units} language={language} />
                    {save}
                  </form>
                </details>
              )}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
