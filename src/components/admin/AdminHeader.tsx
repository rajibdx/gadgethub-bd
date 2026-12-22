"use client";

import { ExternalLink, LogOut, Menu, X, Zap } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { cx } from "@/lib/format";

const NAV = [
  { href: "/admin", label: "Products" },
  { href: "/admin/orders", label: "Orders" },
] as const;

export function AdminHeader({ email }: { email: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // Even if the call fails, send the user back to login.
    } finally {
      router.push("/admin/login");
      router.refresh();
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/admin" className="inline-flex items-center gap-2 font-semibold">
            <span className="grid size-8 place-items-center rounded-lg bg-zinc-900 text-brand-400 dark:bg-brand-400 dark:text-zinc-950">
              <Zap className="size-4" aria-hidden />
            </span>
            <span>
              GadgetHub <span className="text-zinc-400">Admin</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 sm:flex" aria-label="Admin">
            {NAV.map((item) => {
              const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cx(
                    "rounded-lg px-3 py-1.5 text-sm font-medium transition",
                    active
                      ? "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-white"
                      : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/"
            target="_blank"
            className="hidden items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 sm:inline-flex dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            View store <ExternalLink className="size-3.5" aria-hidden />
          </Link>
          {email && <span className="hidden max-w-44 truncate text-xs text-zinc-500 md:inline">{email}</span>}
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            <LogOut className="size-3.5" aria-hidden /> {signingOut ? "Signing out…" : "Sign out"}
          </button>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-grid size-9 place-items-center rounded-lg border border-zinc-200 sm:hidden dark:border-zinc-700"
            aria-label={open ? "Close admin navigation" : "Open admin navigation"}
            aria-expanded={open}
          >
            {open ? <X className="size-4" aria-hidden /> : <Menu className="size-4" aria-hidden />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-zinc-200 px-4 py-3 sm:hidden dark:border-zinc-800" aria-label="Admin mobile">
          <div className="flex flex-col gap-1">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/"
              target="_blank"
              className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              View store
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
