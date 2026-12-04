export function getSupabaseConfig() {
  // Next.js exposes only explicitly named NEXT_PUBLIC_* variables in the browser.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey?.startsWith("sb_publishable_")) return null;
  return { url, publishableKey };
}

export function notebookPreviewEnabled() {
  if (process.env.MYDIARY_PREVIEW !== "1") return false;
  try {
    const config = getSupabaseConfig();
    const url = config && new URL(config.url);
    return Boolean(
      url &&
      url.protocol === "http:" &&
      url.hostname === "127.0.0.1" &&
      url.port &&
      url.pathname === "/" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash,
    );
  } catch {
    return false;
  }
}
