"use client";

import Image from "next/image";
import { Pause, Play, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { CATEGORY_LABELS } from "@/lib/constants";
import { formatBDT } from "@/lib/format";
import { HERO_CATEGORIES, type HeroCategory, type Product } from "@/lib/types";

type HeroProductGroups = Record<HeroCategory, Product[]>;

function getNextIndex(length: number, currentIndex: number): number {
  if (length < 2) return currentIndex;
  const offset = 1 + Math.floor(Math.random() * (length - 1));
  return (currentIndex + offset) % length;
}

export function HeroProductCarousel({
  productGroups,
}: {
  productGroups: HeroProductGroups;
}) {
  const [activeIndices, setActiveIndices] = useState(() => HERO_CATEGORIES.map(() => 0));
  const [isPaused, setIsPaused] = useState(false);
  const hasFeaturedProducts = HERO_CATEGORIES.some((category) => productGroups[category].length > 0);

  useEffect(() => {
    if (isPaused) return;

    const timer = window.setInterval(() => {
      setActiveIndices((current) =>
        current.map((index, categoryIndex) =>
          getNextIndex(
            productGroups[HERO_CATEGORIES[categoryIndex]].length,
            index,
          ),
        ),
      );
    }, 5000);

    return () => window.clearInterval(timer);
  }, [isPaused, productGroups]);

  return (
    <section
      className="min-w-0"
      aria-label="Featured products"
      aria-roledescription="carousel"
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
          <Sparkles className="size-4 text-brand-400" aria-hidden />
          <span>{hasFeaturedProducts ? "Featured picks" : "Coming soon"}</span>
        </div>
        <button
          type="button"
          onClick={() => setIsPaused((paused) => !paused)}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400"
          aria-label={isPaused ? "Resume product carousel" : "Pause product carousel"}
        >
          {isPaused ? (
            <>
              <Play className="size-3.5" aria-hidden /> Play
            </>
          ) : (
            <>
              <Pause className="size-3.5" aria-hidden /> Pause
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {HERO_CATEGORIES.map((category, categoryIndex) => {
          const products = productGroups[category];
          const product = products[activeIndices[categoryIndex]];

          return (
            <article
              key={category}
              className="min-w-0 overflow-hidden rounded-2xl border border-zinc-700/80 bg-zinc-900/80 shadow-lg shadow-black/10"
              aria-label={`${CATEGORY_LABELS[category]} featured product`}
            >
              <div className="relative aspect-square overflow-hidden bg-zinc-800">
                {product?.image_url ? (
                  <Image
                    src={product.image_url}
                    alt={product.name}
                    fill
                    sizes="(max-width: 640px) 30vw, (max-width: 1024px) 18vw, 14vw"
                    className="object-contain p-2 transition duration-500"
                  />
                ) : (
                  <div className="grid h-full place-items-center text-zinc-500">
                    <Sparkles className="size-8" aria-hidden />
                  </div>
                )}
                <span className="absolute right-1.5 bottom-1.5 left-1.5 truncate rounded-md bg-zinc-950/80 px-1.5 py-1 text-center text-[10px] font-semibold text-zinc-200 backdrop-blur-sm sm:text-xs">
                  {CATEGORY_LABELS[category]}
                </span>
              </div>
              <div className="min-h-16 p-2 sm:p-3">
                <p className="line-clamp-2 min-h-8 text-[11px] leading-snug font-medium text-zinc-100 sm:text-sm">
                  {product?.name ?? "New products coming soon"}
                </p>
                {product && (
                  <p className="mt-1 text-xs font-bold text-brand-300 sm:text-sm">
                    {formatBDT(product.price)}
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </div>
      <p className="sr-only" aria-live="polite">
        Featured product carousel. Updates every five seconds.
      </p>
    </section>
  );
}
