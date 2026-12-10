import "server-only"

import type { ChatMessage, DietPlan, MealLog, Prisma, Request as ClientRequest } from "@prisma/client"

import { HttpError } from "./auth"
import { teamIds } from "./crm"
import { prisma } from "./db"
import { notifyUser } from "./push"
import { COACH_ROLES, OPEN_REQUEST_STATUSES, seesAllClients } from "./roles"
import type { SessionPayload } from "./session"

// ---------- Who sees which clients ----------

/** The app users this person may work with: everyone for super admin / support / front desk, else their own and their team's clients. */
export async function clientScope(session: SessionPayload): Promise<Prisma.AppUserWhereInput> {
  if (seesAllClients(session.role)) return {}
  if (session.role === "DIETITIAN") return { coachId: { in: [session.adminId, ...(await teamIds(session.adminId))] } }
  return { coachId: session.adminId }
}

/** Loads a client the person may see, or throws 404. */
export async function clientFor(session: SessionPayload, id: number) {
  const user = await prisma.appUser.findFirst({ where: { AND: [{ id }, await clientScope(session)] } })
  if (!user) throw new HttpError(404, "Client not found")
  return user
}

/** Requests this person may see: all for support roles, else their clients' requests and the ones handed to them. */
export async function requestScope(session: SessionPayload): Promise<Prisma.RequestWhereInput> {
  if (seesAllClients(session.role)) return {}
  return { OR: [{ user: await clientScope(session) }, { assignedToId: session.adminId }] }
}

/** People a client can be given to as their coach. Dietitians may only move clients within their own team. */
export async function assignableCoaches(session: SessionPayload) {
  const where: Prisma.AdminWhereInput = { isActive: true, role: { in: COACH_ROLES } }
  if (!seesAllClients(session.role)) where.id = { in: [session.adminId, ...(await teamIds(session.adminId))] }
  return prisma.admin.findMany({ where, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } })
}

/** Gives a client to a coach (or takes them away with null) and tells the client in their chat. */
export async function assignCoach(userId: number, coachId: number | null) {
  const user = await prisma.appUser.findUniqueOrThrow({ where: { id: userId } })
  if (user.coachId === coachId) return user
  const coach = coachId ? await prisma.admin.findFirst({ where: { id: coachId, isActive: true, role: { in: COACH_ROLES } } }) : null
  if (coachId && !coach) throw new HttpError(400, "Pick an active dietitian")
  const updated = await prisma.appUser.update({
    where: { id: userId },
    data: { coachId, coachSince: coachId ? new Date() : null },
  })
  if (coach) {
    const first = user.name.split(" ")[0] || "there"
    await prisma.chatMessage.create({
      data: {
        userId,
        fromUser: false,
        senderId: coach.id,
        body: `Hi ${first}! I'm ${coach.name}, your Bitsofwellness coach. Message me here any time, share your meals in the Meal log, and I'll send your diet plan shortly.`,
      },
    })
    notifyUser(userId, { title: "Meet your coach", body: `${coach.name} is your Bitsofwellness coach. Say hello!`, link: "chat" })
  }
  return updated
}

/**
 * After a plan purchase: a client without a coach gets one. The dietitian who worked the
 * lead keeps the client; otherwise the active dietitian with the fewest clients.
 */
export async function autoAssignCoach(userId: number, preferredAdminId?: number | null) {
  const user = await prisma.appUser.findUnique({ where: { id: userId }, select: { coachId: true } })
  if (!user || user.coachId) return
  let coachId: number | null = null
  if (preferredAdminId) {
    const pref = await prisma.admin.findFirst({ where: { id: preferredAdminId, isActive: true, role: { in: COACH_ROLES } } })
    coachId = pref?.id ?? null
  }
  if (!coachId) {
    const coaches = await prisma.admin.findMany({
      where: { isActive: true, role: { in: COACH_ROLES } },
      select: { id: true, _count: { select: { clients: true } } },
    })
    coaches.sort((a, b) => a._count.clients - b._count.clients || a.id - b.id)
    coachId = coaches[0]?.id ?? null
  }
  if (coachId) await assignCoach(userId, coachId)
}

// ---------- Plans ----------

/** A plan that is running right now (started, not ended, not cancelled). Paused plans still count. */
export const activePlanWhere = (now = new Date()): Prisma.SubscriptionWhereInput => ({
  status: "ACTIVE",
  startDate: { lte: now },
  OR: [{ endDate: null }, { endDate: { gt: now } }],
})

export async function hasActivePlan(userId: number) {
  return (await prisma.subscription.count({ where: { userId, ...activePlanWhere() } })) > 0
}

/** Coaching features are part of a paid plan; the app shows this message with a "See plans" button. */
export async function requireActivePlan(userId: number) {
  if (!(await hasActivePlan(userId))) {
    throw new HttpError(403, "This is part of a Bitsofwellness plan. Buy a plan to get your personal coach.")
  }
}

// ---------- Dates ----------

/** "2026-12-09" -> that calendar day (stored in @db.Date columns). */
export function parseDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new HttpError(400, "Dates must look like 2026-12-31")
  const d = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(d.getTime())) throw new HttpError(400, "That date doesn't exist")
  return d
}

export const dayString = (d: Date) => d.toISOString().slice(0, 10)

/** Today's date in India as YYYY-MM-DD. */
export const todayIST = () => dayString(new Date(Date.now() + 5.5 * 3600_000))

// ---------- Diet plans ----------

export type PlanMeal = { time: string; name: string; items: string }

export function planMeals(value: Prisma.JsonValue): PlanMeal[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((m): m is Record<string, string> => !!m && typeof m === "object" && !Array.isArray(m))
    .map((m) => ({ time: String(m.time ?? ""), name: String(m.name ?? ""), items: String(m.items ?? "") }))
}

// ---------- Shapes sent to the app ----------

type WithSender = ChatMessage & { sender: { name: string } | null }

export const messageOut = (m: WithSender, abs: (u: string) => string) => ({
  id: m.id,
  fromUser: m.fromUser,
  body: m.body,
  imageUrl: abs(m.imageUrl),
  senderName: m.fromUser ? "" : (m.sender?.name ?? "Bitsofwellness team"),
  createdAt: m.createdAt,
})

export const mealOut = (m: MealLog & { reviewedBy: { name: string } | null }, abs: (u: string) => string) => ({
  id: m.id,
  day: dayString(m.day),
  meal: m.meal,
  description: m.description,
  photoUrl: abs(m.photoUrl),
  calories: m.calories,
  feedback: m.feedback,
  rating: m.rating,
  reviewedBy: m.reviewedBy?.name ?? "",
  reviewedAt: m.reviewedAt,
  createdAt: m.createdAt,
})

export const planOut = (p: DietPlan & { createdBy: { name: string } | null }) => ({
  id: p.id,
  title: p.title,
  notes: p.notes,
  startsOn: dayString(p.startsOn),
  endsOn: p.endsOn ? dayString(p.endsOn) : null,
  coachName: p.createdBy?.name ?? "",
  updatedAt: p.updatedAt,
  meals: planMeals(p.meals),
})

export const requestOut = (r: Omit<ClientRequest, "aiSummary">, abs: (u: string) => string) => ({
  id: r.id,
  type: r.type,
  subject: r.subject,
  details: r.details,
  attachmentUrl: abs(r.attachmentUrl),
  status: r.status,
  reply: r.reply,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
})

// ---------- Counters ----------

export const openRequestWhere: Prisma.RequestWhereInput = { status: { in: [...OPEN_REQUEST_STATUSES] } }

/** Unread client messages per client, within what this person can see. */
export async function unreadByClient(session: SessionPayload) {
  const rows = await prisma.chatMessage.groupBy({
    by: ["userId"],
    where: { fromUser: true, readAt: null, user: await clientScope(session) },
    _count: { _all: true },
  })
  return new Map(rows.map((r) => [r.userId, r._count._all]))
}

// ---------- Pause / weight decisions ----------

/** Applies an approved pause: the plan's end moves out by the paused days. */
export async function applyPause(req: Omit<ClientRequest, "aiSummary">) {
  const data = (req.data ?? {}) as { pauseFrom?: string; pauseDays?: number }
  const days = Number(data.pauseDays) || 0
  if (!req.userId || !days || !data.pauseFrom) throw new HttpError(400, "This request has no pause dates")
  const sub = await prisma.subscription.findFirst({
    where: { userId: req.userId, status: "ACTIVE", OR: [{ endDate: null }, { endDate: { gt: new Date() } }] },
    orderBy: { startDate: "asc" },
  })
  if (!sub) throw new HttpError(400, "The client has no running plan to pause")
  const from = parseDay(data.pauseFrom)
  const until = new Date(from.getTime() + days * 86_400_000)
  await prisma.subscription.update({
    where: { id: sub.id },
    data: {
      pausedFrom: from,
      pausedUntil: until,
      endDate: sub.endDate ? new Date(sub.endDate.getTime() + days * 86_400_000) : null,
    },
  })
  // Later plans (renewals) queue behind this one, so they move too.
  const later = await prisma.subscription.findMany({
    where: { userId: req.userId, status: "ACTIVE", id: { not: sub.id }, startDate: { gte: sub.startDate } },
  })
  for (const l of later) {
    await prisma.subscription.update({
      where: { id: l.id },
      data: {
        startDate: new Date(l.startDate.getTime() + days * 86_400_000),
        endDate: l.endDate ? new Date(l.endDate.getTime() + days * 86_400_000) : null,
      },
    })
  }
  return { from, until, days }
}
