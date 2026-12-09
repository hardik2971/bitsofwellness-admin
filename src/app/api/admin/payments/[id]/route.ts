import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAdmin, HttpError } from "@/lib/auth"
import { paymentScope } from "@/lib/crm"
import { prisma } from "@/lib/db"
import { cancelPayment, emailInvoice, markPaid, syncPayment } from "@/lib/payments"

const body = z.object({
  action: z.enum(["sync", "cancel", "email", "markPaid"]),
  method: z.enum(["CASH", "UPI", "BANK", "CARD"]).optional(),
  reference: z.string().trim().max(120).optional(),
})

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/admin/payments/[id]">) => {
  const me = await assertAdmin(() => true)
  const payment = await prisma.payment.findFirst({ where: { AND: [{ id: Number((await ctx.params).id) }, await paymentScope(me)] } })
  if (!payment) throw new HttpError(404, "Payment not found")
  const { action, method, reference } = body.parse(await req.json())

  if (action === "sync") return Response.json(await syncPayment(payment))
  if (action === "cancel") return Response.json(await cancelPayment(payment, me.adminId))
  if (action === "email") return Response.json(await emailInvoice(payment))

  // The customer paid another way for a link that is still open.
  if (payment.status === "PAID") throw new HttpError(409, "Already paid")
  if (!method) throw new HttpError(400, "Choose how the money was paid")
  const fresh = await syncPayment(payment)
  if (fresh.status === "PAID") return Response.json(fresh)
  if (fresh.gatewayLinkId && fresh.status === "PENDING") await cancelPayment(fresh, me.adminId).catch(() => undefined)
  return Response.json(await markPaid(payment.id, { method, reference, byAdminId: me.adminId }))
})
