import { cache } from "react";
import { readResult, requireMember } from "./access";
import type {
  BrandDefault,
  Category,
  Product,
  ProductItem,
  PurchaseRow,
  PurchaseSummary,
  Unit,
} from "./types";

export function localized(en: string | null, hi: string | null) {
  return { en: en ?? hi ?? "", hi: hi ?? en ?? "" };
}

type CategoryRow = {
  id: string;
  slug: string;
  name_en: string;
  name_hi: string;
  sort_order: number;
  purchase_mode: "direct" | "discount";
};
function category(row: CategoryRow): Category {
  return {
    id: row.id,
    slug: row.slug,
    sortOrder: row.sort_order,
    purchaseMode: row.purchase_mode,
    name: localized(row.name_en, row.name_hi),
  };
}

type UnitRow = { id: string; code: string; name_en: string; name_hi: string };
function unit(row: UnitRow): Unit {
  return {
    id: row.id,
    code: row.code,
    name: localized(row.name_en, row.name_hi),
  };
}

export const listCategories = cache(async () => {
  const { db } = await requireMember();
  return readResult(
    await db
      .from("categories")
      .select("id,slug,name_en,name_hi,sort_order,purchase_mode")
      .is("archived_at", null)
      .order("sort_order")
      .order("id"),
  ).map(category);
});

export const listUnits = cache(async () => {
  const { db } = await requireMember();
  return readResult(
    await db
      .from("selling_units")
      .select("id,code,name_en,name_hi")
      .is("archived_at", null)
      .order("name_en"),
  ).map(unit);
});

export async function listProducts(
  query = "",
  categorySlug: string | null = null,
  page = 1,
  authorisedClient?: Awaited<ReturnType<typeof requireMember>>["db"],
  itemLimit = 40,
) {
  const db = authorisedClient ?? (await requireMember()).db;
  const terms =
    query.normalize("NFC").match(/[\p{Letter}\p{Mark}\p{Number}]+/gu) ?? [];
  if (query && !terms.length) return { items: [], more: false };
  const rows: Pick<
    Product,
    "slug" | "name_en" | "name_hi" | "brand_en" | "brand_hi"
  >[] = readResult(
    await db.rpc("search_catalogue", {
      terms: terms.slice(0, 20),
      category_slug: categorySlug,
      page_offset: (page - 1) * 40,
    }),
  );
  const listed = rows.slice(0, itemLimit);
  const summaries: (PurchaseSummary & { product_slug: string })[] =
    listed.length
      ? readResult(
          await db
            .from("purchase_rate_details")
            .select(
              "product_slug,variant_id,label_en,label_hi,size_value,size_unit,amount,quantity,unit,packing",
            )
            .in(
              "product_slug",
              listed.map((product) => product.slug),
            )
            .not("amount", "is", null)
            .order("variant_id"),
        )
      : [];
  const byProduct = new Map<string, PurchaseSummary[]>();
  for (const { product_slug, ...rate } of summaries) {
    const existing = byProduct.get(product_slug);
    if (existing) existing.push(rate);
    else byProduct.set(product_slug, [rate]);
  }
  const items: ProductItem[] = listed.map((p) => ({
    slug: p.slug,
    name: localized(p.name_en, p.name_hi),
    brand: localized(p.brand_en, p.brand_hi),
    rates: byProduct.get(p.slug) ?? [],
  }));
  return { items, more: rows.length > 40 };
}

export function pageNumber(value: unknown) {
  return typeof value === "string" && /^[1-9][0-9]{0,3}$/.test(value)
    ? Math.min(Number(value), 1000)
    : 1;
}

export const getProduct = cache(
  async (slug: string, includeArchived = false): Promise<Product | null> => {
    const { db } = await requireMember();
    let request = db
      .from("products")
      .select(
        `
    id,slug,category_id,subcategory_id,name_en,name_hi,brand_en,brand_hi,archived_at,
    category:categories!inner(id,slug,name_en,name_hi,sort_order,purchase_mode,archived_at),
    ${includeArchived ? "aliases:product_aliases(id,alias,archived_at)," : ""}
    variants(id,label_en,label_hi,size_value,size_unit_id,base_unit_id,archived_at,
      sizeUnit:selling_units!variants_size_unit_id_fkey(id,code,name_en,name_hi),
      baseUnit:selling_units!variants_base_unit_id_fkey!inner(id,code,name_en,name_hi,archived_at)
      ${
        includeArchived
          ? `,sales:variant_selling_units(id,unit_id,base_quantity,pack_slot,archived_at,
        unit:selling_units!variant_selling_units_unit_id_fkey!inner(id,code,name_en,name_hi))`
          : ""
      })

  `,
      )
      .eq("slug", slug);
    if (!includeArchived)
      request = request
        .is("archived_at", null)
        .is("category.archived_at", null)
        .is("variants.archived_at", null)
        .is("variants.baseUnit.archived_at", null);
    const { data, error } = await request.maybeSingle();
    if (error) throw new Error("Product could not be loaded");
    if (!data) return null;
    type Shape = Omit<Product, "category" | "variants"> & {
      category: CategoryRow;
      variants: (Omit<
        Product["variants"][number],
        "baseUnit" | "sizeUnit" | "sales"
      > & {
        baseUnit: UnitRow;
        sizeUnit: UnitRow | null;
        sales?: (Omit<Product["variants"][number]["sales"][number], "unit"> & {
          unit: UnitRow;
        })[];
      })[];
    };
    const row = data as unknown as Shape;
    if (!includeArchived && row.subcategory_id) {
      const { data: sub, error: subError } = await db
        .from("subcategories")
        .select("id")
        .eq("id", row.subcategory_id)
        .is("archived_at", null)
        .maybeSingle();
      if (subError) throw new Error("Subcategory could not be loaded");
      if (!sub) return null;
    }
    return {
      ...row,
      category: category(row.category),
      aliases: includeArchived ? row.aliases : [],
      variants: row.variants.map((v) => ({
        ...v,
        baseUnit: unit(v.baseUnit),
        sizeUnit: v.sizeUnit ? unit(v.sizeUnit) : null,
        sales: includeArchived
          ? (v.sales ?? []).map((s) => ({ ...s, unit: unit(s.unit) }))
          : [],
      })),
    };
  },
);

export const productRates = cache(async (slug: string) => {
  const { db } = await requireMember();
  const rows: PurchaseRow[] = readResult(
    await db
      .from("purchase_rate_details")
      .select("*")
      .eq("product_slug", slug)
      .order("variant_id"),
  );
  return rows;
});

export const brandDefaults = cache(async () => {
  const { db } = await requireMember();
  const rows: BrandDefault[] = readResult(
    await db
      .from("brand_purchase_defaults")
      .select("brand,brand_key,discount")
      .order("brand_key"),
  );
  return rows;
});

export async function catalogueCounts() {
  const { db } = await requireMember();
  const value: { products: number; variants: number } = readResult(
    await db.rpc("catalogue_counts").single(),
  );
  return value;
}
