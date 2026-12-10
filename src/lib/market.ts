import "server-only"

import crypto from "node:crypto"

import type { MarketCustomer, MarketOrder, Payment } from "@prisma/client"
import { jwtVerify, SignJWT } from "jose"
import { z } from "zod"

import { HttpError } from "./auth"
import { prisma } from "./db"
import { invoiceUrl, safeReturnUrl } from "./payments"
import { deliverySettings, priceCart, type CartItem } from "./store-orders"

// The Herbalife shop website (marketplace-bitsofwellness.vercel.app). It keeps nothing itself. It sells the
// same products as the mobile app (Store → Products); its customers and orders are under Marketplace.

export const marketUrl = () => (process.env.MARKETPLACE_URL || "https://marketplace-bitsofwellness.vercel.app").replace(/\/$/, "")

const order = [{ sortOrder: "asc" as const }, { id: "asc" as const }]

// ------------------------------------------------------------------ Catalogue

/** "Herbalife ShakeMate (500 g)", 5 → "herbalife-shakemate-500-g-5". The id keeps it unique. */
export const productSlug = (p: { id: number; name: string }) =>
  `${p.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "")}-${p.id}`.replace(/^-/, "")

/** Products in this category are shown as kits. */
const KIT_CATEGORY = "Combos"

export async function marketSettings() {
  const rows = await prisma.setting.findMany({ where: { key: { startsWith: "market." } } })
  const s = Object.fromEntries(rows.map((r) => [r.key.slice("market.".length), r.value.trim()]))
  return {
    email: s.email ?? "",
    phone: s.phone ?? "",
    whatsapp: (s.whatsapp ?? "").replace(/\D/g, ""),
    social: Object.fromEntries(
      ["facebook", "instagram", "x", "youtube", "pinterest"].map((k) => [k, /^https:\/\//.test(s[k] ?? "") ? s[k] : ""]),
    ),
  }
}

/** Everything the marketplace shows. */
export async function marketCatalogue(absolute: (url: string) => string) {
  const [products, reviews, faqs, settings, delivery] = await Promise.all([
    prisma.product.findMany({ where: { isActive: true }, orderBy: order }),
    prisma.marketReview.findMany({ where: { isActive: true }, orderBy: order }),
    prisma.marketFaq.findMany({ where: { isActive: true }, orderBy: order }),
    marketSettings(),
    deliverySettings(),
  ])
  return {
    products: products.map((p) => ({
      id: p.id,
      slug: productSlug(p),
      name: p.name,
      category: p.category,
      isKit: p.category === KIT_CATEGORY,
      price: p.price,
      mrp: p.mrp,
      description: p.description,
      image: p.image ? absolute(p.image) : "",
      featured: p.isFeatured,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    })),
    reviews: reviews.map((r) => ({ name: r.name, topic: r.topic, text: r.text })),
    faqs: faqs.map((f) => ({ q: f.question, a: f.answer, home: f.showOnHome })),
    delivery,
    settings,
  }
}

// ------------------------------------------------------------------ Customer accounts

const sha = (s: string) => crypto.createHash("sha256").update(s).digest()

/** Its own key, so a marketplace token can never pass for a staff session (or the other way round). */
function tokenKey() {
  const s = process.env.SESSION_SECRET
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set to at least 32 characters")
  return sha(`marketplace-customer:${s}`)
}

type TokenUse = "session" | "reset"
/** Tokens carry a mark of the current password, so changing the password ends old sessions and reset links. */
const passwordMark = (passwordHash: string) => sha(passwordHash).toString("hex").slice(0, 16)

export const customerToken = (c: { id: number; passwordHash: string }, use: TokenUse, seconds: number) =>
  new SignJWT({ cid: c.id, use, pw: passwordMark(c.passwordHash) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${seconds}s`)
    .sign(tokenKey())

export async function customerFromToken(token: string, use: TokenUse) {
  let cid: number
  let pw: unknown
  try {
    const { payload } = await jwtVerify(token, tokenKey(), { algorithms: ["HS256"] })
    if (payload.use !== use || typeof payload.cid !== "number") return null
    cid = payload.cid
    pw = payload.pw
  } catch {
    return null
  }
  const c = await prisma.marketCustomer.findUnique({ where: { id: cid }, omit: { passwordHash: false } })
  return c?.isActive && passwordMark(c.passwordHash) === pw ? c : null
}

/** The signed-in marketplace customer, or 401. */
export async function marketCustomer(req: Request) {
  const c = await customerFromToken(req.headers.get("x-market-token") ?? "", "session")
  if (!c) throw new HttpError(401, "Please log in")
  return c
}

export const SESSION_LONG = 60 * 60 * 24 * 30
export const SESSION_SHORT = 60 * 60 * 24

export const passwordSchema = z
  .string()
  .max(200)
  .refine((p) => p.length >= 8 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p), {
    message: "Use at least 8 characters with upper and lower case letters, a number and a symbol",
  })

export const publicCustomer = (c: Omit<MarketCustomer, "passwordHash">) => ({
  id: String(c.id),
  firstName: c.firstName,
  lastName: c.lastName,
  email: c.email,
  countryCode: c.countryCode,
  phone: c.phone,
  company: c.company,
  country: c.country,
  createdAt: c.createdAt,
})

// ------------------------------------------------------------------ Orders

export type MarketItem = {
  productId: number
  slug: string
  name: string
  qty: number
  /** For one. */
  price: number
  total: number
}

/** Prices a cart from the database, the same way as the mobile app. Anything no longer on sale stops the order. */
export async function priceMarketCart(cart: CartItem[]) {
  const qty = new Map<number, number>()
  for (const i of cart) qty.set(i.productId, (qty.get(i.productId) ?? 0) + i.qty)
  const { lines, subtotal, delivery } = await priceCart([...qty].map(([productId, n]) => ({ productId, qty: n }))).catch((e) => {
    if (e instanceof HttpError) throw new HttpError(409, "Something in your cart is no longer available. Please check your cart and try again.")
    throw e
  })
  const items = lines.map((l): MarketItem => ({ ...l, slug: productSlug({ id: l.productId, name: l.name }), total: l.price * l.qty }))
  return { items, subtotal, delivery, total: subtotal + delivery }
}

export const newOrderNo = () => `BOW-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`

/** The page Razorpay returns the customer to: their order on the marketplace. */
export function orderReturnUrl(origin: string | undefined, orderNo: string) {
  const base = safeReturnUrl(origin) ?? new URL(marketUrl())
  return new URL(`/order-success?id=${encodeURIComponent(orderNo)}`, base.origin)
}

/** An order as its owner sees it. */
export function publicOrder(o: MarketOrder & { payments: Payment[] }) {
  const paid = o.payments.find((p) => p.status === "PAID")
  return {
    id: o.orderNo,
    items: o.items as unknown as MarketItem[],
    subtotal: o.subtotal,
    delivery: o.delivery,
    total: o.total,
    paymentStatus: o.paymentStatus,
    status: o.status,
    name: o.name,
    phone: o.phone,
    address: o.address,
    customerNote: o.customerNote ?? "",
    invoiceUrl: paid ? invoiceUrl(paid.ref) : null,
    createdAt: o.createdAt,
  }
}
