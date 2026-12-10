import { z } from "zod"

import { badRequest, handle } from "@/lib/api"
import { assertAppKey, PHONE_RE, phoneSchemaMessage } from "@/lib/app-api"
import { callerPhone } from "@/lib/app-session"
import { planPrice } from "@/lib/payments"
import { discountFor, usableWin } from "@/lib/spin"
import { priceCart } from "@/lib/store-orders"

const body = z.object({
  phone: z.string().regex(PHONE_RE, phoneSchemaMessage),
  code: z.string().trim().min(1).max(40),
  planId: z.number().int().positive().optional(),
  upgrade: z.boolean().default(false),
  items: z.array(z.object({ productId: z.number().int(), qty: z.number().int().min(1).max(50) })).min(1).max(50).optional(),
})

/** What a Spin & Win code takes off a plan or a cart. Only shows the price: the code is used up when the order is placed or the plan is paid. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const b = body.parse(await req.json())
  const phone = await callerPhone(req, b.phone, { publicForm: true })
  if (!b.planId === !b.items) badRequest("Send either planId or items")
  const win = await usableWin(phone, b.code)

  let base: number
  let delivery = 0
  if (b.planId) base = (await planPrice({ planId: b.planId, upgrade: b.upgrade, phone })).amount
  else ({ subtotal: base, delivery } = await priceCart(b.items!))

  const discount = discountFor(win, base)
  return Response.json({ code: win.code, label: win.label, kind: win.kind, discount, amount: base - discount + delivery, expiresAt: win.expiresAt })
})
