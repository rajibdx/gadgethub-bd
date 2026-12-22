import type { Metadata } from "next";
import Link from "next/link";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { getPublicPaymentAvailability } from "@/lib/payment-config";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function CheckoutPage() {
  const paymentAvailability = getPublicPaymentAvailability();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-6">
        <Link href="/" className="text-sm font-medium text-zinc-500 transition hover:text-zinc-900 dark:hover:text-white">
          ← Continue shopping
        </Link>
        <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Checkout</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Enter your delivery details and choose how you&apos;d like to pay.
        </p>
      </div>

      <CheckoutForm paymentAvailability={paymentAvailability} />
    </div>
  );
}
