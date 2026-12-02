"use server";

import { revalidatePath } from "next/cache";
import { requireMember, requirePermission } from "./access";
import type { Language, Product, PurchaseRow, Variant } from "./types";

export type SaveState = {
  status: "idle" | "saved" | "invalid" | "conflict" | "error";
  slug?: string;
};
type Model = {
  language: Language;
  slug?: string;
  product?: Pick<
    Product,
    "id" | "category_id" | "name_en" | "name_hi" | "brand_en" | "brand_hi"
  >;
  writeProduct?: boolean;
  variant?: Pick<
    Variant,
    "id" | "label_en" | "label_hi" | "size_value" | "size_unit_id"
  >;
  writeVariant?: boolean;
  rate?: PurchaseRow;
  variantId?: string;
  bulk?: PurchaseRow[];
};
type Read = (name: string) => string | null;

function field(data: FormData, name: string) {
  const value = data.get(name);
  return typeof value === "string"
    ? value.trim().normalize("NFC") || null
    : null;
}

function decimal(
  value: string | null,
  places = 2,
  max = 9999999999.99,
  positive = false,
) {
  if (value === null) return null;
  if (
    !new RegExp(`^[0-9]+(?:\\.[0-9]{1,${places}})?$`).test(value) ||
    Number(value) > max ||
    (positive && Number(value) <= 0)
  )
    throw new Error("Invalid number");
  return value;
}

function catalogueChanges(model: Model, read: Read) {
  const { product, variant, language } = model;
  const catalogue: Record<string, unknown> = {
    productId: product?.id,
    variantId: variant?.id,
  };
  if (model.writeProduct) {
    const name = read("name");
    const alternate = read("alternate");
    const categoryId = read("category");
    const original = language === "en" ? product?.name_en : product?.name_hi;
    const fallback = language === "en" ? product?.name_hi : product?.name_en;
    const entered = !original && name === fallback ? null : name;
    const nameEn = language === "en" ? entered : alternate;
    const nameHi = language === "hi" ? entered : alternate;
    const brand = read("brand");
    const brandLang = product?.brand_en
      ? "en"
      : product?.brand_hi
        ? "hi"
        : language;
    const oldBrand =
      (brandLang === "en" ? product?.brand_en : product?.brand_hi) ?? null;
    if (
      !categoryId ||
      !name ||
      (!nameEn && !nameHi) ||
      Math.max(name.length, alternate?.length ?? 0) > 250 ||
      (brand?.length ?? 0) > 120
    )
      throw new Error("Invalid product");
    if (
      !product ||
      nameEn !== product.name_en ||
      nameHi !== product.name_hi ||
      categoryId !== product.category_id ||
      brand !== oldBrand
    ) {
      catalogue.product = {
        nameEn,
        nameHi,
        categoryId,
        expectedNameEn: product?.name_en,
        expectedNameHi: product?.name_hi,
        expectedCategoryId: product?.category_id,
        ...(brand !== oldBrand &&
          (brandLang === "en"
            ? { brandEn: brand, expectedBrandEn: oldBrand }
            : { brandHi: brand, expectedBrandHi: oldBrand })),
      };
    }
  }
  if (model.writeVariant) {
    const size = decimal(read("size"), 6, 999999999999, true);
    const sizeUnitId = size === null ? null : read("sizeUnit");
    const baseUnitId = read("baseUnit");
    const label = read("variantLabel");
    if (
      (size && !sizeUnitId) ||
      (!variant && !baseUnitId) ||
      (label?.length ?? 0) > 250
    )
      throw new Error("Invalid variant");
    if (
      !variant ||
      (size === null ? null : Number(size)) !== variant.size_value ||
      sizeUnitId !== variant.size_unit_id ||
      label !== (language === "en" ? variant.label_en : variant.label_hi)
    ) {
      catalogue.variant = {
        size,
        sizeUnitId,
        baseUnitId,
        labelEn: language === "en" ? label : variant?.label_en,
        labelHi: language === "hi" ? label : variant?.label_hi,
        expectedLabelEn: variant?.label_en,
        expectedLabelHi: variant?.label_hi,
        expectedSize: variant?.size_value,
        expectedSizeUnitId: variant?.size_unit_id,
      };
    }
  }
  return "product" in catalogue || "variant" in catalogue
    ? catalogue
    : undefined;
}

function purchaseChange(model: Model, read: Read) {
  const current = model.rate;
  const mode = read("mode");
  if (!mode) return null;
  const directAmount =
    mode === "direct" ? decimal(read("purchaseAmount")) : null;
  const mrp = mode === "discount" ? decimal(read("purchaseMrp")) : null;
  const discount =
    mode === "discount" ? decimal(read("discount"), 4, 100) : null;
  const quantity = decimal(read("quantity"), 6, 999999999999, true);
  const quantityUnitId = quantity ? read("quantityUnit") : null;
  const packingId = read("packing");
  const mahajan = read("mahajan");
  // A brand default alone is a suggestion. A product can be saved while its MRP is unknown.
  if (
    !current?.mode &&
    [directAmount, mrp, quantity, packingId, mahajan].every(
      (value) => value === null,
    )
  )
    return null;
  if (
    (quantity && !quantityUnitId) ||
    (mahajan?.length ?? 0) > 150 ||
    (mode === "direct"
      ? directAmount === null
      : mrp === null || discount === null)
  )
    throw new Error("Invalid purchase rate");
  const values = {
    mode,
    directAmount,
    mrp,
    discount,
    quantity,
    quantityUnitId,
    packingId,
    mahajan,
  };
  const original = {
    mode: current?.mode,
    directAmount: current?.direct_amount,
    mrp: current?.mrp,
    discount: current?.discount,
    quantity: current?.quantity,
    quantityUnitId: current?.quantity_unit_id,
    packingId: current?.packing_id,
    mahajan: current?.mahajan,
  };
  const numeric = ["directAmount", "mrp", "discount", "quantity"];
  const patch = Object.fromEntries(
    Object.entries(values).filter(
      ([key, value]) =>
        (value !== null && numeric.includes(key) ? Number(value) : value) !==
        original[key as keyof typeof original],
    ),
  );
  if (current?.mode && !Object.keys(patch).length) return null;
  return {
    variantId: model.variantId ?? model.variant?.id,
    expected: current?.updated_at,
    ...(current?.mode ? patch : values),
  };
}

function bulkChanges(rows: PurchaseRow[], read: Read) {
  return rows.flatMap((row) => {
    const isDiscount = row.mode === "discount";
    const amount = decimal(
      read(row.variant_id),
      isDiscount ? 4 : 2,
      isDiscount ? 100 : undefined,
    );
    if (
      amount === null ||
      Number(amount) === (isDiscount ? row.discount : row.direct_amount)
    )
      return [];
    return [
      {
        variantId: row.variant_id,
        expected: row.updated_at,
        mode: row.mode ?? "direct",
        ...(isDiscount ? { discount: amount } : { directAmount: amount }),
      },
    ];
  });
}

export async function saveRegisterForm(
  model: Model,
  _previous: SaveState,
  data: FormData,
): Promise<SaveState> {
  const { db } = await requireMember();
  const read = (name: string) => field(data, name);
  let entry;
  try {
    const catalogue = catalogueChanges(model, read);
    const purchase = model.bulk ? null : purchaseChange(model, read);
    const rates = model.bulk
      ? bulkChanges(model.bulk, read)
      : purchase
        ? [purchase]
        : [];
    if (!catalogue && !rates.length)
      return { status: "saved", slug: model.slug };
    entry = { ...(catalogue && { catalogue }), rates };
  } catch {
    return { status: "invalid" };
  }
  const { data: slug, error } = await db.rpc("save_purchase_diary", { entry });
  if (error) {
    if (["40001", "40P01", "23505"].includes(error.code))
      return { status: "conflict" };
    return {
      status:
        error.code.startsWith("22") || error.code.startsWith("23")
          ? "invalid"
          : "error",
    };
  }
  revalidatePath("/", "layout");
  return {
    status: "saved",
    slug: typeof slug === "string" && slug !== "saved" ? slug : model.slug,
  };
}

export async function saveBrandDefault(
  _previous: SaveState,
  data: FormData,
): Promise<SaveState> {
  const db = await requirePermission("admin");
  const brand = field(data, "brand");
  if (!brand || brand.length > 120) return { status: "invalid" };
  let discount;
  try {
    discount = decimal(field(data, "discount"), 4, 100);
  } catch {
    return { status: "invalid" };
  }
  const { error } = await db
    .from("brand_purchase_defaults")
    .upsert({ brand, discount }, { onConflict: "brand_key" });
  if (error) return { status: "error" };
  revalidatePath("/", "layout");
  return { status: "saved" };
}
