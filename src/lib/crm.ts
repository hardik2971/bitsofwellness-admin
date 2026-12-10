import "server-only"

import type { Prisma } from "@prisma/client"

import { HttpError } from "./auth"
import { prisma } from "./db"
import { seesAllLeads } from "./roles"
import type { SessionPayload } from "./session"

const OPEN: Prisma.LeadWhereInput = { status: { notIn: ["CONVERTED", "LOST"] } }

/** Midnight today in India, as a UTC Date (the business runs on IST). */
export function startOfTodayIST(now = new Date()) {
  const ist = new Date(now.getTime() + 330 * 60_000)
  ist.setUTCHours(0, 0, 0, 0)
  return new Date(ist.getTime() - 330 * 60_000)
}

/** First day of this month in India, as a UTC Date. */
export function startOfMonthIST(now = new Date()) {
  const ist = new Date(now.getTime() + 330 * 60_000)
  ist.setUTCDate(1)
  ist.setUTCHours(0, 0, 0, 0)
  return new Date(ist.getTime() - 330 * 60_000)
}

/** Ids of the people who report to this admin (direct reports only). */
export async function teamIds(adminId: number) {
  const team = await prisma.admin.findMany({ where: { managerId: adminId }, select: { id: true } })
  return team.map((t) => t.id)
}

/** The leads this person may see: everything for super admin / front desk, else their own and their team's. */
export async function leadScope(session: SessionPayload): Promise<Prisma.LeadWhereInput> {
  if (seesAllLeads(session.role)) return {}
  const ids = [session.adminId, ...(await teamIds(session.adminId))]
  return { assignedToId: { in: ids } }
}

/** Loads a lead the person may see, or throws 404. */
export async function leadFor(session: SessionPayload, id: number) {
  const lead = await prisma.lead.findFirst({ where: { AND: [{ id }, await leadScope(session)] } })
  if (!lead) throw new HttpError(404, "Lead not found")
  return lead
}

/** People this person may hand a lead to. */
export async function assignableStaff(session: SessionPayload) {
  const where: Prisma.AdminWhereInput = { isActive: true, role: { notIn: ["EDITOR", "DEMO"] } }
  if (!seesAllLeads(session.role)) where.id = { in: [session.adminId, ...(await teamIds(session.adminId))] }
  return prisma.admin.findMany({ where, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } })
}

export function logActivity(leadId: number, adminId: number | null, kind: string, text: string) {
  return prisma.leadActivity.create({ data: { leadId, adminId, kind, text: text.slice(0, 1000) } })
}

/**
 * Picks the next person in the lead rotation: active staff with "receives leads" on, under
 * their daily limit, whoever was assigned longest ago first (round robin).
 */
export async function nextInRotation(exceptId?: number) {
  const staff = await prisma.admin.findMany({
    where: { isActive: true, receivesLeads: true, ...(exceptId ? { id: { not: exceptId } } : {}) },
    orderBy: [{ lastAssignedAt: { sort: "asc", nulls: "first" } }, { id: "asc" }],
    select: { id: true, dailyLeadLimit: true },
  })
  if (!staff.length) return null
  const since = startOfTodayIST()
  const today = await prisma.lead.groupBy({
    by: ["assignedToId"],
    where: { assignedToId: { in: staff.map((s) => s.id) }, assignedAt: { gte: since } },
    _count: true,
  })
  const counts = new Map(today.map((t) => [t.assignedToId, t._count]))
  return staff.find((s) => s.dailyLeadLimit <= 0 || (counts.get(s.id) ?? 0) < s.dailyLeadLimit) ?? null
}

/** Assigns a lead to someone (or back to the pool with null) and records it on the timeline. */
export async function assignLead(leadId: number, toId: number | null, byAdminId: number | null, reason = "") {
  const to = toId ? await prisma.admin.findUnique({ where: { id: toId }, select: { id: true, name: true } }) : null
  if (toId && !to) throw new HttpError(400, "That staff member no longer exists")
  await prisma.lead.update({
    where: { id: leadId },
    data: to
      ? { assignedToId: to.id, assignStatus: "PENDING", assignedAt: new Date() }
      : { assignedToId: null, assignStatus: "UNASSIGNED", assignedAt: null },
  })
  if (to) await prisma.admin.update({ where: { id: to.id }, data: { lastAssignedAt: new Date() } })
  await logActivity(leadId, byAdminId, "ASSIGN", to ? `Assigned to ${to.name}${reason ? ` (${reason})` : ""}` : `Returned to the unassigned pool${reason ? ` (${reason})` : ""}`)
}

export type LeadInput = {
  name?: string
  phone: string
  email?: string
  city?: string
  age?: number | null
  gender?: string
  goal?: string
  source: string
  interest?: string
  details?: string
  userId?: number | null
  requestId?: number | null
  slotId?: number | null
}

/**
 * Records an enquiry as a lead. If the same phone already has an open lead, the enquiry is
 * added to that lead's timeline instead of creating a duplicate. New leads go to the
 * person who owns the booked slot, else to the next person in the rotation.
 */
export async function intakeLead(input: LeadInput, byAdminId: number | null = null, assignTo?: number | null) {
  const phone = input.phone.replace(/\D/g, "").slice(-15)
  const summary = [input.interest, input.details].filter(Boolean).join(" · ")
  const existing = await prisma.lead.findFirst({ where: { phone, ...OPEN }, orderBy: { id: "desc" } })

  let leadId: number
  let created = false
  if (existing) {
    leadId = existing.id
    await prisma.lead.update({
      where: { id: leadId },
      data: {
        ...(!existing.name && input.name ? { name: input.name } : {}),
        ...(!existing.email && input.email ? { email: input.email } : {}),
        ...(!existing.city && input.city ? { city: input.city } : {}),
        ...(!existing.userId && input.userId ? { userId: input.userId } : {}),
        ...(!existing.requestId && input.requestId ? { requestId: input.requestId } : {}),
      },
    })
    await logActivity(leadId, byAdminId, "ENQUIRY", `New enquiry from ${sourceText(input.source)}${summary ? `: ${summary}` : ""}`)
  } else {
    const lead = await prisma.lead.create({
      data: {
        phone,
        name: input.name ?? "",
        email: input.email ?? "",
        city: input.city ?? "",
        age: input.age ?? null,
        gender: input.gender ?? "",
        goal: input.goal ?? "",
        source: input.source,
        interest: input.interest ?? "",
        details: input.details || null,
        userId: input.userId ?? null,
        requestId: input.requestId ?? null,
      },
    })
    leadId = lead.id
    created = true
    await logActivity(leadId, byAdminId, "CREATED", `Lead created from ${sourceText(input.source)}${summary ? `: ${summary}` : ""}`)
  }

  const booked = input.slotId ? await bookSlot(input.slotId, leadId, byAdminId) : null
  const lead = await prisma.lead.findUniqueOrThrow({ where: { id: leadId } })
  if (!lead.assignedToId) {
    const to = booked?.adminId ?? assignTo ?? (await nextInRotation())?.id ?? null
    if (to) await assignLead(leadId, to, byAdminId, booked ? "booked their call slot" : assignTo ? "" : "automatic rotation")
  }
  return { id: leadId, created, slot: booked }
}

/** Books a free slot for a lead. Returns the slot, or null if someone else took it first. */
export async function bookSlot(slotId: number, leadId: number, byAdminId: number | null) {
  const taken = await prisma.callSlot.updateMany({
    where: { id: slotId, leadId: null, startsAt: { gt: new Date() } },
    data: { leadId },
  })
  if (!taken.count) {
    await logActivity(leadId, byAdminId, "SLOT", "The call slot they picked was no longer free; please call to reschedule")
    return null
  }
  const slot = await prisma.callSlot.findUniqueOrThrow({ where: { id: slotId }, include: { admin: { select: { name: true } } } })
  await prisma.lead.update({ where: { id: leadId }, data: { status: "CONSULTATION_BOOKED" } })
  await logActivity(leadId, byAdminId, "SLOT", `Consultation call booked for ${slotText(slot.startsAt)} with ${slot.admin.name}`)
  return slot
}

export const slotText = (d: Date) =>
  d.toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })

const SOURCE_TEXT: Record<string, string> = {
  WEBSITE: "the website",
  APP: "the app",
  PHONE: "a phone call",
  WALK_IN: "a walk-in",
  REFERRAL: "a referral",
  SOCIAL: "social media",
}
const sourceText = (s: string) => SOURCE_TEXT[s] ?? s.toLowerCase()

/** Pipeline numbers for the overview cards. */
export async function leadStats(where: Prisma.LeadWhereInput) {
  const since = startOfTodayIST()
  const monthStart = startOfMonthIST()
  const [byStatus, today, due, convertedMonth, valueMonth] = await Promise.all([
    prisma.lead.groupBy({ by: ["status"], where, _count: true }),
    prisma.lead.count({ where: { AND: [where, { createdAt: { gte: since } }] } }),
    prisma.lead.count({ where: { AND: [where, OPEN, { followUpAt: { lte: new Date(since.getTime() + 86_400_000) } }] } }),
    prisma.lead.count({ where: { AND: [where, { convertedAt: { gte: monthStart } }] } }),
    prisma.lead.aggregate({ where: { AND: [where, { convertedAt: { gte: monthStart } }] }, _sum: { dealValue: true } }),
  ])
  const counts = Object.fromEntries(byStatus.map((s) => [s.status, s._count])) as Record<string, number>
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const closed = (counts.CONVERTED ?? 0) + (counts.LOST ?? 0)
  return {
    counts,
    total,
    today,
    due,
    convertedMonth,
    valueMonth: valueMonth._sum.dealValue ?? 0,
    conversion: closed ? Math.round(((counts.CONVERTED ?? 0) / closed) * 100) : 0,
  }
}


export type LeadFilters = { status?: string; owner?: string; source?: string; q?: string; due?: string }

/** The leads list query: the person's scope plus the filters from the URL. */
export async function leadListWhere(session: SessionPayload, f: LeadFilters): Promise<Prisma.LeadWhereInput> {
  const and: Prisma.LeadWhereInput[] = [await leadScope(session)]
  if (f.status === "OPEN") and.push(OPEN)
  else if (f.status) and.push({ status: f.status as Prisma.LeadWhereInput["status"] })
  if (f.owner === "me") and.push({ assignedToId: session.adminId })
  else if (f.owner === "unassigned") and.push({ assignedToId: null })
  else if (f.owner === "pending") and.push({ assignStatus: "PENDING" })
  else if (f.owner && Number(f.owner)) and.push({ assignedToId: Number(f.owner) })
  if (f.source) and.push({ source: f.source })
  if (f.due) and.push(OPEN, { followUpAt: { lte: new Date(startOfTodayIST().getTime() + 86_400_000) } })
  const q = f.q?.trim()
  if (q) and.push({ OR: [{ name: { contains: q } }, { phone: { contains: q.replace(/\D/g, "") || q } }, { email: { contains: q } }, { city: { contains: q } }] })
  return { AND: and }
}

/** Payments a person may see: all for super admin, editors and front desk; else ones they raised or for their team's leads. */
export async function paymentScope(session: SessionPayload): Promise<Prisma.PaymentWhereInput> {
  if (seesAllLeads(session.role) || session.role === "EDITOR") return {}
  const ids = [session.adminId, ...(await teamIds(session.adminId))]
  return { OR: [{ createdById: { in: ids } }, { lead: { assignedToId: { in: ids } } }] }
}
