import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { prisma } from "@/lib/db"

/** Free consultation call slots customers can book (no staff names are exposed). */
export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  const days = Number((await prisma.setting.findUnique({ where: { key: "sales.slotDays" } }))?.value) || 14
  const from = new Date(Date.now() + 60 * 60_000) // at least an hour's notice
  const to = new Date(Date.now() + days * 86_400_000)
  const slots = await prisma.callSlot.findMany({
    where: { leadId: null, startsAt: { gte: from, lte: to }, admin: { isActive: true } },
    orderBy: { startsAt: "asc" },
    select: { id: true, startsAt: true, durationMins: true },
    take: 300,
  })
  // Several people may offer the same time; customers only need one slot per time.
  const seen = new Set<number>()
  const unique = slots.filter((s) => !seen.has(s.startsAt.getTime()) && seen.add(s.startsAt.getTime()))
  return Response.json({ slots: unique })
})
