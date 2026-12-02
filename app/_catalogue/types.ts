export type Language = "en" | "hi";
export type LocalizedText = Record<Language, string>;
export type Category = {
  id: string;
  slug: string;
  sortOrder: number;
  purchaseMode: "direct" | "discount";
  name: LocalizedText;
};
export type Unit = { id: string; code: string; name: LocalizedText };
export type Sale = {
  id: string;
  unit_id: string;
  unit: Unit;
  base_quantity: number | null;
  pack_slot: string | null;
  archived_at: string | null;
};
export type Variant = {
  id: string;
  label_en: string | null;
  label_hi: string | null;
  size_value: number | null;
  size_unit_id: string | null;
  sizeUnit: Unit | null;
  base_unit_id: string;
  baseUnit: Unit;
  archived_at: string | null;
  sales: Sale[];
};
export type Product = {
  id: string;
  slug: string;
  category_id: string;
  subcategory_id: string | null;
  category: Category;
  name_en: string | null;
  name_hi: string | null;
  brand_en: string | null;
  brand_hi: string | null;
  archived_at: string | null;
  aliases: { id: string; alias: string; archived_at: string | null }[];
  variants: Variant[];
};
export type ProductItem = {
  slug: string;
  name: LocalizedText;
  brand: LocalizedText;
  rates: PurchaseSummary[];
};

export type PurchaseSnapshot = {
  amount: number;
  quantity: number | null;
  unit: string | null;
  packing: string | null;
  date: string;
};

export type PurchaseRow = {
  variant_id: string;
  product_slug: string;
  name_en: string | null;
  name_hi: string | null;
  label_en: string | null;
  label_hi: string | null;
  size_value: number | null;
  size_unit: string | null;
  mode: "direct" | "discount" | null;
  direct_amount: number | null;
  mrp: number | null;
  discount: number | null;
  amount: number | null;
  quantity: number | null;
  quantity_unit_id: string | null;
  unit: string | null;
  packing_id: string | null;
  packing: string | null;
  mahajan: string | null;
  updated_at: string | null;
  verified_mrp: number | null;
  verified_mrp_unit: string | null;
  previous: PurchaseSnapshot | null;
  unit_cost: number | null;
  litre_cost: number | null;
};

export type PurchaseSummary = Pick<
  PurchaseRow,
  | "variant_id"
  | "label_en"
  | "label_hi"
  | "size_value"
  | "size_unit"
  | "amount"
  | "quantity"
  | "unit"
  | "packing"
>;
export type BrandDefault = {
  brand: string;
  brand_key: string;
  discount: number | null;
};
