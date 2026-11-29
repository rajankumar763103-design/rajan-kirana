export type Language = "en" | "hi";

export type LocalizedText = Record<Language, string>;

export type Category = {
  slug: string;
  name: LocalizedText;
};

export type Variant = {
  id: string;
  label: LocalizedText;
  size: LocalizedText | null;
  mrp: number | null;
  retail: number | null;
  wholesale: number | null;
  unverified?: boolean;
};

export type Product = {
  slug: string;
  category: string;
  name: LocalizedText;
  brand: LocalizedText;
  aliases: string[];
  unverified?: boolean;
  variants: Variant[];
};

export type ProductFilter = { category?: string; query?: string };

export type CatalogueSource = {
  listCategories(): Promise<readonly Category[]>;
  getCategory(slug: string): Promise<Category | undefined>;
  listProducts(filter?: ProductFilter): Promise<readonly Product[]>;
  getProduct(slug: string): Promise<Product | undefined>;
};
