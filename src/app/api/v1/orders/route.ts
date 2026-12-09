import { z } from "zod"

import { badRequest, handle } from "@/lib/api"
import { assertAppKey, PHONE_RE, phoneSchemaMessage, userForPhone } from "@/lib/app-api"
import { callerPhone } from "@/lib/app-session"
import { prisma } from "@/lib/db"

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
})

async function setting(key: string, fallback: number) {
  const s = await prisma.setting.findUnique({ where: { key } })
  const n = Number(s?.value)
  return Number.isFinite(n) ? n : fallback
}

/** Places a store order from the app or the website. Prices always come from the database, never the client. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const { phone: claimed, items, name, address, source } = body.parse(await req.json())
  const phone = await callerPhone(req, claimed, { publicForm: true })
  const products = await prisma.product.findMany({
    where: { id: { in: items.map((i) => i.productId) }, isActive: true },
  })
  const lines = items.map((i) => {
    const p = products.find((x) => x.id === i.productId)
    if (!p) badRequest(`Product ${i.productId} is no longer available`)
    return { productId: p.id, name: p.name, qty: i.qty, price: p.price }
  })
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0)
  const freeAbove = await setting("store.freeDeliveryAbove", 499)
  const delivery = subtotal >= freeAbove ? 0 : await setting("store.deliveryCharge", 49)

  let user = await userForPhone(phone)
  if (name && !user.name) user = await prisma.appUser.update({ where: { id: user.id }, data: { name } })
  const order = await prisma.order.create({
    data: {
      orderNo: `BOW${Date.now().toString().slice(-9)}${Math.floor(Math.random() * 10)}`,
      userId: user.id,
      phone,
      customerName: name || user.name,
      address: address ?? "",
      source,
      items: lines,
      total: subtotal + delivery,
    },
  })
  return Response.json(
    { id: order.id, orderNo: order.orderNo, total: order.total, status: order.status, createdAt: order.createdAt },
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
