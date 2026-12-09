import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { HttpError } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { publicPayment, syncPayment } from "@/lib/payments"

/** Payment status for the app and website. A pending payment is re-checked with Razorpay first. */
export const GET = handle(async (req: Request, ctx: RouteContext<"/api/v1/payments/[ref]">) => {
  assertAppKey(req)
  const payment = await prisma.payment.findUnique({ where: { ref: (await ctx.params).ref } })
  if (!payment) throw new HttpError(404, "Payment not found")
  return Response.json(await publicPayment(await syncPayment(payment)))
})
