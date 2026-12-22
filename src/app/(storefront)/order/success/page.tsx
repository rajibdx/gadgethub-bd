import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock, MapPin, PackageCheck, Phone } from "lucide-react";
import { OrderThankYou } from "@/components/storefront/OrderThankYou";
import { DELIVERY_ZONE_LABELS, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/constants";
import { formatBDT, formatDate } from "@/lib/format";
import { getOrderByNumber } from "@/lib/orders";

export const metadata: Metadata = {
  title: "Order placed",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ order?: string; status?: string }>;
}

/**
 * Post-checkout confirmation. Reads the order by its unguessable order
 * number (passed in the URL by the checkout API or gateway callback), so no
 * customer data is exposed without knowing the order number.
 * Clears the cart in the browser once the order is confirmed.
 */
export default async function OrderSuccessPage({ searchParams }: PageProps) {
  const { order: orderNumber } = await searchParams;
  const order = orderNumber ? await getOrderByNumber(orderNumber) : null;

  if (!order) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-zinc-100 text-zinc-400 dark:bg-zinc-800">
          <PackageCheck className="size-6" aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl font-bold">Order not found</h1>
        <p className="mt-2 text-sm text-zinc-500">
          We couldn&apos;t find an order with that reference. If you just paid, check your phone for a confirmation SMS,
          or contact us and we&apos;ll look it up.
        </p>
        <Link href="/" className="btn-primary mt-6">
          Back to store
        </Link>
      </div>
    );
  }

  const paid = order.payment_status === "paid";

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      {/* Clears the localStorage cart once the browser has this page. */}
      <OrderThankYou orderNumber={order.order_number} />

      <div className="card overflow-hidden">
        <div className="border-b border-zinc-200 bg-linear-to-br from-emerald-50 to-white p-6 text-center dark:from-emerald-500/10 dark:to-zinc-900 dark:border-zinc-800">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-600 text-white">
            {paid ? <CheckCircle2 className="size-7" aria-hidden /> : <Clock className="size-7" aria-hidden />}
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-tight">
            {paid ? "Payment received — order confirmed!" : "Thank you! Your order is placed."}
          </h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            Order <span className="font-mono font-semibold">{order.order_number}</span> · {formatDate(order.created_at)}
          </p>
        </div>

        <div className="space-y-6 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">Delivery to</p>
              <p className="mt-1 font-medium">{order.customer_name}</p>
              <p className="mt-0.5 flex items-start gap-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {order.delivery_address}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                <Phone className="size-3.5" aria-hidden /> {order.customer_phone}
              </p>
            </div>
            <div className="space-y-1 text-sm sm:text-right">
              <p>
                <span className="text-zinc-500">Zone:</span>{" "}
                <span className="font-medium">{DELIVERY_ZONE_LABELS[order.delivery_zone]}</span>
              </p>
              <p>
                <span className="text-zinc-500">Payment:</span>{" "}
                <span className="font-medium">{PAYMENT_METHOD_LABELS[order.payment_method]}</span>{" "}
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold dark:bg-zinc-800">
                  {PAYMENT_STATUS_LABELS[order.payment_status]}
                </span>
              </p>
              <p>
                <span className="text-zinc-500">Status:</span>{" "}
                <span className="font-medium capitalize">{order.order_status}</span>
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-50 text-xs text-zinc-500 dark:bg-zinc-900/60">
                <tr>
                  <th className="px-3 py-2 font-medium">Item</th>
                  <th className="px-3 py-2 text-center font-medium">Qty</th>
                  <th className="px-3 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {order.order_items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2.5">{item.product_name}</td>
                    <td className="px-3 py-2.5 text-center tabular-nums">{item.quantity}</td>
                    <td className="px-3 py-2.5 text-right font-medium tabular-nums">{formatBDT(item.line_total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-zinc-200 text-sm dark:border-zinc-800">
                <tr>
                  <td colSpan={2} className="px-3 pt-3 text-zinc-500">
                    Subtotal
                  </td>
                  <td className="px-3 pt-3 text-right tabular-nums">{formatBDT(order.subtotal)}</td>
                </tr>
                <tr>
                  <td colSpan={2} className="px-3 py-1 text-zinc-500">
                    Delivery
                  </td>
                  <td className="px-3 py-1 text-right tabular-nums">{formatBDT(order.delivery_fee)}</td>
                </tr>
                <tr>
                  <td colSpan={2} className="px-3 pt-1 pb-3 font-bold">
                    Total
                  </td>
                  <td className="px-3 pt-1 pb-3 text-right text-base font-extrabold tabular-nums">
                    {formatBDT(order.total)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <p className="text-center text-sm text-zinc-500">
            We&apos;ll call you on <span className="font-medium text-zinc-700 dark:text-zinc-300">{order.customer_phone}</span>{" "}
            to confirm delivery. Keep your order number handy.
          </p>

          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/" className="btn-primary">
              Continue shopping
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
