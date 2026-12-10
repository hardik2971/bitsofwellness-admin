import "server-only"

import type { Plan, PlanTier, Prisma, Subscription } from "@prisma/client"

import { HttpError } from "./auth"
import { activePlanWhere, dayString } from "./coaching"
import { prisma } from "./db"

// ---------- Tiers ----------

export const TIER_RANK: Record<PlanTier, number> = { STARTER: 1, CORE: 2, ELITE: 3 }
export const TIER_LABELS: Record<PlanTier, string> = { STARTER: "Starter", CORE: "Core", ELITE: "Elite" }

export const tierAtLeast = (tier: PlanTier | null | undefined, min: PlanTier) => !!tier && TIER_RANK[tier] >= TIER_RANK[min]

/** Highest-tier plan running right now (ties: the one ending last). */
function pickRunning<T extends Pick<Subscription, "tier" | "endDate">>(subs: T[]) {
  return [...subs].sort(
    (a, b) => TIER_RANK[b.tier] - TIER_RANK[a.tier] || (b.endDate?.getTime() ?? Infinity) - (a.endDate?.getTime() ?? Infinity),
  )[0]
}

/** The client's running plan (the best one, if several overlap), or null. */
export async function runningSubscription(userId: number, now = new Date()) {
  const subs = await prisma.subscription.findMany({ where: { userId, ...activePlanWhere(now) } })
  return pickRunning(subs) ?? null
}

export async function userTier(userId: number | null | undefined): Promise<PlanTier | null> {
  if (!userId) return null
  return (await runningSubscription(userId))?.tier ?? null
}

/** Running tier per client, for sorting lists by priority. Clients without a plan are left out. */
export async function tiersByUser(userIds: number[], now = new Date()) {
  const map = new Map<number, PlanTier>()
  if (!userIds.length) return map
  const subs = await prisma.subscription.findMany({
    where: { userId: { in: userIds }, ...activePlanWhere(now) },
    select: { userId: true, tier: true },
  })
  for (const s of subs) {
    if (s.userId === null) continue
    const cur = map.get(s.userId)
    if (!cur || TIER_RANK[s.tier] > TIER_RANK[cur]) map.set(s.userId, s.tier)
  }
  return map
}

/** Higher tier first; same tier keeps the original order. */
export function byPriority<T>(rows: T[], tierOf: (row: T) => PlanTier | null | undefined) {
  return rows
    .map((row, i) => ({ row, i, rank: TIER_RANK[tierOf(row) ?? "STARTER"] - (tierOf(row) ? 0 : 1) }))
    .sort((a, b) => b.rank - a.rank || a.i - b.i)
    .map((x) => x.row)
}

// ---------- Tracked benefits ----------

export type TrackedBenefit = { key: string; label: string; total: number }

const slugify = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")

/**
 * Reads Plan.trackedBenefits: lines like "Blood test × 4" (also "x 4", "*4"; no count = 1),
 * or {key, label, total} objects. Anything malformed is dropped.
 */
export function trackedBenefits(value: Prisma.JsonValue | null | undefined): TrackedBenefit[] {
  if (!Array.isArray(value)) return []
  const out: TrackedBenefit[] = []
  for (const b of value) {
    let o: Record<string, unknown>
    if (typeof b === "string") {
      const m = b.trim().match(/^(.*?)\s*(?:[x×*]\s*(\d+))?$/i)
      o = { label: m?.[1] ?? b, total: m?.[2] ?? 1 }
    } else if (b && typeof b === "object" && !Array.isArray(b)) o = b as Record<string, unknown>
    else continue
    const label = String(o.label ?? "").trim()
    const key = String(o.key ?? "").trim() || slugify(label)
    const total = Math.max(0, Math.floor(Number(o.total) || 0))
    if (key && label && total > 0 && !out.some((x) => x.key === key)) out.push({ key: key.slice(0, 40), label, total })
  }
  return out
}

/** What the client's running plan includes and how much of it they've used. */
export async function benefitStatus(sub: Pick<Subscription, "id" | "planId"> | null) {
  if (!sub?.planId) return []
  const [plan, uses] = await Promise.all([
    prisma.plan.findUnique({ where: { id: sub.planId }, select: { trackedBenefits: true } }),
    prisma.benefitUse.findMany({ where: { subscriptionId: sub.id }, orderBy: { usedOn: "asc" } }),
  ])
  return trackedBenefits(plan?.trackedBenefits).map((b) => {
    const mine = uses.filter((u) => u.key === b.key)
    return {
      ...b,
      used: mine.length,
      left: Math.max(0, b.total - mine.length),
      uses: mine.map((u) => ({ id: u.id, usedOn: dayString(u.usedOn), note: u.note })),
    }
  })
}

// ---------- Upgrades ----------

const DAY = 86_400_000

/**
 * What it costs to move from the running plan to a higher-tier one right now.
 * Credit = the unused share of the running plan's price, plus anything already paid for
 * plans queued after it (they're replaced too).
 */
export async function upgradeQuote(userId: number, target: Plan, now = new Date()) {
  const running = await runningSubscription(userId, now)
  if (!running) throw new HttpError(409, "There's no running plan to upgrade. Buy the plan instead.")
  if (TIER_RANK[target.tier] <= TIER_RANK[running.tier]) {
    throw new HttpError(409, "Upgrades go to a higher plan than the one you have.")
  }
  const queued = await prisma.subscription.findMany({
    where: { userId, status: "ACTIVE", startDate: { gt: now }, id: { not: running.id } },
  })
  let credit = 0
  if (running.endDate) {
    const total = Math.max(DAY, running.endDate.getTime() - running.startDate.getTime())
    const left = Math.max(0, running.endDate.getTime() - now.getTime())
    credit += Math.floor((running.price * left) / total)
  }
  credit += queued.reduce((sum, q) => sum + q.price, 0)
  credit = Math.min(credit, target.price - 1)
  if (credit < 0) credit = 0
  return {
    from: running,
    replaces: [running.id, ...queued.map((q) => q.id)],
    credit,
    amount: target.price - credit,
    daysLeft: running.endDate ? Math.max(0, Math.ceil((running.endDate.getTime() - now.getTime()) / DAY)) : null,
  }
}

/** Plans a client could upgrade to, with today's price after credit. */
export async function upgradeOptions(userId: number) {
  const running = await runningSubscription(userId)
  if (!running) return { current: null, options: [] }
  const plans = await prisma.plan.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] })
  const options = []
  for (const p of plans) {
    if (TIER_RANK[p.tier] <= TIER_RANK[running.tier]) continue
    const q = await upgradeQuote(userId, p)
    options.push({ planId: p.id, name: p.name, durationLabel: p.durationLabel, tier: p.tier, price: p.price, credit: q.credit, amount: q.amount })
  }
  return {
    current: { planName: running.planName, tier: running.tier, endDate: running.endDate },
    options,
  }
}
