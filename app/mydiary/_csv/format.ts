import {
  CsvError,
  headers as legacyHeaders,
  integerDigits,
  parseCsv,
  readCsv,
  unprotect,
} from "../../_backup/csv.ts";

export const columns = [
  "version",
  "entry_key",
  "name",
  "unit",
  "locations",
  "aliases",
  "size",
  "size_unit",
  "verified_mrp",
  "purchase_date",
  "mode",
  "direct_rate",
  "purchase_mrp",
  "discount",
  "current_rate",
  "legacy_rate_at",
  "needs_rate_review",
  "rakesh_confirmed",
  "remembered_mrp",
] as const;

export type CsvRow = Record<(typeof columns)[number], string | null>;
type ImportRow = Omit<
  CsvRow,
  "version" | "locations" | "aliases" | "needs_rate_review" | "rakesh_confirmed"
> & {
  locations: { root: string; folder: string | null }[];
  aliases: string[];
  needs_rate_review: boolean;
  rakesh_confirmed: boolean;
  line: number;
  legacy_product?: string;
  legacy_variant?: string;
};
export const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const rootKey = /^(rashan|general|pooja|snacks|tobacco|mrp)$/;
const keyPattern = /^[a-z0-9][a-z0-9:_-]{0,199}$/;
const decimal = (value: string, places: number, max: number) =>
  new RegExp("^\\d+(?:\\.\\d{1," + places + "})?$").test(value) &&
  value.length <= 32 &&
  Number(value) <= max;
const day = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;

function readRow(cells: string[], line: number, encoded = true): ImportRow {
  if (cells.length !== columns.length) throw new CsvError("columns", line);
  const row = Object.fromEntries(
    columns.map((key, index) => [
      key,
      (encoded ? unprotect(cells[index]) : cells[index]) || null,
    ]),
  ) as CsvRow;
  const {
    version,
    locations,
    aliases,
    needs_rate_review,
    rakesh_confirmed,
    ...fields
  } = row;
  if (version !== "2") throw new CsvError("version", line);
  if (!fields.entry_key || !keyPattern.test(fields.entry_key))
    throw new CsvError("value", line, "entry_key");
  for (const [field, length] of [
    ["name", 250],
    ["unit", 120],
    ["size_unit", 120],
  ] as const) {
    const value = fields[field];
    if (
      value !== null &&
      (!value.trim() || value.includes("\0") || value.length > length)
    )
      throw new CsvError("value", line, field);
  }
  const places = locations?.split("|") ?? [];
  const parsed = places.map((place) => {
    const [root, folder, extra] = place.split("/");
    if (
      !rootKey.test(root) ||
      extra !== undefined ||
      (folder !== undefined && !uuid.test(folder))
    )
      throw new CsvError("category", line, "locations");
    return { root, folder: folder ?? null };
  });
  if (
    !parsed.length ||
    parsed.length > 20 ||
    new Set(places).size !== places.length
  )
    throw new CsvError("category", line, "locations");
  let terms: unknown;
  try {
    terms = aliases === null ? [] : JSON.parse(aliases);
  } catch {
    throw new CsvError("value", line, "aliases");
  }
  if (
    !Array.isArray(terms) ||
    terms.length > 100 ||
    terms.some(
      (term) =>
        typeof term !== "string" ||
        !term.trim() ||
        term.length > 250 ||
        term.includes("\0"),
    )
  )
    throw new CsvError("value", line, "aliases");
  for (const flag of [needs_rate_review, rakesh_confirmed])
    if (flag !== null && flag !== "true" && flag !== "false")
      throw new CsvError("value", line);
  for (const [field, places, max] of [
    ["size", 6, 999999999999],
    ["verified_mrp", 2, 9999999999.99],
    ["direct_rate", 2, 9999999999.99],
    ["purchase_mrp", 2, 9999999999.99],
    ["remembered_mrp", 2, 9999999999.99],
    ["discount", 4, 100],
    ["current_rate", 8, 9999999999.99],
  ] as const) {
    const value = fields[field];
    if (value !== null && !decimal(value, places, max))
      throw new CsvError("value", line, field);
  }
  if (
    !!fields.size !== !!fields.size_unit ||
    (fields.size !== null && Number(fields.size) <= 0)
  )
    throw new CsvError("pair", line, "size");
  const expected = fields.direct_rate
    ? integerDigits(fields.direct_rate, 8)
    : fields.discount && fields.purchase_mrp
      ? integerDigits(fields.purchase_mrp, 2) *
        (BigInt(1_000_000) - integerDigits(fields.discount, 4))
      : null;
  if (expected !== null && fields.current_rate === null) {
    const digits = expected.toString().padStart(9, "0");
    fields.current_rate = digits.slice(0, -8) + "." + digits.slice(-8);
  }
  const {
    purchase_date,
    direct_rate,
    purchase_mrp,
    discount,
    current_rate,
    mode,
    unit,
    legacy_rate_at,
  } = fields;
  if (purchase_date && !day(purchase_date))
    throw new CsvError("date", line, "purchase_date");
  if (
    legacy_rate_at &&
    (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(
      legacy_rate_at,
    ) ||
      !Number.isFinite(Date.parse(legacy_rate_at)))
  )
    throw new CsvError("date", line, "legacy_rate_at");
  if (mode !== null && mode !== "direct" && mode !== "discount")
    throw new CsvError("rate", line, "mode");
  if (
    (!unit && (current_rate || purchase_date)) ||
    (purchase_date && (legacy_rate_at || !current_rate || !mode)) ||
    (!current_rate && (direct_rate || discount || mode)) ||
    (mode !== "direct" && direct_rate) ||
    (mode !== "discount" && discount) ||
    (mode === "direct" && purchase_date && !direct_rate) ||
    (mode === "discount" && purchase_date && (!purchase_mrp || !discount)) ||
    (discount && !purchase_mrp)
  )
    throw new CsvError("rate", line);
  if (
    expected !== null &&
    current_rate &&
    expected !== integerDigits(current_rate, 8)
  )
    throw new CsvError("total", line, "current_rate");
  return {
    ...fields,
    line,
    locations: parsed,
    aliases: terms,
    needs_rate_review: needs_rate_review === "true",
    rakesh_confirmed: rakesh_confirmed === "true",
  };
}

export type LegacyReferences = {
  locations: Record<string, string>;
  units: Record<string, string>;
};

export function parseNotebookCsv(text: string, legacy?: LegacyReferences) {
  const [heading, ...lines] = readCsv(text);
  if (!heading) throw new CsvError("empty");
  if (
    heading.length === columns.length &&
    columns.every((column, index) => column === heading[index])
  ) {
    if (!lines.length) throw new CsvError("empty");
    return {
      legacy: false,
      batch: unique(lines.map((cells, index) => readRow(cells, index + 2))),
    };
  }
  if (
    legacyHeaders.length !== heading.length ||
    !legacyHeaders.every((column, index) => column === heading[index])
  )
    throw new CsvError("header");
  if (!legacy) return { legacy: true, batch: [] };
  const batch = parseCsv(text).flatMap((product) => {
    const location = Object.hasOwn(legacy.locations, product.category)
      ? legacy.locations[product.category]
      : null;
    if (!location) throw new CsvError("category", product.line);
    return (product.variants.length ? product.variants : [null]).map(
      (variant) => {
        const line = variant?.line ?? product.line;
        const rate = variant?.rate;
        const unit =
          variant && Object.hasOwn(legacy.units, variant.baseUnit)
            ? legacy.units[variant.baseUnit]
            : null;
        const sizeUnit =
          variant?.sizeUnit && Object.hasOwn(legacy.units, variant.sizeUnit)
            ? legacy.units[variant.sizeUnit]
            : null;
        if ((variant && !unit) || (variant?.sizeUnit && !sizeUnit))
          throw new CsvError("unit", line);
        if (
          (variant?.verifiedUnit &&
            variant.verifiedUnit !== variant.baseUnit) ||
          (rate &&
            (Number(rate.quantity) !== 1 ||
              rate.quantityUnit !== variant?.baseUnit ||
              rate.packing ||
              rate.mahajan))
        )
          throw new CsvError("legacyBasis", line);
        const name =
          product.nameEn &&
          (variant?.labelEn && variant.labelEn !== product.nameEn
            ? product.nameEn + " " + variant.labelEn
            : product.nameEn);
        const terms = [
          ...new Set(
            [
              product.nameEn,
              product.nameHi,
              product.brandEn,
              product.brandHi,
              variant?.labelEn,
              variant?.labelHi,
            ].filter(Boolean),
          ),
        ];
        const exact =
          rate?.mode === "discount"
            ? integerDigits(rate.mrp!, 2) *
              (BigInt(1_000_000) - integerDigits(rate.discount!, 4))
            : null;
        const digits = exact?.toString().padStart(9, "0");
        const current = digits
          ? digits.slice(0, -8) + "." + digits.slice(-8)
          : rate?.directAmount;
        const values = [
          "2",
          "v1:" + product.key + ":" + (variant?.key ?? ""),
          name,
          unit,
          location,
          JSON.stringify(terms),
          variant?.size,
          sizeUnit,
          variant?.verifiedMrp,
          null,
          rate?.mode,
          rate?.directAmount,
          rate?.mrp,
          rate?.discount,
          current,
          null,
          null,
          null,
          rate?.mrp ?? variant?.verifiedMrp,
        ];
        return {
          ...readRow(
            values.map((value) => value ?? ""),
            line,
            false,
          ),
          legacy_product: uuid.test(product.key) ? product.key : undefined,
          legacy_variant:
            variant && uuid.test(variant.key) ? variant.key : undefined,
        };
      },
    );
  });
  return { legacy: true, batch: unique(batch) };
}

function unique(batch: ImportRow[]) {
  const keys = new Set<string>();
  for (const item of batch) {
    if (keys.has(item.entry_key!))
      throw new CsvError("duplicate", item.line, "entry_key");
    keys.add(item.entry_key!);
  }
  return batch;
}
