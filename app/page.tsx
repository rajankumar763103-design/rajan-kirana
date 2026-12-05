import { redirect } from "next/navigation";
import { requireMember } from "./_catalogue/access";

import { notebookMode } from "./_supabase/notebook";

export default async function Home() {
  await requireMember();
  redirect(
    (await notebookMode()).kind === "disabled"
      ? "/diary.html"
      : "/mydiary/home",
  );
}
