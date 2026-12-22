import type { NextConfig } from "next";

/**
 * Product images live in Supabase Storage, which serves them from
 * https://<project-ref>.supabase.co/storage/v1/object/public/<bucket>/...
 * We allow that host (derived from the env, never hardcoded) for next/image.
 */
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
let supabaseHost: string | undefined;
try {
  supabaseHost = supabaseUrl ? new URL(supabaseUrl).hostname : undefined;
} catch {
  supabaseHost = undefined;
}

const nextConfig: NextConfig = {
  images: {
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
};

export default nextConfig;
