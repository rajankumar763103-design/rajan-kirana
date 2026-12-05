type SupabaseConfig = { url: string; publishableKey: string } | null;
export type NotebookMode =
  | { kind: "disabled" }
  | { kind: "preview" }
  | { kind: "hosted"; siteOrigin: string };

type Deployment = {
  preview?: string;
  hosted?: string;
  productionBuild: boolean;
  approvedSite?: string;
  approvedProject?: string;
  approvedSiteId?: string;
  recoveryOrigin?: string;
  buildSite?: string;
  buildSiteId?: string;
  platformSite?: string;
  platformSiteId?: string;
};

function origin(value: string | undefined, protocol: "https:" | "http:") {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === protocol &&
      (value === url.origin || value === url.origin + "/")
      ? url
      : null;
  } catch {
    return null;
  }
}

const disabled = { kind: "disabled" } as const;
const siteId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const projectHost = /^[a-z0-9]{20}\.supabase\.co$/;

export function resolveNotebookMode(
  config: SupabaseConfig,
  deployment: Deployment,
  host: string | null,
  checkRuntimeSite = true,
): NotebookMode {
  if (!config?.publishableKey.startsWith("sb_publishable_")) return disabled;

  // Preserve the explicit fixture mode. A mixed configuration always fails closed.
  if (
    deployment.preview === "1" &&
    !deployment.productionBuild &&
    !deployment.hosted
  ) {
    const preview = origin(config.url, "http:");
    if (preview?.hostname === "127.0.0.1" && preview.port)
      return { kind: "preview" };
  }
  if (
    deployment.preview ||
    deployment.hosted !== "1" ||
    !deployment.productionBuild
  )
    return disabled;

  const site = origin(deployment.approvedSite, "https:");
  const project = origin(config.url, "https:");
  if (
    !site ||
    site.port ||
    host !== site.host ||
    origin(deployment.buildSite, "https:")?.origin !== site.origin ||
    origin(deployment.recoveryOrigin, "https:")?.origin !== site.origin ||
    !siteId.test(deployment.approvedSiteId ?? "") ||
    deployment.buildSiteId !== deployment.approvedSiteId ||
    (checkRuntimeSite &&
      (origin(deployment.platformSite, "https:")?.origin !== site.origin ||
        deployment.platformSiteId !== deployment.approvedSiteId)) ||
    !project ||
    project.port ||
    !projectHost.test(project.hostname) ||
    origin(deployment.approvedProject, "https:")?.origin !== project.origin
  )
    return disabled;
  return { kind: "hosted", siteOrigin: site.origin };
}
