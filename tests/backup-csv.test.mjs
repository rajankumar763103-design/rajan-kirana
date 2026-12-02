import assert from "node:assert/strict";
import test from "node:test";
import { CsvError, headers, parseCsv, writeCsv } from "../app/_backup/csv.ts";

const row = (fields) => ({
  ...Object.fromEntries(headers.map((key) => [key, null])),
  ...fields,
});
const product = row({
  product_key: "product-one",
  category: "rasan",
  name_en: 'Fictional, "Tin"',
  name_hi: "काल्पनिक डिब्बा",
  brand_en: "'Fictional Brand",
  variant_key: "pouch",
  variant_en: "Tin",
  size: "15",
  size_unit: "l",
  base_unit: "tin",
  mode: "discount",
  purchase_mrp: "99.99",
  discount: "12.34",
  calculated_rate: "87.65123400",
  quantity: "1",
  quantity_unit: "tin",
  packing: "tin",
  mahajan: "=Fictional",
});
const expectCode = (code) => (e) => e instanceof CsvError && e.code === code;
test("Excel-compatible UTF-8 quoting, exact discount, and literal text round-trip", () => {
  const encoded = writeCsv([product]);
  assert.equal(encoded.charCodeAt(0), 0xfeff);
  assert.ok(encoded.includes("\r\n"));
  assert.ok(encoded.includes('"\'=Fictional"'));
  assert.ok(encoded.includes('""Tin""'));
  const [value] = parseCsv(encoded);
  assert.equal(value.nameHi, "काल्पनिक डिब्बा");
  assert.equal(value.brandEn, "'Fictional Brand");
  assert.equal(value.variants[0].rate.mahajan, "=Fictional");
});
test("preserves recorded zero and keeps unknown fields empty", () => {
  const [value] = parseCsv(
    writeCsv([
      row({
        product_key: "rate-zero",
        category: "rasan",
        name_en: "Fictional Zero",
        variant_key: "bag",
        base_unit: "kg",
        mode: "direct",
        purchase_amount: "0",
        calculated_rate: "0",
      }),
    ]),
  );
  assert.equal(value.variants[0].rate.directAmount, "0");
  assert.equal(value.variants[0].rate.quantity, null);
  assert.equal(value.variants[0].verifiedMrp, null);
});
test("rejects conflicting products, duplicate variants and inconsistent amounts", () => {
  for (const [csv, code] of [
    [
      writeCsv([product, { ...product, name_en: "Conflicting" }]),
      "productGroup",
    ],
    [
      writeCsv([product, { ...product, variant_key: "pouch-2", size: "15.0" }]),
      "duplicate",
    ],
    [writeCsv([{ ...product, calculated_rate: "87.65" }]), "total"],
    [writeCsv([{ ...product, quantity_unit: null }]), "pair"],
    [writeCsv([{ ...product, discount: "100.0001" }]), "value"],
    [writeCsv([product]).replace("product_key", "changed"), "header"],
    [headers.join(",") + '\r\n"unterminated', "syntax"],
  ])
    assert.throws(() => parseCsv(csv), expectCode(code));
});
