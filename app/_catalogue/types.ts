export type Category = {
  slug: string;
  name: string;
  hindiName: string;
  icon: string;
};

export type Variant = {
  id: string;
  label: string;
  size: string | null;
  mrp: number | null;
  retail: number | null;
  wholesale: number | null;
  unverified?: boolean;
};

export type Product = {
  slug: string;
  category: string;
  name: string;
  hindiName: string;
  brand: string;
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
