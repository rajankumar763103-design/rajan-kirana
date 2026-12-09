"use server";

import { notFound } from "next/navigation";
import { decimal, parsePlace, safeReturn, shopToday, validId } from "./model";
import { notebookMember } from "./preview";
import { readNotebookSnapshot, type NotebookSnapshot } from "./snapshot";

export type ActionState = {
  error?: string;
  saved?: { from: string; notice: string; snapshot: NotebookSnapshot | null };
  snapshot?: NotebookSnapshot | null;
};
type PurchaseTarget = {
  id: string;
  revision: number;
  request: string;
  mrp: boolean;
  from: string;
  correction?: string;
};

function field(data: FormData, name: string) {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
}

function placements(data: FormData) {
  const values = [field(data, "place"), ...data.getAll("otherPlace")];
  const parsed = [...new Set(values)].map((value) =>
    typeof value === "string" ? parsePlace(value) : null,
  );
  return parsed.length <= 20 && parsed.every((p) => p !== null) ? parsed : null;
}

function purchase(data: FormData, mrp: boolean) {
  const mode = mrp && field(data, "mode") !== "direct" ? "discount" : "direct";
  const rateText = mode === "direct" ? field(data, "amount").trim() : "";
  const mrpText = mrp ? field(data, "mrp").trim() : "";
  const discountText =
    mode === "discount" ? field(data, "discount").trim() : "";
  const rate = mode === "direct" ? decimal(rateText, 2, 9999999999.99) : null;
  const price = mrpText ? decimal(mrpText, 2, 9999999999.99) : null;
  const discount = mode === "discount" ? decimal(discountText, 4, 100) : null;
  if (
    (mode === "direct" && rate === null) ||
    (mrpText && price === null) ||
    (mode === "discount" && (price === null || discount === null))
  )
    return null;
  return {
    rate_mode: mode,
    direct_price: rate,
    entered_mrp: price,
    entered_discount: discount,
  };
}

type RateMode = "direct" | "discount" | "direct-prices" | "prices" | "clear";

function cardPrices(
  mode: RateMode,
  amount: string,
  mrp: string,
  discount: string,
) {
  const rate = amount.trim() ? decimal(amount, 2, 9999999999.99) : null;
  const price = mrp.trim() ? decimal(mrp, 2, 9999999999.99) : null;
  const percent = discount.trim() ? decimal(discount, 4, 100) : null;
  const direct = mode === "direct" || mode === "direct-prices";
  if (
    (direct && rate === null) ||
    (mrp.trim() && price === null) ||
    (discount.trim() && percent === null) ||
    (mode === "discount" && (price === null || percent === null))
  )
    return null;
  return {
    rate_mode: mode,
    direct_price: direct ? rate : null,
    entered_mrp: price,
    entered_discount: percent,
  };
}

function failure(
  error: { code?: string; message?: string } | null,
): ActionState {
  if (error?.code === "40001")
    return {
      error:
        "This entry changed. Reload the page and review the latest values before saving.",
    };
  if (error?.code === "42501")
    return {
      error:
        "You don’t have permission for this change. Check your role and any Rakesh Masala assignment.",
    };
  if (error?.code === "55000")
    return {
      error: "myDiary is read-only right now. Your changes were not saved.",
    };
  if (
    error?.message === "Use a separate entry for a different purchasing unit"
  ) {
    return {
      error:
        "Add a separate product for a different purchasing unit. The existing purchase history uses this unit.",
    };
  }
  if (
    error?.code === "22023" ||
    error?.code === "22008" ||
    error?.code === "23514"
  ) {
    return {
      error:
        "Check the rate, date, unit and category. Your changes were not saved.",
    };
  }
  return {
    error: "Couldn’t confirm the save. Check the list before retrying.",
  };
}

async function saved(
  member: Awaited<ReturnType<typeof notebookMember>>,
  from: string,
  notice: string,
): Promise<ActionState> {
  const snapshot = await readNotebookSnapshot(member.db, member.userId)
    .then((result) => result.snapshot)
    .catch(() => null);
  return { saved: { from: safeReturn(from), notice, snapshot } };
}

export async function saveProduct(
  target: { id: string; revision: number | null; from: string },
  _previous: ActionState,
  data: FormData,
): Promise<ActionState> {
  const member = await notebookMember();
  const { db } = member;
  const id =
    target.revision === null ? field(data, "entryId") || target.id : target.id;
  if (!validId(id)) notFound();
  const name = field(data, "name");
  const unit = field(data, "unit");
  const locations = placements(data);
  if (!name.trim() || name.length > 250 || unit.length > 120 || !locations) {
    return { error: "Enter a product name and choose a category." };
  }
  const args = {
    entry: id,
    name,
    unit: unit.trim() ? unit : null,
    locations,
    confirm_rakesh: data.has("confirmRakesh"),
  };
  if (target.revision === null) {
    const special = locations.some((p) => p.root === "mrp");
    const amount = field(data, "amount").trim();
    const mrp = special ? field(data, "mrp").trim() : "";
    const discount = special ? field(data, "discount").trim() : "";
    const useDiscount =
      special && field(data, "mode") === "discount" && mrp && discount;
    const price =
      amount || mrp || discount
        ? cardPrices(
            useDiscount
              ? "discount"
              : amount
                ? special
                  ? "direct-prices"
                  : "direct"
                : "prices",
            amount,
            mrp,
            discount,
          )
        : {};
    if (!price) return { error: "Check the purchase rate, MRP and discount." };
    const { error } = await db.rpc("diary_add_product", { ...args, ...price });
    return error ? failure(error) : saved(member, target.from, "added");
  }
  const { error } = await db.rpc("diary_save_entry", {
    ...args,
    expected: target.revision,
  });
  return error ? failure(error) : saved(member, target.from, "updated");
}

export async function savePurchase(
  target: PurchaseTarget,
  _previous: ActionState,
  data: FormData,
): Promise<ActionState> {
  const member = await notebookMember();
  const { db } = member;
  if (!validId(target.id)) notFound();
  const price = purchase(data, target.mrp);
  if (!price) return { error: "Check the purchase rate, MRP and discount." };
  // Daily purchases use the database's shop date at save time.
  const date = target.correction ? field(data, "date") : "";
  if (
    target.correction &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > shopToday())
  )
    return { error: "Choose a valid purchase date that is today or earlier." };
  const note = field(data, "reason").trim();
  if (target.correction && (!note || note.length > 250))
    return { error: "Enter a short reason for the correction." };
  const { error } = await db.rpc("diary_record_purchase", {
    entry: target.id,
    expected: target.revision,
    request: target.request,
    ...price,
    confirm_newer_than_legacy: data.has("newer"),
    ...(target.correction
      ? {
          event_kind: "correction",
          target_event: target.correction,
          actual_date: date,
          note,
        }
      : {}),
  });
  return error
    ? failure(error)
    : saved(member, target.from, target.correction ? "corrected" : "rate");
}

export async function removeProduct(target: {
  id: string;
  revision: number;
  from: string;
}): Promise<ActionState> {
  const member = await notebookMember();
  const { db, admin } = member;
  if (!admin || !validId(target.id)) notFound();
  const { error } = await db.rpc("diary_set_archived", {
    entries: [target.id],
    revisions: [target.revision],
    archive: true,
  });
  return error ? failure(error) : saved(member, target.from, "removed");
}

export type RateDraft = {
  id: string;
  revision: number;
  request: string;
  mode: RateMode;
  amount: string;
  mrp: string;
  discount: string;
  newer: boolean;
};

export async function saveRates(drafts: RateDraft[]): Promise<ActionState> {
  const member = await notebookMember();
  const { db } = member;
  if (drafts.length < 1 || drafts.length > 100)
    return { error: "Save up to 100 changed rates at a time." };
  const changes = [];
  for (const draft of drafts) {
    if (
      !validId(draft.id) ||
      !validId(draft.request) ||
      !Number.isSafeInteger(draft.revision)
    )
      return { error: "Reload the catalogue before saving again." };
    const price = cardPrices(
      draft.mode,
      draft.amount,
      draft.mrp,
      draft.discount,
    );
    if (!price)
      return {
        error:
          "Check the amounts, MRPs and discounts. Your changes are still here.",
      };
    changes.push({
      entry: draft.id,
      expected: draft.revision,
      request: draft.request,
      ...price,
      confirm_newer_than_legacy: draft.newer,
    });
  }
  const { error } = await db.rpc("diary_save_rates", { changes });
  if (error) {
    if (error.code === "55000") return failure(error);
    if (error.code === "40001")
      return {
        error:
          "A product changed before this batch saved. Cancel and review the latest rates before trying again.",
      };
    return {
      error:
        "Couldn’t confirm the save. Your changes are still here. Try saving again.",
    };
  }
  const snapshot = await readNotebookSnapshot(db, member.userId)
    .then((result) => result.snapshot)
    .catch(() => null);
  return { snapshot };
}
