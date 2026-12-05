import assert from "node:assert/strict";
import test from "node:test";
import { writeCsv, writeTable } from "../app/_backup/csv.ts";
import { columns, parseNotebookCsv } from "../app/mydiary/_csv/format.ts";

const row = (overrides = {}) => ({
  version: "2",
  entry_key: "sample-01",
  name: "Fixture Dal",
  unit: "2 kg pouch",
  locations: "rashan|general",
  ...overrides,
});
const parse = (...rows) => parseNotebookCsv(writeTable(columns, rows)).batch;
const legacy = {
  product_key: "fixture-v1",
  category: "oil-refine",
  name_en: "Fixture Legacy",
  name_hi: "दाल",
  variant_key: "half",
  base_unit: "kg",
  mode: "discount",
  purchase_mrp: "99.95",
  discount: "12.5",
  quantity: "1",
  quantity_unit: "kg",
};
const references = {
  locations: { "oil-refine": "rashan/11111111-1111-4111-8111-111111111111" },
  units: { kg: "kg" },
};

test("BOM, CSV formula protection, exact text, valid duplicate names and unknown values", () => {
  const text = writeTable(columns, [
    row({ name: '=SUM("दाल",1)', aliases: '["dal", "दाल"]' }),
    row({
      entry_key: "sample-02",
      name: "  O’Brien, Fixture\nDal  ",
      unit: null,
    }),
  ]);
  assert.equal(text[0], "\ufeff");
  assert(text.includes("\"'=SUM("));
  const { batch } = parseNotebookCsv(text);
  assert.equal(batch[0].name, '=SUM("दाल",1)');
  assert.deepEqual(batch[0].aliases, ["dal", "दाल"]);
  assert.equal(batch[1].name, "  O’Brien, Fixture\nDal  ");
  assert.equal(batch[1].unit, null);
  assert.equal(batch[1].current_rate, null);
  assert.equal(parse(row(), row({ entry_key: "sample-02" })).length, 2);
  assert.throws(() => parse(row(), row()), { code: "duplicate" });
});
test("exact MRP calculation, zero, missing dates, and invalid values", () => {
  const date = "2026-10-14";
  const [discount, zero, unknown] = parse(
    row({
      mode: "discount",
      purchase_date: date,
      purchase_mrp: "499.95",
      discount: "12.5",
    }),
    row({
      entry_key: "zero",
      mode: "direct",
      direct_rate: "0",
      purchase_date: date,
    }),
    row({ entry_key: "unknown", current_rate: "17", mode: "direct" }),
  );
  assert.equal(discount.current_rate, "437.45625000");
  assert.equal(zero.current_rate, "0.00000000");
  assert.equal(unknown.purchase_date, null);
  assert.throws(
    () =>
      parse(
        row({
          mode: "discount",
          purchase_date: date,
          purchase_mrp: "499.95",
          discount: "12.5",
          current_rate: "437.46",
        }),
      ),
    { code: "total" },
  );
  assert.throws(() => parse(row({ purchase_date: "2026-02-31" })), {
    code: "date",
  });
  assert.throws(() => parse(row({ locations: "general|general" })), {
    code: "category",
  });
  assert.throws(() => parse(row({ aliases: '["okay",42]' })), {
    code: "value",
  });
});
test("legacy converter maps explicitly based rates without inventing dates", () => {
  const input = writeCsv([legacy]);
  assert.equal(parseNotebookCsv(input).legacy, true);
  const [entry] = parseNotebookCsv(input, references).batch;
  assert.equal(entry.entry_key, "v1:fixture-v1:half");
  assert.equal(entry.unit, "kg");
  assert.equal(entry.purchase_date, null);
  assert.equal(entry.current_rate, "87.45625000");
  assert.deepEqual(entry.aliases, ["Fixture Legacy", "दाल"]);
  for (const unsupported of [
    { quantity: "2" },
    { packing: "box" },
    { mahajan: "Private fixture supplier" },
    { verified_mrp: "80", verified_mrp_unit: "packet" },
  ])
    assert.throws(
      () =>
        parseNotebookCsv(writeCsv([{ ...legacy, ...unsupported }]), references),
      { code: "legacyBasis" },
    );
});
