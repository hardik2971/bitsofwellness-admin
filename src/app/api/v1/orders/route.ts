import { z } from "zod"

import { badRequest, handle } from "@/lib/api"
import { assertAppKey, PHONE_RE, phoneSchemaMessage, userForPhone } from "@/lib/app-api"
import { callerPhone } from "@/lib/app-session"
import { prisma } from "@/lib/db"
import { releaseOpenPayments } from "@/lib/payments"
import { codeNote, discountFor, lockWin, redeemWin, usableWin } from "@/lib/spin"
import { priceCart } from "@/lib/store-orders"

const body = z.object({
  phone: z.string().regex(PHONE_RE, phoneSchemaMessage),
  items: z
    .array(z.object({ productId: z.number().int(), qty: z.number().int().min(1).max(50) }))
    .min(1)
    .max(50),
  // Sent by the website checkout; the app relies on the profile it already synced.
  name: z.string().trim().max(100).optional(),
  address: z.string().trim().max(500).optional(),
  source: z.enum(["APP", "WEBSITE"]).default("APP"),
  // A Spin & Win code won by this phone number.
  code: z.string().trim().max(40).optional(),
})

/** Places a store order from the app or the website. Prices always come from the database, never the client. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const { phone: claimed, items, name, address, source, code } = body.parse(await req.json())
  const phone = await callerPhone(req, claimed, { publicForm: true })
  const { lines, subtotal, delivery } = await priceCart(items)
  const win = code ? await usableWin(phone, code) : null
  if (win) await releaseOpenPayments(win.id)

  let user = await userForPhone(phone)
  if (name && !user.name) user = await prisma.appUser.update({ where: { id: user.id }, data: { name } })
  const data = {
    orderNo: `BOW${Date.now().toString().slice(-9)}${Math.floor(Math.random() * 10)}`,
    userId: user.id,
    phone,
    customerName: name || user.name,
    address: address ?? "",
    source,
    items: lines,
    total: subtotal + delivery,
  }
  // The order and its code go together: either both are saved or neither is.
  const order = win
    ? await prisma.$transaction(async (tx) => {
        const w = await lockWin(tx, win.id)
        const discount = discountFor(w, subtotal)
        const o = await tx.order.create({ data: { ...data, total: data.total - discount, discount, couponNote: codeNote(w) } })
        await redeemWin(tx, w.id, `Order ${o.orderNo}`)
        return o
      })
    : await prisma.order.create({ data })
  return Response.json(
    { id: order.id, orderNo: order.orderNo, discount: order.discount, total: order.total, status: order.status, createdAt: order.createdAt },
    { status: 201 },
  )
})

/** Order history for the "Your Orders" screen. */
export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  const claimed = new URL(req.url).searchParams.get("phone") ?? ""
  if (!req.headers.get("x-user-token") && !PHONE_RE.test(claimed)) badRequest(phoneSchemaMessage)
  const phone = await callerPhone(req, claimed)
  const orders = await prisma.order.findMany({ where: { phone }, orderBy: { createdAt: "desc" }, take: 50 })
  return Response.json(
    orders.map((o) => ({ id: o.id, orderNo: o.orderNo, items: o.items, total: o.total, status: o.status, createdAt: o.createdAt })),
  )
})
