import { cache } from "react";
import { notFound } from "next/navigation";
import { readResult } from "../../_catalogue/access";
import { notebookMember } from "./preview";
import {
  pageSize,
  validId,
  type Entry,
  type History,
  type Location,
  type Place,
  type Root,
} from "./model";

export const getRoots = cache(async () => {
  const { db } = await notebookMember();
  return readResult(
    await db
      .from("diary_roots")
      .select("root_key,name")
      .order("sort_order")
      .order("id"),
  ) as Root[];
});

export const getPlaces = cache(async () => {
  const { db } = await notebookMember();
  const [categories, folders] = await Promise.all([
    getRoots(),
    db
      .from("diary_folders")
      .select("id,root_key,name,seed_key")
      .is("archived_at", null)
      .order("sort_order")
      .order("id"),
  ]);
  const subcategories = readResult(folders) as Array<{
    id: string;
    root_key: string;
    name: string;
    seed_key: string | null;
  }>;
  const places: Place[] = categories.flatMap(({ root_key: root, name }) => [
    { root, folder: null, label: name, isRakesh: false },
    ...subcategories
      .filter((folder) => folder.root_key === root)
      .map((folder) => ({
        root,
        folder: folder.id,
        label: name + " / " + folder.name,
        isRakesh: folder.seed_key === "rakesh",
      })),
  ]);
  return { categories, subcategories, places };
});

export async function browse(q: string, place: Location | null, page: number) {
  const { db } = await notebookMember();
  const entries = readResult(
    await db.rpc("diary_browse", {
      term: q,
      root: place?.root ?? null,
      folder: place?.folder ?? null,
      page_size: pageSize + 1,
      page_offset: (page - 1) * pageSize,
    }),
  ) as Entry[];
  return {
    entries: entries.slice(0, pageSize),
    more: entries.length > pageSize,
  };
}

export const getEntry = cache(async (id: string) => {
  const { db } = await notebookMember();
  if (!validId(id)) notFound();
  const { data, error } = await db
    .from("diary_catalogue")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Product unavailable");
  if (!data) notFound();
  return data as Entry;
});

export async function getAssignments(id: string) {
  const { db } = await notebookMember();
  const data = readResult(
    await db
      .from("diary_active_locations")
      .select("root_key,folder_id")
      .eq("entry_id", id),
  );
  return (data as Array<{ root_key: string; folder_id: string | null }>).map(
    ({ root_key: root, folder_id: folder }) => ({ root, folder }),
  );
}

export async function getUnits() {
  const { db } = await notebookMember();
  return (
    readResult(await db.rpc("diary_unit_suggestions")) as Array<{
      unit_label: string;
    }>
  ).map((row) => row.unit_label);
}

export async function getHistory(id: string, page = 1) {
  const { db } = await notebookMember();
  const { data, error } = await db.rpc("diary_purchase_history", {
    entry: id,
    page_size: 21,
    page_offset: (page - 1) * 20,
  });
  if (error) throw new Error("History unavailable");
  if (!data) notFound();
  const history = data as History;
  return {
    ...history,
    events: history.events.slice(0, 20),
    legacyChanges: history.legacyChanges.slice(0, 20),
    more: history.events.length > 20 || history.legacyChanges.length > 20,
  };
}
