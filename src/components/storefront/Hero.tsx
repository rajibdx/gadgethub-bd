import { ArrowDown, Banknote, ShieldCheck, Truck, Zap } from "lucide-react";
import Link from "next/link";
import { DELIVERY_FEES } from "@/lib/constants";
import { formatBDT } from "@/lib/format";
import type { HeroCategory, Product } from "@/lib/types";
import { HeroProductCarousel } from "./HeroProductCarousel";

/**
 * Hero banner. Static, server-rendered; the CTA scrolls to the catalog
 * (or jumps into a device filter via the #products hash).
 */
export function Hero({
  productGroups,
}: {
  productGroups: Record<HeroCategory, Product[]>;
}) {
  return (
    <section className="relative overflow-hidden border-b border-zinc-200 bg-zinc-950 text-zinc-100 dark:border-zinc-800">
      {/* Decorative background */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="bg-grid absolute inset-0 text-zinc-400 opacity-40 [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_70%)]" />
        <div className="absolute -top-24 -right-24 size-96 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 size-80 rounded-full bg-emerald-500/10 blur-3xl" />
      </div>

      <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-brand-400/30 bg-brand-400/10 px-3 py-1 text-xs font-semibold text-brand-300">
            <Zap className="size-3.5" aria-hidden /> Android · iPhone · Universal
          </p>
          <h1 className="mt-5 text-4xl leading-[1.05] font-extrabold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            Power up your phone with{" "}
            <span className="text-brand-400">gadgets that just work.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base text-zinc-300 sm:text-lg">
            Earbuds, fast chargers, durable cables and edge-to-edge screen protectors — hand-picked for every Android
            and iPhone. Cash on Delivery available nationwide.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="#products"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-400 px-6 py-3 text-sm font-bold text-zinc-950 transition hover:bg-brand-300 active:scale-[0.98]"
            >
              Shop all gadgets <ArrowDown className="size-4" aria-hidden />
            </Link>
            <Link
              href="#categories"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900/60 px-6 py-3 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-800 active:scale-[0.98]"
            >
              Browse categories
            </Link>
          </div>

          <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-zinc-800 pt-6 text-sm">
            <div>
              <dt className="flex items-center gap-1.5 text-zinc-400">
                <Truck className="size-4" aria-hidden /> Dhaka
              </dt>
              <dd className="mt-1 font-semibold">{formatBDT(DELIVERY_FEES.inside_dhaka)} delivery</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-zinc-400">
                <Banknote className="size-4" aria-hidden /> COD
              </dt>
              <dd className="mt-1 font-semibold">Pay on arrival</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-zinc-400">
                <ShieldCheck className="size-4" aria-hidden /> Authentic
              </dt>
              <dd className="mt-1 font-semibold">Quality checked</dd>
            </div>
          </dl>
        </div>

        <HeroProductCarousel productGroups={productGroups} />
      </div>
    </section>
  );
}
