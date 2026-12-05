import Link from "next/link";
import { notFound } from "next/navigation";
import { ArchiveSelection } from "../../_components/admin-controls";
import { browse } from "../../_lib/data";
import { entryName, parsePage } from "../../_lib/model";
import { notebookMember } from "../../_lib/preview";

export default async function RemoveProducts({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; notice?: string }>;
}) {
  const { admin } = await notebookMember();
  if (!admin) notFound();
  const query = await searchParams;
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 120) : "";
  const page = parsePage(query.page);
  const { entries, more } = await browse(q, null, page);
  const href = (number: number) =>
    "/mydiary/settings/remove?" +
    new URLSearchParams({ q, page: String(number) });
  return (
    <>
      <Link className="md-back" href="/mydiary/settings">
        ← Settings
      </Link>
      <h1>Remove Products</h1>
      {query.notice === "products-removed" && (
        <p className="md-notice" role="status">
          Selected products removed. Purchase history kept.
        </p>
      )}
      <form
        className="md-search md-removal-search"
        action="/mydiary/settings/remove"
      >
        <input
          aria-label="Find products to remove"
          name="q"
          defaultValue={q}
          placeholder="Name or unit"
          maxLength={120}
        />
        <button>Find</button>
      </form>
      {entries.length ? (
        <ArchiveSelection
          key={q + "/" + page}
          kind="products"
          items={entries.map((entry) => ({
            id: entry.id,
            name: entryName(entry),
            unit: entry.unit_label ?? "Unit unknown",
            revision: entry.revision,
          }))}
        />
      ) : (
        <p className="md-empty">No matching products.</p>
      )}
      <nav className="md-pagination" aria-label="Pages">
        {page > 1 && <Link href={href(page - 1)}>Previous</Link>}
        {more && <Link href={href(page + 1)}>Next</Link>}
      </nav>
    </>
  );
}
