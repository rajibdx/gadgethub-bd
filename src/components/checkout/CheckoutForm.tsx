"use client";

import {
  ArrowRight,
  ImageOff,
  Loader2,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { useToast } from "@/components/ui/Toast";
import {
  COMPATIBILITY_LABELS,
  DELIVERY_FEES,
  DELIVERY_ZONE_LABELS,
  PAYMENT_METHOD_DESCRIPTIONS,
  PAYMENT_METHOD_ICONS,
  PAYMENT_METHOD_LABELS,
} from "@/lib/constants";
import { cx, formatBDT, isValidBdPhone } from "@/lib/format";
import type { PublicPaymentAvailability } from "@/lib/payment-config";
import { DELIVERY_ZONES, PAYMENT_METHODS, type DeliveryZone, type PaymentMethod } from "@/lib/types";

interface CheckoutFormProps {
  paymentAvailability: PublicPaymentAvailability;
}

interface FieldErrors {
  customer_name?: string;
  customer_phone?: string;
  delivery_address?: string;
  delivery_zone?: string;
  payment_method?: string;
}

const PAYMENT_ICON_STYLES: Record<PaymentMethod, string> = {
  cod: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200",
  bkash: "bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300",
  nagad: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  stripe: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
};

/**
 * Checkout: contact + delivery details, zone-based delivery fee, payment
 * method selection and order summary. Posts to /api/checkout/cod today; the
 * other gateways plug into /api/checkout/<gateway> once their keys are set.
 */
export function CheckoutForm({ paymentAvailability }: CheckoutFormProps) {
  const { items, hydrated, subtotal, setQuantity, removeItem, clearCart } = useCart();
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [zone, setZone] = useState<DeliveryZone>("inside_dhaka");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // When an online gateway redirects back here with ?payment=...&status=failed
  // (or cancelled), show a friendly banner instead of silently landing on an
  // unchanged form. Derived from the URL during render (no effect needed).
  const router = useRouter();
  const returnBanner = useMemo(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    const provider = params.get("payment");
    const status = params.get("status");
    if (!provider || !status) return null;
    const label = PAYMENT_METHOD_LABELS[provider as PaymentMethod] ?? provider;
    if (status === "failed") {
      return `${label} payment was not completed or could not be verified. Your order is saved — try again or choose Cash on Delivery.`;
    }
    if (status === "cancelled") {
      return `${label} checkout was cancelled. Your cart is still here whenever you're ready.`;
    }
    if (status === "error") {
      return `We couldn't confirm a ${label} payment. If money left your account, contact us before paying again.`;
    }
    return null;
  }, []);
  /** Text for the confirmation page once the checkout API responds. */
  const [redirectingTo, setRedirectingTo] = useState<string | null>(null);

  const deliveryFee = DELIVERY_FEES[zone];
  const total = subtotal + deliveryFee;
  const totalItems = useMemo(() => items.reduce((sum, item) => sum + item.quantity, 0), [items]);

  const enabledMethods = useMemo(
    () => PAYMENT_METHODS.filter((method) => paymentAvailability[method]),
    [paymentAvailability],
  );

  function validate(): boolean {
    const next: FieldErrors = {};
    if (name.trim().length < 2) next.customer_name = "Please enter your full name.";
    if (!isValidBdPhone(phone)) next.customer_phone = "Enter a valid BD mobile number, e.g. 01712345678.";
    if (address.trim().length < 10) next.delivery_address = "Please enter a complete address (house, road, area).";
    if (!DELIVERY_ZONES.includes(zone)) next.delivery_zone = "Choose a delivery zone.";
    if (!enabledMethods.includes(paymentMethod)) next.payment_method = "Choose a payment method.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  /**
   * Clear a field's error as soon as the customer edits it. Without this, an
   * error raised by the first submit attempt would stay visible under a field
   * even after it has been fixed.
   */
  function clearError(field: keyof FieldErrors) {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    if (items.length === 0) {
      setSubmitError("Your cart is empty. Add a product before checking out.");
      return;
    }
    if (!validate()) {
      // Focus the first invalid field for keyboard / screen reader users.
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('form [aria-invalid="true"]')?.focus();
      });
      return;
    }

    setSubmitting(true);
    try {
      const endpoint =
        paymentMethod === "cod"
          ? "/api/checkout/cod"
          : paymentMethod === "bkash"
            ? "/api/checkout/bkash/create"
            : paymentMethod === "nagad"
              ? "/api/checkout/nagad/create"
              : "/api/checkout/stripe";

      // NOTE: for online gateways `payment_method` is also sent (the gateway
      // endpoint itself is authoritative: /bkash/* always creates a bkash order).
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: name.trim(),
          customer_phone: phone.trim(),
          delivery_address: address.trim(),
          delivery_zone: zone,
          payment_method: paymentMethod,
          notes: notes.trim() || undefined,
          items: items.map((item) => ({ product_id: item.product_id, quantity: item.quantity })),
        }),
      });

      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        redirectUrl?: string;
        order_number?: string;
      };

      if (!response.ok) {
        throw new Error(result.error || "We couldn't place your order. Please try again.");
      }

      if (result.redirectUrl) {
        // Online gateway: hand off to the gateway's hosted page. The cart is
        // cleared when the gateway redirects back to /order/success.
        window.location.assign(result.redirectUrl);
        return;
      }

      // COD: order placed immediately.
      clearCart();
      toast("Order placed successfully!", "success");
      setRedirectingTo(result.order_number ?? null);
      router.push(result.order_number ? `/order/success?order=${encodeURIComponent(result.order_number)}` : "/order/success");
    } catch (err) {
      const message = err instanceof Error ? err.message : "We couldn't place your order. Please try again.";
      setSubmitError(message);
      toast(message, "error");
    } finally {
      setSubmitting(false);
    }
  }

  if (!hydrated || redirectingTo) {
    return (
      <div className="card p-10 text-center text-sm text-zinc-500" aria-busy="true">
        {redirectingTo ? "Order placed! Taking you to your confirmation…" : "Loading your cart…"}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="card flex flex-col items-center gap-4 px-6 py-16 text-center">
        <span className="grid size-16 place-items-center rounded-full bg-zinc-100 text-zinc-400 dark:bg-zinc-800">
          <ShoppingBag className="size-7" aria-hidden />
        </span>
        <h2 className="text-lg font-semibold">Your cart is empty</h2>
        <p className="max-w-sm text-sm text-zinc-500">Add a gadget to your cart and come back here to check out.</p>
        <Link href="/" className="btn-primary mt-2">
          Browse products <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      {returnBanner && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 lg:col-span-2 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
        >
          {returnBanner}
        </div>
      )}
      {/* Left column: form ------------------------------------------------- */}
      <div className="space-y-6">
        {/* Contact + address ------------------------------------------------- */}
        <section className="card p-5 sm:p-6" aria-labelledby="section-delivery">
          <h2 id="section-delivery" className="flex items-center gap-2 text-base font-semibold">
            <span className="grid size-7 place-items-center rounded-lg bg-zinc-900 text-xs font-bold text-brand-400 dark:bg-brand-400 dark:text-zinc-950">
              1
            </span>
            Delivery details
          </h2>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="checkout-customer_name" className="field-label">
                Full name
              </label>
              <input
                id="checkout-customer_name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  clearError("customer_name");
                }}
                placeholder="e.g. Rahim Uddin"
                className={cx("field", errors.customer_name && "border-rose-500 focus:border-rose-500 focus:ring-rose-500/30")}
                aria-invalid={Boolean(errors.customer_name)}
                aria-describedby={errors.customer_name ? "err-customer_name" : undefined}
              />
              {errors.customer_name && (
                <p id="err-customer_name" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {errors.customer_name}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="checkout-customer_phone" className="field-label">
                Phone number
              </label>
              <input
                id="checkout-customer_phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clearError("customer_phone");
                }}
                placeholder="01712345678"
                className={cx("field", errors.customer_phone && "border-rose-500 focus:border-rose-500 focus:ring-rose-500/30")}
                aria-invalid={Boolean(errors.customer_phone)}
                aria-describedby={errors.customer_phone ? "err-customer_phone" : undefined}
              />
              {errors.customer_phone && (
                <p id="err-customer_phone" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {errors.customer_phone}
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="checkout-delivery_address" className="field-label">
                Delivery address
              </label>
              <textarea
                id="checkout-delivery_address"
                rows={3}
                autoComplete="street-address"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  clearError("delivery_address");
                }}
                placeholder="House / flat, road, area, landmark, city"
                className={cx(
                  "field resize-y",
                  errors.delivery_address && "border-rose-500 focus:border-rose-500 focus:ring-rose-500/30",
                )}
                aria-invalid={Boolean(errors.delivery_address)}
                aria-describedby={errors.delivery_address ? "err-delivery_address" : undefined}
              />
              {errors.delivery_address && (
                <p id="err-delivery_address" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {errors.delivery_address}
                </p>
              )}
            </div>

            {/* Delivery zone ------------------------------------------------- */}
            <fieldset className="sm:col-span-2">
              <legend className="field-label">Delivery zone</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {DELIVERY_ZONES.map((option) => {
                  const selected = zone === option;
                  return (
                    <label
                      key={option}
                      className={cx(
                        "flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 transition",
                        selected
                          ? "border-zinc-900 bg-zinc-50 ring-2 ring-zinc-900/10 dark:border-brand-400 dark:bg-brand-400/5 dark:ring-brand-400/20"
                          : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-700 dark:hover:border-zinc-600",
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="delivery_zone"
                          value={option}
                          checked={selected}
                          onChange={() => setZone(option)}
                          className="size-4 accent-zinc-900 dark:accent-brand-400"
                        />
                        <span>
                          <span className="block text-sm font-semibold">{DELIVERY_ZONE_LABELS[option]}</span>
                          <span className="block text-xs text-zinc-500">
                            {option === "inside_dhaka" ? "Within Dhaka city" : "Outside Dhaka city"}
                          </span>
                        </span>
                      </span>
                      <span className="flex items-center gap-1 text-sm font-bold whitespace-nowrap">
                        <Truck className="size-3.5 text-zinc-400" aria-hidden /> {formatBDT(DELIVERY_FEES[option])}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="sm:col-span-2">
              <label htmlFor="checkout-notes" className="field-label">
                Order note <span className="font-normal text-zinc-400">(optional)</span>
              </label>
              <input
                id="checkout-notes"
                type="text"
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Please call before delivery"
                className="field"
              />
            </div>
          </div>
        </section>

        {/* Payment method ---------------------------------------------------- */}
        <section className="card p-5 sm:p-6" aria-labelledby="section-payment">
          <h2 id="section-payment" className="flex items-center gap-2 text-base font-semibold">
            <span className="grid size-7 place-items-center rounded-lg bg-zinc-900 text-xs font-bold text-brand-400 dark:bg-brand-400 dark:text-zinc-950">
              2
            </span>
            Payment method
          </h2>

          <fieldset className="mt-5">
            <legend className="sr-only">Choose a payment method</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {PAYMENT_METHODS.map((method) => {
                const available = paymentAvailability[method];
                const selected = paymentMethod === method;
                const Icon = PAYMENT_METHOD_ICONS[method];
                return (
                  <label
                    key={method}
                    className={cx(
                      "flex items-start gap-3 rounded-xl border p-3.5 transition",
                      !available
                        ? "cursor-not-allowed border-zinc-200 opacity-60 dark:border-zinc-800"
                        : selected
                          ? "cursor-pointer border-zinc-900 bg-zinc-50 ring-2 ring-zinc-900/10 dark:border-brand-400 dark:bg-brand-400/5 dark:ring-brand-400/20"
                          : "cursor-pointer border-zinc-200 hover:border-zinc-300 dark:border-zinc-700 dark:hover:border-zinc-600",
                    )}
                  >
                    <input
                      type="radio"
                      name="payment_method"
                      value={method}
                      id={`checkout-payment_${method}`}
                      checked={selected}
                      disabled={!available}
                      onChange={() => setPaymentMethod(method)}
                      className="mt-0.5 size-4 accent-zinc-900 dark:accent-brand-400"
                    />
                    <span className={cx("grid size-9 shrink-0 place-items-center rounded-lg", PAYMENT_ICON_STYLES[method])}>
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                        {PAYMENT_METHOD_LABELS[method]}
                        {method === "cod" && (
                          <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 uppercase dark:bg-emerald-500/15 dark:text-emerald-300">
                            Instant
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block text-xs text-zinc-500">
                        {available ? PAYMENT_METHOD_DESCRIPTIONS[method] : "Coming soon — add API keys to enable"}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {paymentMethod === "cod" && (
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-emerald-50 px-3.5 py-3 text-xs text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
              Keep <strong className="font-semibold">{formatBDT(total)}</strong> ready in cash. Our delivery person will
              collect it when your order arrives.
            </p>
          )}

          {errors.payment_method && (
            <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">{errors.payment_method}</p>
          )}
        </section>
      </div>

      {/* Right column: summary --------------------------------------------- */}
      <aside className="card p-5 sm:p-6 lg:sticky lg:top-24" aria-labelledby="section-summary">
        <h2 id="section-summary" className="text-base font-semibold">
          Order summary <span className="font-normal text-zinc-400">({totalItems})</span>
        </h2>

        <ul className="mt-4 max-h-80 space-y-3 overflow-y-auto pr-1">
          {items.map((item) => (
            <li key={item.product_id} className="flex gap-3">
              <div className="relative size-16 shrink-0 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
                {item.image_url ? (
                  <Image src={item.image_url} alt={item.name} fill sizes="64px" className="object-contain p-1" />
                ) : (
                  <span className="grid h-full w-full place-items-center text-zinc-400">
                    <ImageOff className="size-4" aria-hidden />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm font-medium">{item.name}</p>
                <p className="text-xs text-zinc-500">{COMPATIBILITY_LABELS[item.compatibility]}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <div className="inline-flex items-center rounded-md border border-zinc-200 dark:border-zinc-700">
                    <button
                      type="button"
                      onClick={() => setQuantity(item.product_id, item.quantity - 1)}
                      className="grid size-6 place-items-center text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      aria-label={`Decrease quantity of ${item.name}`}
                    >
                      <Minus className="size-3" aria-hidden />
                    </button>
                    <span className="w-6 text-center text-xs font-semibold tabular-nums">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity(item.product_id, item.quantity + 1)}
                      disabled={item.quantity >= 100}
                      className="grid size-6 place-items-center text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      aria-label={`Increase quantity of ${item.name}`}
                    >
                      <Plus className="size-3" aria-hidden />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold tabular-nums">{formatBDT(item.price * item.quantity)}</span>
                    <button
                      type="button"
                      onClick={() => removeItem(item.product_id)}
                      className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                      aria-label={`Remove ${item.name} from cart`}
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <dl className="mt-5 space-y-2 border-t border-zinc-200 pt-4 text-sm dark:border-zinc-800">
          <div className="flex justify-between">
            <dt className="text-zinc-500">Subtotal</dt>
            <dd className="font-medium tabular-nums">{formatBDT(subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-500">Delivery ({DELIVERY_ZONE_LABELS[zone]})</dt>
            <dd className="font-medium tabular-nums">{formatBDT(deliveryFee)}</dd>
          </div>
          <div className="flex justify-between border-t border-zinc-200 pt-3 text-base dark:border-zinc-800">
            <dt className="font-bold">Total</dt>
            <dd className="font-extrabold tabular-nums">{formatBDT(total)}</dd>
          </div>
        </dl>

        {submitError && (
          <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-200">
            {submitError}
          </p>
        )}

        <button type="submit" className="btn-primary mt-5 w-full py-3 text-base" disabled={submitting}>
          {submitting ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <ShieldCheck className="size-4" aria-hidden />
          )}
          {submitting
            ? "Placing your order…"
            : paymentMethod === "cod"
              ? `Place order · ${formatBDT(total)}`
              : `Pay with ${PAYMENT_METHOD_LABELS[paymentMethod]}`}
        </button>
        <p className="mt-3 text-center text-xs text-zinc-500">
          By placing this order you agree to be contacted about delivery on the phone number above.
        </p>
      </aside>
    </form>
  );
}
