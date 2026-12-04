export type Entry = {
  id: string;
  display_name: string | null;
  unit_label: string | null;
  revision: number;
  amount: string | number | null;
  purchase_date: string | null;
  mrp_enabled: boolean;
  remembered_mrp: string | number | null;
  legacy_rate_at: string | null;
  needs_rate_review: boolean;
};

export type Location = { root: string; folder: string | null };
export type Place = Location & { label: string; isRakesh: boolean };
export type Root = { root_key: string; name: string };
export type HistoryEvent = {
  id: string;
  kind: "purchase" | "correction" | "void";
  purchaseDate: string | null;
  recordedAt: string;
  amount: string | null;
  directAmount: string | null;
  mode: "direct" | "discount" | null;
  mrp: string | null;
  discount: string | null;
  superseded: boolean;
  eligible: boolean;
  reason: string | null;
};
type Recorded = { recordedAt: string | null; amount: string | null };
export type History = {
  events: HistoryEvent[];
  legacyObservation: { rateChangedAt: string; amount: string } | null;
  legacyChanges: Array<{ id: string; previous: Recorded; next: Recorded }>;
};

export const notebook = "/mydiary";
export const pageSize = 40;
export const validId = (s: string) =>
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);
export const placeKey = ({ root, folder }: Location) =>
  folder ? root + "/" + folder : root;
export const entryName = (entry: Entry) =>
  entry.display_name ?? "Name needs review";

export function parsePlace(key: string): Location | null {
  const [root, folder, extra] = key.split("/");
  if (
    !/^[a-z]+$/.test(root) ||
    extra !== undefined ||
    (folder !== undefined && !validId(folder))
  )
    return null;
  return { root, folder: folder ?? null };
}

export function listHref({
  q = "",
  place = "",
  page = 1,
}: { q?: string; place?: string; page?: number } = {}) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  else if (place) params.set("place", place);
  if (page > 1) params.set("page", String(page));
  return notebook + (params.size ? "?" + params : "");
}

export function safeReturn(value: string | undefined) {
  if (typeof value !== "string" || !value.startsWith(notebook + "?"))
    return notebook;
  const params = new URLSearchParams(value.slice(notebook.length + 1));
  const place = params.get("place") ?? "";
  return listHref({
    q: (params.get("q") ?? "").trim().slice(0, 120),
    place: parsePlace(place) ? place : "",
    page: parsePage(params.get("page") ?? undefined),
  });
}

export function parsePage(value?: string) {
  return value && /^\d{1,4}$/.test(value) ? Math.max(1, Number(value)) : 1;
}

export const withFrom = (
  path: string,
  from: string,
  extra?: Record<string, string>,
) => path + "?" + new URLSearchParams({ from, ...extra });

export const shopToday = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

export function dateLabel(value: string | null, hasRate = true) {
  if (!value) return hasRate ? "Date unknown" : "No purchase yet";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value.length === 10 ? value + "T12:00:00Z" : value));
}

export function decimal(value: string, places: number, limit: number) {
  const text = value.trim();
  const match = /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text);
  return match &&
    (text.split(".")[1]?.length ?? 0) <= places &&
    Number(text) <= limit
    ? text
    : null;
}

function scaled(value: string, places: number) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt((whole || "0") + fraction.padEnd(places, "0").slice(0, places));
}

export function estimate(mrp: string, discount: string) {
  const money = decimal(mrp, 2, 9999999999.99);
  const percent = decimal(discount, 4, 100);
  if (money === null || percent === null) return null;
  const fullPercentage = BigInt(1000000);
  return formatCents(
    (scaled(money, 2) * (fullPercentage - scaled(percent, 4)) +
      BigInt(500000)) /
      fullPercentage,
  );
}

function formatCents(cents: bigint) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(cents) / 100);
}

export function priceLabel(amount: Entry["amount"]) {
  if (amount === null) return "Add Rate";
  const value = String(amount);
  // Database numerics are non-negative. Round the third decimal in decimal arithmetic.
  if (!/^\d+(\.\d+)?$/.test(value))
    return formatCents(BigInt(Math.round(Number(amount) * 100)));
  return formatCents(
    scaled(value, 2) +
      BigInt(Number(value.split(".")[1]?.[2] ?? 0) >= 5 ? 1 : 0),
  );
}

export function rowTone(name: string) {
  return Array.from(name.normalize().trim().toLowerCase()).reduce(
    (hash, char) => (hash * 31 + (char.codePointAt(0) ?? 0)) % 5,
    0,
  );
}
