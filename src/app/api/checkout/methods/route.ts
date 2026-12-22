import { getPublicPaymentAvailability } from "@/lib/payment-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/checkout/methods
 * Public list of payment methods that are enabled on this server. The
 * checkout page uses the same function server-side; this endpoint lets
 * clients/health checks confirm which gateways are live.
 */
export async function GET() {
  return Response.json({ methods: getPublicPaymentAvailability() });
}
