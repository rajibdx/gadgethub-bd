import { NextRequest } from "next/server";
import { executePayment, queryPayment, BkashApiError } from "@/lib/payments/bkash";
import { updateOrderState } from "@/lib/orders";
import { getSiteUrl } from "@/lib/site";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/checkout/bkash/callback?paymentID=...&status=...
 *
 * bKash redirects the customer here after they pay (or cancel).
 * We never trust the `status` query param: we look up the order by the
 * paymentID stored at create time, then execute + query the payment with
 * bKash and only mark the order paid when bKash confirms the transaction.
 */
export async function GET(request: NextRequest) {
  const siteUrl = getSiteUrl();
  const { searchParams } = new URL(request.url);
  const paymentID = searchParams.get("paymentID");

  if (!paymentID) {
    return Response.redirect(`${siteUrl}/checkout?payment=bkash&status=error`, 302);
  }

  const order = await findOrderByPaymentId(paymentID);
  if (!order) {
    return Response.redirect(`${siteUrl}/checkout?payment=bkash&status=error`, 302);
  }

  const confirmationUrl = `${siteUrl}/order/success?order=${encodeURIComponent(order.order_number)}`;

  // Already settled (double callback / refresh): just send the customer on.
  if (order.payment_status === "paid") {
    return Response.redirect(confirmationUrl, 302);
  }

  try {
    // Execute the payment (bKash requires this call to complete a payment).
    const executed = await executePayment(paymentID);
    const executedOk = executed.transactionStatus === "Completed" || executed.status === "Completed";

    // Always double-check with the status API before trusting the result.
    const verified = executedOk ? await queryPayment(paymentID) : executed;
    const verifiedOk = verified.transactionStatus === "Completed" || verified.status === "Completed";

    if (verifiedOk) {
      // Keep payment_ref = paymentID (the key this callback looks up); the
      // bKash trxID is recorded in the server log for reconciliation.
      if (verified.trxID) console.info(`[checkout/bkash] order ${order.order_number} paid, trxID ${verified.trxID}`);
      await updateOrderState(order.id, {
        payment_status: "paid",
        order_status: "confirmed",
      });
      return Response.redirect(confirmationUrl, 302);
    }

    await updateOrderState(order.id, { payment_status: "failed" });
    return Response.redirect(`${siteUrl}/checkout?payment=bkash&status=failed`, 302);
  } catch (error) {
    console.error(
      "[checkout/bkash/callback] verification failed:",
      error instanceof BkashApiError ? error.message : error,
    );
    // Leave payment_status as-is (still pending) — the admin can reconcile manually.
    return Response.redirect(`${siteUrl}/checkout?payment=bkash&status=failed`, 302);
  }
}

/** Finds the order created by /api/checkout/bkash/create for this paymentID. */
async function findOrderByPaymentId(paymentID: string) {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("orders")
    .select("id, order_number, payment_status")
    .eq("payment_ref", paymentID)
    .eq("payment_method", "bkash")
    .maybeSingle();

  return (data as { id: string; order_number: string; payment_status: string } | null) ?? null;
}
