import { shopAccess } from "../../_catalogue/access";
import { writeCsv } from "../../_backup/csv";
import type { CsvRow } from "../../_backup/csv";

const headers = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};
export async function GET() {
  const user = await shopAccess();
  if (user.status !== "active")
    return new Response(null, { status: 401, headers });
  if (!user.admin) return new Response(null, { status: 403, headers });
  const { data, error } = await user.db.rpc("catalogue_csv_export");
  if (error || !Array.isArray(data))
    return new Response(null, { status: 503, headers });
  const date = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return new Response(writeCsv(data as CsvRow[]), {
    headers: {
      ...headers,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rajan-catalogue-${date}.csv"`,
    },
  });
}
