import Link from "next/link";
import { readResult, requireMember } from "../_catalogue/access";
import { listCategories, localized, pageNumber } from "../_catalogue/data";
import { getLanguage, messages } from "../_catalogue/language";
import { displayName } from "../_catalogue/names";
import { kindClass, priceKinds, priceLabel } from "../_catalogue/register";
import type { PriceKind } from "../_catalogue/register";
import { saveRegisterForm } from "../_catalogue/register-action";
import { AmountInput, PriceForm } from "../_catalogue/register-form";

type Row = {
  variant_id: string;
  product_slug: string;
  name_en: string | null;
  name_hi: string | null;
  label_en: string | null;
  label_hi: string | null;
  size_value: number | null;
  size_unit: string | null;
  sale_id: string;
  unit_id: string;
  unit_name: string;
  amount: number | null;
  packing_quantity: number | null;
  packing_unit: string | null;
};

export default async function Prices({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string;
    kind?: string;
    missing?: string;
    page?: string;
  }>;
}) {
  const [member, language, categories, query] = await Promise.all([
    requireMember(),
    getLanguage(),
    listCategories(),
    searchParams,
  ]);
  const t = messages[language];
  const category = categories.find(({ slug }) => slug === query.category)?.slug;
  const kind =
    priceKinds.find((kind): kind is PriceKind => kind === query.kind) ??
    "retail_price";
  const missing = query.missing === "1";
  const page = pageNumber(query.page);
  const rows: Row[] =
    category && member.prices
      ? readResult(
          await member.db.rpc("shop_price_page", {
            category_slug: category,
            price_kind: kind,
            only_missing: missing,
            page_offset: (page - 1) * 30,
          }),
        )
      : [];
  const visible = rows.slice(0, 30);
  const action = saveRegisterForm.bind(null, {
    language,
    slots: visible.map((row) => ({
      key: row.sale_id,
      kind,
      variantId: row.variant_id,
      sale: { id: row.sale_id, unit_id: row.unit_id },
      amount: row.amount,
    })),
  });
  function pageLink(next: number) {
    return `/prices?${new URLSearchParams({
      category: category ?? "",
      kind,
      ...(missing && { missing: "1" }),
      page: String(next),
    })}`;
  }

  return (
    <main id="main" className="site-width">
      <h1>{t.bulkTitle}</h1>
      {!member.prices ? (
        <p className="empty">{t.priceAccess}</p>
      ) : (
        <>
          <form method="get" className="price-filters">
            <label>
              {t.category}
              <select name="category" defaultValue={category ?? ""} required>
                <option value="">{t.chooseCategory}</option>
                {categories.map((item) => (
                  <option key={item.id} value={item.slug}>
                    {item.name[language]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t.prices}
              <select name="kind" defaultValue={kind}>
                {priceKinds.map((kind) => (
                  <option key={kind} value={kind}>
                    {priceLabel(kind, language)}
                  </option>
                ))}
              </select>
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                name="missing"
                value="1"
                defaultChecked={missing}
              />
              {t.onlyMissing}
            </label>
            <button className="primary-button" type="submit">
              {t.applyFilters}
            </button>
          </form>
          {category && (
            <PriceForm
              key={`${category}-${kind}-${missing}-${page}`}
              language={language}
              action={action}
              canSave={visible.length > 0}
              moveOnEnter
            >
              {visible.length ? (
                <>
                  <p className="muted">{t.missingHelp}</p>
                  <div className={`price-card bulk-list ${kindClass[kind]}`}>
                    {visible.map((row) => {
                      const pack = [
                        localized(row.label_en, row.label_hi)[language],
                        row.size_value != null &&
                          row.size_unit &&
                          `${row.size_value} ${row.size_unit}`,
                      ]
                        .filter(Boolean)
                        .join(" · ");
                      const unit =
                        row.packing_quantity != null && row.packing_unit
                          ? `${row.packing_quantity} ${row.packing_unit} ${row.unit_name}`
                          : row.unit_name;
                      return (
                        <div className="bulk-row" key={row.sale_id}>
                          <div>
                            <Link href={`/product/${row.product_slug}`}>
                              {displayName(
                                localized(row.name_en, row.name_hi)[language],
                                language,
                              )}
                            </Link>
                            {pack && <p className="muted">{pack}</p>}
                          </div>
                          <AmountInput
                            name={`${row.sale_id}.amount`}
                            amount={row.amount}
                            label={`₹ / ${unit}`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="empty">{t.noPriceRows}</p>
              )}
            </PriceForm>
          )}
          {category && (page > 1 || rows.length > 30) && (
            <nav className="catalogue-links" aria-label={t.prices}>
              {page > 1 && (
                <Link href={pageLink(page - 1)}>{t.previousPage}</Link>
              )}
              {rows.length > 30 && page < 1000 && (
                <Link href={pageLink(page + 1)}>{t.nextPage}</Link>
              )}
            </nav>
          )}
        </>
      )}
    </main>
  );
}
