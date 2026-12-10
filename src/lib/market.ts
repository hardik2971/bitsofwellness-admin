import "server-only"

import crypto from "node:crypto"

import type { MarketCustomer, MarketOrder, MarketProduct, Payment } from "@prisma/client"
import { jwtVerify, SignJWT } from "jose"
import { z } from "zod"

import { HttpError } from "./auth"
import { prisma } from "./db"
import { invoiceUrl, safeReturnUrl } from "./payments"

// The app source-code shop (marketplace-bitsofwellness.vercel.app). It keeps nothing itself: its
// products, customers and orders live here, under Marketplace in the admin.

export const marketUrl = () => (process.env.MARKETPLACE_URL || "https://marketplace-bitsofwellness.vercel.app").replace(/\/$/, "")

const order = [{ sortOrder: "asc" as const }, { id: "asc" as const }]
const strings = (v: unknown) => (Array.isArray(v) ? v.map(String) : [])

// ------------------------------------------------------------------ Catalogue

/** Extended licence price: the one set on the product, or about 41.6 times the regular price. */
export const extendedPriceOf = (p: Pick<MarketProduct, "price" | "extendedPrice">) =>
  p.extendedPrice > 0 ? p.extendedPrice : Math.max(p.price, Math.round((p.price * 41.6) / 100) * 100 - 1)

const num = (v: string | undefined, fallback: number) => (v?.trim() && Number.isFinite(Number(v)) ? Number(v) : fallback)

export async function marketSettings() {
  const rows = await prisma.setting.findMany({ where: { key: { startsWith: "market." } } })
  const s = Object.fromEntries(rows.map((r) => [r.key.slice("market.".length), r.value.trim()]))
  return {
    email: s.email ?? "",
    phone: s.phone ?? "",
    whatsapp: (s.whatsapp ?? "").replace(/\D/g, ""),
    gstPercent: Math.min(50, Math.max(0, num(s.gstPercent, 18))),
    usdRate: Math.max(1, num(s.usdRate, 84)),
    social: Object.fromEntries(
      ["facebook", "instagram", "x", "youtube", "pinterest"].map((k) => [k, /^https:\/\//.test(s[k] ?? "") ? s[k] : ""]),
    ),
  }
}

/** Everything the marketplace shows. Never includes download links. */
export async function marketCatalogue(absolute: (url: string) => string) {
  const [products, plans, reviews, faqs, settings] = await Promise.all([
    prisma.marketProduct.findMany({ where: { isActive: true }, orderBy: order }),
    prisma.marketPlan.findMany({ where: { isActive: true }, orderBy: order }),
    prisma.marketReview.findMany({ where: { isActive: true }, orderBy: order }),
    prisma.marketFaq.findMany({ where: { isActive: true }, orderBy: order }),
    marketSettings(),
  ])
  return {
    products: products.map((p) => ({
      slug: p.slug,
      name: p.name,
      title: p.title,
      type: p.type,
      category: p.category,
      price: p.price,
      oldPrice: p.oldPrice,
      extendedPrice: extendedPriceOf(p),
      tagline: p.tagline,
      summary: p.summary,
      image: p.image ? absolute(p.image) : "",
      chips: strings(p.chips),
      techStack: strings(p.techStack),
      integrations: strings(p.integrations),
      version: p.version,
      platform: p.platform,
      releasedAt: p.releasedAt ?? p.createdAt,
      updatedOn: p.updatedOn ?? p.releasedAt ?? p.createdAt,
      rating: p.rating,
      sales: p.sales,
      icon: p.icon,
      theme: { from: p.themeFrom, to: p.themeTo, ink: p.themeInk },
      featured: p.isFeatured,
      isNew: p.isNew,
    })),
    plans: plans.map((p) => ({ key: p.key, name: p.name, price: p.price, oldPrice: p.oldPrice, note: p.note, support: p.support, features: strings(p.features) })),
    reviews: reviews.map((r) => ({ name: r.name, topic: r.topic, text: r.text })),
    faqs: faqs.map((f) => ({ q: f.question, a: f.answer, home: f.showOnHome })),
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
  slug: string
  /** What staff and the invoice show: product, licence and installation plan. */
  name: string
  title: string
  license: "regular" | "extended"
  plan: string
  planName: string
  licensePrice: number
  planPrice: number
  total: number
  qty: 1
  price: number
}

/** Prices a cart from the database. Anything no longer on sale stops the order. */
export async function priceMarketCart(cart: { slug: string; license: "regular" | "extended"; plan: string }[]) {
  const unique = [...new Map(cart.map((i) => [`${i.slug}|${i.license}|${i.plan}`, i])).values()]
  const [products, plans, { gstPercent }] = await Promise.all([
    prisma.marketProduct.findMany({ where: { slug: { in: unique.map((i) => i.slug) }, isActive: true } }),
    prisma.marketPlan.findMany({ where: { isActive: true } }),
    marketSettings(),
  ])
  const items = unique.map((i): MarketItem => {
    const p = products.find((x) => x.slug === i.slug)
    const plan = i.plan === "none" ? undefined : plans.find((x) => x.key === i.plan)
    if (!p || (i.plan !== "none" && !plan)) {
      throw new HttpError(409, "Something in your cart is no longer available. Please check your cart and try again.")
    }
    const licensePrice = i.license === "extended" ? extendedPriceOf(p) : p.price
    const total = licensePrice + (plan?.price ?? 0)
    return {
      slug: p.slug,
      name: `${p.name} - ${i.license === "extended" ? "Extended" : "Regular"} licence${plan ? ` + ${plan.name} installation` : ""}`,
      title: p.title,
      license: i.license,
      plan: i.plan,
      planName: plan?.name ?? "",
      licensePrice,
      planPrice: plan?.price ?? 0,
      total,
      qty: 1,
      price: total,
    }
  })
  const subtotal = items.reduce((n, i) => n + i.total, 0)
  const tax = Math.round((subtotal * gstPercent) / 100)
  return { items, subtotal, gstPercent, tax, total: subtotal + tax }
}

export const newOrderNo = () => `BOW-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`

/** The page Razorpay returns the customer to: their order on the marketplace. */
export function orderReturnUrl(origin: string | undefined, orderNo: string) {
  const base = safeReturnUrl(origin) ?? new URL(marketUrl())
  return new URL(`/order-success?id=${encodeURIComponent(orderNo)}`, base.origin)
}

/** An order as its owner sees it. Download links appear only once it's paid. */
export async function publicOrders(orders: (MarketOrder & { payments: Payment[] })[]) {
  const delivered = (o: MarketOrder) => o.paymentStatus === "PAID" && o.status !== "CANCELLED"
  const items = (o: MarketOrder) => (Array.isArray(o.items) ? (o.items as unknown as MarketItem[]) : [])
  const slugs = [...new Set(orders.filter(delivered).flatMap((o) => items(o).map((i) => i.slug)))]
  const products = slugs.length
    ? await prisma.marketProduct.findMany({ where: { slug: { in: slugs } }, select: { slug: true, downloadUrl: true } })
    : []
  const links = new Map(products.map((p) => [p.slug, p.downloadUrl]))
  return orders.map((o) => {
    const paid = o.payments.find((p) => p.status === "PAID")
    return {
      id: o.orderNo,
      items: items(o).map((i) => ({
        slug: i.slug,
        name: i.title,
        license: i.license,
        plan: i.plan,
        planName: i.planName,
        licensePrice: i.licensePrice,
        planPrice: i.planPrice,
        total: i.total,
        downloadUrl: delivered(o) ? links.get(i.slug) || null : null,
      })),
      subtotal: o.subtotal,
      gstPercent: o.gstPercent,
      tax: o.tax,
      total: o.total,
      paymentStatus: o.paymentStatus,
      status: o.status,
      email: o.email,
      customerNote: o.customerNote ?? "",
      invoiceUrl: paid ? invoiceUrl(paid.ref) : null,
      createdAt: o.createdAt,
    }
  })
}
