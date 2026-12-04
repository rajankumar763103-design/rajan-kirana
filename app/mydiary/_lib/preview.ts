import { notFound } from "next/navigation";
import { requireMember } from "../../_catalogue/access";
import { notebookPreviewEnabled } from "../../_supabase/config";

export async function notebookMember() {
  if (!notebookPreviewEnabled()) notFound();
  return requireMember();
}
