"use server";

import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { notebookMember } from "./preview";
import { validId } from "./model";

type Result = {
  error?: string;
  saved?: boolean;
  preview?: {
    ids: string[];
    count: number;
    token?: string;
    revisions?: number[];
  };
};
const settings = "/mydiary/settings";
const text = (form: FormData, name: string) => String(form.get(name) ?? "");

async function manager() {
  const { admin, db } = await notebookMember();
  if (!admin) notFound();
  return db;
}

function done(path: string, notice: string): never {
  revalidatePath("/mydiary", "layout");
  redirect(settings + path + "?notice=" + notice);
}

function message(error: { code?: string }): Result {
  return {
    error:
      error.code === "40001"
        ? "This selection changed. Reload and review it before trying again."
        : error.code === "55000"
          ? "myDiary is read-only right now."
          : "Couldn’t save that change. Check your selection and try again.",
  };
}

export async function saveCategory(
  target: { root: string; id: string | null; revision: number | null },
  _state: Result,
  form: FormData,
): Promise<Result> {
  const db = await manager();
  const label = text(form, "name").trim();
  const order = text(form, "order");
  if (!label || label.length > 160 || !/^\d{1,6}$/.test(order))
    return { error: "Enter a name and an order of zero or higher." };
  const { error } = await db.rpc("diary_save_category", {
    root: target.root,
    folder: target.id,
    expected: target.revision,
    label,
    ordering: Number(order),
  });
  if (error) return message(error);
  revalidatePath(settings + "/categories");
  return { saved: true };
}

function idsFrom(form: FormData, limit: number) {
  const ids = form.getAll("selected").map(String);
  return ids.length &&
    ids.length <= limit &&
    new Set(ids).size === ids.length &&
    ids.every(validId)
    ? ids
    : null;
}

export async function removeFolders(
  state: Result,
  form: FormData,
): Promise<Result> {
  const db = await manager();
  if (form.has("confirm") && state.preview?.token) {
    const { error } = await db.rpc("diary_remove_folders", {
      folders: state.preview.ids,
      preview_token: state.preview.token,
    });
    return error ? message(error) : done("/categories", "folders-removed");
  }
  const ids = idsFrom(form, 50);
  if (!ids) return { error: "Select up to 50 subcategories." };
  const { data, error } = await db.rpc("diary_preview_folder_removal", {
    folders: ids,
  });
  return error
    ? message(error)
    : { preview: { ids, token: data.token, count: data.activeEntryCount } };
}

export async function removeProducts(
  state: Result,
  form: FormData,
): Promise<Result> {
  const db = await manager();
  if (form.has("confirm") && state.preview?.revisions) {
    const { error } = await db.rpc("diary_set_archived", {
      entries: state.preview.ids,
      revisions: state.preview.revisions,
      archive: true,
    });
    return error ? message(error) : done("/remove", "products-removed");
  }
  const ids = idsFrom(form, 100);
  if (!ids) return { error: "Select up to 100 products." };
  const { data, error } = await db
    .from("diary_catalogue")
    .select("id,revision")
    .in("id", ids);
  if (error || !data || data.length !== ids.length)
    return message(error ?? { code: "40001" });
  const revisions = new Map(data.map((row) => [row.id, row.revision]));
  // Use the revisions actually shown during selection, when available.
  const submitted = form
    .getAll("revision")
    .map((value) => String(value).split(":"));
  const expected = new Map(
    submitted.map(([id, revision]) => [id, Number(revision)]),
  );
  if (ids.some((id) => expected.get(id) !== revisions.get(id)))
    return message({ code: "40001" });
  return {
    preview: {
      ids,
      revisions: ids.map((id) => Number(revisions.get(id))),
      count: ids.length,
    },
  };
}
