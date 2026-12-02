import assert from "node:assert/strict";
import test from "node:test";
import {
  makeIndex,
  searchIndex,
  packingText,
} from "../public/diary-search.mjs";
import { validSnapshot } from "../public/diary-store.mjs";

const category = {
  id: "group",
  slug: "rasan",
  name_en: "Rasan",
  name_hi: "राशन",
};
const product = (
  id,
  name,
  hi = null,
  aliases = [],
  categoryId = category.id,
) => ({
  id,
  slug: id,
  name_en: name,
  name_hi: hi,
  aliases,
  category_id: categoryId,
  brand_en: null,
  brand_hi: null,
});
const moment = "2026-12-02T00:00:00.000Z";
const products = [
  product("fixture-chini", "Fictional Sugar", "नमूना चीनी", ["मीठा नमूना"]),
  product("fixture-goodday", "Fictional Good Day", null, ["Biskoot"]),
  ...Array.from({ length: 1500 }, (_, i) =>
    product("item-" + i, "Fictional Item " + i, null, [], "other"),
  ),
];
const rate = {
  variant_id: "v1",
  product_slug: "fixture-goodday",
  mode: "direct",
  amount: 0,
  quantity: null,
  size_value: null,
  unit_cost: null,
  litre_cost: null,
  discount: null,
  mrp: null,
  label_en: null,
  label_hi: null,
  size_unit: null,
  unit: null,
  packing: "Peti",
  mahajan: null,
  updated_at: moment,
  previous: null,
};
const snapshot = () => {
  const categories = [
    category,
    {
      id: "other",
      slug: "daily-use",
      name_en: "Daily Use",
      name_hi: "दैनिक उपयोग",
    },
  ];
  return {
    version: 1,
    scope: "1".repeat(64),
    generatedAt: moment,
    language: "en",
    counts: {
      categories: categories.length,
      products: products.length,
      rates: 1,
    },
    categories,
    products: [...products],
    rates: [{ ...rate }],
  };
};

test("local search ranks multilingual aliases and typos and orders the category", () => {
  const index = makeIndex(products, "en");
  for (const query of ["Chini", "Cheeni", "चीनी", "Sugar", "मीठा नमूना"])
    assert.equal(searchIndex(index, query)[0].slug, "fixture-chini");
  for (const query of ["Goodday", "Biskuot"])
    assert.equal(searchIndex(index, query)[0].slug, "fixture-goodday");
  assert.equal(searchIndex(index, "Goodday", "other").length, 0);
  assert.deepEqual(
    searchIndex(index, "", "other")
      .slice(0, 3)
      .map((p) => p.slug),
    ["item-0", "item-1", "item-2"],
  );
});

test("validates record integrity and preserves an explicit zero", () => {
  assert.ok(validSnapshot(snapshot()));
  const partial = snapshot();
  partial.products.pop();
  assert.equal(validSnapshot(partial), false);
  const duplicate = snapshot();
  duplicate.rates.push({ ...rate });
  duplicate.counts.rates = 2;
  assert.equal(validSnapshot(duplicate), false);
  const orphan = snapshot();
  orphan.rates[0].product_slug = "missing";
  assert.equal(validSnapshot(orphan), false);
  const badHistory = snapshot();
  badHistory.rates[0].previous = { amount: "none" };
  assert.equal(validSnapshot(badHistory), false);
  assert.equal(packingText(rate), "Peti");
  assert.equal(
    packingText({ ...rate, quantity: 144, unit: "Piece" }),
    "144 Piece Peti",
  );
});
