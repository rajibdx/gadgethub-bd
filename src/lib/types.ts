// ---------------------------------------------------------------------------
// Shared domain types. Keep in sync with supabase/schema.sql.
// ---------------------------------------------------------------------------

export const CATEGORIES = ["earbuds", "chargers", "cables", "screen-protectors"] as const;
export type Category = (typeof CATEGORIES)[number];

export const HERO_CATEGORIES = ["earbuds", "chargers", "screen-protectors"] as const satisfies readonly Category[];
export type HeroCategory = (typeof HERO_CATEGORIES)[number];

export const COMPATIBILITIES = ["android", "iphone", "universal"] as const;
export type Compatibility = (typeof COMPATIBILITIES)[number];

export const DEVICE_FILTERS = ["android", "iphone", "universal"] as const;
export type DeviceFilter = (typeof DEVICE_FILTERS)[number];

/** Product count per category (used by the category tiles). */
export type CategoryCounts = Record<Category, number>;

export const DELIVERY_ZONES = ["inside_dhaka", "outside_dhaka"] as const;
export type DeliveryZone = (typeof DELIVERY_ZONES)[number];

export const PAYMENT_METHODS = ["cod", "bkash", "nagad", "stripe"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

// --- Database rows ---------------------------------------------------------

export interface Product {
  id: string;
  name: string;
  description: string;
  /** BDT (৳) */
  price: number;
  category: Category;
  compatibility: Compatibility;
  stock: number;
  /** Quick toggle from the admin table. */
  in_stock: boolean;
  /** Published / visible in the storefront. */
  is_active: boolean;
  image_url: string;
  image_path: string | null;
  created_at: string;
  updated_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  delivery_zone: DeliveryZone;
  delivery_fee: number;
  subtotal: number;
  total: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_ref: string | null;
  order_status: OrderStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  product_image: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface OrderWithItems extends Order {
  order_items: OrderItem[];
}

// --- Client-side shapes ----------------------------------------------------

/** What the cart stores in localStorage. Only identity + quantity are trusted;
 *  prices are always recomputed on the server at checkout. */
export interface CartItem {
  product_id: string;
  name: string;
  price: number;
  image_url: string;
  compatibility: Compatibility;
  quantity: number;
}

export interface CheckoutItem {
  product_id: string;
  quantity: number;
}

export interface CheckoutPayload {
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  delivery_zone: DeliveryZone;
  payment_method: PaymentMethod;
  items: CheckoutItem[];
  notes?: string;
}

/** Admin form values (all strings so inputs are controlled; converted server-side). */
export interface ProductInput {
  name: string;
  description: string;
  price: number;
  category: Category;
  compatibility: Compatibility;
  stock: number;
  in_stock: boolean;
}
