import type { Metadata } from "next"
import Link from "next/link"

import { PageHeader } from "@/components/page-header"
import { Card, CardContent } from "@/components/ui/card"
import { requireAdmin } from "@/lib/auth"
import { paymentScope, startOfMonthIST, startOfTodayIST } from "@/lib/crm"
import { prisma } from "@/lib/db"
import { rupees } from "@/lib/format"
import { mailConfigured as mailReady } from "@/lib/mail"
import { invoiceUrl, methodLabel, razorpayConfigured } from "@/lib/payments"

import { NewPayment, PaymentRows, PaymentSearch, type PaymentRow } from "./payment-tools"

export const metadata: Metadata = { title: "Payments" }
export const dynamic = "force-dynamic"

const STATUSES = ["PENDING", "PAID", "EXPIRED", "CANCELLED", "FAILED"] as const
const PAGE = 30

export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  const session = await requireAdmin()
  const sp = await searchParams
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "")
  const status = one("status")
  const q = one("q").trim()
  const page = Math.max(1, Number(one("page")) || 1)

  const scope = await paymentScope(session)
  const where = {
    AND: [
      scope,
      STATUSES.includes(status as (typeof STATUSES)[number]) ? { status: status as (typeof STATUSES)[number] } : {},
      q ? { OR: [{ name: { contains: q } }, { phone: { contains: q.replace(/\D/g, "") || q } }, { invoiceNo: { contains: q } }, { description: { contains: q } }] } : {},
    ],
  }
  const month = startOfMonthIST()
  const today = startOfTodayIST()
  const [rows, total, monthSum, todaySum, pending, plans] = await Promise.all([
    prisma.payment.findMany({ where, orderBy: { id: "desc" }, skip: (page - 1) * PAGE, take: PAGE, include: { createdBy: { select: { name: true } } } }),
    prisma.payment.count({ where }),
    prisma.payment.aggregate({ where: { AND: [scope, { status: "PAID", paidAt: { gte: month } }] }, _sum: { amount: true }, _count: true }),
    prisma.payment.aggregate({ where: { AND: [scope, { status: "PAID", paidAt: { gte: today } }] }, _sum: { amount: true } }),
    prisma.payment.aggregate({ where: { AND: [scope, { status: "PENDING" }] }, _sum: { amount: true }, _count: true }),
    prisma.plan.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { id: true, name: true, durationLabel: true, price: true } }),
  ])
  const pages = Math.max(1, Math.ceil(total / PAGE))
  const link = (extra: Record<string, string | number>) => {
    const p = new URLSearchParams({ ...(status ? { status } : {}), ...(q ? { q } : {}) })
    for (const [k, v] of Object.entries(extra)) p.set(k, String(v))
    return `/payments?${p}`
  }

  const prefill = one("new")
    ? {
        leadId: Number(one("leadId")) || null,
        name: one("name"),
        phone: one("phone"),
        email: one("email"),
        renewal: one("renewal") === "1",
        planId: Number(one("planId")) || null,
      }
    : null

  const data: PaymentRow[] = rows.map((r) => ({
    id: r.id,
    ref: r.ref,
    createdAt: r.createdAt.toISOString(),
    paidAt: r.paidAt?.toISOString() ?? null,
    name: r.name,
    phone: r.phone,
    email: r.email,
    description: r.description,
    amount: r.amount,
    status: r.status,
    method: methodLabel(r.method, r.reference),
    isRenewal: r.isRenewal,
    source: r.source,
    createdBy: r.createdBy?.name ?? null,
    linkUrl: r.linkUrl,
    invoiceNo: r.invoiceNo,
    invoiceUrl: r.status === "PAID" ? invoiceUrl(r.ref) : null,
    invoiceSentAt: r.invoiceSentAt?.toISOString() ?? null,
    leadId: r.leadId,
  }))

  return (
    <>
      <PageHeader
        title="Payments"
        description="Send payment links (new plans and renewals), record cash, UPI or bank payments, and share invoices."
        icon="subscription"
        actions={<NewPayment plans={plans} prefill={prefill} online={razorpayConfigured()} />}
      />
      {!razorpayConfigured() && (
        <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Online payments are off: add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to the server settings. You can still record payments received.
        </p>
      )}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Collected this month", rupees(monthSum._sum.amount ?? 0), `${monthSum._count} payments`, "status=PAID"],
          ["Collected today", rupees(todaySum._sum.amount ?? 0), "", "status=PAID"],
          ["Waiting for payment", rupees(pending._sum.amount ?? 0), `${pending._count} open links`, "status=PENDING"],
          ["Invoices by email", mailReady() ? "On" : "Off", mailReady() ? "Sent automatically when paid" : "Add SMTP settings to turn on", ""],
        ].map(([k, v, sub, f]) => (
          <Link key={k} href={f ? `/payments?${f}` : "/payments"}>
            <Card className="hover:border-primary/40 py-4 transition-colors">
              <CardContent className="px-4">
                <p className="text-muted-foreground text-xs">{k}</p>
                <p className="mt-1 text-2xl font-bold">{v}</p>
                {sub && <p className="text-muted-foreground text-xs">{sub}</p>}
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
      <PaymentSearch status={status} q={q} statuses={[...STATUSES]} />
      <PaymentRows rows={data} />
      <div className="text-muted-foreground mt-4 flex items-center justify-between text-sm">
        <span>{total} payments</span>
        <div className="flex items-center gap-3">
          {page > 1 && <Link href={link({ page: page - 1 })}>Previous</Link>}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages && <Link href={link({ page: page + 1 })}>Next</Link>}
        </div>
      </div>
    </>
  )
}
