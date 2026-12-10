import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { HttpError } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { marketCustomer, orderReturnUrl } from "@/lib/market"
import { marketPaymentLink } from "@/lib/payments"

const body = z.object({ origin: z.string().max(200).optional() })

/** Pays for an order that was placed but not paid. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/v1/market/orders/[orderNo]/pay">) => {
  assertAppKey(req)
  const customer = await marketCustomer(req)
  const { origin } = body.parse(await req.json())
  const order = await prisma.marketOrder.findFirst({ where: { orderNo: (await ctx.params).orderNo, customerId: customer.id } })
  if (!order) throw new HttpError(404, "Order not found")
  const payment = await marketPaymentLink(order, orderReturnUrl(origin, order.orderNo))
  return Response.json({ payUrl: payment.linkUrl })
})
