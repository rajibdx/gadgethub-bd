import { Banknote, LockKeyhole, Truck, Zap } from "lucide-react";
import Link from "next/link";
import { BRAND, CATEGORY_LABELS, DELIVERY_FEES } from "@/lib/constants";
import { formatBDT } from "@/lib/format";
import { CATEGORIES } from "@/lib/types";

export function StoreFooter() {
  return (
    <footer className="mt-16 border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div className="space-y-3">
          <Link href="/" className="inline-flex items-center gap-2 font-bold">
            <span className="grid size-8 place-items-center rounded-lg bg-zinc-900 text-brand-400 dark:bg-brand-400 dark:text-zinc-950">
              <Zap className="size-4" aria-hidden />
            </span>
            {BRAND.name} {BRAND.suffix}
          </Link>
          <p className="text-sm text-zinc-500">{BRAND.tagline}.</p>
          <p className="text-sm text-zinc-500">Delivering across Bangladesh with Cash on Delivery, bKash, Nagad &amp; cards.</p>
        </div>

        <div>
          <h3 className="text-sm font-semibold">Shop by category</h3>
          <ul className="mt-3 space-y-2 text-sm text-zinc-500">
            {CATEGORIES.map((category) => (
              <li key={category}>
                <Link href={`/#products`} className="transition hover:text-zinc-900 dark:hover:text-white">
                  {CATEGORY_LABELS[category]}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold">Delivery &amp; payment</h3>
          <ul className="mt-3 space-y-2 text-sm text-zinc-500">
            <li className="flex items-center gap-2">
              <Truck className="size-4 shrink-0" aria-hidden /> Inside Dhaka: {formatBDT(DELIVERY_FEES.inside_dhaka)}
            </li>
            <li className="flex items-center gap-2">
              <Truck className="size-4 shrink-0" aria-hidden /> Outside Dhaka: {formatBDT(DELIVERY_FEES.outside_dhaka)}
            </li>
            <li className="flex items-center gap-2">
              <Banknote className="size-4 shrink-0" aria-hidden /> Cash on Delivery
            </li>
            <li className="flex items-center gap-2">
              <LockKeyhole className="size-4 shrink-0" aria-hidden /> bKash · Nagad · Card
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold">Need help?</h3>
          <ul className="mt-3 space-y-2 text-sm text-zinc-500">
            <li>
              <a href={`tel:${BRAND.phone.replace(/\s/g, "")}`} className="hover:text-zinc-900 dark:hover:text-white">
                {BRAND.phone}
              </a>
            </li>
            <li>
              <a href={`mailto:${BRAND.email}`} className="hover:text-zinc-900 dark:hover:text-white">
                {BRAND.email}
              </a>
            </li>
            <li>Sat–Thu · 10am – 8pm</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-zinc-200 px-4 py-5 text-center text-xs text-zinc-500 dark:border-zinc-800">
        © {new Date().getFullYear()} {BRAND.name} {BRAND.suffix}. All prices in Bangladeshi Taka (৳).
      </div>
    </footer>
  );
}
