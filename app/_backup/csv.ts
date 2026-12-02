export const headers = [
  "product_key",
  "category",
  "name_en",
  "name_hi",
  "brand_en",
  "brand_hi",
  "variant_key",
  "variant_en",
  "variant_hi",
  "size",
  "size_unit",
  "base_unit",
  "verified_mrp",
  "verified_mrp_unit",
  "mode",
  "purchase_amount",
  "purchase_mrp",
  "discount",
  "quantity",
  "quantity_unit",
  "packing",
  "mahajan",
  "calculated_rate",
] as const;
type Column = (typeof headers)[number];
export type CsvRow = Record<Column, string | null>;
export const maxCsvBytes = 750_000;
export const maxCsvRows = 2_000;

const decimals = new Set<Column>([
  "size",
  "verified_mrp",
  "purchase_amount",
  "purchase_mrp",
  "discount",
  "quantity",
  "calculated_rate",
]);
const formula = /^[\s\u200b\ufeff]*[=+@\-＝＋＠－]|^[\t\r\n]/u;

function protect(value: string) {
  return value.startsWith("'") || formula.test(value) ? "'" + value : value;
}
function unprotect(value: string) {
  const stripped = value.slice(1);
  return value.startsWith("'") &&
    (stripped.startsWith("'") || formula.test(stripped))
    ? stripped
    : value;
}

export function writeCsv(rows: CsvRow[]) {
  return (
    "\ufeff" +
    [
      headers.join(","),
      ...rows.map((row) =>
        headers
          .map((key) => {
            const value = row[key] ?? "";
            const safe =
              decimals.has(key) && /^\d+(?:\.\d+)?$/.test(value)
                ? value
                : protect(value);
            return '"' + safe.replaceAll('"', '""') + '"';
          })
          .join(","),
      ),
    ].join("\r\n") +
    "\r\n"
  );
}

export class CsvError extends Error {
  readonly code: string;
  readonly row?: number;
  readonly column?: string;
  constructor(code: string, row?: number, column?: string) {
    super(code);
    this.code = code;
    this.row = row;
    this.column = column;
  }
}

function readCsv(input: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    state: "plain" | "quoted" | "closed" = "plain";
  const text = input.replace(/^\ufeff/, "");
  function finishCell() {
    row.push(cell);
    cell = "";
    state = "plain";
  }
  function finishRow() {
    finishCell();
    if (row.some((value) => value !== "")) rows.push(row);
    row = [];
    if (rows.length > maxCsvRows + 1) throw new CsvError("limit");
  }
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (state === "quoted") {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else state = "closed";
    } else if (char === ",") finishCell();
    else if (char === "\r" || char === "\n") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      finishRow();
    } else if (state === "closed")
      throw new CsvError("syntax", rows.length + 1);
    else if (char === '"') {
      if (cell) throw new CsvError("syntax", rows.length + 1);
      state = "quoted";
    } else cell += char;
  }
  if (state === "quoted") throw new CsvError("syntax", rows.length + 1);
  if (row.length || cell || state === "closed") finishRow();
  return rows;
}

export type ImportVariant = {
  key: string;
  line: number;
  labelEn: string | null;
  labelHi: string | null;
  size: string | null;
  sizeUnit: string | null;
  baseUnit: string;
  verifiedMrp: string | null;
  verifiedUnit: string | null;
  rate: {
    mode: "direct" | "discount";
    directAmount: string | null;
    mrp: string | null;
    discount: string | null;
    quantity: string | null;
    quantityUnit: string | null;
    packing: string | null;
    mahajan: string | null;
  } | null;
};
export type ImportProduct = {
  key: string;
  line: number;
  category: string;
  nameEn: string | null;
  nameHi: string | null;
  brandEn: string | null;
  brandHi: string | null;
  variants: ImportVariant[];
};

const name = (s: string | null) => s?.toLowerCase().normalize("NFC") ?? "";
const integerDigits = (s: string, scale: number) => {
  const [whole, fraction = ""] = s.split(".");
  return BigInt(whole + fraction.padEnd(scale, "0"));
};

export function parseCsv(text: string): ImportProduct[] {
  const [heading, ...lines] = readCsv(text);
  if (
    !heading ||
    heading.length !== headers.length ||
    headers.some((key, i) => heading[i] !== key)
  )
    throw new CsvError("header");
  if (!lines.length) throw new CsvError("empty");
  const products = new Map<string, ImportProduct>();
  const names = new Map<string, string>();
  const variantIdentities = new Map<string, Set<string>>();
  const variantKeys = new Map<string, Set<string>>();
  const noVariants = new Set<string>();
  for (const [index, cells] of lines.entries()) {
    const line = index + 2;
    if (cells.length !== headers.length) throw new CsvError("columns", line);
    const fields = Object.fromEntries(
      headers.map((key, i) => [
        key,
        unprotect(cells[i]).trim().normalize("NFC") || null,
      ]),
    ) as CsvRow;
    const read = (key: Column, max = 250) => {
      const value = fields[key];
      if (value && (value.length > max || value.includes("\0")))
        throw new CsvError("value", line, key);
      return value;
    };
    const code = (key: Column, required = false) => {
      const value = read(key, 90);
      if (
        (required && !value) ||
        (value && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value))
      )
        throw new CsvError("value", line, key);
      return value;
    };
    const decimal = (
      key: Column,
      places: number,
      max: number,
      positive = false,
    ) => {
      const value = read(key, 24);
      if (
        value &&
        (!new RegExp(`^\\d+(?:\\.\\d{1,${places}})?$`).test(value) ||
          Number(value) > max ||
          (positive && Number(value) <= 0))
      )
        throw new CsvError("value", line, key);
      return value;
    };
    const key = code("product_key", true)!;
    const category = code("category", true)!;
    const nameEn = read("name_en"),
      nameHi = read("name_hi");
    if (!nameEn && !nameHi) throw new CsvError("name", line);
    const product: ImportProduct = {
      key,
      line,
      category,
      nameEn,
      nameHi,
      brandEn: read("brand_en", 120),
      brandHi: read("brand_hi", 120),
      variants: [],
    };
    const existing = products.get(key);
    if (existing) {
      for (const field of [
        "category",
        "nameEn",
        "nameHi",
        "brandEn",
        "brandHi",
      ] as const)
        if (existing[field] !== product[field])
          throw new CsvError("productGroup", line);
    } else {
      for (const value of [nameEn, nameHi].map(name).filter(Boolean)) {
        if (names.has(value) && names.get(value) !== key)
          throw new CsvError("duplicate", line, "product_key");
        names.set(value, key);
      }
      products.set(key, product);
      variantKeys.set(key, new Set());
      variantIdentities.set(key, new Set());
    }
    const variantKey = code("variant_key");
    if (!variantKey) {
      if (
        headers
          .slice(headers.indexOf("variant_en"))
          .some((column) => fields[column]) ||
        existing
      )
        throw new CsvError("variant", line);
      noVariants.add(key);
      continue;
    }
    if (noVariants.has(key) || variantKeys.get(key)!.has(variantKey))
      throw new CsvError("duplicate", line, "variant_key");
    const size = decimal("size", 6, 999999999999, true),
      sizeUnit = code("size_unit"),
      baseUnit = code("base_unit", true)!;
    const verifiedMrp = decimal("verified_mrp", 2, 9999999999.99),
      verifiedUnit = code("verified_mrp_unit");
    if (!!size !== !!sizeUnit || !!verifiedMrp !== !!verifiedUnit)
      throw new CsvError("pair", line);
    const mode = read("mode", 8),
      directAmount = decimal("purchase_amount", 2, 9999999999.99);
    const mrp = decimal("purchase_mrp", 2, 9999999999.99),
      discount = decimal("discount", 4, 100);
    const quantity = decimal("quantity", 6, 999999999999, true),
      quantityUnit = code("quantity_unit");
    const packing = code("packing"),
      mahajan = read("mahajan", 150),
      total = decimal("calculated_rate", 8, 9999999999.99);
    if (!!quantity !== !!quantityUnit)
      throw new CsvError("pair", line, "quantity");
    const money =
      mode === "direct"
        ? !!directAmount && !mrp && !discount
        : mode === "discount"
          ? !!mrp && !!discount && !directAmount
          : mode === null &&
            ![
              directAmount,
              mrp,
              discount,
              quantity,
              quantityUnit,
              packing,
              mahajan,
              total,
            ].some(Boolean);
    if (!money) throw new CsvError("rate", line);
    if (
      total &&
      (mode === "direct"
        ? integerDigits(directAmount!, 8)
        : integerDigits(mrp!, 2) *
          (BigInt(1_000_000) - integerDigits(discount!, 4))) !==
        integerDigits(total, 8)
    )
      throw new CsvError("total", line, "calculated_rate");
    const labelEn = read("variant_en"),
      labelHi = read("variant_hi");
    const signature = JSON.stringify([
      name(labelEn),
      name(labelHi),
      size ? integerDigits(size, 6).toString() : null,
      sizeUnit,
      baseUnit,
    ]);
    if (variantIdentities.get(key)!.has(signature))
      throw new CsvError("duplicate", line, "variant_key");
    variantKeys.get(key)!.add(variantKey);
    variantIdentities.get(key)!.add(signature);
    (existing ?? product).variants.push({
      key: variantKey,
      line,
      labelEn,
      labelHi,
      size,
      sizeUnit,
      baseUnit,
      verifiedMrp,
      verifiedUnit,
      rate: mode
        ? {
            mode: mode as "direct" | "discount",
            directAmount,
            mrp,
            discount,
            quantity,
            quantityUnit,
            packing,
            mahajan,
          }
        : null,
    });
  }
  return [...products.values()];
}
