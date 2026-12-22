"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { CartItem, Product } from "@/lib/types";

const STORAGE_KEY = "gadgethub-cart-v1";
const MAX_QTY = 100;

interface CartContextValue {
  items: CartItem[];
  /** True once localStorage has been read (prevents hydration mismatches). */
  hydrated: boolean;
  /** Whether the slide-over cart drawer is open. */
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (product: Pick<Product, "id" | "name" | "price" | "image_url" | "compatibility">, quantity?: number) => void;
  removeItem: (productId: string) => void;
  setQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  totalItems: number;
  subtotal: number;
  isInCart: (productId: string) => boolean;
}

const CartContext = createContext<CartContextValue | null>(null);

// ---------------------------------------------------------------------------
// Tiny localStorage-backed store, read through useSyncExternalStore.
// The server snapshot is always an empty array, so SSR and the first client
// render match; React re-renders with the stored cart right after hydration.
// ---------------------------------------------------------------------------
const EMPTY_ITEMS: CartItem[] = [];

let cachedItems: CartItem[] = EMPTY_ITEMS;
let cachedRaw: string | null = null;
let cacheValid = false;
const listeners = new Set<() => void>();

function sanitizeItems(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return EMPTY_ITEMS;
  const out: CartItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Partial<CartItem>;
    if (
      typeof item.product_id !== "string" ||
      typeof item.name !== "string" ||
      typeof item.price !== "number" ||
      !Number.isFinite(item.price) ||
      typeof item.image_url !== "string" ||
      (item.compatibility !== "android" && item.compatibility !== "iphone" && item.compatibility !== "universal")
    ) {
      continue;
    }
    const quantity = Math.min(MAX_QTY, Math.max(1, Math.floor(Number(item.quantity) || 1)));
    out.push({
      product_id: item.product_id,
      name: item.name,
      price: item.price,
      image_url: item.image_url,
      compatibility: item.compatibility,
      quantity,
    });
  }
  return out.length === 0 ? EMPTY_ITEMS : out;
}

function getSnapshot(): CartItem[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }
  // Keep a stable array identity while the stored string is unchanged,
  // otherwise useSyncExternalStore would re-render forever.
  if (cacheValid && raw === cachedRaw) return cachedItems;
  cacheValid = true;
  cachedRaw = raw;
  try {
    cachedItems = raw ? sanitizeItems(JSON.parse(raw)) : EMPTY_ITEMS;
  } catch {
    cachedItems = EMPTY_ITEMS;
  }
  return cachedItems;
}

function getServerSnapshot(): CartItem[] {
  return EMPTY_ITEMS;
}

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

/** Writes the next cart to localStorage and notifies subscribers. */
function commit(next: CartItem[]) {
  cachedItems = next.length === 0 ? EMPTY_ITEMS : next;
  cacheValid = true;
  try {
    cachedRaw = JSON.stringify(next);
    window.localStorage.setItem(STORAGE_KEY, cachedRaw);
  } catch {
    cachedRaw = null; // storage full/blocked: keep the in-memory cart for this page view
  }
  emit();
}

/**
 * Cart state persisted in localStorage. The cart only holds product ids,
 * quantities and display data; the server re-reads prices and stock at
 * checkout, so editing localStorage cannot change what a customer pays.
 */
export function CartProvider({ children }: { children: React.ReactNode }) {
  const items = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

  // After hydration React re-reads getSnapshot() for every subscriber, so the
  // stored cart appears on the first client commit (no extra render needed).

  const [isOpen, setIsOpen] = useState(false);

  // Close the drawer with Escape and lock body scroll while it is open.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  const addItem = useCallback<CartContextValue["addItem"]>((product, quantity = 1) => {
    const current = getSnapshot();
    const existing = current.find((item) => item.product_id === product.id);
    const next = existing
      ? current.map((item) =>
          item.product_id === product.id
            ? { ...item, quantity: Math.min(MAX_QTY, item.quantity + quantity) }
            : item,
        )
      : [
          ...current,
          {
            product_id: product.id,
            name: product.name,
            price: product.price,
            image_url: product.image_url,
            compatibility: product.compatibility,
            quantity: Math.min(MAX_QTY, Math.max(1, quantity)),
          },
        ];
    commit(next);
    setIsOpen(true);
  }, []);

  const removeItem = useCallback((productId: string) => {
    commit(getSnapshot().filter((item) => item.product_id !== productId));
  }, []);

  const setQuantity = useCallback((productId: string, quantity: number) => {
    const current = getSnapshot();
    if (!Number.isFinite(quantity) || quantity <= 0) {
      commit(current.filter((item) => item.product_id !== productId));
      return;
    }
    commit(
      current.map((item) =>
        item.product_id === productId ? { ...item, quantity: Math.min(MAX_QTY, Math.floor(quantity)) } : item,
      ),
    );
  }, []);

  const clearCart = useCallback(() => commit(EMPTY_ITEMS), []);
  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const totalItems = useMemo(() => items.reduce((sum, item) => sum + item.quantity, 0), [items]);
  const subtotal = useMemo(() => items.reduce((sum, item) => sum + item.price * item.quantity, 0), [items]);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      hydrated,
      isOpen,
      openCart,
      closeCart,
      addItem,
      removeItem,
      setQuantity,
      clearCart,
      totalItems,
      subtotal,
      isInCart: (productId: string) => items.some((item) => item.product_id === productId),
    }),
    [items, hydrated, isOpen, openCart, closeCart, addItem, removeItem, setQuantity, clearCart, totalItems, subtotal],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>.");
  return ctx;
}
