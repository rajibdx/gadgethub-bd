"use client";

import { ShoppingBag, Zap } from "lucide-react";
import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BRAND } from "@/lib/constants";

export function StoreHeader() {
  const { totalItems, openCart, hydrated } = useCart();

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-zinc-50/85 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/85">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="inline-flex items-center gap-2 font-bold tracking-tight">
          <span className="grid size-9 place-items-center rounded-xl bg-zinc-900 text-brand-400 dark:bg-brand-400 dark:text-zinc-950">
            <Zap className="size-5" aria-hidden />
          </span>
          <span className="text-lg">
            {BRAND.name}
            <span className="ml-1 rounded-md bg-zinc-900 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white uppercase dark:bg-brand-400 dark:text-zinc-950">
              {BRAND.suffix}
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-medium text-zinc-600 md:flex dark:text-zinc-300" aria-label="Store">
          <Link href="/#categories" className="transition hover:text-zinc-900 dark:hover:text-white">
            Categories
          </Link>
          <Link href="/#products" className="transition hover:text-zinc-900 dark:hover:text-white">
            Shop all
          </Link>
          <Link href="/#why-us" className="transition hover:text-zinc-900 dark:hover:text-white">
            Why GadgetHub
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={openCart}
            className="relative inline-flex h-9 items-center gap-2 rounded-xl bg-zinc-900 px-3.5 text-sm font-semibold text-white transition hover:bg-zinc-800 active:scale-[0.98] dark:bg-brand-400 dark:text-zinc-950 dark:hover:bg-brand-300"
            aria-label={hydrated && totalItems > 0 ? `Open cart, ${totalItems} items` : "Open cart"}
          >
            <ShoppingBag className="size-4" aria-hidden />
            <span className="hidden sm:inline">Cart</span>
            {hydrated && totalItems > 0 && (
              <span className="grid min-w-5 place-items-center rounded-full bg-brand-400 px-1.5 text-xs font-bold text-zinc-950 dark:bg-zinc-950 dark:text-brand-400">
                {totalItems}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
