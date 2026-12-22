import { NextRequest } from "next/server";
import { getStripe } from "@/lib/payments/stripe";
import { isStripeEnabled } from "@/lib/payment-config";
import { updateOrderState } from "@/lib/orders";
import { getSiteUrl } from "@/lib/site";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { gatewayUnavailable, jsonError, parseCheckoutRequest, placeOrder, successUrl } from "../_lib";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/checkout/stripe
 *
 * 1. Validate the cart + customer details.
 * 2. Create the order (payment pending, stock reserved).
 * 3. Create a Stripe Checkout Session with the order's line items
 *    (prices are the DB prices, never client prices) and metadata linking
 *    the session to the order.
 * 4. Return the hosted checkout URL.
 *
 * The order is marked paid by the webhook (/api/checkout/stripe/webhook) —
 * never by the success redirect, which a user could fake.
 */
export async function POST(request: NextRequest) {
  if (!isStripeEnabled()) return gatewayUnavailable("Stripe");
  if (!isAdminClientConfigured()) {
    return jsonError("Online ordering is not configured yet. Add your Supabase keys to .env.local.", 503);
  }

  const parsed = await parseCheckoutRequest(request);
  if (!parsed.ok) return parsed.response;

  const input = { ...parsed.input, payment_method: "stripe" as const };
  const placed = await placeOrder(input, { paymentStatus: "pending" });
  if (!placed.ok) return placed.response;

  const order = placed.order;
  const siteUrl = getSiteUrl();

  try {
    const stripe = getStripe();

    // Rebuild line items from the order that was just created by create_order()
    // so the Stripe amounts come from the database snapshot.
    const { getOrderById } = await import("@/lib/orders");
    const fullOrder = await getOrderById(order.id);
    if (!fullOrder || fullOrder.order_items.length === 0) {
      throw new Error("Order has no items.");
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        ...fullOrder.order_items.map((item) => ({
          quantity: item.quantity,
          price_data: {
            currency: "bdt",
            unit_amount: Math.round(Number(item.unit_price) * 100),
            product_data: {
              name: item.product_name,
            },
          },
        })),
        {
          quantity: 1,
          price_data: {
            currency: "bdt",
            unit_amount: Math.round(Number(fullOrder.delivery_fee) * 100),
            product_data: { name: "Delivery fee" },
          },
        },
      ],
      metadata: {
        order_id: order.id,
        order_number: order.order_number,
      },
      success_url: `${successUrl(order)}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/checkout?payment=stripe&status=cancelled`,
    });

    await updateOrderState(order.id, { payment_ref: session.id });

    if (!session.url) {
      throw new Error("Stripe did not return a checkout URL.");
    }

    return Response.json(
      {
        ok: true,
        payment_method: "stripe",
        order_number: order.order_number,
        session_id: session.id,
        redirectUrl: session.url,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("[checkout/stripe] session creation failed:", error);
    await updateOrderState(order.id, { payment_status: "failed" }).catch(() => undefined);
    return jsonError("Could not start the card payment. Please try again or choose Cash on Delivery.", 502);
  }
}
