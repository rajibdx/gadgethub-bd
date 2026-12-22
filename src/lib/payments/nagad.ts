import "server-only";

import {
  constants,
  createCipheriv,
  createDecipheriv,
  createPrivateKey,
  createPublicKey,
  createSign,
  createVerify,
  randomBytes,
  publicEncrypt,
  privateDecrypt,
  type KeyObject,
} from "crypto";
import { requireEnv } from "@/lib/payment-config";

/**
 * Nagad Payment Gateway client (PG API v-0.2.0, the merchant spec Nagad issues
 * to merchants).
 *
 * Flow:
 *   1. initializePayment()  POST {base}/api/dfs/check-out/initialize/{merchantId}/{orderId}
 *      → { sensitiveData, signature }   (verify signature with Nagad public key)
 *   2. completePayment()    POST {base}/api/dfs/check-out/complete/{paymentReferenceId}
 *      → { callBackUrl, status, ... }   (redirect customer to callBackUrl)
 *   3. verifyPayment()      GET  {base}/api/dfs/verify/payment/{paymentReferenceId}
 *      → { status: "Success", ... }     (verify before marking the order paid)
 *
 * Crypto:
 *   - Request `sensitiveData` = base64( RSA_PKCS1( Nagad public key, AES key ) )
 *     followed by ":" then base64( AES-128-CBC( payload JSON ) ).  The AES key
 *     is a fresh 16-character key per request; IV is zeros.
 *   - The merchant signs the request with RSA-SHA256 using its private key.
 *
 * Env vars (never hardcoded): NAGAD_BASE_URL, NAGAD_MERCHANT_ID,
 * NAGAD_MERCHANT_PRIVATE_KEY, NAGAD_PG_PUBLIC_KEY, NAGAD_CALLBACK_URL.
 *
 * Seed the public key from the PDF/PEM Nagad sends you (it is a 2048-bit
 * RSA key). Confirm the exact field names against the integration document
 * Nagad supplies before you go live.
 */

interface NagadConfig {
  baseUrl: string;
  merchantId: string;
  merchantPrivateKey: string;
  pgPublicKey: string;
  callbackUrl: string;
}

function getConfig(): NagadConfig {
  return {
    baseUrl: requireEnv("NAGAD_BASE_URL").replace(/\/+$/, ""),
    merchantId: requireEnv("NAGAD_MERCHANT_ID"),
    merchantPrivateKey: requireEnv("NAGAD_MERCHANT_PRIVATE_KEY"),
    pgPublicKey: requireEnv("NAGAD_PG_PUBLIC_KEY"),
    callbackUrl: requireEnv("NAGAD_CALLBACK_URL"),
  };
}

/** Formats a date as Nagad expects: yyyyMMddHHmmss in Asia/Dhaka time. */
export function nagadDateTime(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}${get("month")}${get("day")}${get("hour")}${get("minute")}${get("second")}`;
}

// ---------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------
function normalizePem(raw: string): string {
  // Env vars often carry PEM keys on one line with literal "\n" escapes.
  return raw.includes("\\n") ? raw.replace(/\\n/g, "\n") : raw;
}

function loadPrivateKey(raw: string): KeyObject {
  return createPrivateKey(normalizePem(raw));
}

function loadPublicKey(raw: string): KeyObject {
  const normalized = normalizePem(raw).trim();
  if (normalized.includes("BEGIN")) return createPublicKey(normalized);
  // Some Nagad docs provide the key as bare base64 (SPKI DER).
  const der = Buffer.from(normalized.replace(/\s+/g, ""), "base64");
  return createPublicKey({ key: der, format: "der", type: "spki" });
}

// ---------------------------------------------------------------------------
// Crypto helpers
// ---------------------------------------------------------------------------
/** Signs `message` with the merchant private key (RSA-SHA256, base64). */
export function signWithMerchantKey(message: string): string {
  const config = getConfig();
  const signer = createSign("RSA-SHA256");
  signer.update(message, "utf8");
  signer.end();
  return signer.sign(loadPrivateKey(config.merchantPrivateKey), "base64");
}

/** Verifies a signature made by Nagad's private key (RSA-SHA256, base64). */
export function verifyWithNagadKey(message: string, signature: string): boolean {
  try {
    const config = getConfig();
    const verifier = createVerify("RSA-SHA256");
    verifier.update(message, "utf8");
    verifier.end();
    return verifier.verify(loadPublicKey(config.pgPublicKey), signature, "base64");
  } catch {
    return false;
  }
}

/**
 * Encrypts a JSON payload for Nagad:
 *   "<base64(RSA(aesKey))>:<base64(AES-128-CBC(payload))>"
 * Returns both parts separately so callers can put them wherever the API
 * expects (`sensitiveData` and `signature` fields on initialize/complete).
 */
export function encryptSensitiveData(payload: Record<string, unknown>): { data: string; key: string } {
  const config = getConfig();
  const aesKey = randomBytes(8).toString("hex"); // 16 ASCII chars → 128-bit AES key
  const iv = Buffer.alloc(16, 0);

  const cipher = createCipheriv("aes-128-cbc", Buffer.from(aesKey, "utf8"), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);

  const encryptedKey = publicEncrypt(
    { key: loadPublicKey(config.pgPublicKey), padding: constants.RSA_PKCS1_PADDING },
    Buffer.from(aesKey, "utf8"),
  ).toString("base64");

  return {
    data: encrypted.toString("base64"),
    key: encryptedKey,
  };
}

/** Decrypts a sensitiveData value returned by Nagad (used for callback payloads). */
export function decryptSensitiveData(combined: string): Record<string, unknown> {
  const config = getConfig();
  const [encryptedKeyB64, encryptedPayloadB64] = combined.split(":");
  if (!encryptedKeyB64 || !encryptedPayloadB64) throw new Error("Malformed sensitiveData");

  const aesKey = privateDecrypt(
    { key: loadPrivateKey(config.merchantPrivateKey), padding: constants.RSA_PKCS1_PADDING },
    Buffer.from(encryptedKeyB64, "base64"),
  ).toString("utf8");

  const decipher = createDecipheriv("aes-128-cbc", Buffer.from(aesKey, "utf8"), Buffer.alloc(16, 0));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedPayloadB64, "base64")),
    decipher.final(),
  ]).toString("utf8");

  return JSON.parse(decrypted) as Record<string, unknown>;
}

/**
 * Nagad signs the canonical JSON of the request body: keys sorted
 * alphabetically, no whitespace. This builds that string.
 */
export function nagadSigningMessage(fields: Record<string, unknown>): string {
  const sorted = Object.keys(fields)
    .sort()
    .reduce<Record<string, unknown>>((acc, key) => {
      acc[key] = fields[key];
      return acc;
    }, {});
  return JSON.stringify(sorted);
}

// ---------------------------------------------------------------------------
// API responses
// ---------------------------------------------------------------------------
export interface NagadInitializeResponse {
  sensitiveData: string;
  signature: string;
}

export interface NagadCompleteResponse {
  callBackUrl?: string;
  status?: string;
  statusCode?: string;
  message?: string;
}

export interface NagadVerifyResponse {
  status?: string;
  statusCode?: string;
  message?: string;
  amount?: string;
  issuerPaymentReferenceNo?: string;
  paymentRefId?: string;
}

export class NagadApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: string,
  ) {
    super(message);
    this.name = "NagadApiError";
  }
}

const NAGAD_HEADERS = {
  Accept: "application/json",
  "Content-Type": "application/json",
  "X-KM-Api-Version": "v-0.2.0",
  "X-KM-IP-V4": "127.0.0.1", // Nagad asks for the caller IP; overwritten by the merchant on live if required
};

export interface InitializeParams {
  /** Our order_number — becomes Nagad's orderId in the URL. */
  orderId: string;
  amount: number;
}

/** Step 1: initialize a Nagad payment session. */
export async function initializePayment(params: InitializeParams): Promise<NagadInitializeResponse> {
  const config = getConfig();
  const dateTime = nagadDateTime();

  const encrypted = encryptSensitiveData({
    merchantId: config.merchantId,
    datetime: dateTime,
    orderId: params.orderId,
    challenge: params.orderId,
  });

  // Nagad's initialize body: accountNumber, dateTime, sensitiveData, signature
  const message = nagadSigningMessage({
    accountNumber: config.merchantId,
    dateTime,
    sensitiveData: encrypted.data,
  });

  const body = {
    accountNumber: config.merchantId,
    dateTime,
    sensitiveData: encrypted.data,
    signature: signWithMerchantKey(message),
  };

  const url = `${config.baseUrl}/api/dfs/check-out/initialize/${encodeURIComponent(config.merchantId)}/${encodeURIComponent(params.orderId)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: NAGAD_HEADERS,
    body: JSON.stringify(body),
    cache: "no-store",
  });

  const data = (await response.json().catch(() => ({}))) as NagadInitializeResponse & {
    message?: string;
    statusCode?: string;
  };

  if (!response.ok || !data.sensitiveData) {
    throw new NagadApiError(data.message || "Could not initialize the Nagad payment.", data.statusCode);
  }

  return data;
}

export interface CompleteParams {
  /** paymentReferenceId from initializePayment() */
  paymentReferenceId: string;
  amount: number;
}

/** Step 2: complete the session — returns the hosted callBackUrl. */
export async function completePayment(params: CompleteParams): Promise<NagadCompleteResponse> {
  const config = getConfig();

  const encrypted = encryptSensitiveData({
    merchantId: config.merchantId,
    orderId: params.paymentReferenceId,
    amount: String(params.amount),
    currencyCode: "050", // BDT (ISO 4217 numeric)
    challenge: params.paymentReferenceId,
  });

  const message = nagadSigningMessage({ sensitiveData: encrypted.data });
  const body = {
    sensitiveData: encrypted.data,
    signature: signWithMerchantKey(message),
  };

  const url = `${config.baseUrl}/api/dfs/check-out/complete/${encodeURIComponent(params.paymentReferenceId)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: NAGAD_HEADERS,
    body: JSON.stringify(body),
    cache: "no-store",
  });

  const data = (await response.json().catch(() => ({}))) as NagadCompleteResponse;
  if (!response.ok || !data.callBackUrl) {
    throw new NagadApiError(data.message || "Could not open the Nagad checkout page.", data.statusCode);
  }

  return data;
}

/** Step 3: verify a completed payment with Nagad before marking the order paid. */
export async function verifyPayment(paymentReferenceId: string): Promise<NagadVerifyResponse> {
  const config = getConfig();
  const url = `${config.baseUrl}/api/dfs/verify/payment/${encodeURIComponent(paymentReferenceId)}`;

  const response = await fetch(url, {
    method: "GET",
    headers: NAGAD_HEADERS,
    cache: "no-store",
  });

  const data = (await response.json().catch(() => ({}))) as NagadVerifyResponse;
  if (!response.ok) {
    throw new NagadApiError(data.message || "Could not verify the Nagad payment.", data.statusCode);
  }
  return data;
}
