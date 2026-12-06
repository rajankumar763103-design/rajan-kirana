import { notFound } from "next/navigation";
import { browse, getPlaces } from "./_lib/data";
import { parsePage, parsePlace, placeKey } from "./_lib/model";
import { ProductList } from "./_components/product-list";

const notices: Record<string, string> = {
  added: "Product added.",
  updated: "Product updated.",
  rate: "Purchase saved.",
  corrected: "Correction saved.",
  removed: "Product removed from the active list.",
};

export default async function Products({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    place?: string;
    page?: string;
    notice?: string;
  }>;
}) {
  const query = await searchParams;
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 120) : "";
  const page = parsePage(query.page);
  const target = !q && query.place ? parsePlace(query.place) : null;
  if (query.place && !q && !target) notFound();
  const [locationData, results] = await Promise.all([
    q ? null : getPlaces(),
    browse(q, target, page),
  ]);
  const { categories, places, subcategories } = locationData ?? {
    categories: [],
    places: [],
    subcategories: [],
  };
  const place = q
    ? null
    : (places.find((p) => placeKey(p) === query.place) ?? null);
  if (query.place && !q && !place) notFound();
  const notice =
    query.notice && Object.hasOwn(notices, query.notice)
      ? notices[query.notice]
      : "";
  return (
    <ProductList
      q={q}
      page={page}
      place={place}
      categories={categories}
      subcategories={subcategories}
      {...results}
      notice={notice}
    />
  );
}
