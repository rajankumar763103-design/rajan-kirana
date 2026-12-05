import "server-only";
import { headers } from "next/headers";
import { getSupabaseConfig } from "./config";
import { resolveNotebookMode } from "./notebook-mode";

export function notebookModeForHost(
  host: string | null,
  execution: "proxy" | "server",
) {
  return resolveNotebookMode(
    getSupabaseConfig(),
    {
      preview: process.env.MYDIARY_PREVIEW,
      hosted: process.env.MYDIARY_HOSTED,
      productionBuild: process.env.MYDIARY_NETLIFY_PRODUCTION_BUILD === "1",
      approvedSite: process.env.MYDIARY_HOSTED_SITE_URL,
      approvedProject: process.env.MYDIARY_HOSTED_SUPABASE_URL,
      approvedSiteId: process.env.MYDIARY_HOSTED_NETLIFY_SITE_ID,
      recoveryOrigin: process.env.SHOP_APP_URL,
      buildSite: process.env.MYDIARY_NETLIFY_BUILD_SITE_URL,
      buildSiteId: process.env.MYDIARY_NETLIFY_BUILD_SITE_ID,
      platformSite: process.env.URL,
      platformSiteId: process.env.SITE_ID,
    },
    host,
    execution === "server",
  );
}

export async function notebookMode() {
  return notebookModeForHost((await headers()).get("host"), "server");
}
