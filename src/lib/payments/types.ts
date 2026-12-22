import type { PaymentMethod } from "@/lib/types";

/**
 * Contract every payment provider module should follow. COD, Stripe and
 * bKash follow it; Nagad's two-step (initialize → complete) flow is wired
 * directly in its route. Keeping this type here documents the intended shape
 * for adding a new gateway.
 */
export interface CheckoutInitResult {
  /** Where to send the customer's browser next. */
  redirectUrl: string;
  /** Gateway-side payment id to store on the order (if any). */
  paymentRef?: string;
}

export interface PaymentProvider {
  method: PaymentMethod;
  /** Create a gateway session for an existing (pending) order. */
  createCheckout(order: { id: string; order_number: string; total: number }): Promise<CheckoutInitResult>;
}
