"use server";

import { redirect } from "next/navigation";
import { requirePermission } from "./access";
import type { Price } from "./types";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const management = (slug: string | null) =>
  slug ? `/manage/${slug}` : "/manage";
function fail(path: string): never {
  redirect(`${path}?result=error`);
}
function text(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string"
    ? value.trim().slice(0, 250).normalize("NFC") || null
    : null;
}
function number(
  data: FormData,
  key: string,
  max: number,
  places: number,
  min: number,
  path: string,
) {
  const value = text(data, key);
  if (value === null) return null;
  if (
    !new RegExp(`^[0-9]+(?:\\.[0-9]{1,${places}})?$`).test(value) ||
    Number(value) < min ||
    Number(value) > max
  )
    fail(path);
  return value;
}
function identifier(data: FormData, key: string, path: string) {
  const value = text(data, key);
  if (value && !uuid.test(value)) fail(path);
  return value;
}
function complete(
  result: { data: unknown; error: unknown },
  path: string,
): never {
  if (result.error || !result.data) fail(path);
  redirect(`${path}?result=saved`);
}

export async function saveProduct(slug: string | null, data: FormData) {
  const db = await requirePermission("edit"),
    path = management(slug);
  const category_id = identifier(data, "category_id", path);
  const name_en = text(data, "name_en"),
    name_hi = text(data, "name_hi");
  if (!category_id || (!name_en && !name_hi)) fail(path);
  const { data: category, error } = await db
    .from("categories")
    .select("id")
    .eq("id", category_id)
    .is("archived_at", null)
    .maybeSingle();
  if (error || !category) fail(path);
  const fields = {
    category_id,
    name_en,
    name_hi,
    brand_en: text(data, "brand_en"),
    brand_hi: text(data, "brand_hi"),
  };
  if (!slug) {
    const next = "product-" + crypto.randomUUID();
    complete(
      await db
        .from("products")
        .insert({ ...fields, slug: next })
        .select("slug")
        .maybeSingle(),
      management(next),
    );
  }
  const { data: product, error: productError } = await db
    .from("products")
    .select("category_id,subcategory_id")
    .eq("slug", slug)
    .maybeSingle();
  if (productError || !product) fail(path);
  complete(
    await db
      .from("products")
      .update({
        ...fields,
        subcategory_id:
          product.category_id === category_id ? product.subcategory_id : null,
      })
      .eq("slug", slug)
      .select("slug")
      .maybeSingle(),
    path,
  );
}

export async function setProductArchived(slug: string, archived: boolean) {
  const db = await requirePermission("edit");
  complete(
    await db
      .from("products")
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq("slug", slug)
      .select("slug")
      .maybeSingle(),
    management(slug),
  );
}

export async function saveVariant(
  slug: string,
  productId: string,
  variantId: string | null,
  data: FormData,
) {
  const db = await requirePermission("edit"),
    path = management(slug);
  const size_value = number(
    data,
    "size_value",
    999999999999,
    6,
    0.000001,
    path,
  );
  const size_unit_id = identifier(data, "size_unit_id", path);
  if (Boolean(size_value) !== Boolean(size_unit_id)) fail(path);
  const fields = {
    label_en: text(data, "label_en"),
    label_hi: text(data, "label_hi"),
    size_value,
    size_unit_id,
  };
  if (variantId)
    complete(
      await db
        .from("variants")
        .update(fields)
        .eq("id", variantId)
        .eq("product_id", productId)
        .select("id")
        .maybeSingle(),
      path,
    );
  const base_unit_id = identifier(data, "base_unit_id", path);
  if (!base_unit_id) fail(path);
  complete(
    await db
      .from("variants")
      .insert({
        ...fields,
        product_id: productId,
        base_unit_id,
        code: "pack-" + crypto.randomUUID(),
      })
      .select("id")
      .maybeSingle(),
    path,
  );
}

export async function setVariantArchived(
  slug: string,
  variantId: string,
  archived: boolean,
) {
  const db = await requirePermission("edit");
  complete(
    await db
      .from("variants")
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq("id", variantId)
      .select("id")
      .maybeSingle(),
    management(slug),
  );
}

export async function saveSale(
  slug: string,
  variantId: string,
  baseUnitId: string,
  saleId: string | null,
  data: FormData,
) {
  const db = await requirePermission("edit"),
    path = management(slug);
  const base_quantity = number(
    data,
    "base_quantity",
    999999999999,
    6,
    0.000001,
    path,
  );
  if (saleId)
    complete(
      await db
        .from("variant_selling_units")
        .update({ base_quantity })
        .eq("id", saleId)
        .eq("variant_id", variantId)
        .neq("unit_id", baseUnitId)
        .select("id")
        .maybeSingle(),
      path,
    );
  const unit_id = identifier(data, "unit_id", path);
  if (!unit_id || unit_id === baseUnitId) fail(path);
  complete(
    await db
      .from("variant_selling_units")
      .insert({
        variant_id: variantId,
        base_unit_id: baseUnitId,
        unit_id,
        base_quantity,
      })
      .select("id")
      .maybeSingle(),
    path,
  );
}

export async function setSaleArchived(
  slug: string,
  saleId: string,
  archived: boolean,
) {
  const db = await requirePermission("edit");
  complete(
    await db
      .from("variant_selling_units")
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq("id", saleId)
      .select("id")
      .maybeSingle(),
    management(slug),
  );
}

export async function savePrices(
  slug: string,
  saleId: string,
  expected: Price,
  data: FormData,
) {
  const db = await requirePermission("prices");
  const path = management(slug);
  const patch: Partial<Price> = {};
  for (const key of ["mrp", "retail_price", "wholesale_price"] as const) {
    const input = number(data, key, 9999999999.99, 2, 0, path);
    const value = input === null ? null : Number(input);
    if (value !== expected[key]) patch[key] = value;
  }
  const fields = Object.keys(patch) as (keyof Price)[];
  if (!fields.length) redirect(`${path}?result=saved`);
  let update = db
    .from("unit_prices")
    .update(patch)
    .eq("variant_selling_unit_id", saleId);
  for (const key of fields) {
    const prior = expected[key];
    update = prior === null ? update.is(key, null) : update.eq(key, prior);
  }
  complete(await update.select("variant_selling_unit_id").maybeSingle(), path);
}

export async function addAlias(
  slug: string,
  productId: string,
  data: FormData,
) {
  const db = await requirePermission("edit"),
    path = management(slug);
  const alias = text(data, "alias");
  if (!alias) fail(path);
  complete(
    await db
      .from("product_aliases")
      .insert({ product_id: productId, alias })
      .select("id")
      .maybeSingle(),
    path,
  );
}

export async function archiveAlias(slug: string, id: string) {
  const db = await requirePermission("edit");
  complete(
    await db
      .from("product_aliases")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", id)
      .select("id")
      .maybeSingle(),
    management(slug),
  );
}

export async function saveUnit(data: FormData) {
  const db = await requirePermission("edit"),
    path = "/manage/units";
  const code = text(data, "code"),
    name_en = text(data, "name_en"),
    name_hi = text(data, "name_hi");
  if (!code || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(code) || !name_en || !name_hi)
    fail(path);
  complete(
    await db
      .from("selling_units")
      .insert({ code, name_en, name_hi })
      .select("id")
      .maybeSingle(),
    path,
  );
}

export async function saveCategory(id: string, data: FormData) {
  const db = await requirePermission("edit"),
    path = "/manage/categories";
  const name_en = text(data, "name_en"),
    name_hi = text(data, "name_hi");
  const order = text(data, "sort_order");
  if (!name_en || !name_hi || !order || !/^[0-9]{1,6}$/.test(order)) fail(path);
  complete(
    await db
      .from("categories")
      .update({ name_en, name_hi, sort_order: Number(order) })
      .eq("id", id)
      .select("id")
      .maybeSingle(),
    path,
  );
}
