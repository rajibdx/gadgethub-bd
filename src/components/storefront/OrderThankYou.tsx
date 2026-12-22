"use client";

import { useEffect } from "react";
import { useCart } from "@/components/cart/CartProvider";

/**
 * Tiny client helper rendered on the order confirmation page: once the
 * customer is looking at a confirmed order, empty the local cart.
 * Remembers which order number already cleared the cart so a refresh does
 * not wipe items added afterwards.
 */
export function OrderThankYou({ orderNumber }: { orderNumber: string }) {
  const { items, clearCart, hydrated } = useCart();

  useEffect(() => {
    if (!hydrated) return;
    const key = `gadgethub-cleared-${orderNumber}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // sessionStorage blocked — still clear once for this page view.
    }
    if (items.length > 0) clearCart();
  }, [hydrated, items.length, clearCart, orderNumber]);

  return null;
}
