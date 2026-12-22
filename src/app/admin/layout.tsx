import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminHeader } from "@/components/admin/AdminHeader";
import { checkAdminPage } from "@/lib/admin-guard";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin · GadgetHub BD" },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Protects every /admin page. The login page lives in its own route group
 * (src/app/(admin-auth)/admin/login) so it never passes through this layout,
 * and its URLs still resolve to /admin/login.
 *
 * The check happens server-side against admin_users — hiding the UI is never
 * the only line of defence: /api/admin/* re-checks on every request too.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const guard = await checkAdminPage();

  if (!guard.ok) {
    if (guard.reason === "not_configured") {
      // Without Supabase env vars the login form cannot work either; point the
      // admin at the setup instructions on /admin/login (which will show the
      // same notice and won't loop because it skips this layout).
      redirect("/admin/login");
    }
    redirect("/admin/login?next=/admin");
  }

  return (
    <div className="min-h-dvh bg-zinc-50 dark:bg-zinc-950">
      <AdminHeader email={guard.session.email} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
