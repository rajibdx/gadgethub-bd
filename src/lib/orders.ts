import "server-only";

import { createAdminClient } from "./supabase/admin";
import type { NormalizedCheckout } from "./validation";
import type { Order, OrderWithItems, PaymentStatus } from "./types";

export interface CreateOrderOptions {
  /** Gateway reference (bKash paymentID, Stripe session id, ...) */
  paymentRef?: string | null;
  /** Defaults to "pending" (COD and unconfirmed online payments). */
  paymentStatus?: PaymentStatus;
}

export class OrderError extends Error {
  constructor(
    public readonly code: OrderErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "OrderError";
  }
}

export type OrderErrorCode =
  | "EMPTY_CART"
  | "INVALID_ZONE"
  | "INVALID_PAYMENT_METHOD"
  | "INVALID_PAYMENT_STATUS"
  | "INVALID_QUANTITY"
  | "PRODUCT_UNAVAILABLE"
  | "INSUFFICIENT_STOCK"
  | "UNKNOWN";

/**
 * Calls the atomic public.create_order() database function using the
 * service-role client. The database recomputes every price, checks stock,
 * locks rows, decrements stock and creates order + order_items in one
 * transaction. Raises OrderError for user-fixable problems.
 */
export async function createOrderRecord(
  input: NormalizedCheckout,
  options: CreateOrderOptions = {},
): Promise<Order> {
  const supabase = createAdminClient();

  const { data, error } = await supabase.rpc("create_order", {
    p_customer_name: input.customer_name,
    p_customer_phone: input.customer_phone,
    p_delivery_address: input.delivery_address,
    p_delivery_zone: input.delivery_zone,
    p_payment_method: input.payment_method,
    p_items: input.items,
    p_payment_ref: options.paymentRef ?? null,
    p_payment_status: options.paymentStatus ?? "pending",
    p_notes: input.notes,
  });

  if (error) {
    throw translateOrderError(error.message);
  }

  return data as Order;
}

/** Maps Postgres error messages raised by create_order() to a typed error. */
export function translateOrderError(message: string): OrderError {
  const raw = message || "";
  const code = raw.split(":")[0].trim();

  switch (code) {
    case "EMPTY_CART":
      return new OrderError("EMPTY_CART", "Your cart is empty.");
    case "INVALID_ZONE":
      return new OrderError("INVALID_ZONE", "Please choose a valid delivery zone.");
    case "INVALID_PAYMENT_METHOD":
      return new OrderError("INVALID_PAYMENT_METHOD", "Please choose a valid payment method.");
    case "INVALID_PAYMENT_STATUS":
      return new OrderError("INVALID_PAYMENT_STATUS", "Invalid payment status.");
    case "INVALID_QUANTITY":
      return new OrderError("INVALID_QUANTITY", "One of the quantities in your cart is invalid.");
    case "PRODUCT_UNAVAILABLE": {
      const name = raw.slice(raw.indexOf(":") + 1).trim();
      return new OrderError(
        "PRODUCT_UNAVAILABLE",
        name ? `"${name}" is no longer available. Please remove it from your cart.` : "A product in your cart is no longer available.",
      );
    }
    case "INSUFFICIENT_STOCK": {
      const name = raw.slice(raw.indexOf(":") + 1).trim();
      return new OrderError(
        "INSUFFICIENT_STOCK",
        name ? `Not enough stock for "${name}". Please lower the quantity.` : "Not enough stock for one of your items.",
      );
    }
    default:
      return new OrderError("UNKNOWN", "Could not place your order. Please try again.");
  }
}

/** Loads an order with items by its order number (service role). */
export async function getOrderByNumberForGateway(orderNumber: string): Promise<OrderWithItems | null> {
  return getOrderByNumber(orderNumber);
}

/** Loads an order with items by id (service role). */
export async function getOrderById(orderId: string): Promise<OrderWithItems | null> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("orders")
    .select("*, order_items(*)")
    .eq("id", orderId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const order = data as OrderWithItems;
  return { ...order, order_items: order.order_items ?? [] };
}

/** Loads an order with items by order number (used on the thank-you confirmation). */
export async function getOrderByNumber(orderNumber: string): Promise<OrderWithItems | null> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("orders")
    .select("*, order_items(*)")
    .eq("order_number", orderNumber)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const order = data as OrderWithItems;
  return { ...order, order_items: order.order_items ?? [] };
}

export interface PaymentUpdate {
  payment_status?: PaymentStatus;
  payment_ref?: string | null;
  order_status?: Order["order_status"];
  /** Move stock back when an order is cancelled. */
  restock?: boolean;
}

/**
 * Updates payment/order state. When cancelling an order that was not yet
 * cancelled, restocks the products and marks COD payments as not-collected.
 * Idempotent for webhook retries: marking an order paid twice is a no-op.
 */
export async function updateOrderState(orderId: string, update: PaymentUpdate): Promise<Order> {
  const supabase = createAdminClient();

  const current = await getOrderById(orderId);
  if (!current) throw new Error("Order not found.");

  const patch: Record<string, unknown> = {};
  if (update.payment_status !== undefined) patch.payment_status = update.payment_status;
  if (update.payment_ref !== undefined) patch.payment_ref = update.payment_ref;
  if (update.order_status !== undefined) patch.order_status = update.order_status;

  if (update.restock && update.order_status === "cancelled" && current.order_status !== "cancelled") {
    // One atomic call per line item (RPC increments in the database), so two
    // admins cancelling at once can't lose an increment to a read-modify-write race.
    for (const item of current.order_items) {
      if (!item.product_id) continue;
      const { error: restockError } = await supabase.rpc("restock_product", {
        p_product_id: item.product_id,
        p_quantity: item.quantity,
      });
      if (restockError) {
        console.error("[orders] restock failed for", item.product_id, restockError.message);
      }
    }
  }

  if (Object.keys(patch).length === 0) return current;

  const { data, error } = await supabase
    .from("orders")
    .update(patch)
    .eq("id", orderId)
    .select("*")
    .single();

  if (error) throw new Error(error.message);
  return data as Order;
}
