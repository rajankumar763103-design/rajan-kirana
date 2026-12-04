import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { ProductForm, PurchaseForm } from "../../_components/controls";
import { saveProduct, savePurchase } from "../../_lib/actions";
import {
  getAssignments,
  getEntry,
  getHistory,
  getPlaces,
  getUnits,
} from "../../_lib/data";
import {
  dateLabel,
  entryName,
  notebook,
  parsePage,
  placeKey,
  priceLabel,
  safeReturn,
  shopToday,
  withFrom,
} from "../../_lib/model";
import Link from "next/link";

export default async function Editor({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; operation: string }>;
  searchParams: Promise<{ from?: string; event?: string; history?: string }>;
}) {
  const [{ id, operation }, query] = await Promise.all([params, searchParams]);
  if (operation !== "edit" && operation !== "rate") notFound();
  const from = safeReturn(query.from);
  const entry = await getEntry(id);
  const today = shopToday();
  if (operation === "edit") {
    const [assignments, { places }, units] = await Promise.all([
      getAssignments(id),
      getPlaces(),
      getUnits(),
    ]);
    const keys = new Set(assignments.map(placeKey));
    const [selected = "", ...other] = places
      .map(placeKey)
      .filter((key) => keys.has(key));
    return (
      <>
        <h1>Edit Product</h1>
        <ProductForm
          action={saveProduct.bind(null, {
            id,
            revision: entry.revision,
            from,
          })}
          entry={entry}
          places={places}
          selected={selected}
          other={other}
          units={units}
          today={today}
          from={from}
        />
      </>
    );
  }
  const history = query.event
    ? await getHistory(id, parsePage(query.history))
    : null;
  const correction = history?.events.find(
    (event) =>
      event.id === query.event && event.kind !== "void" && !event.superseded,
  );
  if (query.event && !correction) notFound();
  return (
    <>
      <h1>
        {correction
          ? "Correct Purchase"
          : entry.amount === null
            ? "Add Rate"
            : "Edit Rate"}
      </h1>
      <div className="md-editor-product">
        <strong>{entryName(entry)}</strong>
        <span>{entry.unit_label ?? "Unit unknown"}</span>
        <p>
          Current rate <b>{priceLabel(entry.amount)}</b>{" "}
          <small>
            · {dateLabel(entry.purchase_date, entry.amount !== null)}
          </small>
        </p>
        {correction && (
          <p>
            Correcting {priceLabel(correction.amount)} ·{" "}
            {dateLabel(correction.purchaseDate)}
          </p>
        )}
      </div>
      {entry.unit_label === null ? (
        <p className="md-empty">
          Set the buying unit in{" "}
          <Link href={withFrom(notebook + "/" + id + "/edit", from)}>
            Edit Product
          </Link>{" "}
          before entering a rate.
        </p>
      ) : (
        <PurchaseForm
          action={savePurchase.bind(null, {
            id,
            revision: entry.revision,
            mrp: entry.mrp_enabled,
            request: randomUUID(),
            from,
            correction: correction?.id,
          })}
          entry={entry}
          correction={correction}
          today={today}
          from={from}
        />
      )}
    </>
  );
}
