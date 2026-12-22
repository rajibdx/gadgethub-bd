"use client";

import { Check, ImageOff, PackageSearch, Plus, SlidersHorizontal, Smartphone } from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { CATEGORY_COUNTS_EVENT, type CategoryCountsDetail } from "@/components/storefront/CatalogSection";
import { useToast } from "@/components/ui/Toast";
import {
  CATEGORY_LABELS,
  COMPATIBILITY_LABELS,
  DEVICE_FILTER_LABELS,
  LOW_STOCK_THRESHOLD,
  compatibilityMatches,
} from "@/lib/constants";
import { cx, formatBDT } from "@/lib/format";
import { CATEGORIES, DEVICE_FILTERS, type Category, type DeviceFilter, type Product } from "@/lib/types";

export type CategoryFilter = Category | "all";

interface CatalogProps {
  products: Product[];
  /** "all" or a concrete category. */
  activeCategory: CategoryFilter;
  onCategoryChange: (category: CategoryFilter) => void;
}

/**
 * Product catalog: device filter (Android / iPhone / Universal) + category
 * chips + responsive product grid. Filtering happens instantly on the client
 * because the full catalog is small and already server-rendered.
 */
export function Catalog({ products, activeCategory, onCategoryChange }: CatalogProps) {
  const [device, setDevice] = useState<DeviceFilter | "all">("all");

  const deviceFiltered = useMemo(
    () => (device === "all" ? products : products.filter((p) => compatibilityMatches(device, p.compatibility))),
    [products, device],
  );

  const visible = useMemo(
    () =>
      activeCategory === "all"
        ? deviceFiltered
        : deviceFiltered.filter((p) => p.category === activeCategory),
    [deviceFiltered, activeCategory],
  );

  // Broadcast per-category counts for the active device filter to the
  // category tiles (they render a <CategoryCount> in the server markup).
  useEffect(() => {
    const counts = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
    for (const product of deviceFiltered) counts[product.category] += 1;
    window.__gadgethubCategoryCounts = counts;
    window.dispatchEvent(
      new CustomEvent<CategoryCountsDetail>(CATEGORY_COUNTS_EVENT, { detail: { counts } }),
    );
  }, [deviceFiltered]);

  // Small count per device for the segmented control.
  const deviceCounts = useMemo(() => {
    const counts: Record<DeviceFilter | "all", number> = {
      all: products.length,
      android: 0,
      iphone: 0,
      universal: 0,
    };
    for (const product of products) {
      for (const filter of DEVICE_FILTERS) {
        if (compatibilityMatches(filter, product.compatibility)) counts[filter] += 1;
      }
    }
    return counts;
  }, [products]);

  return (
    <section id="products" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6">
      {/* Heading + device filter ------------------------------------------- */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {activeCategory === "all" ? "All gadgets" : CATEGORY_LABELS[activeCategory]}
          </h2>
          <p className="mt-1.5 text-sm text-zinc-500" aria-live="polite">
            {visible.length} {visible.length === 1 ? "product" : "products"}
            {device !== "all" && (
              <>
                {" "}
                for <span className="font-medium text-zinc-700 dark:text-zinc-300">{DEVICE_FILTER_LABELS[device]}</span>
              </>
            )}
          </p>
        </div>

        {/* w-full min-w-0: a fieldset is a flex item whose automatic minimum width
            would otherwise grow to fit the chip row instead of letting it scroll. */}
        <fieldset className="w-full min-w-0">
          <legend className="sr-only">Filter by device compatibility</legend>
          <div className="no-scrollbar -mx-1 flex max-w-full gap-1.5 overflow-x-auto rounded-2xl border border-zinc-200 bg-white p-1.5 dark:border-zinc-800 dark:bg-zinc-900">
            {(["all", ...DEVICE_FILTERS] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                aria-pressed={device === filter}
                onClick={() => setDevice(filter)}
                data-device-filter={filter}
                className={cx(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition",
                  device === filter
                    ? "bg-zinc-900 text-white shadow-xs dark:bg-brand-400 dark:text-zinc-950"
                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white",
                )}
              >
                {filter !== "all" && <Smartphone className="size-3.5" aria-hidden />}
                {filter === "all" ? "All" : DEVICE_FILTER_LABELS[filter]}
                <span className="text-xs opacity-60">{deviceCounts[filter]}</span>
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      {/* Category chips ------------------------------------------------------ */}
      <div className="no-scrollbar mt-5 -mx-4 flex w-auto gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="group" aria-label="Filter by category">
        {(["all", ...CATEGORIES] as const).map((category) => (
          <button
            key={category}
            type="button"
            aria-pressed={activeCategory === category}
            onClick={() => onCategoryChange(category)}
            data-category-chip={category}
            className={cx(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
              activeCategory === category
                ? "border-zinc-900 bg-zinc-900 text-white dark:border-brand-400 dark:bg-brand-400 dark:text-zinc-950"
                : "border-zinc-300 bg-transparent text-zinc-600 hover:border-zinc-400 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-white",
            )}
          >
            {category === "all" ? "All categories" : CATEGORY_LABELS[category]}
          </button>
        ))}
      </div>

      {/* Grid / empty states ------------------------------------------------- */}
      {products.length === 0 ? (
        <EmptyCatalog />
      ) : visible.length === 0 ? (
        <div className="card mt-8 flex flex-col items-center gap-3 px-6 py-16 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-zinc-100 text-zinc-400 dark:bg-zinc-800">
            <SlidersHorizontal className="size-6" aria-hidden />
          </span>
          <p className="font-semibold">No products match these filters</p>
          <p className="max-w-sm text-sm text-zinc-500">
            Try switching the device filter or category — we&apos;re adding new stock every week.
          </p>
          <button
            type="button"
            onClick={() => {
              setDevice("all");
              onCategoryChange("all");
            }}
            className="btn-secondary mt-2"
          >
            Clear all filters
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4" data-testid="product-grid">
          {visible.map((product, index) => (
            <ProductCard key={product.id} product={product} eager={index < 4} />
          ))}
        </div>
      )}
    </section>
  );
}



function ProductCard({ product, eager }: { product: Product; eager: boolean }) {
  const { addItem, isInCart } = useCart();
  const { toast } = useToast();
  const [justAdded, setJustAdded] = useState(false);

  const soldOut = !product.in_stock || product.stock <= 0;
  const lowStock = !soldOut && product.stock <= LOW_STOCK_THRESHOLD;

  useEffect(() => {
    if (!justAdded) return;
    const timer = window.setTimeout(() => setJustAdded(false), 1600);
    return () => window.clearTimeout(timer);
  }, [justAdded]);

  function handleAdd() {
    if (soldOut) return;
    addItem(product, 1);
    setJustAdded(true);
    toast(`${product.name} added to cart`, "success");
  }

  return (
    <article className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-square overflow-hidden bg-zinc-100 dark:bg-zinc-900">
        {product.image_url ? (
          <Image
            src={product.image_url}
            alt={product.name}
            fill
            loading={eager ? "eager" : "lazy"}
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className={cx(
              "object-contain p-3 transition duration-300 group-hover:scale-[1.03]",
              soldOut && "opacity-50 grayscale",
            )}
          />
        ) : (
          <span className="grid h-full w-full place-items-center text-zinc-400">
            <ImageOff className="size-8" aria-hidden />
          </span>
        )}

        {/* Compatibility tag */}
        <span
          className={cx(
            "absolute top-2.5 left-2.5 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide uppercase shadow-xs",
            product.compatibility === "iphone" && "bg-zinc-900 text-white",
            product.compatibility === "android" && "bg-emerald-600 text-white",
            product.compatibility === "universal" && "bg-brand-400 text-zinc-950",
          )}
        >
          {COMPATIBILITY_LABELS[product.compatibility] === "Universal"
            ? "All phones"
            : COMPATIBILITY_LABELS[product.compatibility]}
        </span>

        {soldOut && (
          <span className="absolute top-2.5 right-2.5 rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white uppercase shadow-xs">
            Sold out
          </span>
        )}
        {lowStock && (
          <span className="absolute right-2.5 bottom-2.5 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 shadow-xs dark:bg-amber-500/20 dark:text-amber-200">
            Only {product.stock} left
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <p className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
          {CATEGORY_LABELS[product.category]}
        </p>
        <h3 className="mt-1 line-clamp-2 text-sm leading-snug font-semibold sm:text-base">{product.name}</h3>
        {product.description && (
          <p className="mt-1 line-clamp-2 text-xs text-zinc-500">{product.description}</p>
        )}

        <div className="mt-auto flex items-end justify-between gap-2 pt-4">
          <p className="text-base font-extrabold tracking-tight sm:text-lg">{formatBDT(product.price)}</p>
          <button
            type="button"
            onClick={handleAdd}
            disabled={soldOut}
            className={cx(
              "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition active:scale-[0.97] disabled:cursor-not-allowed sm:text-sm",
              soldOut
                ? "bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500"
                : justAdded
                  ? "bg-emerald-600 text-white"
                  : "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-brand-400 dark:text-zinc-950 dark:hover:bg-brand-300",
            )}
            aria-label={soldOut ? `${product.name} is sold out` : `Add ${product.name} to cart`}
          >
            {soldOut ? (
              "Sold out"
            ) : justAdded ? (
              <>
                <Check className="size-4" aria-hidden /> Added
              </>
            ) : (
              <>
                <Plus className="size-4" aria-hidden /> Add to Cart
              </>
            )}
          </button>
        </div>
        {isInCart(product.id) && !justAdded && (
          <p className="mt-1.5 text-right text-[11px] font-medium text-emerald-700 dark:text-emerald-400">In your cart</p>
        )}
      </div>
    </article>
  );
}

function EmptyCatalog() {
  return (
    <div className="card mt-8 flex flex-col items-center gap-3 px-6 py-16 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-zinc-100 text-zinc-400 dark:bg-zinc-800">
        <PackageSearch className="size-6" aria-hidden />
      </span>
      <p className="font-semibold">Our catalog is being stocked</p>
      <p className="max-w-sm text-sm text-zinc-500">
        No products are published yet. If you&apos;re the store owner, add your first product from the{" "}
        <a href="/admin" className="font-medium underline underline-offset-2">
          admin panel
        </a>
        .
      </p>
    </div>
  );
}
