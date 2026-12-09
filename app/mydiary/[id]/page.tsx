import Link from "next/link";
import { InlineRate } from "../_components/inline-rates";
import { GuardedForm } from "../_components/controls";
import { removeProduct } from "../_lib/actions";
import { getAssignments, getEntry, getHistory, getPlaces } from "../_lib/data";
import {
  dateLabel,
  entryName,
  notebook,
  parsePage,
  placeKey,
  priceLabel,
  safeReturn,
  withFrom,
} from "../_lib/model";
import { notebookMember } from "../_lib/preview";

export default async function Details({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string; history?: string }>;
}) {
  const [{ id }, query, { admin }] = await Promise.all([
    params,
    searchParams,
    notebookMember(),
  ]);
  const page = parsePage(query.history);
  const entry = await getEntry(id);
  const [history, assignments, { places }] = await Promise.all([
    getHistory(id, page),
    getAssignments(id),
    getPlaces(),
  ]);
  const from = safeReturn(query.from);
  const base = notebook + "/" + id;
  const locationKeys = new Set(assignments.map(placeKey));
  return (
    <>
      <Link
        className="md-back"
        href={from + (from.includes("?") ? "&" : "?") + "resume=1"}
        scroll={false}
      >
        ← Back to products
      </Link>
      <div className="md-detail-header">
        <h1>{entryName(entry)}</h1>
        <p className="md-muted">
          {entry.unit_label ?? "Unit unknown"}
          {entry.mrp_enabled ? " · MRP based" : ""}
        </p>
      </div>
      <section className="md-detail-rate" aria-label="Current purchase rate">
        <div>
          <span>Current purchase rate</span>
          <strong>{priceLabel(entry.amount)}</strong>
          <small>{dateLabel(entry.purchase_date, entry.amount !== null)}</small>
        </div>
        <InlineRate entry={entry} />
      </section>
      {entry.needs_rate_review && (
        <p className="md-muted">
          An earlier rate needs review because its buying unit is unclear.
        </p>
      )}
      <section className="md-detail-section">
        <div className="md-section-title">
          <h2>Categories</h2>
          <Link
            href={withFrom(base + "/edit", from, {
              revision: String(entry.revision),
            })}
            className="md-text-link"
          >
            Edit details
          </Link>
        </div>
        <ul className="md-assigned">
          {places
            .filter((place) => locationKeys.has(placeKey(place)))
            .map((place) => (
              <li key={placeKey(place)}>{place.label}</li>
            ))}
        </ul>
      </section>
      <section className="md-detail-section">
        <h2>Purchase history</h2>
        {history.events.length === 0 &&
          history.legacyChanges.length === 0 &&
          !history.legacyObservation && (
            <p className="md-muted">No purchase history yet.</p>
          )}
        {history.events.length > 0 && (
          <ul className="md-history">
            {history.events.map((event) => (
              <li key={event.id}>
                <div>
                  <strong>
                    {event.kind === "void"
                      ? "Voided purchase"
                      : priceLabel(event.amount)}
                  </strong>
                  <small>
                    {event.purchaseDate
                      ? dateLabel(event.purchaseDate)
                      : "Recorded " + dateLabel(event.recordedAt)}
                    {event.superseded
                      ? " · Corrected"
                      : event.kind === "correction"
                        ? " · Correction"
                        : ""}
                  </small>
                  {!event.eligible && event.kind !== "void" && (
                    <small>Recorded in history · current rate unchanged</small>
                  )}
                  {event.reason && <small>{event.reason}</small>}
                </div>
                {!event.superseded && event.kind !== "void" && (
                  <Link
                    className="md-text-link"
                    href={withFrom(base + "/rate", from, {
                      event: event.id,
                      revision: String(entry.revision),
                      history: String(page),
                    })}
                  >
                    Correct
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
        {(history.legacyObservation || history.legacyChanges.length > 0) && (
          <details className="md-disclosure md-legacy">
            <summary>Earlier rate records</summary>
            <p className="md-muted">
              Recorded dates show when a rate changed. The purchase dates are
              unknown.
            </p>
            {history.legacyObservation && (
              <p>
                {priceLabel(history.legacyObservation.amount)} · Recorded{" "}
                {dateLabel(history.legacyObservation.rateChangedAt)}
              </p>
            )}
            <ul className="md-history">
              {history.legacyChanges.map((change) => (
                <li key={change.id}>
                  <span>
                    {priceLabel(change.previous.amount)} →{" "}
                    {priceLabel(change.next.amount)}
                  </span>
                  <small>{dateLabel(change.next.recordedAt)}</small>
                </li>
              ))}
            </ul>
          </details>
        )}
        {(page > 1 || history.more) && (
          <nav className="md-pagination" aria-label="History pages">
            {page > 1 && (
              <Link href={withFrom(base, from, { history: String(page - 1) })}>
                Newer
              </Link>
            )}
            {history.more && (
              <Link href={withFrom(base, from, { history: String(page + 1) })}>
                Older
              </Link>
            )}
          </nav>
        )}
      </section>
      {admin && (
        <GuardedForm
          inline
          from={from}
          label="Remove Product"
          confirm={
            "Remove " +
            entryName(entry) +
            " from the active list? Its purchase history will be kept."
          }
          action={removeProduct.bind(null, {
            id,
            revision: entry.revision,
            from,
          })}
        />
      )}
    </>
  );
}
