"use client";

import { ArrowRight, ImageOff, Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { COMPATIBILITY_LABELS } from "@/lib/constants";
import { cx, formatBDT } from "@/lib/format";

/**
 * Slide-over cart drawer. Rendered once at the storefront layout and opened
 * from the header cart button or whenever an item is added.
 */
export function CartDrawer() {
  const { items, isOpen, closeCart, setQuantity, removeItem, subtotal, totalItems, hydrated } = useCart();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // Move focus into the drawer when it opens (after hydration).
  useEffect(() => {
    if (isOpen) closeButtonRef.current?.focus();
  }, [isOpen]);

  return (
    <div
      className={cx("fixed inset-0 z-50", isOpen ? "pointer-events-auto" : "pointer-events-none")}
      aria-hidden={!isOpen}
    >
      {/* Backdrop */}
      <div
        onClick={closeCart}
        className={cx(
          "absolute inset-0 bg-zinc-950/50 backdrop-blur-[2px] transition-opacity duration-200",
          isOpen ? "opacity-100" : "opacity-0",
        )}
      />

      {/* Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        className={cx(
          "absolute top-0 right-0 flex h-full w-full max-w-md flex-col bg-white shadow-2xl transition-transform duration-300 ease-out dark:bg-zinc-950",
          isOpen ? "translate-x-0" : "translate-x-full",
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <ShoppingBag className="size-5" aria-hidden />
            Your cart
            {hydrated && totalItems > 0 && (
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {totalItems}
              </span>
            )}
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeCart}
            className="grid size-9 place-items-center rounded-lg text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white"
            aria-label="Close cart"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {!hydrated ? null : items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
              <span className="grid size-16 place-items-center rounded-full bg-zinc-100 text-zinc-400 dark:bg-zinc-900">
                <ShoppingBag className="size-7" aria-hidden />
              </span>
              <p className="font-medium">Your cart is empty</p>
              <p className="max-w-xs text-sm text-zinc-500">
                Browse earbuds, chargers, cables and screen protectors for your phone.
              </p>
              <button type="button" onClick={closeCart} className="btn-primary mt-2">
                Continue shopping
              </button>
            </div>
          ) : (
            <ul className="space-y-4">
              {items.map((item) => (
                <li key={item.product_id} className="flex gap-3">
                  <div className="relative size-20 shrink-0 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
                    {item.image_url ? (
                      <Image
                        src={item.image_url}
                        alt={item.name}
                        fill
                        sizes="80px"
                        className="object-contain p-1.5"
                      />
                    ) : (
                      <span className="grid h-full w-full place-items-center text-zinc-400">
                        <ImageOff className="size-5" aria-hidden />
                      </span>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-sm font-medium">{item.name}</p>
                        <p className="mt-0.5 text-xs text-zinc-500">
                          {COMPATIBILITY_LABELS[item.compatibility]} · {formatBDT(item.price)} each
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.product_id)}
                        className="rounded-md p-1 text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                        aria-label={`Remove ${item.name} from cart`}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>

                    <div className="mt-auto flex items-center justify-between pt-2">
                      <div className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-700">
                        <button
                          type="button"
                          onClick={() => setQuantity(item.product_id, item.quantity - 1)}
                          className="grid size-8 place-items-center rounded-l-lg text-zinc-600 transition hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          aria-label={`Decrease quantity of ${item.name}`}
                        >
                          <Minus className="size-3.5" aria-hidden />
                        </button>
                        <span
                          className="w-8 text-center text-sm font-semibold tabular-nums"
                          aria-label={`Quantity of ${item.name}`}
                        >
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuantity(item.product_id, item.quantity + 1)}
                          disabled={item.quantity >= 100}
                          className="grid size-8 place-items-center rounded-r-lg text-zinc-600 transition hover:bg-zinc-100 disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          aria-label={`Increase quantity of ${item.name}`}
                        >
                          <Plus className="size-3.5" aria-hidden />
                        </button>
                      </div>
                      <p className="text-sm font-semibold tabular-nums">{formatBDT(item.price * item.quantity)}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer */}
        {hydrated && items.length > 0 && (
          <div className="space-y-3 border-t border-zinc-200 px-5 py-4 dark:border-zinc-800">
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-500">Subtotal</span>
              <span className="text-lg font-bold tabular-nums">{formatBDT(subtotal)}</span>
            </div>
            <p className="text-xs text-zinc-500">Delivery fee is calculated at checkout based on your zone.</p>
            <Link href="/checkout" onClick={closeCart} className="btn-primary w-full">
              Proceed to checkout <ArrowRight className="size-4" aria-hidden />
            </Link>
            <button type="button" onClick={closeCart} className="w-full py-1 text-center text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white">
              Continue shopping
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
