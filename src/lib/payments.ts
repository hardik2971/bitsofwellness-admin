import "server-only"

import crypto from "node:crypto"

import type { MarketOrder, Payment, Prisma, SpinWin } from "@prisma/client"

import { userForPhone } from "./app-api"
import { HttpError } from "./auth"
import { autoAssignCoach } from "./coaching"
import { logActivity } from "./crm"
import { prisma } from "./db"
import { buildInvoicePdf, intlPhone } from "./invoice"
import { mailConfigured, sendMail } from "./mail"
import { upgradeQuote } from "./plan-tiers"
import { discountFor, lockWin, redeemWin, usableWin } from "./spin"

// ------------------------------------------------------------------ Razorpay

const API = "https://api.razorpay.com/v1"

export const razorpayConfigured = () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)

async function razorpay<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  if (!razorpayConfigured()) throw new HttpError(503, "Online payments aren't set up yet (Razorpay keys missing)")
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64")
  const res = await fetch(`${API}${path}`, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  })
  const data = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } }
  if (!res.ok) throw new HttpError(502, `Razorpay: ${data.error?.description ?? `request failed (${res.status})`}`)
  return data
}

type RazorpayLink = {
  id: string
  short_url: string
  status: "created" | "partially_paid" | "paid" | "cancelled" | "expired"
  payments: { payment_id: string; method?: string; status: string }[] | null
}

// ------------------------------------------------------------------ Helpers

export const newRef = () => crypto.randomBytes(12).toString("base64url") // 16 chars

async function setting(key: string, fallback = "") {
  return (await prisma.setting.findUnique({ where: { key } }))?.value ?? fallback
}

/** Where the customer and staff reach things on this admin (invoices, the app's return page). */
export function publicBase() {
  return (process.env.PUBLIC_BASE_URL || "http://localhost:3000").replace(/\/$/, "")
}
export const invoiceUrl = (ref: string) => `${publicBase()}/api/v1/invoices/${ref}`
export const appReturnUrl = (ref: string) => `${publicBase()}/pay/${ref}`

/** Website return pages must be on a host we trust, so a link can't bounce customers elsewhere. */
export function safeReturnUrl(url: string | undefined | null) {
  if (!url) return null
  try {
    const u = new URL(url)
    const allowed = (process.env.PAYMENT_RETURN_HOSTS ?? "bitsofwellness.vercel.app,localhost,127.0.0.1")
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean)
    // The marketplace always counts, whatever the list says.
    allowed.push(new URL(process.env.MARKETPLACE_URL || "https://marketplace-bitsofwellness.vercel.app").hostname)
    if (!allowed.includes(u.hostname)) return null
    if (u.protocol !== "https:" && u.hostname !== "localhost" && u.hostname !== "127.0.0.1") return null
    return u
  } catch {
    return null
  }
}

const MONTHS = /(\d+)\s*(MONTH|MO)/i
const YEARS = /(\d+)\s*(YEAR|YR)/i
/** "3 Months" → 3, "1 Year" → 12, anything else → 0 (no end date). */
export function planMonths(label: string) {
  const m = label.match(MONTHS)
  if (m) return Number(m[1])
  const y = label.match(YEARS)
  return y ? Number(y[1]) * 12 : 0
}

// ------------------------------------------------------------------ Creating payments

export type NewPayment = {
  purpose: "PLAN" | "ORDER" | "OTHER"
  planId?: number | null
  orderId?: number | null
  description?: string
  amount?: number
  isRenewal?: boolean
  /** Move the client's running plan up to this higher plan now, paying the price minus credit for unused days. */
  upgrade?: boolean
  name: string
  phone: string
  email?: string
  source: "ADMIN" | "WEBSITE" | "APP"
  leadId?: number | null
  createdById?: number | null
  note?: string
  /** A Spin & Win code won by this phone number (plans only: store orders take it when they're placed). */
  code?: string
}

/** A plan's price, or with `upgrade` what's left to pay after credit for the running plan. */
export async function planPrice(p: { planId?: number | null; upgrade?: boolean; phone: string }) {
  const plan = await prisma.plan.findFirst({ where: { id: p.planId ?? -1, isActive: true } })
  if (!plan) throw new HttpError(400, "That plan is no longer available")
  if (!p.upgrade) return { plan, amount: plan.price, quote: null }
  const user = await userForPhone(p.phone)
  const quote = await upgradeQuote(user.id, plan)
  return { plan, amount: quote.amount, quote }
}

/** Works out what is being paid for and how much. Prices always come from the database. */
async function resolveItem(p: NewPayment, win: SpinWin | null) {
  if (p.purpose === "PLAN") {
    const { plan, amount: full, quote } = await planPrice(p)
    const custom = !quote && p.source === "ADMIN" ? p.amount : undefined // staff may give a discount
    if (win && custom) throw new HttpError(400, "Use either a Spin & Win code or your own price, not both")
    const discount = win ? discountFor(win, full) : 0
    const coupon = win ? ` (${win.label.slice(0, 60)}, code ${win.code})` : ""
    const name = `${plan.durationLabel} ${plan.name}`
    return {
      description:
        (quote ? `Upgrade to ${name}${quote.credit ? ` (₹${quote.credit} credit)` : ""}` : `${p.isRenewal ? "Renewal: " : ""}${name}`).slice(0, 255 - coupon.length) + coupon,
      amount: custom ?? full - discount,
      planId: plan.id,
      discount,
      ...(quote ? { upgradeFromId: quote.from.id, upgradeCredit: quote.credit } : {}),
    }
  }
  if (win) throw new HttpError(400, "Spin & Win codes work on plans and store orders")
  if (p.purpose === "ORDER") {
    const order = await prisma.order.findUnique({ where: { id: p.orderId ?? -1 } })
    if (!order || order.phone !== p.phone) throw new HttpError(404, "Order not found")
    if (order.paymentStatus === "PAID") throw new HttpError(409, "This order is already paid")
    if (order.status === "CANCELLED") throw new HttpError(409, "This order was cancelled")
    return { description: `Store order ${order.orderNo}`, amount: order.total, orderId: order.id }
  }
  if (!p.description?.trim() || !p.amount) throw new HttpError(400, "Give a description and an amount")
  return { description: p.description.trim().slice(0, 255), amount: p.amount }
}

/** The Spin & Win prize behind the payment's code, with earlier unpaid links that used it closed. */
async function winFor(p: NewPayment) {
  if (!p.code?.trim()) return null
  const win = await usableWin(p.phone, p.code)
  await releaseOpenPayments(win.id)
  return win
}

/** Saves the payment. With a code, only one payment at a time can hold it. */
function savePayment(data: Prisma.PaymentUncheckedCreateInput, win: SpinWin | null) {
  if (!win) return prisma.payment.create({ data })
  return prisma.$transaction(async (tx) => {
    await lockWin(tx, win.id)
    return tx.payment.create({ data: { ...data, spinWinId: win.id } })
  })
}

/**
 * Closes unpaid links that hold a Spin & Win code, so the code can be used on something else
 * (people open the payment page, go back and pick another plan).
 */
export async function releaseOpenPayments(spinWinId: number) {
  const open = await prisma.payment.findMany({ where: { spinWinId, status: "PENDING" } })
  for (const p of open) {
    const fresh = await syncPayment(p)
    if (fresh.status === "PAID") throw new HttpError(409, "This code has already been used")
    if (fresh.status !== "PENDING") continue
    // No link yet: it's being created right now, unless it has been stuck for a while.
    if (!fresh.gatewayLinkId && Date.now() - fresh.createdAt.getTime() < 60_000) {
      throw new HttpError(409, "A payment with this code is already open. Please try again in a minute.")
    }
    // If Razorpay won't close it (being paid right now), stop here rather than let the code be used twice.
    if (fresh.gatewayLinkId) await razorpay(`/payment_links/${fresh.gatewayLinkId}/cancel`, { method: "POST" })
    await prisma.payment.updateMany({ where: { id: fresh.id, status: "PENDING" }, data: { status: "CANCELLED" } })
  }
}

/** Creates a Payment and its Razorpay payment link. `returnUrl` is where Razorpay sends the customer afterwards. */
export async function createPaymentLink(p: NewPayment, returnUrl?: URL | null) {
  if (!razorpayConfigured()) throw new HttpError(503, "Online payments aren't set up yet (Razorpay keys missing)")
  const win = await winFor(p)
  const item = await resolveItem(p, win)
  if (item.amount < 1) throw new HttpError(400, "The amount must be at least ₹1")
  const user = await userForPhone(p.phone)
  const lead = p.leadId ?? (await openLeadId(p.phone))
  const days = Math.min(30, Math.max(1, Number(await setting("payments.linkExpiryDays", "7")) || 7))
  let expiresAt = new Date(Date.now() + days * 86_400_000)
  // The discount ends with the code. Razorpay links need at least 15 minutes.
  if (win?.expiresAt && win.expiresAt < expiresAt) expiresAt = new Date(Math.max(win.expiresAt.getTime(), Date.now() + 20 * 60_000))
  const payment = await savePayment(
    {
      ref: newRef(),
      purpose: p.purpose,
      description: item.description,
      amount: item.amount,
      isRenewal: Boolean(p.isRenewal),
      name: p.name || user.name,
      phone: p.phone,
      email: p.email || user.email,
      source: p.source,
      planId: "planId" in item ? item.planId : null,
      orderId: "orderId" in item ? item.orderId : null,
      upgradeFromId: "upgradeFromId" in item ? item.upgradeFromId : null,
      upgradeCredit: "upgradeCredit" in item ? item.upgradeCredit : 0,
      discount: "discount" in item ? item.discount : 0,
      leadId: lead,
      userId: user.id,
      createdById: p.createdById ?? null,
      note: p.note || null,
      expiresAt,
    },
    win,
  )

  const saved = await openLink(payment, new URL(returnUrl ?? appReturnUrl(payment.ref)))
  if (lead) await logActivity(lead, p.createdById ?? null, "PAYMENT", `Payment link for ₹${saved.amount} sent: ${saved.description}`)
  return saved
}

/** Gets the Razorpay page for a saved payment. If Razorpay refuses, the payment is marked failed. */
async function openLink(payment: Payment, callback: URL) {
  callback.searchParams.set("ref", payment.ref)
  try {
    const link = await razorpay<RazorpayLink>("/payment_links", {
      method: "POST",
      body: {
        amount: payment.amount * 100,
        currency: "INR",
        accept_partial: false,
        description: payment.description,
        reference_id: payment.ref,
        customer: {
          name: payment.name || undefined,
          contact: intlPhone(payment.phone),
          email: payment.email || undefined,
        },
        notify: { sms: false, email: false }, // staff share it on WhatsApp; the app/website redirect straight to it
        reminder_enable: false,
        expire_by: payment.expiresAt ? Math.floor(payment.expiresAt.getTime() / 1000) : undefined,
        callback_url: callback.toString(),
        callback_method: "get",
        notes: { ref: payment.ref, purpose: payment.purpose },
      },
    })
    return await prisma.payment.update({ where: { id: payment.id }, data: { gatewayLinkId: link.id, linkUrl: link.short_url } })
  } catch (e) {
    await prisma.payment.update({ where: { id: payment.id }, data: { status: "FAILED", note: `Could not create the link: ${(e as Error).message}` } })
    throw e
  }
}

/**
 * The Razorpay page for a marketplace order: the one already open, or a new one. Marketplace buyers
 * aren't wellness clients, so no app user or sales lead is created for them.
 */
export async function marketPaymentLink(order: MarketOrder, returnUrl: URL) {
  if (order.paymentStatus !== "PENDING") throw new HttpError(409, "This order is already paid")
  if (order.status === "CANCELLED") throw new HttpError(409, "This order was cancelled")
  if (!razorpayConfigured()) throw new HttpError(503, "Online payments aren't set up yet (Razorpay keys missing)")
  const open = await prisma.payment.findFirst({
    where: { marketOrderId: order.id, status: "PENDING", linkUrl: { not: "" } },
    orderBy: { id: "desc" },
  })
  if (open) {
    const fresh = await syncPayment(open)
    if (fresh.status === "PAID") throw new HttpError(409, "This order is already paid")
    if (fresh.status === "PENDING") return fresh
  }
  const days = Math.min(30, Math.max(1, Number(await setting("payments.linkExpiryDays", "7")) || 7))
  const items = (order.items as { name?: string }[]).map((i) => i.name).join(", ")
  const payment = await prisma.payment.create({
    data: {
      ref: newRef(),
      purpose: "MARKET",
      description: `Marketplace ${order.orderNo}: ${items}`.slice(0, 250),
      amount: order.total,
      name: order.name,
      phone: order.phone,
      email: order.email,
      source: "MARKETPLACE",
      marketOrderId: order.id,
      expiresAt: new Date(Date.now() + days * 86_400_000),
    },
  })
  return openLink(payment, returnUrl)
}

/** Records money received outside Razorpay (cash, UPI to our account, bank transfer, card machine). */
export async function recordPayment(p: NewPayment & { method: string; reference?: string }) {
  const win = await winFor(p)
  const item = await resolveItem(p, win)
  const user = await userForPhone(p.phone)
  const lead = p.leadId ?? (await openLeadId(p.phone))
  const payment = await savePayment(
    {
      ref: newRef(),
      purpose: p.purpose,
      description: item.description,
      amount: item.amount,
      isRenewal: Boolean(p.isRenewal),
      method: p.method,
      reference: p.reference ?? "",
      name: p.name || user.name,
      phone: p.phone,
      email: p.email || user.email,
      source: p.source,
      planId: "planId" in item ? item.planId : null,
      orderId: "orderId" in item ? item.orderId : null,
      upgradeFromId: "upgradeFromId" in item ? item.upgradeFromId : null,
      upgradeCredit: "upgradeCredit" in item ? item.upgradeCredit : 0,
      discount: "discount" in item ? item.discount : 0,
      leadId: lead,
      userId: user.id,
      createdById: p.createdById ?? null,
      note: p.note || null,
    },
    win,
  )
  return markPaid(payment.id, { method: p.method, reference: p.reference, byAdminId: p.createdById ?? null })
}

async function openLeadId(phone: string) {
  const lead = await prisma.lead.findFirst({ where: { phone, status: { notIn: ["LOST"] } }, orderBy: { id: "desc" }, select: { id: true } })
  return lead?.id ?? null
}

// ------------------------------------------------------------------ Status

/** Asks Razorpay for the link's latest state and applies it. Safe to call any number of times. */
export async function syncPayment(payment: Payment): Promise<Payment> {
  if (payment.status !== "PENDING" || !payment.gatewayLinkId || !razorpayConfigured()) return payment
  const link = await razorpay<RazorpayLink>(`/payment_links/${payment.gatewayLinkId}`)
  if (link.status === "paid") {
    const paid = link.payments?.find((x) => x.status === "captured") ?? link.payments?.[0]
    return markPaid(payment.id, { method: "RAZORPAY", gatewayPaymentId: paid?.payment_id, paidVia: paid?.method })
  }
  if (link.status === "expired" || link.status === "cancelled") {
    return prisma.payment.update({ where: { id: payment.id }, data: { status: link.status === "expired" ? "EXPIRED" : "CANCELLED" } })
  }
  return payment
}

export async function cancelPayment(payment: Payment, byAdminId: number) {
  if (payment.status !== "PENDING") throw new HttpError(409, "Only a pending payment can be cancelled")
  const fresh = await syncPayment(payment)
  if (fresh.status === "PAID") throw new HttpError(409, "The customer has just paid this one")
  if (fresh.gatewayLinkId && fresh.status === "PENDING") {
    await razorpay(`/payment_links/${fresh.gatewayLinkId}/cancel`, { method: "POST" }).catch(() => undefined)
  }
  const done = await prisma.payment.update({ where: { id: payment.id }, data: { status: "CANCELLED" } })
  if (done.leadId) await logActivity(done.leadId, byAdminId, "PAYMENT", `Payment link for ₹${done.amount} cancelled`)
  return done
}

// ------------------------------------------------------------------ Fulfilment

/**
 * Marks a payment paid exactly once (concurrent webhook + redirect + "check status" are safe),
 * then: starts or extends the plan, confirms the order, converts the lead, numbers the
 * invoice and emails it.
 */
export async function markPaid(
  id: number,
  how: { method: string; gatewayPaymentId?: string; paidVia?: string; reference?: string; byAdminId?: number | null },
): Promise<Payment> {
  const claimed = await prisma.payment.updateMany({
    where: { id, status: { not: "PAID" } },
    data: {
      status: "PAID",
      paidAt: new Date(),
      method: how.method,
      gatewayPaymentId: how.gatewayPaymentId ?? null,
      ...(how.reference ? { reference: how.reference } : how.paidVia ? { reference: how.paidVia.toUpperCase() } : {}),
    },
  })
  let payment = await prisma.payment.findUniqueOrThrow({ where: { id } })
  if (!claimed.count) return payment

  const prefix = (await setting("invoice.prefix", "BOW")).replace(/[^A-Za-z0-9-]/g, "") || "BOW"
  const data: Prisma.PaymentUpdateInput = {
    invoiceNo: `${prefix}-${new Date().getFullYear()}-${String(payment.id).padStart(5, "0")}`,
  }

  if (payment.purpose === "PLAN" && payment.planId) {
    const plan = await prisma.plan.findUnique({ where: { id: payment.planId } })
    if (plan) {
      const now = new Date()
      // An upgrade replaces the running plan (and anything queued after it) from today, if it's still running.
      const replaced = payment.upgradeFromId
        ? await prisma.subscription.findFirst({ where: { id: payment.upgradeFromId, status: "ACTIVE", OR: [{ endDate: null }, { endDate: { gt: now } }] } })
        : null
      const queued = replaced
        ? await prisma.subscription.findMany({ where: { userId: replaced.userId, status: "ACTIVE", startDate: { gt: now }, id: { not: replaced.id } } })
        : []
      // Otherwise a renewal (or a second purchase while a plan is running) starts when the current one ends.
      const current = replaced
        ? null
        : await prisma.subscription.findFirst({
            where: { phone: payment.phone, status: "ACTIVE", endDate: { gt: now } },
            orderBy: { endDate: "desc" },
          })
      const start = current?.endDate ?? now
      const months = planMonths(plan.durationLabel)
      const end = months ? new Date(new Date(start).setMonth(start.getMonth() + months)) : null
      const sub = await prisma.subscription.create({
        data: {
          userId: payment.userId,
          phone: payment.phone,
          planName: `${plan.durationLabel} ${plan.name}`,
          planId: plan.id,
          tier: plan.tier,
          price: payment.amount + payment.upgradeCredit,
          paymentMethod: methodLabel(payment.method, payment.reference),
          startDate: start,
          endDate: end,
        },
      })
      if (replaced) {
        const ids = [replaced.id, ...queued.map((q) => q.id)]
        await prisma.subscription.update({ where: { id: replaced.id }, data: { status: "UPGRADED", endDate: now, upgradedToId: sub.id } })
        await prisma.subscription.updateMany({ where: { id: { in: queued.map((q) => q.id) } }, data: { status: "UPGRADED", endDate: now, upgradedToId: sub.id } })
        // Benefits already used carry over to the new plan.
        await prisma.benefitUse.updateMany({ where: { subscriptionId: { in: ids } }, data: { subscriptionId: sub.id } })
      }
      data.subscription = { connect: { id: sub.id } }
    }
  }
  if (payment.purpose === "ORDER" && payment.orderId) {
    await prisma.order.update({
      where: { id: payment.orderId },
      data: { paymentStatus: "PAID" },
    })
    await prisma.order.updateMany({ where: { id: payment.orderId, status: "PLACED" }, data: { status: "CONFIRMED" } })
  }
  if (payment.purpose === "MARKET" && payment.marketOrderId) {
    await prisma.marketOrder.updateMany({ where: { id: payment.marketOrderId }, data: { paymentStatus: "PAID", paidAt: new Date() } })
  }
  payment = await prisma.payment.update({ where: { id }, data })
  if (payment.spinWinId) await redeemWin(prisma, payment.spinWinId, `${payment.description} · ${payment.invoiceNo}`)

  if (payment.leadId) {
    const lead = await prisma.lead.findUnique({ where: { id: payment.leadId } })
    if (lead) {
      await prisma.lead.update({
        where: { id: lead.id },
        data: {
          status: "CONVERTED",
          convertedAt: lead.convertedAt ?? new Date(),
          dealValue: lead.status === "CONVERTED" ? lead.dealValue + payment.amount : Math.max(lead.dealValue, payment.amount),
          ...(lead.assignStatus === "PENDING" ? { assignStatus: "ACCEPTED" } : {}),
        },
      })
      if (payment.purpose === "PLAN" && payment.userId) await autoAssignCoach(payment.userId, lead.assignedToId).catch((e) => console.error("coach assign failed", e))
      await logActivity(lead.id, how.byAdminId ?? null, "PAYMENT", `₹${payment.amount} received (${methodLabel(payment.method, payment.reference)}) for ${payment.description}. Invoice ${payment.invoiceNo}.`)
    }
  }

  // Every plan buyer gets a coach (the lead's dietitian, if a dietitian sold it). Done above when there is a lead.
  if (payment.purpose === "PLAN" && payment.userId && !payment.leadId) {
    await autoAssignCoach(payment.userId).catch((e) => console.error("coach assign failed", e))
  }

  if (payment.email && mailConfigured()) {
    await emailInvoice(payment).catch((e) => console.error("invoice email failed", e))
  }
  return prisma.payment.findUniqueOrThrow({ where: { id } })
}

export const METHOD_LABELS: Record<string, string> = {
  RAZORPAY: "Online (Razorpay)",
  CASH: "Cash",
  UPI: "UPI",
  BANK: "Bank transfer",
  CARD: "Card",
}
export const methodLabel = (method: string, reference = "") =>
  method === "RAZORPAY" && reference ? `Online · ${reference}` : (METHOD_LABELS[method] ?? method)

// ------------------------------------------------------------------ Invoices

export async function invoicePdf(payment: Payment) {
  if (payment.status !== "PAID" || !payment.invoiceNo) throw new HttpError(409, "Invoices are issued once the payment is received")
  const keys = ["invoice.businessName", "invoice.address", "invoice.gstin", "invoice.gstPercent", "invoice.footer", "support.phone", "support.email"]
  const rows = await prisma.setting.findMany({ where: { key: { in: keys } } })
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  const market = payment.marketOrderId ? await prisma.marketOrder.findUnique({ where: { id: payment.marketOrderId } }) : null
  return buildInvoicePdf(payment, {
    businessName: s["invoice.businessName"] || "Bitsofwellness",
    address: s["invoice.address"] ?? "",
    gstin: s["invoice.gstin"] ?? "",
    gstPercent: Number(s["invoice.gstPercent"]) || 0,
    footer: s["invoice.footer"] ?? "",
    phone: s["support.phone"] ?? "",
    email: s["support.email"] ?? "",
    methodLabel: methodLabel(payment.method, payment.reference),
    // Marketplace prices are before GST, and business buyers need their own details on the invoice.
    ...(market
      ? {
          gstPercent: market.gstPercent,
          tax: market.tax,
          lines: (market.items as { name: string; total: number }[]).map((i) => ({ text: i.name, amount: i.total })),
          billTo: [market.company, market.address, market.country, market.gstin && `GSTIN: ${market.gstin}`].filter(Boolean),
        }
      : {}),
  })
}

export async function emailInvoice(payment: Payment) {
  if (!payment.email) throw new HttpError(400, "This customer has no email address")
  if (!mailConfigured()) throw new HttpError(503, "Email isn't set up yet (SMTP settings missing)")
  const pdf = await invoicePdf(payment)
  const business = (await setting("invoice.businessName", "Bitsofwellness")) || "Bitsofwellness"
  await sendMail({
    to: payment.email,
    subject: `Your ${business} invoice ${payment.invoiceNo}`,
    text: `Hi ${payment.name || "there"},\n\nThank you for your payment of Rs. ${payment.amount.toLocaleString("en-IN")} for ${payment.description}.\nYour invoice ${payment.invoiceNo} is attached.\n\n${business}`,
    attachments: [{ filename: `${payment.invoiceNo}.pdf`, content: Buffer.from(pdf), contentType: "application/pdf" }],
  })
  return prisma.payment.update({ where: { id: payment.id }, data: { invoiceSentAt: new Date() } })
}

// ------------------------------------------------------------------ Webhook

/** Verifies a Razorpay webhook body against RAZORPAY_WEBHOOK_SECRET. */
export function verifyWebhook(raw: string, signature: string | null) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!secret || !signature) return false
  const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex")
  const a = Buffer.from(expected)
  const b = Buffer.from(signature)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

/** What the app and website get back about a payment (no internal ids or staff details). */
export async function publicPayment(payment: Payment) {
  const sub = payment.subscriptionId
    ? await prisma.subscription.findUnique({ where: { id: payment.subscriptionId }, select: { planName: true, startDate: true, endDate: true } })
    : null
  return {
    ref: payment.ref,
    status: payment.status,
    purpose: payment.purpose,
    description: payment.description,
    amount: payment.amount,
    paidAt: payment.paidAt,
    payUrl: payment.status === "PENDING" ? payment.linkUrl : null,
    invoiceNo: payment.invoiceNo,
    invoiceUrl: payment.status === "PAID" ? invoiceUrl(payment.ref) : null,
    subscription: sub,
  }
}
