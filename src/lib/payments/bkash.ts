import "server-only";

import { requireEnv } from "@/lib/payment-config";

/**
 * bKash Tokenized Checkout API client (v1.2.0-beta sandbox / v1.2.0 production).
 * Docs: https://developer.bka.sh/docs/tokenized-checkout-overview
 *
 * Flow:
 *   1. grantToken()      POST /token/grant        → id_token (valid 1 hour)
 *   2. createPayment()   POST /create             → bkashURL (customer pays)
 *   3. executePayment()  POST /execute/<payId>    → paymentID, trxID, status
 *   4. queryPayment()    GET  /payment/status/<id> → verify before trusting
 *
 * The callback route re-verifies the payment with queryPayment() instead of
 * trusting the `status` query parameter bKash appends to the return URL.
 *
 * Env vars (never hardcoded): BKASH_BASE_URL, BKASH_APP_KEY, BKASH_APP_SECRET,
 * BKASH_USERNAME, BKASH_PASSWORD, BKASH_CALLBACK_URL
 */

interface BkashConfig {
  baseUrl: string;
  appKey: string;
  appSecret: string;
  username: string;
  password: string;
  callbackUrl: string;
}

function getConfig(): BkashConfig {
  return {
    baseUrl: requireEnv("BKASH_BASE_URL").replace(/\/+$/, ""),
    appKey: requireEnv("BKASH_APP_KEY"),
    appSecret: requireEnv("BKASH_APP_SECRET"),
    username: requireEnv("BKASH_USERNAME"),
    password: requireEnv("BKASH_PASSWORD"),
    callbackUrl: requireEnv("BKASH_CALLBACK_URL"),
  };
}

export interface BkashTokenResponse {
  id_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
}

export interface BkashCreateResponse {
  paymentID: string;
  bkashURL: string;
  callbackURL: string;
  successCallbackURL?: string;
  failureCallbackURL?: string;
  cancelledCallbackURL?: string;
  status: string;
  statusCode: string;
  statusMessage?: string;
  amount?: string;
}

export interface BkashExecuteResponse {
  paymentID: string;
  trxID?: string;
  transactionStatus?: string;
  status?: string;
  statusCode?: string;
  statusMessage?: string;
  amount?: string;
}

export class BkashApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: string,
  ) {
    super(message);
    this.name = "BkashApiError";
  }
}

/**
 * Calls a bKash endpoint. Retries once with a fresh token when bKash
 * answers 401 (expired token), which is the documented behaviour for the
 * tokenized API.
 */
async function bkashFetch<T>(
  path: string,
  init: RequestInit,
  token: string,
  retryOn401 = true,
): Promise<T> {
  const config = getConfig();
  const response = await fetch(`${config.baseUrl}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: token,
      "X-APP-Key": config.appKey,
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });

  const data = (await response.json().catch(() => ({}))) as T & {
    statusCode?: string;
    statusMessage?: string;
  };

  if (response.status === 401 && retryOn401) {
    const fresh = await grantToken();
    return bkashFetch<T>(path, init, fresh.id_token, false);
  }

  if (!response.ok) {
    throw new BkashApiError(
      data.statusMessage || `bKash request failed with HTTP ${response.status}`,
      data.statusCode,
    );
  }

  return data;
}

/** Step 1: exchange app credentials for a short-lived id_token. */
export async function grantToken(): Promise<BkashTokenResponse> {
  const config = getConfig();

  const response = await fetch(`${config.baseUrl}/tokenized/checkout/token/grant`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      username: config.username,
      password: config.password,
    },
    body: JSON.stringify({
      app_key: config.appKey,
      app_secret: config.appSecret,
    }),
    cache: "no-store",
  });

  const data = (await response.json().catch(() => ({}))) as BkashTokenResponse & {
    statusMessage?: string;
    statusCode?: string;
  };

  if (!response.ok || !data.id_token) {
    throw new BkashApiError(data.statusMessage || "Could not obtain a bKash token.", data.statusCode);
  }

  return data;
}

export interface CreatePaymentParams {
  amount: number;
  /** Unique per checkout attempt — our order_number or a random id. */
  merchantInvoiceNumber: string;
}

/** Step 2: create a payment and get the hosted bKash URL. */
export async function createPayment(params: CreatePaymentParams): Promise<BkashCreateResponse> {
  const config = getConfig();
  const token = await grantToken();

  const data = await bkashFetch<BkashCreateResponse>(
    "/tokenized/checkout/create",
    {
      method: "POST",
      body: JSON.stringify({
        mode: "0011",
        payerReference: params.merchantInvoiceNumber,
        callbackURL: config.callbackUrl,
        amount: String(params.amount),
        currency: "BDT",
        intent: "sale",
        merchantInvoiceNumber: params.merchantInvoiceNumber,
      }),
    },
    token.id_token,
  );

  if (!data.bkashURL || !data.paymentID) {
    throw new BkashApiError(data.statusMessage || "bKash did not return a payment URL.");
  }

  return data;
}

/** Step 3: execute the payment after the customer returns from bKash. */
export async function executePayment(paymentID: string): Promise<BkashExecuteResponse> {
  const token = await grantToken();
  return bkashFetch<BkashExecuteResponse>(
    `/tokenized/checkout/execute/${encodeURIComponent(paymentID)}`,
    { method: "POST" },
    token.id_token,
  );
}

/** Step 4: query the current status of a payment. */
export async function queryPayment(paymentID: string): Promise<BkashExecuteResponse> {
  const token = await grantToken();
  return bkashFetch<BkashExecuteResponse>(
    `/tokenized/checkout/payment/status/${encodeURIComponent(paymentID)}`,
    { method: "GET" },
    token.id_token,
  );
}
