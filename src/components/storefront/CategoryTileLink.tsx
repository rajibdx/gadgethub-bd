"use client";

import { useSyncExternalStore } from "react";
import { SELECT_CATEGORY_EVENT, type CategoryCountsDetail } from "@/components/storefront/CatalogSection";
import { CATEGORY_COUNTS_EVENT } from "@/components/storefront/CatalogSection";
import type { Category } from "@/lib/types";

interface CategoryTileLinkProps {
  category: Category;
  children: React.ReactNode;
}

/**
 * Category tile as a real link to #products (works without JS) that also
 * dispatches SELECT_CATEGORY_EVENT so the catalog filters to this category.
 */
export function CategoryTileLink({ category, children }: CategoryTileLinkProps) {
  function handleClick() {
    window.dispatchEvent(new CustomEvent(SELECT_CATEGORY_EVENT, { detail: category }));
  }

  return (
    <a
      href="#products"
      onClick={handleClick}
      data-category-link={category}
      className="group card flex flex-col justify-between gap-6 p-4 transition hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md sm:p-5 dark:hover:border-zinc-700"
    >
      <div className="flex w-full flex-col gap-6">{children}</div>
    </a>
  );
}

/**
 * Shows how many products are in this category for the currently selected
 * device filter. The catalog broadcasts counts through a window event and
 * mirrors the latest snapshot on window.__gadgethubCategoryCounts; this
 * component subscribes to both with useSyncExternalStore (no effects).
 */
export function CategoryCount({ category }: { category: Category }) {
  const count = useSyncExternalStore(
    subscribeToCounts,
    () => {
      if (typeof window === "undefined") return null;
      return window.__gadgethubCategoryCounts?.[category] ?? null;
    },
    () => null,
  );

  if (count === null) return null;
  return (
    <>
      {count} {count === 1 ? "product" : "products"}
    </>
  );
}

let listeners: Array<() => void> = [];
let listening = false;

function subscribeToCounts(callback: () => void) {
  listeners.push(callback);
  if (!listening) {
    listening = true;
    window.addEventListener(CATEGORY_COUNTS_EVENT, () => {
      for (const listener of listeners) listener();
    });
  }
  return () => {
    listeners = listeners.filter((listener) => listener !== callback);
  };
}

export type { CategoryCountsDetail };
