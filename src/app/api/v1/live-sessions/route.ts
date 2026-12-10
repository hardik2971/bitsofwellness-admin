import { handle } from "@/lib/api"
import { absoluteUrl, assertAppKey } from "@/lib/app-api"
import { optionalSessionUser } from "@/lib/app-session"
import { prisma } from "@/lib/db"
import { tierAtLeast, userTier } from "@/lib/plan-tiers"

const EARLY_JOIN_MS = 15 * 60_000

/** Upcoming and live sessions. The join link is only handed out when the person can actually join. */
export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  const user = await optionalSessionUser(req)
  const now = new Date()
  const rows = await prisma.liveSession.findMany({
    // Sessions run at most 6 hours, so anything that started earlier than that is over.
    where: { isActive: true, startsAt: { gte: new Date(now.getTime() - 6 * 3600_000) } },
    orderBy: { startsAt: "asc" },
    take: 50,
  })
  const tier = await userTier(user?.id)
  const member = tier !== null
  const elite = tierAtLeast(tier, "ELITE")

  const sessions = rows
    .map((s) => {
      const end = s.startsAt.getTime() + s.durationMins * 60_000
      const isLive = s.startsAt <= now && end > now.getTime()
      const open = s.startsAt.getTime() - EARLY_JOIN_MS <= now.getTime() && end > now.getTime()
      const allowed = (!s.membersOnly || member) && (!s.eliteOnly || elite)
      const canJoin = open && allowed
      return {
        id: s.id,
        title: s.title,
        description: s.description,
        hostName: s.hostName,
        image: absoluteUrl(req, s.image),
        startsAt: s.startsAt,
        durationMins: s.durationMins,
        membersOnly: s.membersOnly || s.eliteOnly,
        eliteOnly: s.eliteOnly,
        locked: !allowed,
        isLive,
        canJoin,
        joinUrl: canJoin ? s.joinUrl : null,
        end,
      }
    })
    .filter((s) => s.end > now.getTime())
    .map((s) => ({ ...s, end: undefined }))
  return Response.json({ sessions })
})
