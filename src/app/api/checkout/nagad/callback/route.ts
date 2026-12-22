import { NextRequest } from "next/server";
import { verifyPayment, NagadApiError } from "@/lib/payments/nagad";
import { getOrderByNumber, updateOrderState } from "@/lib/orders";
import { getSiteUrl } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/checkout/nagad/callback?order_id=...&payment_ref_id=...&status=...
 *
 * Nagad redirects the customer here after payment. We NEVER trust the
 * `status` query param — we look up our order by orderId, then call Nagad's
 * verify/payment API and only mark the order paid when Nagad says
 * status === "Success" and the amount matches.
 */
export async function GET(request: NextRequest) {
  const siteUrl = getSiteUrl();
  const { searchParams } = new URL(request.url);

  // Nagad's callback uses `order_id`; accept `orderId` too for spec variants.
  const orderId = searchParams.get("order_id") ?? searchParams.get("orderId");
  const paymentRefId = searchParams.get("payment_ref_id") ?? searchParams.get("paymentRefId");

  if (!orderId) {
    return Response.redirect(`${siteUrl}/checkout?payment=nagad&status=error`, 302);
  }

  const order = await getOrderByNumber(orderId);
  if (!order || order.payment_method !== "nagad") {
    return Response.redirect(`${siteUrl}/checkout?payment=nagad&status=error`, 302);
  }

  const confirmationUrl = `${siteUrl}/order/success?order=${encodeURIComponent(order.order_number)}`;

  if (order.payment_status === "paid") {
    return Response.redirect(confirmationUrl, 302);
  }

  try {
    // The paymentReferenceId for verify is the one Nagad sent back, falling
    // back to our order number if Nagad routed straight to the callback.
    const reference = paymentRefId || order.order_number;
    const verified = await verifyPayment(reference);

    const isSuccess = verified.status === "Success" && (verified.statusCode ?? "000").startsWith("00");
    const amountMatches =
      verified.amount === undefined || Math.abs(Number(verified.amount) - Number(order.total)) < 0.01;

    if (isSuccess && amountMatches) {
      await updateOrderState(order.id, {
        payment_status: "paid",
        payment_ref: verified.issuerPaymentReferenceNo || verified.paymentRefId || reference,
        order_status: "confirmed",
      });
      return Response.redirect(confirmationUrl, 302);
    }

    await updateOrderState(order.id, { payment_status: "failed" });
    return Response.redirect(`${siteUrl}/checkout?payment=nagad&status=failed`, 302);
  } catch (error) {
    console.error(
      "[checkout/nagad/callback] verification failed:",
      error instanceof NagadApiError ? error.message : error,
    );
    return Response.redirect(`${siteUrl}/checkout?payment=nagad&status=failed`, 302);
  }
}
