import { prisma } from "@/lib/db"
import { syncPayment, verifyWebhook } from "@/lib/payments"

/**
 * Razorpay webhook (payment_link.paid, payment_link.expired, payment_link.cancelled).
 * Set it up in Razorpay → Settings → Webhooks with RAZORPAY_WEBHOOK_SECRET. The event only
 * tells us which link changed; the status itself is fetched from Razorpay (syncPayment).
 */
export async function POST(req: Request) {
  const raw = await req.text()
  if (!verifyWebhook(raw, req.headers.get("x-razorpay-signature"))) {
    return Response.json({ error: "Invalid signature" }, { status: 401 })
  }
  try {
    const event = JSON.parse(raw) as { payload?: { payment_link?: { entity?: { id?: string } } } }
    const linkId = event.payload?.payment_link?.entity?.id
    if (linkId) {
      const payment = await prisma.payment.findUnique({ where: { gatewayLinkId: linkId } })
      if (payment) await syncPayment(payment)
    }
  } catch (e) {
    console.error("razorpay webhook", e)
    return Response.json({ error: "Could not process" }, { status: 500 })
  }
  return Response.json({ ok: true })
}
