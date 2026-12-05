import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "./app/_supabase/config";
import { notebookModeForHost } from "./app/_supabase/notebook";

const noStore = { "Cache-Control": "private, no-store" };

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const mode = notebookModeForHost(request.headers.get("host"), "proxy");
  if (path === "/diary.html") {
    const notebookLaunch = request.nextUrl.searchParams.get("notebook") === "1";
    const legacyNavigation =
      request.headers.get("sec-fetch-mode") === "navigate";
    if (
      request.method === "GET" &&
      ((mode.kind === "hosted" && (notebookLaunch || legacyNavigation)) ||
        (mode.kind === "preview" && notebookLaunch))
    ) {
      const origin =
        mode.kind === "hosted" ? mode.siteOrigin : request.nextUrl.origin;
      return NextResponse.redirect(new URL("/mydiary/home", origin), {
        headers: { ...noStore, Vary: "Sec-Fetch-Mode" },
      });
    }
    return NextResponse.next({ headers: { Vary: "Sec-Fetch-Mode" } });
  }
  if (
    (path === "/mydiary" ||
      path.startsWith("/mydiary/") ||
      path.startsWith("/api/mydiary/")) &&
    mode.kind === "disabled"
  ) {
    return new NextResponse(null, { status: 404, headers: noStore });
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
    "/api/mydiary/:path*",
  ],
};
