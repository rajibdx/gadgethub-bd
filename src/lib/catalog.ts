import "server-only";

import { createAdminClient, isAdminClientConfigured } from "./supabase/admin";
import { HERO_CATEGORIES, type HeroCategory, type Order, type OrderItem, type OrderWithItems, type Product } from "./types";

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

/**
 * Up to three featured products per hero category, ranked by completed sales.
 * With no sales history, each group keeps catalog order.
 */
export async function getHeroProductGroups(
  products: Product[],
): Promise<Record<HeroCategory, Product[]>> {
  const groups = Object.fromEntries(
    HERO_CATEGORIES.map((category) => [
      category,
      products.filter((product) => product.category === category),
    ]),
  ) as Record<HeroCategory, Product[]>;

  const topThree = () =>
    Object.fromEntries(
      HERO_CATEGORIES.map((category) => [category, groups[category].slice(0, 3)]),
    ) as Record<HeroCategory, Product[]>;

  if (!products.length || !isAdminClientConfigured()) return topThree();
  const heroProductIds = HERO_CATEGORIES.flatMap((category) =>
    groups[category].map((product) => product.id),
  );
  if (!heroProductIds.length) return topThree();

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("order_items")
      .select("product_id, quantity, orders!inner(order_status)")
      .not("product_id", "is", null)
      .in("product_id", heroProductIds)
      .in("orders.order_status", ["confirmed", "shipped", "delivered"]);

    if (error) {
      console.error("[catalog] failed to load hero product sales:", error.message);
      return topThree();
    }

    const unitsSold = new Map<string, number>();
    for (const row of data ?? []) {
      if (row.product_id) {
        unitsSold.set(row.product_id, (unitsSold.get(row.product_id) ?? 0) + row.quantity);
      }
    }

    for (const category of HERO_CATEGORIES) {
      groups[category].sort((a, b) => {
        const salesDifference = (unitsSold.get(b.id) ?? 0) - (unitsSold.get(a.id) ?? 0);
        return salesDifference || b.created_at.localeCompare(a.created_at);
      });
    }

    return topThree();
  } catch (error) {
    console.error("[catalog] unexpected error loading hero product sales:", error);
    return topThree();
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
