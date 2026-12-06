import { createClient } from "../../../_supabase/server";
import { getSupabaseConfig } from "../../../_supabase/config";
import { notebookMode } from "../../../_supabase/notebook";
import { snapshotScope } from "../../../mydiary/_lib/scope";

const headers = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
  "X-MyDiary-Snapshot": "2",
};
const failure = (status: number) => Response.json(null, { status, headers });

export async function GET() {
  if ((await notebookMode()).kind === "disabled") return failure(404);
  const config = getSupabaseConfig();
  const db = await createClient();
  if (!config || !db) return failure(503);
  try {
    const { data, error } = await db.auth.getUser();
    if (error)
      return failure(
        error.name === "AuthSessionMissingError" ||
          error.status === 401 ||
          error.status === 403
          ? 401
          : 503,
      );
    if (!data.user) return failure(401);
    const snapshot = await db.rpc("diary_snapshot_v2");
    if (snapshot.error) return failure(503);
    if (!snapshot.data) return failure(403);
    return Response.json(
      { ...snapshot.data, scope: snapshotScope(config.url, data.user.id) },
      { headers },
    );
  } catch {
    return failure(503);
  }
}
