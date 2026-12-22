import type { OrderStatus, PaymentMethod, PaymentStatus } from "./types";

const bdtFormatter = new Intl.NumberFormat("en-BD", {
  style: "currency",
  currency: "BDT",
  currencyDisplay: "narrowSymbol",
  maximumFractionDigits: 0,
});

const bdtFormatterWithDecimals = new Intl.NumberFormat("en-BD", {
  style: "currency",
  currency: "BDT",
  currencyDisplay: "narrowSymbol",
  maximumFractionDigits: 2,
});

/** Formats a number as Bangladeshi Taka, e.g. 1290 -> "৳1,290". */
export function formatBDT(amount: number): string {
  if (!Number.isFinite(amount)) return "৳0";
  return Number.isInteger(amount) ? bdtFormatter.format(amount) : bdtFormatterWithDecimals.format(amount);
}

/** BDT to integer poise (1/100 taka) for Stripe minor units. */
export function toStripeMinorUnits(amount: number): number {
  return Math.round(amount * 100);
}

const dateFormatter = new Intl.DateTimeFormat("en-BD", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Dhaka",
});

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return dateFormatter.format(date);
}

// ---------------------------------------------------------------------------
// Phone helpers (Bangladesh)
// ---------------------------------------------------------------------------
/** Accepts 01XXXXXXXXX, +8801XXXXXXXXX, 8801XXXXXXXXX; returns 01XXXXXXXXX or null. */
export function normalizeBdPhone(raw: string): string | null {
  const digits = raw.replace(/[\s\-()]/g, "");
  const match = digits.match(/^(?:\+?880|0)(1[3-9]\d{8})$/);
  return match ? `0${match[1]}` : null;
}

export function isValidBdPhone(raw: string): boolean {
  return normalizeBdPhone(raw) !== null;
}

// ---------------------------------------------------------------------------
// Badge colours
// ---------------------------------------------------------------------------
export const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  confirmed: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
  shipped: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300",
  delivered: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  cancelled: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
};

export const PAYMENT_STATUS_STYLES: Record<PaymentStatus, string> = {
  pending: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  paid: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  failed: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
  refunded: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
};

export const PAYMENT_METHOD_STYLES: Record<PaymentMethod, string> = {
  cod: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  bkash: "bg-pink-100 text-pink-800 dark:bg-pink-500/15 dark:text-pink-300",
  nagad: "bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300",
  stripe: "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300",
};

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
