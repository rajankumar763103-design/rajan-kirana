import { shopAccess } from "../../../_catalogue/access";
import { writeTable } from "../../../_backup/csv";
import { notebookMode } from "../../../_supabase/notebook";
import { columns, type CsvRow } from "../../../mydiary/_csv/format";
import { shopToday } from "../../../mydiary/_lib/model";

const headers = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(request: Request) {
  if ((await notebookMode()).kind === "disabled")
    return new Response(null, { status: 404, headers });
  const member = await shopAccess();
  if (member.status === "signed-out")
    return new Response(null, { status: 401, headers });
  if (member.status !== "active" || !member.admin)
    return new Response(null, { status: 403, headers });
  const template = new URL(request.url).searchParams.get("template") === "1";
  const result = template
    ? { data: [], error: null }
    : await member.db.rpc("diary_csv_export");
  if (result.error || !Array.isArray(result.data))
    return new Response(null, { status: 503, headers });
  return new Response(writeTable(columns, result.data as CsvRow[]), {
    headers: {
      ...headers,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="mydiary-v2-' +
        (template ? "template" : shopToday()) +
        '.csv"',
    },
  });
}
