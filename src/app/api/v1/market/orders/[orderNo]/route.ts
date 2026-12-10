import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { HttpError } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { marketCustomer, publicOrders } from "@/lib/market"
import { syncPayment } from "@/lib/payments"

/** One of the customer's orders. An open payment is checked with Razorpay first. */
export const GET = handle(async (req: Request, ctx: RouteContext<"/api/v1/market/orders/[orderNo]">) => {
  assertAppKey(req)
  const customer = await marketCustomer(req)
  const { orderNo } = await ctx.params
  const load = () => prisma.marketOrder.findFirst({ where: { orderNo, customerId: customer.id }, include: { payments: true } })
  let order = await load()
  const open = order?.payments.filter((p) => p.status === "PENDING") ?? []
  if (order?.paymentStatus === "PENDING" && open.length) {
    await Promise.all(open.map((p) => syncPayment(p).catch(() => null)))
    order = await load()
  }
  if (!order) throw new HttpError(404, "Order not found")
  return Response.json({ order: (await publicOrders([order]))[0] })
})
