import "server-only";

import type { User } from "@supabase/supabase-js";
import { createAdminClient } from "./admin";
import { createClient } from "./server";

export interface AdminSession {
  user: User;
  email: string;
}

/**
 * Returns the signed-in admin or null.
 *
 * Two checks:
 *   1. The request carries a valid Supabase Auth session (cookies).
 *   2. That auth user has a row in public.admin_users (checked with the
 *      service-role client so RLS cannot hide it from us).
 */
export async function getAdminSession(): Promise<AdminSession | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;

  const admin = createAdminClient();
  const { data, error: adminError } = await admin
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (adminError || !data) return null;

  return { user, email: user.email ?? "" };
}

/**
 * Helper for /api/admin/* route handlers.
 * Returns a 401/403 Response when the caller is not an admin, otherwise null.
 */
export async function requireAdminApi(): Promise<Response | null> {
  const admin = await getAdminSession();
  if (admin) return null;

  return Response.json(
    { error: "Unauthorized. Sign in at /admin/login with an admin account." },
    { status: 401 },
  );
}
