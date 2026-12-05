import { notFound } from "next/navigation";
import { requireMember } from "../../_catalogue/access";
import { notebookMode } from "../../_supabase/notebook";

export async function notebookMember() {
  if ((await notebookMode()).kind === "disabled") notFound();
  return requireMember();
}
