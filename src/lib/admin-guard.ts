import { redirect } from "next/navigation";
import type { AdminSession } from "@/lib/supabase/auth";
import { getAdminSession } from "@/lib/supabase/auth";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export type AdminGuardResult =
  | { ok: true; session: AdminSession }
  | { ok: false; reason: "not_configured" | "unauthenticated" };

/**
 * Guards admin pages: returns the session, or redirects to /admin/login.
 * `next` carries the page the admin was trying to reach.
 */
export async function requireAdminPage(nextPath: string): Promise<AdminSession> {
  const guard = await checkAdminPage();
  if (guard.ok) return guard.session;
  if (guard.reason === "not_configured") return { user: {} as AdminSession["user"], email: "" };
  redirect(`/admin/login?next=${encodeURIComponent(nextPath)}`);
}

export async function checkAdminPage(): Promise<AdminGuardResult> {
  if (!isSupabaseConfigured() || !isAdminClientConfigured()) {
    return { ok: false, reason: "not_configured" };
  }
  const session = await getAdminSession();
  if (!session) return { ok: false, reason: "unauthenticated" };
  return { ok: true, session };
}
