import { handle } from "@/lib/api"
import { absoluteUrl, assertAppKey } from "@/lib/app-api"
import { sessionUser } from "@/lib/app-session"
import { openRequestWhere } from "@/lib/coaching"
import { prisma } from "@/lib/db"
import { benefitStatus, runningSubscription, TIER_LABELS, TIER_RANK } from "@/lib/plan-tiers"

export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  const user = await sessionUser(req)
  const now = new Date()
  const [coach, sub, unreadMessages, openRequests] = await Promise.all([
    user.coachId
      ? prisma.admin.findUnique({ where: { id: user.coachId }, select: { name: true, coachProfile: true } })
      : null,
    runningSubscription(user.id, now),
    prisma.chatMessage.count({ where: { userId: user.id, fromUser: false, readAt: null } }),
    prisma.request.count({ where: { userId: user.id, ...openRequestWhere } }),
  ])
  const profile = coach?.coachProfile
  const [benefits, higher] = sub
    ? await Promise.all([benefitStatus(sub), prisma.plan.count({ where: { isActive: true, tier: { in: (["CORE", "ELITE"] as const).filter((t) => TIER_RANK[t] > TIER_RANK[sub.tier]) } } })])
    : [[], 0]
  return Response.json({
    coach: coach
      ? {
          name: profile?.name || coach.name,
          title: profile?.title ?? "Your nutrition coach",
          image: absoluteUrl(req, profile?.image ?? ""),
          bio: profile?.bio ?? "",
          years: profile?.years ?? 0,
        }
      : null,
    subscription: sub
      ? {
          planName: sub.planName,
          startDate: sub.startDate,
          endDate: sub.endDate,
          pausedUntil: sub.pausedUntil && sub.pausedUntil > now ? sub.pausedUntil : null,
          tier: sub.tier,
          tierLabel: TIER_LABELS[sub.tier],
          priority: sub.tier !== "STARTER",
          benefits,
          canUpgrade: higher > 0,
        }
      : null,
    aiConsent: Boolean(user.aiConsentAt),
    unreadMessages,
    openRequests,
  })
})
