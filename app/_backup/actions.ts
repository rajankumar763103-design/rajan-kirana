"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requirePermission } from "../_catalogue/access";
import { CsvError, maxCsvBytes, parseCsv } from "./csv";

export type ImportState = {
  stage?: "preview" | "applied" | "error";
  digest?: string;
  products?: number;
  variants?: number;
  sample?: { name: string; category: string; variants: number }[];
  problems?: { code: string; row?: number; column?: string }[];
};

export async function importCsv(
  _previous: ImportState,
  form: FormData,
): Promise<ImportState> {
  const db = await requirePermission("admin");
  const uploaded = form.get("file");
  if (
    !(uploaded instanceof File) ||
    !uploaded.size ||
    uploaded.size > maxCsvBytes
  )
    return { stage: "error", problems: [{ code: "limit" }] };
  const bytes = Buffer.from(await uploaded.arrayBuffer());
  const digest = createHash("sha256").update(bytes).digest("hex");
  const confirm = form.get("operation") === "apply";
  if (confirm && digest !== form.get("digest"))
    return { stage: "error", problems: [{ code: "changed" }] };
  try {
    const batch = parseCsv(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes),
    );
    const { data, error } = await db.rpc("catalogue_csv_import", {
      batch,
      confirm,
    });
    if (error || !data)
      return { stage: "error", problems: [{ code: "failed" }] };
    const result = data as {
      products: number;
      variants: number;
      problems: ImportState["problems"];
      applied: boolean;
    };
    if (result.applied) {
      revalidatePath("/", "layout");
      return {
        stage: "applied",
        products: result.products,
        variants: result.variants,
      };
    }
    return {
      stage: "preview",
      digest: result.problems?.length ? undefined : digest,
      products: result.products,
      variants: result.variants,
      problems: result.problems?.slice(0, 30),
      sample: batch.slice(0, 12).map((item) => ({
        name: item.nameEn ?? item.nameHi ?? "",
        category: item.category,
        variants: item.variants.length,
      })),
    };
  } catch (error) {
    return {
      stage: "error",
      problems: [
        error instanceof CsvError
          ? { code: error.code, row: error.row, column: error.column }
          : { code: "encoding" },
      ],
    };
  }
}
