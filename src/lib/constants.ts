import {
  Banknote,
  CreditCard,
  Headphones,
  PlugZap,
  ShieldCheck,
  Smartphone,
  Wallet,
  Cable,
  type LucideIcon,
} from "lucide-react";
import type {
  Category,
  Compatibility,
  DeliveryZone,
  DeviceFilter,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "./types";

// ---------------------------------------------------------------------------
// Delivery fees — MUST stay in sync with public.create_order() in
// supabase/schema.sql (the database function is the source of truth).
// ---------------------------------------------------------------------------
export const DELIVERY_FEES: Record<DeliveryZone, number> = {
  inside_dhaka: 60,
  outside_dhaka: 120,
};

export const DELIVERY_ZONE_LABELS: Record<DeliveryZone, string> = {
  inside_dhaka: "Inside Dhaka",
  outside_dhaka: "Outside Dhaka",
};

export const FREE_DELIVERY_THRESHOLD = 0; // reserved; 0 = disabled

// ---------------------------------------------------------------------------
// Catalog metadata
// ---------------------------------------------------------------------------
export const CATEGORY_LABELS: Record<Category, string> = {
  earbuds: "Earbuds",
  chargers: "Fast Chargers",
  cables: "Charging Cables",
  "screen-protectors": "Screen Protectors",
};

export const CATEGORY_DESCRIPTIONS: Record<Category, string> = {
  earbuds: "Wireless audio for every phone",
  chargers: "GaN & PD fast charging",
  cables: "Durable USB-C & Lightning",
  "screen-protectors": "Tempered glass & films",
};

export const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  earbuds: Headphones,
  chargers: PlugZap,
  cables: Cable,
  "screen-protectors": ShieldCheck,
};

export const COMPATIBILITY_LABELS: Record<Compatibility, string> = {
  android: "Android",
  iphone: "iPhone",
  universal: "Universal",
};

export const DEVICE_FILTER_LABELS: Record<DeviceFilter, string> = {
  android: "Android",
  iphone: "iPhone",
  universal: "Universal",
};

/** Which product.compatibility values are visible when a device filter is active. */
export function compatibilityMatches(
  filter: DeviceFilter,
  productCompatibility: Compatibility,
): boolean {
  if (filter === "universal") return productCompatibility === "universal";
  return productCompatibility === filter || productCompatibility === "universal";
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cod: "Cash on Delivery",
  bkash: "bKash",
  nagad: "Nagad",
  stripe: "Card (Stripe)",
};

export const PAYMENT_METHOD_DESCRIPTIONS: Record<PaymentMethod, string> = {
  cod: "Pay in cash when your order arrives",
  bkash: "Pay securely with your bKash account",
  nagad: "Pay securely with your Nagad account",
  stripe: "Visa, Mastercard & other cards",
};

export const PAYMENT_METHOD_ICONS: Record<PaymentMethod, LucideIcon> = {
  cod: Banknote,
  bkash: Wallet,
  nagad: Smartphone,
  stripe: CreditCard,
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "Pending",
  paid: "Paid",
  failed: "Failed",
  refunded: "Refunded",
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

// ---------------------------------------------------------------------------
// Product image upload constraints (mirror the Storage bucket settings)
// ---------------------------------------------------------------------------
export const PRODUCT_IMAGE_BUCKET = process.env.STORAGE_BUCKET || "products";
export const MAX_PRODUCT_IMAGE_MB = 5;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;

// ---------------------------------------------------------------------------
// Misc
// ---------------------------------------------------------------------------
export const BRAND = {
  name: "GadgetHub",
  suffix: "BD",
  tagline: "Mobile gadgets & accessories for Android and iPhone",
  phone: "+880 1700-000000",
  email: "support@gadgethub.example",
};

export const LOW_STOCK_THRESHOLD = 5;
