import "server-only";

import Stripe from "stripe";
import { requireEnv } from "@/lib/payment-config";

/**
 * Stripe Checkout (hosted card payments).
 * Docs: https://docs.stripe.com/checkout/quickstart
 *
 * Flow:
 *   1. POST /api/checkout/stripe creates a Checkout Session (mode=payment)
 *      with line items from the order and metadata { order_id, order_number }.
 *   2. Customer pays on checkout.stripe.com and returns to /order/success.
 *   3. POST /api/checkout/stripe/webhook verifies the signature and marks
 *      the order paid on `checkout.session.completed` / `async_payment_succeeded`.
 *
 * Env vars (never hardcoded): STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET
 */

let stripeClient: Stripe | null = null;

export function getStripe(): Stripe {
  if (!stripeClient) {
    stripeClient = new Stripe(requireEnv("STRIPE_SECRET_KEY"));
  }
  return stripeClient;
}

/** Verifies a webhook payload against the STRIPE_WEBHOOK_SECRET. */
export function constructWebhookEvent(rawBody: string, signature: string) {
  const stripe = getStripe();
  return stripe.webhooks.constructEvent(rawBody, signature, requireEnv("STRIPE_WEBHOOK_SECRET"));
}
