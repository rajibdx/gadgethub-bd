/** Public site URL without a trailing slash (used for gateway redirect URLs). */
export function getSiteUrl(): string {
  const value = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return value.replace(/\/+$/, "");
}
