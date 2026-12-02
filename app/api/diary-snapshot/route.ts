import { createHash } from "node:crypto";
import { createClient } from "../../_supabase/server";
import { getSupabaseConfig } from "../../_supabase/config";
import { getLanguage } from "../../_catalogue/language";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const failure = (status: number) => Response.json(null, { status, headers });

export async function GET() {
  const db = await createClient();
  const config = getSupabaseConfig();
  if (!db || !config) return failure(503);
  try {
    const {
      data: { user },
      error,
    } = await db.auth.getUser();
    if (error)
      return failure(
        error.name === "AuthSessionMissingError" ||
          error.status === 401 ||
          error.status === 403
          ? 401
          : 503,
      );
    if (!user) return failure(401);

    const { data, error: readError } = await db.rpc("diary_snapshot");
    if (readError) return failure(503);
    if (!data) return failure(403);

    const scope = createHash("sha256")
      .update(config.url)
      .update("\0")
      .update(user.id)
      .digest("hex");
    return Response.json(
      { ...data, scope, language: await getLanguage() },
      { headers },
    );
  } catch {
    return failure(503);
  }
}
