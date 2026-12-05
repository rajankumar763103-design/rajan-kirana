import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  getSupabaseConfig,
  notebookPreviewEnabled,
} from "./app/_supabase/config";

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (
    path === "/diary.html" &&
    request.nextUrl.searchParams.get("notebook") === "1" &&
    notebookPreviewEnabled()
  ) {
    return NextResponse.redirect(new URL("/mydiary/home", request.url), {
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  if (path === "/diary.html") return NextResponse.next();
  if (
    (path === "/mydiary" ||
      path.startsWith("/mydiary/") ||
      path === "/api/mydiary/snapshot" ||
      path === "/api/mydiary/csv") &&
    !notebookPreviewEnabled()
  ) {
    return new NextResponse(null, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  let response = NextResponse.next({ request });
  const config = getSupabaseConfig();
  if (config) {
    const supabase = createServerClient(config.url, config.publishableKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values, headers) {
          for (const { name, value } of values)
            request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of values) {
            response.cookies.set(name, value, options);
          }
          for (const [name, value] of Object.entries(headers)) {
            response.headers.set(name, value);
          }
        },
      },
    });

    await supabase.auth.getClaims();
  }
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: [
    "/",
    "/catalogue/:path*",
    "/search",
    "/api/catalogue-search",
    "/api/diary-snapshot",
    "/api/backup-csv",
    "/api/diary-session",
    "/products",
    "/prices/:path*",
    "/edit/:path*",
    "/product/:path*",
    "/manage/:path*",
    "/sign-in",
    "/reset-password/:path*",
    "/staff/:path*",
    "/mydiary/:path*",
    "/diary.html",
    "/api/mydiary/snapshot",
    "/api/mydiary/csv",
  ],
};
