"use client";

import { Check, ChevronDown, Loader2, MapPin, Phone, ReceiptText, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { DELIVERY_ZONE_LABELS, PAYMENT_METHOD_LABELS } from "@/lib/constants";
import {
  ORDER_STATUS_STYLES,
  PAYMENT_METHOD_STYLES,
  PAYMENT_STATUS_STYLES,
  cx,
  formatBDT,
  formatDate,
} from "@/lib/format";
import {
  ORDER_STATUSES,
  type Order,
  type OrderStatus,
  type OrderWithItems,
  type PaymentStatus,
} from "@/lib/types";

interface OrdersManagerProps {
  initialOrders: OrderWithItems[];
}

type StatusFilter = "all" | OrderStatus;

/** Orders dashboard: incoming orders, delivery info, payment badges and status dropdowns. */
export function OrdersManager({ initialOrders }: OrdersManagerProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [orders, setOrders] = useState<OrderWithItems[]>(initialOrders);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const base: Record<StatusFilter, number> = {
      all: orders.length,
      pending: 0,
      confirmed: 0,
      shipped: 0,
      delivered: 0,
      cancelled: 0,
    };
    for (const order of orders) base[order.order_status] += 1;
    return base;
  }, [orders]);

  const revenue = useMemo(
    () =>
      orders
        .filter((o) => o.order_status !== "cancelled")
        .reduce((sum, order) => sum + Number(order.total), 0),
    [orders],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== "all" && order.order_status !== statusFilter) return false;
      if (!q) return true;
      return (
        order.order_number.toLowerCase().includes(q) ||
        order.customer_name.toLowerCase().includes(q) ||
        order.customer_phone.includes(q) ||
        order.delivery_address.toLowerCase().includes(q)
      );
    });
  }, [orders, query, statusFilter]);

  async function updateOrder(
    order: OrderWithItems,
    patch: { order_status?: OrderStatus; payment_status?: PaymentStatus },
    label: string,
  ) {
    if (order.order_status === "cancelled" && patch.order_status && patch.order_status !== "cancelled") {
      toast("Cancelled orders cannot be reopened. Restock by editing the product instead.", "error");
      return;
    }

    const key = `${order.id}:${label}`;
    setBusyKey(key);

    const previous = orders;
    // Optimistic update
    setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...patch } : o)));

    try {
      const response = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const result = (await response.json().catch(() => ({}))) as { order?: Order; error?: string };
      if (!response.ok || !result.order) throw new Error(result.error || "Update failed.");

      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, ...result.order!, order_items: o.order_items } : o)),
      );
      toast(patch.order_status ? `Order marked ${patch.order_status}.` : "Payment status updated.", "success");
      router.refresh();
    } catch (err) {
      setOrders(previous);
      toast(err instanceof Error ? err.message : "Update failed.", "error");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Summary ------------------------------------------------------------ */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Orders" value={String(counts.all)} />
        <Stat label="Pending" value={String(counts.pending)} accent="amber" />
        <Stat label="To ship / shipped" value={String(counts.confirmed + counts.shipped)} accent="violet" />
        <Stat label="Revenue" value={formatBDT(revenue)} accent="emerald" />
      </div>

      <section className="card overflow-hidden">
        {/* Toolbar ---------------------------------------------------------- */}
        <div className="flex flex-col gap-3 border-b border-zinc-200 p-4 dark:border-zinc-800 lg:flex-row lg:items-center lg:justify-between">
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
            {(["all", ...ORDER_STATUSES] as StatusFilter[]).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={cx(
                  "shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition",
                  statusFilter === status
                    ? "bg-zinc-900 text-white dark:bg-brand-400 dark:text-zinc-950"
                    : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700",
                )}
              >
                {status === "all" ? "All" : status[0].toUpperCase() + status.slice(1)}{" "}
                <span className="opacity-70">({counts[status]})</span>
              </button>
            ))}
          </div>
          <div className="relative lg:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search order, name, phone…"
              aria-label="Search orders"
              className="field py-2 pl-9"
            />
          </div>
        </div>

        {orders.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-zinc-100 text-zinc-400 dark:bg-zinc-800">
              <ReceiptText className="size-5" aria-hidden />
            </span>
            <p className="text-sm text-zinc-500">No orders yet. New orders will appear here as soon as customers check out.</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-zinc-500">No orders match your filters.</div>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {filtered.map((order) => {
              const expanded = expandedId === order.id;
              return (
                <li key={order.id} className="p-4 sm:p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    {/* Order + customer ---------------------------------------- */}
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedId(expanded ? null : order.id)}
                          aria-expanded={expanded}
                          className="inline-flex items-center gap-1 font-mono text-sm font-semibold hover:underline"
                        >
                          {order.order_number}
                          <ChevronDown className={cx("size-4 transition", expanded && "rotate-180")} aria-hidden />
                        </button>
                        <span className={cx("rounded-full px-2 py-0.5 text-xs font-semibold", ORDER_STATUS_STYLES[order.order_status])}>
                          {order.order_status}
                        </span>
                        <span className={cx("rounded-full px-2 py-0.5 text-xs font-semibold", PAYMENT_METHOD_STYLES[order.payment_method])}>
                          {PAYMENT_METHOD_LABELS[order.payment_method]}
                        </span>
                        <span className={cx("rounded-full px-2 py-0.5 text-xs font-semibold", PAYMENT_STATUS_STYLES[order.payment_status])}>
                          Payment: {order.payment_status}
                        </span>
                      </div>

                      <p className="text-xs text-zinc-500">{formatDate(order.created_at)}</p>

                      <div className="grid gap-1.5 text-sm sm:grid-cols-2 sm:gap-x-6">
                        <p className="font-medium">{order.customer_name}</p>
                        <p className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                          <Phone className="size-3.5 shrink-0 text-zinc-400" aria-hidden />
                          <a href={`tel:${order.customer_phone}`} className="hover:underline">
                            {order.customer_phone}
                          </a>
                        </p>
                        <p className="flex items-start gap-1.5 text-zinc-600 sm:col-span-2 dark:text-zinc-300">
                          <MapPin className="mt-0.5 size-3.5 shrink-0 text-zinc-400" aria-hidden />
                          <span>
                            {order.delivery_address}
                            <span className="ml-1.5 rounded bg-zinc-100 px-1.5 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                              {DELIVERY_ZONE_LABELS[order.delivery_zone]}
                            </span>
                          </span>
                        </p>
                        {order.payment_ref && (
                          <p className="text-xs text-zinc-500 sm:col-span-2">
                            Ref: <span className="font-mono">{order.payment_ref}</span>
                          </p>
                        )}
                        {order.notes && (
                          <p className="text-xs text-zinc-500 sm:col-span-2">Note: {order.notes}</p>
                        )}
                      </div>

                      {/* Items toggle detail ---------------------------------- */}
                      {expanded && (
                        <div className="mt-3 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900/60">
                              <tr>
                                <th className="px-3 py-2 font-medium">Item</th>
                                <th className="px-3 py-2 text-right font-medium">Price</th>
                                <th className="px-3 py-2 text-center font-medium">Qty</th>
                                <th className="px-3 py-2 text-right font-medium">Total</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                              {order.order_items.map((item) => (
                                <tr key={item.id}>
                                  <td className="px-3 py-2">{item.product_name}</td>
                                  <td className="px-3 py-2 text-right tabular-nums">{formatBDT(item.unit_price)}</td>
                                  <td className="px-3 py-2 text-center tabular-nums">{item.quantity}</td>
                                  <td className="px-3 py-2 text-right font-medium tabular-nums">{formatBDT(item.line_total)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Totals + controls ---------------------------------------- */}
                    <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-end lg:flex-col lg:items-end">
                      <div className="text-right text-sm">
                        <p className="text-xs text-zinc-500">
                          Subtotal {formatBDT(order.subtotal)} + Delivery {formatBDT(order.delivery_fee)}
                        </p>
                        <p className="text-lg font-bold">{formatBDT(order.total)}</p>
                      </div>

                      <div className="flex flex-wrap gap-2 sm:flex-nowrap">
                        <label className="sr-only" htmlFor={`status-${order.id}`}>
                          Order status for {order.order_number}
                        </label>
                        <div className="relative">
                          <select
                            id={`status-${order.id}`}
                            value={order.order_status}
                            disabled={busyKey === `${order.id}:order_status` || order.order_status === "cancelled"}
                            onChange={(e) =>
                              updateOrder(order, { order_status: e.target.value as OrderStatus }, "order_status")
                            }
                            className="field w-36 appearance-none py-2 pr-8 text-xs font-semibold"
                          >
                            {ORDER_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {status[0].toUpperCase() + status.slice(1)}
                              </option>
                            ))}
                          </select>
                          <ChevronDown
                            className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-zinc-400"
                            aria-hidden
                          />
                        </div>

                        {busyKey === `${order.id}:order_status` && (
                          <Loader2 className="size-4 self-center animate-spin text-zinc-400" aria-hidden />
                        )}

                        {order.payment_method === "cod" && order.payment_status === "pending" && order.order_status !== "cancelled" && (
                          <button
                            type="button"
                            onClick={() => updateOrder(order, { payment_status: "paid" }, "payment_status")}
                            disabled={busyKey === `${order.id}:payment_status`}
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-500/30 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
                            title="Mark cash as collected"
                          >
                            <Check className="size-3.5" aria-hidden /> Mark paid
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  accent = "zinc",
}: {
  label: string;
  value: string;
  accent?: "zinc" | "amber" | "violet" | "emerald";
}) {
  const accentText: Record<string, string> = {
    zinc: "",
    amber: "text-amber-600 dark:text-amber-400",
    violet: "text-violet-600 dark:text-violet-400",
    emerald: "text-emerald-600 dark:text-emerald-400",
  };
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-zinc-500">{label}</p>
      <p className={cx("mt-1 truncate text-xl font-bold tabular-nums sm:text-2xl", accentText[accent])}>{value}</p>
    </div>
  );
}


