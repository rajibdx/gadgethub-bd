import { ArrowUpRight } from "lucide-react";
import { CategoryCount, CategoryTileLink } from "@/components/storefront/CategoryTileLink";
import { CATEGORY_DESCRIPTIONS, CATEGORY_ICONS, CATEGORY_LABELS } from "@/lib/constants";
import { CATEGORIES } from "@/lib/types";

/**
 * Featured categories grid. Each tile is a link to the catalog that also asks
 * the catalog to apply that category filter (see CategoryTileLink).
 */
export function CategoryTiles() {
  return (
    <section id="categories" className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-12 sm:px-6 sm:pt-16">
      <div className="mb-6">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Shop by category</h2>
        <p className="mt-1.5 text-zinc-500">Four essentials, every phone covered.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {CATEGORIES.map((category) => {
          const Icon = CATEGORY_ICONS[category];
          return (
            <CategoryTileLink key={category} category={category}>
              <div className="flex w-full flex-col gap-6">
                <div className="flex items-start justify-between">
                  <span className="grid size-11 place-items-center rounded-xl bg-zinc-900 text-brand-400 transition group-hover:scale-105 dark:bg-brand-400 dark:text-zinc-950">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <ArrowUpRight
                    className="size-4 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-zinc-900 dark:group-hover:text-white"
                    aria-hidden
                  />
                </div>
                <div>
                  <p className="font-semibold">{CATEGORY_LABELS[category]}</p>
                  <p className="mt-0.5 text-xs text-zinc-500">{CATEGORY_DESCRIPTIONS[category]}</p>
                  <p className="mt-2 text-xs font-medium text-brand-700 dark:text-brand-400">
                    <CategoryCount category={category} />
                  </p>
                </div>
              </div>
            </CategoryTileLink>
          );
        })}
      </div>
    </section>
  );
}
