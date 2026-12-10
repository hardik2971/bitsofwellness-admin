import type { Prisma } from "@prisma/client"
import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { HttpError } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { marketCustomer, newOrderNo, orderReturnUrl, priceMarketCart, publicOrders } from "@/lib/market"
import { marketPaymentLink, syncPayment } from "@/lib/payments"

const body = z.object({
  items: z
    .array(z.object({ slug: z.string().max(190), license: z.enum(["regular", "extended"]), plan: z.string().max(60) }))
    .min(1)
    .max(20),
  billing: z.object({
    fullName: z.string().trim().min(2).max(100),
    email: z.email().max(120),
    phone: z.string().regex(/^\d{6,15}$/),
    company: z.string().trim().max(100).default(""),
    gstin: z.string().trim().max(15).default(""),
    address: z.string().trim().min(5).max(200),
    city: z.string().trim().min(2).max(60),
    state: z.string().trim().min(2).max(60),
    postalCode: z.string().trim().min(3).max(10),
    country: z.string().trim().min(2).max(60),
  }),
  /** What the customer saw, so they're never charged a price that changed after they opened the page. */
  total: z.number().int(),
  /** The marketplace's own address, so Razorpay can send the customer back to it. */
  origin: z.string().max(200).optional(),
})

/** Indian numbers are kept as 10 digits; others with their country code ("+6591234567"). */
function orderPhone(typed: string, countryCode: string) {
  const digits = typed.replace(/^0+/, "")
  if (countryCode === "+91") return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits
  const code = countryCode.slice(1)
  return digits.startsWith(code) && digits.length > 10 ? `+${digits}` : `+${code}${digits}`
}

/** Places an order and starts its Razorpay payment. If the payment can't start, the order stays and can be paid later. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const customer = await marketCustomer(req)
  const { items, total, billing: b, origin } = body.parse(await req.json())
  const priced = await priceMarketCart(items)
  if (priced.total !== total) throw new HttpError(409, "Prices have changed since you opened this page. Please refresh it in a minute and check your total.")
  const order = await prisma.marketOrder.create({
    data: {
      ...priced,
      items: priced.items as unknown as Prisma.InputJsonValue,
      orderNo: newOrderNo(),
      customerId: customer.id,
      name: b.fullName,
      email: b.email.toLowerCase(),
      phone: orderPhone(b.phone, customer.countryCode),
      company: b.company,
      gstin: b.gstin.toUpperCase(),
      address: [b.address, b.city, `${b.state} ${b.postalCode}`].join(", "),
      country: b.country,
    },
  })
  const payment = await marketPaymentLink(order, orderReturnUrl(origin, order.orderNo)).catch((e) => {
    console.error("marketplace payment link failed", order.orderNo, (e as Error).message)
    return null
  })
  return Response.json({ orderId: order.orderNo, total: order.total, payUrl: payment?.linkUrl || null }, { status: 201 })
})

/** The customer's orders, newest first. */
export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  const customer = await marketCustomer(req)
  const load = () =>
    prisma.marketOrder.findMany({ where: { customerId: customer.id }, orderBy: { id: "desc" }, take: 100, include: { payments: true } })
  let orders = await load()
  // Someone may have paid and closed the tab before coming back.
  const open = orders
    .filter((o) => o.paymentStatus === "PENDING")
    .flatMap((o) => o.payments.filter((p) => p.status === "PENDING"))
    .slice(0, 3)
  if (open.length) {
    await Promise.all(open.map((p) => syncPayment(p).catch(() => null)))
    orders = await load()
  }
  return Response.json({ orders: await publicOrders(orders) })
})
