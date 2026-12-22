import type { Metadata } from "next";
import { OrdersManager } from "@/components/admin/OrdersManager";
import { getAdminOrders } from "@/lib/catalog";
import type { OrderWithItems } from "@/lib/types";

export const metadata: Metadata = { title: "Orders" };
export const dynamic = "force-dynamic";

export default async function AdminOrdersPage() {
  let orders: OrderWithItems[] = [];
  let loadError: string | null = null;

  try {
    orders = await getAdminOrders();
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Could not load orders.";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Orders</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Incoming customer orders. Update the status as you confirm, ship and deliver them.
        </p>
      </div>

      {loadError ? (
        <div className="card border-rose-200 p-5 text-sm text-rose-800 dark:border-rose-500/30 dark:text-rose-200">
          <p className="font-semibold">Could not load orders</p>
          <p className="mt-1">{loadError}</p>
        </div>
      ) : (
        <OrdersManager initialOrders={orders} />
      )}
    </div>
  );
}
