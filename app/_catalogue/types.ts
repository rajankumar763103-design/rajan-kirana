export type Language = "en" | "hi";
export type LocalizedText = Record<Language, string>;
export type Category = {
  id: string;
  slug: string;
  sortOrder: number;
  name: LocalizedText;
};
export type Unit = { id: string; code: string; name: LocalizedText };
export type Price = {
  mrp: number | null;
  retail_price: number | null;
  wholesale_price: number | null;
};
export type Sale = {
  id: string;
  unit_id: string;
  unit: Unit;
  base_quantity: number | null;
  pack_slot: string | null;
  packing_quantity: number | null;
  packing_unit_id: string | null;
  packing_explicit: boolean;
  packingUnit: Unit | null;
  archived_at: string | null;
  price: Price | null;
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
};
