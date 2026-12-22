import { NextRequest } from "next/server";
import { completePayment, initializePayment, NagadApiError } from "@/lib/payments/nagad";
import { isNagadEnabled } from "@/lib/payment-config";
import { updateOrderState } from "@/lib/orders";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { gatewayUnavailable, jsonError, parseCheckoutRequest, placeOrder } from "../../_lib";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/checkout/nagad/create
 *
 * 1. Validate the cart + customer details.
 * 2. Create the order (payment pending, stock reserved).
 * 3. Nagad initialize → Nagad complete → returns the hosted callBackUrl.
 *
 * The order number is used as Nagad's orderId; the payment reference is
 * saved on the order so the callback can find it.
 */
export async function POST(request: NextRequest) {
  if (!isNagadEnabled()) return gatewayUnavailable("Nagad");
  if (!isAdminClientConfigured()) {
    return jsonError("Online ordering is not configured yet. Add your Supabase keys to .env.local.", 503);
  }

  const parsed = await parseCheckoutRequest(request);
  if (!parsed.ok) return parsed.response;

  const input = { ...parsed.input, payment_method: "nagad" as const };
  const placed = await placeOrder(input, { paymentStatus: "pending" });
  if (!placed.ok) return placed.response;

  const order = placed.order;

  try {
    // Initialise the session; the response is signed with Nagad's key and
    // matched to this order by its order number on the complete step.
    await initializePayment({
      orderId: order.order_number,
      amount: Number(order.total),
    });

    const completed = await completePayment({
      paymentReferenceId: order.order_number,
      amount: Number(order.total),
    });

    if (!completed.callBackUrl) {
      throw new NagadApiError(completed.message || "Nagad did not return a checkout URL.");
    }

    // Save the Nagad reference before redirecting so the callback can match it.
    await updateOrderState(order.id, { payment_ref: order.order_number });

    return Response.json(
      {
        ok: true,
        payment_method: "nagad",
        order_number: order.order_number,
        payment_ref: order.order_number,
        redirectUrl: completed.callBackUrl,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("[checkout/nagad] payment init failed:", error);
    await updateOrderState(order.id, { payment_status: "failed" }).catch(() => undefined);
    const message =
      error instanceof NagadApiError
        ? `Nagad could not start the payment: ${error.message}`
        : "Could not reach Nagad. Please try again or choose Cash on Delivery.";
    return jsonError(message, 502);
  }
}
