import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import { checkAdminPage } from "@/lib/admin-guard";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Admin login",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const configured = isSupabaseConfigured() && isAdminClientConfigured();

  if (configured) {
    const guard = await checkAdminPage();
    if (guard.ok) redirect("/admin");
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-zinc-100 px-4 py-10 dark:bg-zinc-950">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <p className="text-xs font-semibold tracking-widest text-zinc-500 uppercase">GadgetHub BD</p>
          <h1 className="mt-1 text-2xl font-bold">Admin panel</h1>
          <p className="mt-1 text-sm text-zinc-500">Sign in with your admin account to manage products and orders.</p>
        </div>

        <div className="card p-6">
          {configured ? (
            <Suspense fallback={<p className="text-center text-sm text-zinc-500">Loading…</p>}>
              <AdminLoginForm />
            </Suspense>
          ) : (
            <SetupNotice />
          )}
        </div>
      </div>
    </main>
  );
}

function SetupNotice() {
  return (
    <div className="space-y-3 text-sm">
      <h2 className="font-semibold">Supabase isn&apos;t configured yet</h2>
      <p className="text-zinc-600 dark:text-zinc-400">
        Add these values to <code className="rounded bg-zinc-100 px-1 py-0.5 text-xs dark:bg-zinc-800">.env.local</code>{" "}
        and restart the dev server:
      </p>
      <pre className="overflow-x-auto rounded-xl bg-zinc-950 p-3 text-xs leading-relaxed text-zinc-100">
        {`NEXT_PUBLIC_SUPABASE_URL=...\nNEXT_PUBLIC_SUPABASE_ANON_KEY=...\nSUPABASE_SERVICE_ROLE_KEY=...`}
      </pre>
      <p className="text-zinc-600 dark:text-zinc-400">
        Then run <code className="rounded bg-zinc-100 px-1 py-0.5 text-xs dark:bg-zinc-800">supabase/schema.sql</code> in
        the Supabase SQL Editor and create your admin user.
      </p>
    </div>
  );
}
