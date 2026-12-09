import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { sessionUser } from "@/lib/app-session"
import { planOut } from "@/lib/coaching"
import { prisma } from "@/lib/db"

export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  const user = await sessionUser(req)
  const plan = await prisma.dietPlan.findFirst({
    where: { userId: user.id, isActive: true },
    orderBy: { startsOn: "desc" },
    include: { createdBy: { select: { name: true } } },
  })
  return Response.json({ plan: plan ? planOut(plan) : null })
})
