import { handle } from "@/lib/api"
import { absoluteUrl, assertAppKey } from "@/lib/app-api"
import { sessionUser } from "@/lib/app-session"
import { openRequestWhere } from "@/lib/coaching"
import { prisma } from "@/lib/db"

export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  const user = await sessionUser(req)
  const now = new Date()
  const [coach, sub, unreadMessages, openRequests] = await Promise.all([
    user.coachId
      ? prisma.admin.findUnique({ where: { id: user.coachId }, select: { name: true, coachProfile: true } })
      : null,
    prisma.subscription.findFirst({
      where: { userId: user.id, status: "ACTIVE", startDate: { lte: now }, OR: [{ endDate: null }, { endDate: { gt: now } }] },
      orderBy: { startDate: "desc" },
    }),
    prisma.chatMessage.count({ where: { userId: user.id, fromUser: false, readAt: null } }),
    prisma.request.count({ where: { userId: user.id, ...openRequestWhere } }),
  ])
  const profile = coach?.coachProfile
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
        }
      : null,
    unreadMessages,
    openRequests,
  })
})
