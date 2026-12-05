"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { CsvError, maxCsvBytes } from "../../_backup/csv";
import { getPlaces } from "../_lib/data";
import { placeKey } from "../_lib/model";
import { notebookMember } from "../_lib/preview";
import { parseNotebookCsv } from "./format";

type Problem = { row?: number; code: string; column?: string };
type Preview = {
  token?: string;
  applied?: number;
  similar?: number;
  problems?: Problem[];
};
export type CsvState = Preview & {
  sample?: {
    name: string | null;
    unit: string | null;
    placements: string[];
    amount: string | null;
    date: string | null;
  }[];
  count?: number;
  legacy?: boolean;
};

export async function importNotebookCsv(
  previous: CsvState,
  form: FormData,
): Promise<CsvState> {
  const { admin, db } = await notebookMember();
  if (!admin) notFound();
  const file = form.get("file");
  if (!(file instanceof File) || !file.size || file.size > maxCsvBytes)
    return { problems: [{ code: "limit" }] };
  const confirm = form.get("operation") === "apply";
  if (confirm && !previous.token) return { problems: [{ code: "changed" }] };
  const bytes = Buffer.from(await file.arrayBuffer());
  const hash = createHash("sha256").update(bytes).digest("hex");
  let parsed;
  const { places, subcategories } = await getPlaces();
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    parsed = parseNotebookCsv(text);
    if (parsed.legacy) {
      const { data, error } = await db
        .from("selling_units")
        .select("code,name_en")
        .is("archived_at", null);
      if (error || !data) return { problems: [{ code: "failed" }] };
      const locations: Record<string, string> = {
        rasan: "rashan",
        "general-items": "general",
        "pooja-samagri": "pooja",
        "snacks-toffee": "snacks",
        tobacco: "tobacco",
        "rakesh-masala": "mrp",
      };
      for (const folder of subcategories)
        if (folder.seed_key && folder.seed_key !== "rakesh")
          locations[folder.seed_key] = folder.root_key + "/" + folder.id;
      parsed = parseNotebookCsv(text, {
        locations,
        units: Object.fromEntries(data.map((row) => [row.code, row.name_en])),
      });
    }
  } catch (error) {
    return {
      problems: [
        error instanceof CsvError
          ? { code: error.code, row: error.row, column: error.column }
          : { code: "encoding" },
      ],
    };
  }
  const { data, error } = await db.rpc("diary_csv_import", {
    batch: parsed.batch,
    file_hash: hash,
    confirmation: confirm ? previous.token : null,
  });
  if (error || !data) {
    const code =
      error?.code === "55000"
        ? "readOnly"
        : error?.code === "23505"
          ? "existing"
          : "failed";
    return { problems: [{ code }] };
  }
  const result = data as Preview;
  if (result.applied) {
    revalidatePath("/mydiary", "layout");
    return result;
  }
  if (result.problems?.length) return result;
  const labels = new Map(places.map((place) => [placeKey(place), place.label]));
  return {
    ...result,
    count: parsed.batch.length,
    legacy: parsed.legacy,
    sample: parsed.batch.slice(0, 12).map((entry) => ({
      name: entry.name,
      unit: entry.unit,
      amount: entry.current_rate,
      date: entry.purchase_date,
      placements: entry.locations.map(
        (location) => labels.get(placeKey(location)) ?? placeKey(location),
      ),
    })),
  };
}
