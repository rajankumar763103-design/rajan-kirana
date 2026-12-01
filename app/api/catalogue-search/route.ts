import { shopAccess } from "../../_catalogue/access";
import { listProducts } from "../../_catalogue/data";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const member = await shopAccess();
  if (member.status !== "active")
    return Response.json({ items: [] }, { status: 401, headers });
  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim().slice(0, 120);
  if (!query || query.length < 2)
    return Response.json({ items: [] }, { headers });
  const { items } = await listProducts(
    query,
    params.get("category"),
    1,
    member.db,
  );
  return Response.json({ items: items.slice(0, 6) }, { headers });
}
