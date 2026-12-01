import Link from "next/link";
import { readResult, requireMember } from "../_catalogue/access";
import { listCategories, localized, pageNumber } from "../_catalogue/data";
import { getLanguage, messages } from "../_catalogue/language";
import { displayName } from "../_catalogue/names";
import {
  formatMoney,
  purchaseBasis,
  variantCaption,
} from "../_catalogue/register";
import { saveRegisterForm } from "../_catalogue/register-action";
import { AmountInput, PriceForm } from "../_catalogue/register-form";
import type { PurchaseRow } from "../_catalogue/types";

export default async function Prices({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; missing?: string; page?: string }>;
}) {
  const [member, language, categories, query] = await Promise.all([
    requireMember(),
    getLanguage(),
    listCategories(),
    searchParams,
  ]);
  const t = messages[language];
  const category = categories.find(({ slug }) => slug === query.category)?.slug;
  const missing = query.missing === "1";
  const page = pageNumber(query.page);
  let rows: PurchaseRow[] = [];
  if (category) {
    const start = (page - 1) * 30;
    let request = member.db
      .from("purchase_rate_details")
      .select("*")
      .eq("category_slug", category);
    if (missing) request = request.is("amount", null);
    rows = readResult(
      await request
        .order("name_en")
        .order("variant_id")
        .range(start, start + 30),
    );
  }
  const visible = rows.slice(0, 30);
  const action = saveRegisterForm.bind(null, { language, bulk: visible });
  function pageLink(next: number) {
    return `/prices?${new URLSearchParams({ category: category ?? "", ...(missing && { missing: "1" }), page: String(next) })}`;
  }
  return (
    <main id="main" className="site-width">
      <h1>{t.bulkTitle}</h1>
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
          key={`${category}-${missing}-${page}`}
          language={language}
          action={action}
          canSave={visible.length > 0}
          moveOnEnter
        >
          {visible.length ? (
            <>
              <p className="muted">{t.bulkHelp}</p>
              <div className="price-card bulk-list purchase">
                {visible.map((row) => {
                  const label = variantCaption(row, language);
                  const basis = purchaseBasis(row);
                  return (
                    <div className="bulk-row" key={row.variant_id}>
                      <div>
                        <Link href={`/product/${row.product_slug}`}>
                          {displayName(
                            localized(row.name_en, row.name_hi)[language],
                            language,
                          )}
                        </Link>
                        {label && <p className="muted">{label}</p>}
                        {basis && <p className="muted">{basis}</p>}
                        {row.mode === "discount" && row.amount != null && (
                          <p className="muted">
                            {t.purchaseRate} {formatMoney(row.amount)}
                          </p>
                        )}
                      </div>
                      <AmountInput
                        name={row.variant_id}
                        amount={
                          row.mode === "discount"
                            ? row.discount
                            : row.direct_amount
                        }
                        label={
                          row.mode === "discount" ? t.discount : t.directAmount
                        }
                        places={row.mode === "discount" ? 4 : 2}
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
          {page > 1 && <Link href={pageLink(page - 1)}>{t.previousPage}</Link>}
          {rows.length > 30 && page < 1000 && (
            <Link href={pageLink(page + 1)}>{t.nextPage}</Link>
          )}
        </nav>
      )}
    </main>
  );
}
