import { NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/supabase/auth";
import { updateOrderState } from "@/lib/orders";
import { ORDER_STATUSES, PAYMENT_STATUSES, type Order, type OrderStatus, type PaymentStatus } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * PATCH /api/admin/orders/[id]
 * Body: { order_status?: OrderStatus, payment_status?: PaymentStatus }
 *
 * Cancelling an order restocks its products. Marking a COD order "paid"
 * (cash collected on delivery) can be done here too.
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return Response.json({ error: "Invalid order id." }, { status: 400 });
  }

  try {
    const body = (await request.json()) as { order_status?: unknown; payment_status?: unknown };
    const patch: Parameters<typeof updateOrderState>[1] = {};

    if (body.order_status !== undefined) {
      if (typeof body.order_status !== "string" || !(ORDER_STATUSES as readonly string[]).includes(body.order_status)) {
        return Response.json({ error: "Invalid order status." }, { status: 400 });
      }
      patch.order_status = body.order_status as OrderStatus;
      patch.restock = true;
    }

    if (body.payment_status !== undefined) {
      if (
        typeof body.payment_status !== "string" ||
        !(PAYMENT_STATUSES as readonly string[]).includes(body.payment_status)
      ) {
        return Response.json({ error: "Invalid payment status." }, { status: 400 });
      }
      patch.payment_status = body.payment_status as PaymentStatus;
    }

    if (Object.keys(patch).length === 0) {
      return Response.json({ error: "Nothing to update." }, { status: 400 });
    }

    const order = await updateOrderState(id, patch);
    return Response.json({ order: order as Order });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update the order.";
    if (message.includes("not found")) {
      return Response.json({ error: "Order not found." }, { status: 404 });
    }
    console.error("[api/admin/orders/:id] PATCH failed:", error);
    return Response.json({ error: "Could not update the order." }, { status: 500 });
  }
}
