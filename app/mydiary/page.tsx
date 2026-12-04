import Link from "next/link";
import { notFound } from "next/navigation";
import { browse, getPlaces } from "./_lib/data";
import {
  dateLabel,
  entryName,
  listHref,
  notebook,
  parsePage,
  placeKey,
  priceLabel,
  rowTone,
  withFrom,
} from "./_lib/model";
import { ListLink, RestoreList } from "./_components/controls";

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
  const { categories, places, subcategories } = await getPlaces();
  const place = q
    ? null
    : (places.find((p) => placeKey(p) === query.place) ?? null);
  if (query.place && !q && !place) notFound();
  const placeParam = place ? placeKey(place) : "";
  const href = listHref({ q, place: placeParam, page });
  const { entries, more } = await browse(q, place, page);
  const notice =
    query.notice && Object.hasOwn(notices, query.notice)
      ? notices[query.notice]
      : "";
  const title = q
    ? "Search results"
    : (place?.label.split(" / ").at(-1) ?? "All Products");
  return (
    <>
      <RestoreList from={href} saved={Boolean(notice)} />
      {place && (
        <nav aria-label="Category path" className="md-crumb">
          <Link href={notebook}>All Products</Link>
          {place.folder && (
            <>
              <span>/</span>
              <Link href={listHref({ place: place.root })}>
                {categories.find((c) => c.root_key === place.root)?.name}
              </Link>
            </>
          )}
        </nav>
      )}
      <div className="md-titlebar">
        <h1>{title}</h1>
        <ListLink
          href={withFrom(
            notebook + "/new",
            href,
            place ? { place: placeParam } : undefined,
          )}
          from={href}
          className="md-primary"
          label="Add Product"
        >
          Add Product
        </ListLink>
      </div>
      {q && <p className="md-muted md-query">All categories · “{q}”</p>}
      {notice && (
        <p role="status" className="md-notice">
          {notice}
        </p>
      )}
      {!q &&
        (!place ? (
          <details className="md-browse md-disclosure">
            <summary>Browse categories</summary>
            <div className="md-chips">
              {categories.map((c) => (
                <Link key={c.root_key} href={listHref({ place: c.root_key })}>
                  {c.name}
                </Link>
              ))}
            </div>
          </details>
        ) : (
          !place.folder &&
          subcategories.some((folder) => folder.root_key === place.root) && (
            <nav className="md-chips md-folders" aria-label="Subcategories">
              {subcategories
                .filter((f) => f.root_key === place.root)
                .map((f) => (
                  <Link
                    key={f.id}
                    href={listHref({
                      place: placeKey({ root: f.root_key, folder: f.id }),
                    })}
                  >
                    {f.name}
                  </Link>
                ))}
            </nav>
          )
        ))}
      {entries.length ? (
        <ul className="md-list" aria-label="Products">
          {entries.map((entry) => {
            const name = entryName(entry);
            const rate = priceLabel(entry.amount);
            const base = notebook + "/" + entry.id;
            return (
              <li className={"md-row md-tone-" + rowTone(name)} key={entry.id}>
                <ListLink
                  href={withFrom(base, href)}
                  from={href}
                  className="md-name-link"
                  label={name + ", " + (entry.unit_label ?? "unit unknown")}
                >
                  <strong>{name}</strong>
                  <small>
                    {entry.unit_label ?? "Unit unknown"}
                    {entry.mrp_enabled && (
                      <span className="md-mrp"> · MRP based</span>
                    )}
                  </small>
                </ListLink>
                <div className="md-rate-side">
                  <ListLink
                    href={withFrom(base + "/rate", href)}
                    from={href}
                    className="md-rate"
                    label={
                      entry.amount === null
                        ? "Add rate for " +
                          name +
                          ", " +
                          (entry.unit_label ?? "unit unknown")
                        : "Edit rate for " +
                          name +
                          ", " +
                          (entry.unit_label ?? "unit unknown") +
                          ", " +
                          rate
                    }
                  >
                    {rate}
                  </ListLink>
                  <small>
                    {dateLabel(entry.purchase_date, entry.amount !== null)}
                  </small>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="md-empty">
          {q
            ? "No products match this search."
            : "No products in this list yet."}
        </p>
      )}
      {(page > 1 || more) && (
        <nav className="md-pagination" aria-label="Product pages">
          {page > 1 && (
            <Link href={listHref({ q, place: placeParam, page: page - 1 })}>
              Previous
            </Link>
          )}
          <span>Page {page}</span>
          {more && page < 9999 && (
            <Link href={listHref({ q, place: placeParam, page: page + 1 })}>
              Next
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
