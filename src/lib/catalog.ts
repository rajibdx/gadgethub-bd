import "server-only";

import { createAdminClient, isAdminClientConfigured } from "./supabase/admin";
import type { Order, OrderItem, OrderWithItems, Product } from "./types";

export interface ProductQuery {
  category?: string;
  compatibility?: string;
}

/**
 * Public catalog read. Uses the service-role client so the storefront keeps
 * working even if a product was toggled off after being cached; only active
 * products are returned. Never exposes anything but published products.
 */
export async function getStorefrontProducts(query: ProductQuery = {}): Promise<Product[]> {
  if (!isAdminClientConfigured()) return [];

  try {
    const supabase = createAdminClient();
    let builder = supabase
      .from("products")
      .select("*")
      .eq("is_active", true)
      .order("created_at", { ascending: false });

    if (query.category) builder = builder.eq("category", query.category);
    if (query.compatibility) builder = builder.eq("compatibility", query.compatibility);

    const { data, error } = await builder;
    if (error) {
      console.error("[catalog] failed to load products:", error.message);
      return [];
    }
    return (data ?? []) as Product[];
  } catch (error) {
    console.error("[catalog] unexpected error:", error);
    return [];
  }
}

/** All products for the admin table, including hidden and out-of-stock ones. */
export async function getAdminProducts(): Promise<Product[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as Product[];
}

/** Orders with their line items, newest first. */
export async function getAdminOrders(): Promise<OrderWithItems[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("orders")
    .select("*, order_items(*)")
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) throw new Error(error.message);

  return ((data ?? []) as Array<Order & { order_items: OrderItem[] }>).map((order) => ({
    ...order,
    order_items: [...(order.order_items ?? [])].sort((a, b) =>
      a.product_name.localeCompare(b.product_name),
    ),
  }));
}
