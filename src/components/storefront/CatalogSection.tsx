"use client";

import { useEffect, useState } from "react";
import { Catalog, type CategoryFilter } from "@/components/storefront/Catalog";
import { CATEGORIES, type CategoryCounts, type Product } from "@/lib/types";

/** Custom event names shared between the (server) category tiles and the catalog. */
export const SELECT_CATEGORY_EVENT = "gadgethub:select-category";
export const CATEGORY_COUNTS_EVENT = "gadgethub:category-counts";

export interface CategoryCountsDetail {
  counts: CategoryCounts;
}

declare global {
  interface Window {
    __gadgethubCategoryCounts?: CategoryCounts;
  }
}

/**
 * Client wrapper that owns the selected category. Category tiles are
 * server-rendered links to #products; they dispatch SELECT_CATEGORY_EVENT on
 * click and the catalog applies the filter.
 */
export function CatalogSection({ products }: { products: Product[] }) {
  const [category, setCategory] = useState<CategoryFilter>("all");

  useEffect(() => {
    const onSelect = (event: Event) => {
      const detail = (event as CustomEvent<CategoryFilter>).detail;
      if (detail === "all" || (CATEGORIES as readonly string[]).includes(detail)) {
        setCategory(detail);
      }
    };
    window.addEventListener(SELECT_CATEGORY_EVENT, onSelect);
    return () => window.removeEventListener(SELECT_CATEGORY_EVENT, onSelect);
  }, []);

  return <Catalog products={products} activeCategory={category} onCategoryChange={setCategory} />;
}
