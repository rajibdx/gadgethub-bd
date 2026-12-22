import {
  CATEGORIES,
  COMPATIBILITIES,
  DELIVERY_ZONES,
  PAYMENT_METHODS,
  type Category,
  type Compatibility,
  type DeliveryZone,
  type PaymentMethod,
} from "./types";
import { normalizeBdPhone } from "./format";

// ---------------------------------------------------------------------------
// Small hand-written validators shared by the API routes and the client forms.
// Each returns either { ok: true, value } or { ok: false, error }.
// ---------------------------------------------------------------------------

export type Validated<T> = { ok: true; value: T } | { ok: false; error: string };

const MAX_PRICE = 10_000_000;
const MAX_STOCK = 100_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// ---------------------------------------------------------------------------
// Product
// ---------------------------------------------------------------------------
export interface ProductFields {
  name: string;
  description: string;
  price: number;
  category: Category;
  compatibility: Compatibility;
  stock: number;
  in_stock: boolean;
  is_active: boolean;
}

/**
 * Validates a product payload.
 * `partial` is used for PATCH-like edits (e.g. only toggles are sent).
 */
export function validateProductInput(input: unknown, partial = false): Validated<Partial<ProductFields>> {
  if (!isRecord(input)) return { ok: false, error: "Invalid request body." };

  const out: Partial<ProductFields> = {};

  if (!partial || input.name !== undefined) {
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (name.length < 2 || name.length > 120) {
      return { ok: false, error: "Product name must be between 2 and 120 characters." };
    }
    out.name = name;
  }

  if (!partial || input.description !== undefined) {
    const description = typeof input.description === "string" ? input.description.trim() : "";
    if (description.length > 2000) {
      return { ok: false, error: "Description must be 2000 characters or fewer." };
    }
    out.description = description;
  }

  if (!partial || input.price !== undefined) {
    const price = Number(input.price);
    if (!Number.isFinite(price) || price < 0 || price > MAX_PRICE) {
      return { ok: false, error: "Price must be a number between 0 and 10,000,000 BDT." };
    }
    out.price = Math.round(price * 100) / 100;
  }

  if (!partial || input.category !== undefined) {
    if (typeof input.category !== "string" || !(CATEGORIES as readonly string[]).includes(input.category)) {
      return { ok: false, error: `Category must be one of: ${CATEGORIES.join(", ")}.` };
    }
    out.category = input.category as Category;
  }

  if (!partial || input.compatibility !== undefined) {
    if (
      typeof input.compatibility !== "string" ||
      !(COMPATIBILITIES as readonly string[]).includes(input.compatibility)
    ) {
      return { ok: false, error: `Compatibility must be one of: ${COMPATIBILITIES.join(", ")}.` };
    }
    out.compatibility = input.compatibility as Compatibility;
  }

  if (!partial || input.stock !== undefined) {
    const stock = Number(input.stock);
    if (!Number.isInteger(stock) || stock < 0 || stock > MAX_STOCK) {
      return { ok: false, error: "Stock must be a whole number between 0 and 100,000." };
    }
    out.stock = stock;
  }

  if (input.in_stock !== undefined) {
    if (typeof input.in_stock !== "boolean") {
      return { ok: false, error: "in_stock must be a boolean." };
    }
    out.in_stock = input.in_stock;
  } else if (!partial) {
    out.in_stock = (out.stock ?? 0) > 0;
  }

  if (input.is_active !== undefined) {
    if (typeof input.is_active !== "boolean") {
      return { ok: false, error: "is_active must be a boolean." };
    }
    out.is_active = input.is_active;
  }

  return { ok: true, value: out };
}

// ---------------------------------------------------------------------------
// Checkout
// ---------------------------------------------------------------------------
export interface NormalizedCheckout {
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  delivery_zone: DeliveryZone;
  payment_method: PaymentMethod;
  items: Array<{ product_id: string; quantity: number }>;
  notes: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Validates the JSON body sent to /api/checkout/*. Prices are NOT accepted from the client. */
export function validateCheckoutInput(input: unknown): Validated<NormalizedCheckout> {
  if (!isRecord(input)) return { ok: false, error: "Invalid request body." };

  const customer_name = typeof input.customer_name === "string" ? input.customer_name.trim() : "";
  if (customer_name.length < 2 || customer_name.length > 120) {
    return { ok: false, error: "Please enter your full name (2–120 characters)." };
  }

  const rawPhone = typeof input.customer_phone === "string" ? input.customer_phone : "";
  const customer_phone = normalizeBdPhone(rawPhone);
  if (!customer_phone) {
    return { ok: false, error: "Please enter a valid Bangladeshi mobile number (e.g. 01712345678)." };
  }

  const delivery_address = typeof input.delivery_address === "string" ? input.delivery_address.trim() : "";
  if (delivery_address.length < 10 || delivery_address.length > 500) {
    return { ok: false, error: "Please enter a complete delivery address (at least 10 characters)." };
  }

  if (
    typeof input.delivery_zone !== "string" ||
    !(DELIVERY_ZONES as readonly string[]).includes(input.delivery_zone)
  ) {
    return { ok: false, error: "Please choose a delivery zone." };
  }
  const delivery_zone = input.delivery_zone as DeliveryZone;

  if (
    typeof input.payment_method !== "string" ||
    !(PAYMENT_METHODS as readonly string[]).includes(input.payment_method)
  ) {
    return { ok: false, error: "Please choose a payment method." };
  }
  const payment_method = input.payment_method as PaymentMethod;

  if (!Array.isArray(input.items) || input.items.length === 0) {
    return { ok: false, error: "Your cart is empty." };
  }
  if (input.items.length > 50) {
    return { ok: false, error: "Too many different items in one order." };
  }

  // Merge duplicate product ids and validate each line.
  const merged = new Map<string, number>();
  for (const raw of input.items) {
    if (!isRecord(raw)) return { ok: false, error: "Invalid cart item." };
    const product_id = typeof raw.product_id === "string" ? raw.product_id.trim() : "";
    if (!UUID_RE.test(product_id)) return { ok: false, error: "Invalid product in cart." };

    const quantity = Number(raw.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      return { ok: false, error: "Invalid quantity in cart." };
    }
    merged.set(product_id, (merged.get(product_id) ?? 0) + quantity);
  }

  const items = Array.from(merged, ([product_id, quantity]) => ({ product_id, quantity }));
  if (items.some((i) => i.quantity > 100)) {
    return { ok: false, error: "Maximum quantity per product is 100." };
  }

  const notes =
    typeof input.notes === "string" && input.notes.trim().length > 0
      ? input.notes.trim().slice(0, 500)
      : null;

  return {
    ok: true,
    value: { customer_name, customer_phone, delivery_address, delivery_zone, payment_method, items, notes },
  };
}
