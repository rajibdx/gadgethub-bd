import { NextRequest } from "next/server";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { parseCheckoutRequest, placeOrder, successUrl, jsonError } from "../_lib";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/checkout/cod
 * Cash on Delivery — works out of the box with no gateway keys.
 * Creates the order (payment_status = pending, order_status = pending),
 * decrements stock atomically, and returns the confirmation URL.
 */
export async function POST(request: NextRequest) {
  if (!isAdminClientConfigured()) {
    return jsonError(
      "Online ordering is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.local.",
      503,
    );
  }

  const parsed = await parseCheckoutRequest(request);
  if (!parsed.ok) return parsed.response;

  // COD is always the method for this endpoint, whatever the body said.
  const input = { ...parsed.input, payment_method: "cod" as const };

  if (parsed.input.payment_method !== "cod") {
    // The client asked for a different method but hit the COD endpoint.
    return jsonError("Payment method mismatch. Use the matching /api/checkout/<gateway> endpoint.", 400);
  }

  const placed = await placeOrder(input, { paymentStatus: "pending" });
  if (!placed.ok) return placed.response;

  return Response.json(
    {
      ok: true,
      payment_method: "cod",
      order_number: placed.order.order_number,
      total: placed.order.total,
      // Informational for API clients; the browser navigates to the
      // confirmation route directly (see CheckoutForm) and the cart is
      // cleared there by <OrderThankYou> only once the order is confirmed.
      confirmationUrl: successUrl(placed.order),
    },
    { status: 201 },
  );
}
