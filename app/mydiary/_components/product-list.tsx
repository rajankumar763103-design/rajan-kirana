"use client";

import Link from "next/link";
import {
  dateLabel,
  entryName,
  listHref,
  notebook,
  placeKey,
  rowTone,
  withFrom,
  type Entry,
  type Place,
  type Root,
} from "../_lib/model";
import { ListLink, RestoreList } from "./controls";

import { InlineRate } from "./inline-rates";

export function ProductList({
  q,
  page,
  place,
  categories,
  subcategories,
  entries,
  more,
  notice = "",
  onPage,
}: {
  q: string;
  page: number;
  place: Place | null;
  categories: Root[];
  subcategories: Array<{ id: string; root_key: string; name: string }>;
  entries: Entry[];
  more: boolean;
  notice?: string;
  onPage?: (page: number) => void;
}) {
  const placeParam = place ? placeKey(place) : "";
  const href = listHref({ q, place: placeParam, page });
  const title = q
    ? "Search results"
    : (place?.label.split(" / ").at(-1) ?? "All Products");
  return (
    <>
      <RestoreList from={href} saved={Boolean(notice)} />
      {place && (
        <nav aria-label="Category path" className="md-crumb">
          <Link prefetch={false} href={notebook}>
            All Products
          </Link>
          {place.folder && (
            <>
              <span>/</span>
              <Link prefetch={false} href={listHref({ place: place.root })}>
                {categories.find((c) => c.root_key === place.root)?.name}
              </Link>
            </>
          )}
        </nav>
      )}
      <div className="md-titlebar">
        <h1>{title}</h1>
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
                <Link
                  prefetch={false}
                  key={c.root_key}
                  href={listHref({ place: c.root_key })}
                >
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
                    prefetch={false}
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
            const base = notebook + "/" + entry.id;
            return (
              <li
                className={
                  "md-row md-tone-" +
                  rowTone(name) +
                  (entry.mrp_enabled ? " md-row-mrp" : "")
                }
                key={entry.id}
              >
                <ListLink
                  href={withFrom(base, href)}
                  from={href}
                  className="md-name-link"
                  label={name + ", " + (entry.unit_label ?? "unit unknown")}
                >
                  <strong>{name}</strong>
                  <small>{entry.unit_label ?? "Unit unknown"}</small>
                </ListLink>
                <div className="md-rate-side">
                  <InlineRate entry={entry} />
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
          {page > 1 &&
            (onPage ? (
              <button
                type="button"
                className="md-outline"
                onClick={() => onPage(page - 1)}
              >
                Previous
              </button>
            ) : (
              <Link
                prefetch={false}
                href={listHref({ q, place: placeParam, page: page - 1 })}
              >
                Previous
              </Link>
            ))}
          <span>Page {page}</span>
          {more &&
            page < 9999 &&
            (onPage ? (
              <button
                type="button"
                className="md-outline"
                onClick={() => onPage(page + 1)}
              >
                Next
              </button>
            ) : (
              <Link
                prefetch={false}
                href={listHref({ q, place: placeParam, page: page + 1 })}
              >
                Next
              </Link>
            ))}
        </nav>
      )}
    </>
  );
}
