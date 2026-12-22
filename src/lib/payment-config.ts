import "server-only";

import type { PaymentMethod } from "./types";

/**
 * Server-side gateway availability. A gateway is enabled only when its
 * ENABLE_* flag is `true` AND every required key is present in the
 * environment. COD is always available.
 *
 * Public (safe) availability for the checkout UI is served by
 * GET /api/checkout/methods so the client never needs to know the keys.
 */
export interface PublicPaymentAvailability {
  cod: true;
  bkash: boolean;
  nagad: boolean;
  stripe: boolean;
}

function env(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim().length > 0 ? value.trim() : undefined;
}

export function isBkashEnabled(): boolean {
  return (
    process.env.ENABLE_BKASH === "true" &&
    Boolean(
      env("BKASH_BASE_URL") &&
        env("BKASH_APP_KEY") &&
        env("BKASH_APP_SECRET") &&
        env("BKASH_USERNAME") &&
        env("BKASH_PASSWORD") &&
        env("BKASH_CALLBACK_URL"),
    )
  );
}

export function isNagadEnabled(): boolean {
  return (
    process.env.ENABLE_NAGAD === "true" &&
    Boolean(
      env("NAGAD_BASE_URL") &&
        env("NAGAD_MERCHANT_ID") &&
        env("NAGAD_MERCHANT_PRIVATE_KEY") &&
        env("NAGAD_PG_PUBLIC_KEY") &&
        env("NAGAD_CALLBACK_URL"),
    )
  );
}

export function isStripeEnabled(): boolean {
  return process.env.ENABLE_STRIPE === "true" && Boolean(env("STRIPE_SECRET_KEY"));
}

export function isPaymentMethodEnabled(method: PaymentMethod): boolean {
  switch (method) {
    case "cod":
      return true;
    case "bkash":
      return isBkashEnabled();
    case "nagad":
      return isNagadEnabled();
    case "stripe":
      return isStripeEnabled();
  }
}

export function getPublicPaymentAvailability(): PublicPaymentAvailability {
  return {
    cod: true,
    bkash: isBkashEnabled(),
    nagad: isNagadEnabled(),
    stripe: isStripeEnabled(),
  };
}

/** Required env vars for a gateway — used by API routes to fail fast with a clear message. */
export function requireEnv(name: string): string {
  const value = env(name);
  if (!value) {
    throw new MissingEnvError(name);
  }
  return value;
}

export class MissingEnvError extends Error {
  constructor(public readonly variable: string) {
    super(`Missing environment variable: ${variable}`);
    this.name = "MissingEnvError";
  }
}
