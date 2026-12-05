export function getSupabaseConfig() {
  // Next.js exposes only explicitly named NEXT_PUBLIC_* variables in the browser.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey?.startsWith("sb_publishable_")) return null;
  return { url, publishableKey };
}
