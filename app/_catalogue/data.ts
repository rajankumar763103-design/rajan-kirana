import { cache } from "react";
import { readResult, requireMember } from "./access";
import type { Category, Product, ProductItem, Unit } from "./types";

export function localized(en: string | null, hi: string | null) {
  return { en: en ?? hi ?? "", hi: hi ?? en ?? "" };
}

type CategoryRow = {
  id: string;
  slug: string;
  name_en: string;
  name_hi: string;
  sort_order: number;
};
function category(row: CategoryRow): Category {
  return {
    id: row.id,
    slug: row.slug,
    sortOrder: row.sort_order,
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
      .select("id,slug,name_en,name_hi,sort_order")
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
  const items: ProductItem[] = rows.slice(0, 40).map((p) => ({
    slug: p.slug,
    name: localized(p.name_en, p.name_hi),
    brand: localized(p.brand_en, p.brand_hi),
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
    category:categories!inner(id,slug,name_en,name_hi,sort_order,archived_at),
    aliases:product_aliases(id,alias,archived_at),
    variants(id,label_en,label_hi,size_value,size_unit_id,base_unit_id,archived_at,
      sizeUnit:selling_units!variants_size_unit_id_fkey(id,code,name_en,name_hi),
      baseUnit:selling_units!variants_base_unit_id_fkey!inner(id,code,name_en,name_hi,archived_at),
      sales:variant_selling_units(id,unit_id,base_quantity,archived_at,
        pack_slot,packing_quantity,packing_unit_id,packing_explicit,
        packingUnit:selling_units!variant_selling_units_packing_unit_id_fkey(id,code,name_en,name_hi),
        unit:selling_units!variant_selling_units_unit_id_fkey!inner(id,code,name_en,name_hi,archived_at),
        price:unit_prices(mrp,retail_price,wholesale_price)))
  `,
      )
      .eq("slug", slug);
    if (!includeArchived)
      request = request
        .is("archived_at", null)
        .is("category.archived_at", null)
        .is("variants.archived_at", null)
        .is("variants.baseUnit.archived_at", null)
        .is("variants.sales.archived_at", null)
        .is("variants.sales.unit.archived_at", null)
        .is("aliases.archived_at", null);
    const { data, error } = await request.maybeSingle();
    if (error) throw new Error("Product could not be loaded");
    if (!data) return null;
    if (!includeArchived && data.subcategory_id) {
      const { data: sub, error: subError } = await db
        .from("subcategories")
        .select("id")
        .eq("id", data.subcategory_id)
        .is("archived_at", null)
        .maybeSingle();
      if (subError) throw new Error("Subcategory could not be loaded");
      if (!sub) return null;
    }
    type Shape = Omit<Product, "category" | "variants"> & {
      category: CategoryRow;
      variants: (Omit<
        Product["variants"][number],
        "baseUnit" | "sizeUnit" | "sales"
      > & {
        baseUnit: UnitRow;
        sizeUnit: UnitRow | null;
        sales: (Omit<
          Product["variants"][number]["sales"][number],
          "unit" | "packingUnit"
        > & {
          unit: UnitRow;
          packingUnit: UnitRow | null;
        })[];
      })[];
    };
    const row = data as unknown as Shape;
    return {
      ...row,
      category: category(row.category),
      variants: row.variants.map((v) => ({
        ...v,
        baseUnit: unit(v.baseUnit),
        sizeUnit: v.sizeUnit ? unit(v.sizeUnit) : null,
        sales: v.sales.map((s) => ({
          ...s,
          unit: unit(s.unit),
          packingUnit: s.packingUnit ? unit(s.packingUnit) : null,
        })),
      })),
    };
  },
);

export async function priceHistory(slug: string) {
  const { db, history } = await requireMember();
  if (!history) return [];
  const product = await getProduct(slug, true);
  const saleIds =
    product?.variants.flatMap((v) => v.sales.map((s) => s.id)) ?? [];
  if (!saleIds.length) return [];
  return readResult(
    await db
      .from("price_history")
      .select(
        "id,variant_selling_unit_id,changed_at,previous_mrp,new_mrp,previous_retail_price,new_retail_price,previous_wholesale_price,new_wholesale_price",
      )
      .in("variant_selling_unit_id", saleIds)
      .order("id", { ascending: false })
      .limit(20),
  );
}

export async function catalogueCounts() {
  const { db } = await requireMember();
  const value: { products: number; variants: number } = readResult(
    await db.rpc("catalogue_counts").single(),
  );
  return value;
}
