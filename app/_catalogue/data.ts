import { categories, products } from "./mock-data";
import type { CatalogueSource, Product } from "./types";

function words(value: string): string[] {
  return (
    value
      .normalize("NFC")
      .toLowerCase()
      .match(/[\p{Letter}\p{Mark}\p{Number}]+/gu) ?? []
  );
}

const searchIndex = new Map(
  products.map((product) => [
    product.slug,
    words(
      [
        ...Object.values(product.name),
        ...Object.values(product.brand),
        ...product.aliases,
      ].join(" "),
    ),
  ]),
);

function matchesSearch(product: Product, terms: string[]) {
  const tokens = searchIndex.get(product.slug) ?? [];
  return terms.every((term) => tokens.some((token) => token.includes(term)));
}

// Routes only depend on this interface. A future source can provide the same operations.
export const catalogue: CatalogueSource = {
  async listCategories() {
    return categories;
  },
  async getCategory(slug) {
    return categories.find((category) => category.slug === slug);
  },
  async listProducts({ category, query = "" } = {}) {
    const terms = words(query);
    if (query && terms.length === 0) return [];
    return products.filter(
      (product) =>
        (!category || product.category === category) &&
        matchesSearch(product, terms),
    );
  },
  async getProduct(slug) {
    return products.find((product) => product.slug === slug);
  },
};
