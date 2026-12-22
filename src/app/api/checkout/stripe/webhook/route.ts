import { NextRequest } from "next/server";
import { constructWebhookEvent } from "@/lib/payments/stripe";
import { updateOrderState } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/checkout/stripe/webhook
 * Configure this URL in the Stripe dashboard (or `stripe listen --forward-to`).
 * Verifies the signature with STRIPE_WEBHOOK_SECRET, then marks the order
 * paid on checkout.session.completed / async_payment_succeeded.
 *
 * Idempotent: marking an already-paid order paid again is a no-op.
 */
export async function POST(request: NextRequest) {
  const signature = request.headers.get("stripe-signature");
  if (!signature || !process.env.STRIPE_WEBHOOK_SECRET) {
    return Response.json({ error: "Webhook not configured." }, { status: 400 });
  }

  const rawBody = await request.text();

  let event;
  try {
    event = constructWebhookEvent(rawBody, signature);
  } catch (error) {
    console.error("[stripe/webhook] signature verification failed:", error);
    return Response.json({ error: "Invalid signature." }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object;
        const orderId = session.metadata?.order_id;
        if (!orderId || session.payment_status !== "paid") break;

        await updateOrderState(orderId, {
          payment_status: "paid",
          payment_ref: session.id,
          order_status: "confirmed",
        });
        break;
      }
      case "checkout.session.async_payment_failed":
      case "checkout.session.expired": {
        const session = event.data.object;
        const orderId = session.metadata?.order_id;
        if (orderId) {
          await updateOrderState(orderId, { payment_status: "failed" }).catch(() => undefined);
        }
        break;
      }
      default:
        // Ignore other event types.
        break;
    }
  } catch (error) {
    console.error("[stripe/webhook] handler failed:", error);
    // Return 500 so Stripe retries the delivery.
    return Response.json({ error: "Webhook handler failed." }, { status: 500 });
  }

  return Response.json({ received: true });
}
