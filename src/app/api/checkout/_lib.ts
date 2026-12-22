import "server-only";

import { OrderError, createOrderRecord } from "@/lib/orders";
import { getSiteUrl } from "@/lib/site";
import { validateCheckoutInput, type NormalizedCheckout } from "@/lib/validation";
import type { Order } from "@/lib/types";

/** Shared helpers for /api/checkout/* route handlers. */

export function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

/** Parses the JSON body and validates it. Returns a Response on failure. */
export async function parseCheckoutRequest(
  request: Request,
): Promise<{ ok: true; input: NormalizedCheckout } | { ok: false; response: Response }> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false, response: jsonError("Request body must be valid JSON.", 400) };
  }

  const validated = validateCheckoutInput(body);
  if (!validated.ok) {
    return { ok: false, response: jsonError(validated.error, 400) };
  }

  // `payment_method` in the body is optional for gateway-specific endpoints;
  // those endpoints force their own method.
  return { ok: true, input: validated.value };
}

export function successUrl(order: Order): string {
  return `${getSiteUrl()}/order/success?order=${encodeURIComponent(order.order_number)}`;
}

/**
 * Creates the order atomically through create_order() and maps expected
 * business errors to 4xx responses. Returns the order or a Response.
 */
export async function placeOrder(
  input: NormalizedCheckout,
  options: { paymentRef?: string | null; paymentStatus?: "pending" | "paid" } = {},
): Promise<{ ok: true; order: Order } | { ok: false; response: Response }> {
  try {
    const order = await createOrderRecord(input, options);
    return { ok: true, order };
  } catch (error) {
    if (error instanceof OrderError) {
      const status =
        error.code === "PRODUCT_UNAVAILABLE" || error.code === "INSUFFICIENT_STOCK"
          ? 409
          : error.code === "UNKNOWN"
            ? 500
            : 400;
      return { ok: false, response: jsonError(error.message, status) };
    }
    console.error("[checkout] createOrderRecord failed:", error);
    return { ok: false, response: jsonError("Could not place your order. Please try again.", 500) };
  }
}

/** Standard 503 response when a gateway is disabled or missing its keys. */
export function gatewayUnavailable(name: string): Response {
  return jsonError(
    `${name} is not enabled yet. Add its API keys to .env.local and set ENABLE_${name.toUpperCase()}=true. Cash on Delivery is always available.`,
    503,
  );
}
