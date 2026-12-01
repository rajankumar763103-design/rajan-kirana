import type { Language, Price, Sale, Variant } from "./types";
import { hi } from "./translations/hi";
import { en } from "./translations/en";

export const dictionary = { en, hi };
export const priceKinds = ["mrp", "retail_price", "wholesale_price"] as const;
export type PriceKind = keyof Price;
export type PriceChange = {
  variantId?: string;
  kind: PriceKind;
  saleId?: string;
  unitId?: string;
  amount: string | null;
  expected: number | null;
  packing?: true;
  quantity?: string | null;
  quantityUnitId?: string | null;
  expectedUnitId?: string;
  expectedPacking?: boolean;
  expectedQuantity?: number | null;
  expectedQuantityUnitId?: string | null;
  expectedBaseQuantity?: number | null;
};

export const kindClass = {
  mrp: "mrp",
  retail_price: "retail",
  wholesale_price: "wholesale",
};

export function priceLabel(kind: PriceKind, language: Language) {
  return dictionary[language][
    kindClass[kind] as "mrp" | "retail" | "wholesale"
  ];
}

export function variantName(variant: Variant, language: Language) {
  const label =
    language === "hi"
      ? (variant.label_hi ?? variant.label_en)
      : (variant.label_en ?? variant.label_hi);
  const size =
    variant.size_value == null || !variant.sizeUnit
      ? ""
      : `${variant.size_value} ${variant.sizeUnit.name.en}`;
  return [label, size].filter(Boolean).join(" · ") || dictionary[language].pack;
}

export function canonicalSales(sales: Sale[], base: string) {
  return [...sales].sort(
    (a, b) =>
      Number(a.unit_id !== base) - Number(b.unit_id !== base) ||
      Number(Boolean(a.pack_slot)) - Number(Boolean(b.pack_slot)) ||
      a.unit.name.en.localeCompare(b.unit.name.en) ||
      a.id.localeCompare(b.id),
  );
}

export function packingDetails(sale: Sale, variant: Variant) {
  if (sale.packing_explicit) {
    return {
      quantity: sale.packing_quantity,
      unit: sale.packingUnit,
    };
  }
  if (sale.unit_id !== variant.base_unit_id && sale.base_quantity != null) {
    return { quantity: sale.base_quantity, unit: variant.baseUnit };
  }
  return { quantity: null, unit: null };
}

export function saleLabel(sale: Sale, variant: Variant, kind: PriceKind) {
  if (kind === "wholesale_price") {
    const { quantity, unit } = packingDetails(sale, variant);
    if (quantity != null && unit)
      return `${quantity} ${unit.name.en} ${sale.unit.name.en}`;
  }
  return sale.unit.name.en;
}

export function wholesaleSales(variant: Variant, includeDefaults: boolean) {
  const sorted = canonicalSales(variant.sales, variant.base_unit_id);
  const explicit = sorted.filter(
    (sale) =>
      sale.price?.wholesale_price != null ||
      sale.pack_slot ||
      sale.packing_explicit ||
      (sale.unit_id !== variant.base_unit_id && sale.base_quantity != null),
  );
  if (explicit.length || !includeDefaults) return explicit;
  const alternate = sorted.filter(
    (sale) => sale.unit_id !== variant.base_unit_id,
  );
  return alternate.length ? alternate : sorted.slice(0, 1);
}
