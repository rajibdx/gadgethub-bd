import { NextRequest } from "next/server";
import { createPayment, BkashApiError } from "@/lib/payments/bkash";
import { isBkashEnabled } from "@/lib/payment-config";
import { updateOrderState } from "@/lib/orders";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { gatewayUnavailable, jsonError, parseCheckoutRequest, placeOrder } from "../../_lib";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/checkout/bkash/create
 *
 * 1. Validate the cart + customer details.
 * 2. Create the order (payment pending, stock reserved).
 * 3. Call bKash createPayment → returns bkashURL for the customer.
 *
 * The order is created BEFORE the gateway call so the gateway response can
 * be tied to a real order. If bKash fails to create a payment the order is
 * marked failed; the admin sees it in the dashboard and can cancel it.
 */
export async function POST(request: NextRequest) {
  if (!isBkashEnabled()) return gatewayUnavailable("bKash");
  if (!isAdminClientConfigured()) {
    return jsonError("Online ordering is not configured yet. Add your Supabase keys to .env.local.", 503);
  }

  const parsed = await parseCheckoutRequest(request);
  if (!parsed.ok) return parsed.response;

  const input = { ...parsed.input, payment_method: "bkash" as const };
  const placed = await placeOrder(input, { paymentStatus: "pending" });
  if (!placed.ok) return placed.response;

  const order = placed.order;

  try {
    const payment = await createPayment({
      amount: Number(order.total),
      merchantInvoiceNumber: order.order_number,
    });

    await updateOrderState(order.id, { payment_ref: payment.paymentID });

    return Response.json(
      {
        ok: true,
        payment_method: "bkash",
        order_number: order.order_number,
        payment_id: payment.paymentID,
        redirectUrl: payment.bkashURL,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("[checkout/bkash] createPayment failed:", error);
    await updateOrderState(order.id, { payment_status: "failed" }).catch(() => undefined);
    const message =
      error instanceof BkashApiError
        ? `bKash could not start the payment: ${error.message}`
        : "Could not reach bKash. Please try again or choose Cash on Delivery.";
    return jsonError(message, 502);
  }
}
