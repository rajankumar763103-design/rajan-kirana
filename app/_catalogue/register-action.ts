"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "./access";
import type { PriceChange, PriceKind } from "./register";
import type { Language, Product, Sale, Variant } from "./types";

export type PriceSlot = {
  key: string;
  kind: PriceKind;
  sale?: Pick<Sale, "id" | "unit_id"> & Partial<Sale>;
  variantId?: string;
  amount?: number | null;
  editableUnit?: boolean;
};

type Model = {
  language: Language;
  slug?: string;
  product?: Pick<
    Product,
    "id" | "category_id" | "name_en" | "name_hi" | "slug"
  >;
  writeProduct?: boolean;
  variant?: Pick<
    Variant,
    "id" | "label_en" | "label_hi" | "size_value" | "size_unit_id"
  >;
  writeVariant?: boolean;
  slots: PriceSlot[];
  newWholesale?: boolean;
};

export type SaveState = {
  status: "idle" | "saved" | "invalid" | "conflict" | "duplicatePack" | "error";
  slug?: string;
};

function field(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string"
    ? value.normalize("NFC").trim() || null
    : null;
}

function decimal(value: string | null, places: number, positive = false) {
  if (value === null) return null;
  const upper = positive ? 999999999999 : 9999999999.99;
  const valid = new RegExp(`^[0-9]+(?:\\.[0-9]{1,${places}})?$`).test(value);
  if (!valid || Number(value) > upper || (positive && Number(value) <= 0))
    throw new Error("invalid number");
  return value;
}

function priceChange(
  data: FormData,
  slot: PriceSlot,
  canPack: boolean,
): PriceChange | null {
  const { key, kind, sale, variantId, editableUnit } = slot;
  const input = (name: string) => field(data, `${key}.${name}`);
  const amount = decimal(input("amount"), 2);
  const expected = slot.amount ?? sale?.price?.[kind] ?? null;
  const unitId = editableUnit
    ? (input("unit") ?? sale?.unit_id)
    : sale?.unit_id;
  const change: PriceChange = {
    kind,
    amount,
    expected,
    unitId,
    saleId: sale?.id,
    variantId,
  };
  const amountChanged = (amount === null ? null : Number(amount)) !== expected;
  const unitChanged =
    editableUnit && Boolean(unitId && unitId !== sale?.unit_id);
  if (kind === "wholesale_price" && editableUnit && canPack) {
    const quantity = decimal(input("qty"), 6, true);
    const quantityUnitId = quantity === null ? null : input("qtyUnit");
    if (
      (quantity && (!quantityUnitId || !unitId)) ||
      (amount !== null && !unitId)
    )
      throw new Error("missing pack unit");
    const originalQuantity = input("shownQty");
    const originalUnit = input("shownQtyUnit");
    const packingChanged =
      (quantity === null ? null : Number(quantity)) !==
        (originalQuantity === null ? null : Number(originalQuantity)) ||
      (quantity !== null && quantityUnitId !== originalUnit) ||
      Boolean(sale && unitChanged);
    if (
      (sale && packingChanged) ||
      (!sale && (amount !== null || quantity !== null))
    ) {
      return {
        ...change,
        packing: true,
        quantity,
        quantityUnitId,
        expectedUnitId: sale?.unit_id,
        expectedPacking: sale?.packing_explicit,
        expectedQuantity: sale?.packing_quantity,
        expectedQuantityUnitId: sale?.packing_unit_id,
        expectedBaseQuantity: sale?.base_quantity,
      };
    }
  }
  if (amount !== null && editableUnit && !unitId)
    throw new Error("missing unit");
  return amountChanged || (sale && unitChanged && amount !== null)
    ? change
    : null;
}

export async function saveRegisterForm(
  model: Model,
  _previous: SaveState,
  data: FormData,
): Promise<SaveState> {
  const member = await requireMember();
  if ((model.writeProduct || model.writeVariant) && !member.edit)
    return { status: "error" };
  const input = (name: string) => field(data, name);
  const product = model.product;
  const variant = model.variant;
  let entry;
  try {
    const name = input("name");
    const alternate = input("alternate");
    const categoryId = input("category");
    const storedName =
      model.language === "en" ? product?.name_en : product?.name_hi;
    const fallback =
      model.language === "en" ? product?.name_hi : product?.name_en;
    const enteredName = !storedName && name === fallback ? null : name;
    const nameEn = model.language === "en" ? enteredName : alternate;
    const nameHi = model.language === "hi" ? enteredName : alternate;
    const size = decimal(input("size"), 6, true);
    const sizeUnitId = size === null ? null : input("sizeUnit");
    const label = input("variantLabel");
    if (
      (model.writeProduct &&
        (!name ||
          (!nameEn && !nameHi) ||
          !categoryId ||
          Math.max(name.length, alternate?.length ?? 0) > 250)) ||
      (model.writeVariant &&
        ((size && !sizeUnitId) ||
          (!variant && !input("baseUnit")) ||
          (label?.length ?? 0) > 250))
    )
      return { status: "invalid" };

    const slots = [...model.slots];
    if (model.newWholesale && member.edit && member.prices) {
      for (const key of data.keys()) {
        if (/^pack[0-9]\.(?:amount)$/.test(key))
          slots.push({
            key: key.split(".")[0],
            kind: "wholesale_price",
            editableUnit: true,
          });
      }
    }
    const prices = member.prices
      ? slots
          .filter((slot) => data.has(`${slot.key}.amount`))
          .map((slot) => priceChange(data, slot, member.edit))
          .filter((change) => change !== null)
      : [];

    const productChanged =
      model.writeProduct &&
      (!product ||
        nameEn !== product.name_en ||
        nameHi !== product.name_hi ||
        categoryId !== product.category_id);
    const oldLabel =
      model.language === "en" ? variant?.label_en : variant?.label_hi;
    const variantChanged =
      model.writeVariant &&
      (!variant ||
        label !== (oldLabel ?? null) ||
        (size === null ? null : Number(size)) !== variant.size_value ||
        sizeUnitId !== variant.size_unit_id);
    entry = {
      productId: product?.id,
      variantId: variant?.id,
      ...(productChanged
        ? {
            product: {
              nameEn,
              nameHi,
              categoryId,
              expectedNameEn: product?.name_en,
              expectedNameHi: product?.name_hi,
              expectedCategoryId: product?.category_id,
            },
          }
        : {}),
      ...(variantChanged
        ? {
            variant: {
              size,
              sizeUnitId,
              baseUnitId: input("baseUnit"),
              labelEn: model.language === "en" ? label : variant?.label_en,
              labelHi: model.language === "hi" ? label : variant?.label_hi,
              expectedSize: variant?.size_value,
              expectedSizeUnitId: variant?.size_unit_id,
              expectedLabelEn: variant?.label_en,
              expectedLabelHi: variant?.label_hi,
            },
          }
        : {}),
      prices,
    };
  } catch {
    return { status: "invalid" };
  }
  if (!("product" in entry) && !("variant" in entry) && !entry.prices.length)
    return { status: "saved", slug: model.slug };
  const { data: slug, error } = await member.db.rpc("save_shop_register", {
    entry,
  });
  if (error) {
    if (
      error.code === "23505" &&
      error.message.includes("sale_active_pack_unique")
    )
      return { status: "duplicatePack" };
    if (
      error.code === "40001" ||
      error.code === "40P01" ||
      error.code === "23505"
    )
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
