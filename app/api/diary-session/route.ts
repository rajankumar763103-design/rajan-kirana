import { createClient } from "../../_supabase/server";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return new Response(null, { status: 403, headers });
  const db = await createClient();
  if (!db) return new Response(null, { status: 503, headers });
  const { error } = await db.auth.signOut({ scope: "local" });
  return new Response(null, {
    status: error && error.name !== "AuthSessionMissingError" ? 503 : 204,
    headers,
  });
}
