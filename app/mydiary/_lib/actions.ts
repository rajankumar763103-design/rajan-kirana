"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import {
  decimal,
  notebook,
  parsePlace,
  safeReturn,
  shopToday,
  validId,
} from "./model";
import { notebookMember } from "./preview";

export type ActionState = { error?: string };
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

function purchase(data: FormData, mrp: boolean, optional: boolean) {
  const mode =
    mrp && field(data, "mode") === "discount" ? "discount" : "direct";
  const rateText = field(data, "amount").trim();
  const mrpText = mrp ? field(data, "mrp").trim() : "";
  const discountText =
    mode === "discount" ? field(data, "discount").trim() : "";
  if (optional && mode === "direct" && !rateText && !mrpText) return {};
  const rate = mode === "direct" ? decimal(rateText, 2, 9999999999.99) : null;
  const price = mrpText ? decimal(mrpText, 2, 9999999999.99) : null;
  const discount = mode === "discount" ? decimal(discountText, 4, 100) : null;
  if (
    (mode === "direct" && rate === null) ||
    (mrpText && price === null) ||
    (mode === "discount" && (price === null || discount === null))
  )
    return null;
  const date = field(data, "date") || shopToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > shopToday()) return null;
  return {
    actual_date: date,
    rate_mode: mode,
    direct_price: rate,
    entered_mrp: price,
    entered_discount: discount,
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

function saved(from: string, notice: string): never {
  revalidatePath(notebook, "page");
  const target = safeReturn(from);
  redirect(
    target +
      (target.includes("?") ? "&" : "?") +
      new URLSearchParams({ notice }),
  );
}

export async function saveProduct(
  target: { id: string; revision: number | null; from: string },
  _previous: ActionState,
  data: FormData,
): Promise<ActionState> {
  const { db } = await notebookMember();
  if (!validId(target.id)) notFound();
  const name = field(data, "name");
  const unit = field(data, "unit");
  const locations = placements(data);
  if (
    !name.trim() ||
    name.length > 250 ||
    !unit.trim() ||
    unit.length > 120 ||
    !locations
  ) {
    return { error: "Enter a product name and unit, and choose a category." };
  }
  const args = {
    entry: target.id,
    name,
    unit,
    locations,
    confirm_rakesh: data.has("confirmRakesh"),
  };
  if (target.revision === null) {
    const price = purchase(
      data,
      locations.some((p) => p.root === "mrp"),
      true,
    );
    if (!price)
      return { error: "Check the purchase rate, MRP, discount and date." };
    const { error } = await db.rpc("diary_add_product", { ...args, ...price });
    return error ? failure(error) : saved(target.from, "added");
  }
  const { error } = await db.rpc("diary_save_entry", {
    ...args,
    expected: target.revision,
  });
  return error ? failure(error) : saved(target.from, "updated");
}

export async function savePurchase(
  target: PurchaseTarget,
  _previous: ActionState,
  data: FormData,
): Promise<ActionState> {
  const { db } = await notebookMember();
  if (!validId(target.id)) notFound();
  const price = purchase(data, target.mrp, false);
  if (!price)
    return { error: "Check the purchase rate, MRP, discount and date." };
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
      ? { event_kind: "correction", target_event: target.correction, note }
      : {}),
  });
  return error
    ? failure(error)
    : saved(target.from, target.correction ? "corrected" : "rate");
}

export async function removeProduct(target: {
  id: string;
  revision: number;
  from: string;
}): Promise<ActionState> {
  const { db, admin } = await notebookMember();
  if (!admin || !validId(target.id)) notFound();
  const { error } = await db.rpc("diary_set_archived", {
    entries: [target.id],
    revisions: [target.revision],
    archive: true,
  });
  return error ? failure(error) : saved(target.from, "removed");
}
