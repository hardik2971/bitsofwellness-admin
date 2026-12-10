import { analyseMeal } from "@/lib/ai"
import { handle } from "@/lib/api"
import { assertAdmin, HttpError } from "@/lib/auth"
import { clientScope } from "@/lib/coaching"
import { prisma } from "@/lib/db"
import { canCoach } from "@/lib/roles"

export const maxDuration = 300

/** AI estimate of a logged meal, for the coach to check. The client sees nothing until the coach sends feedback. */
export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/admin/coach/meals/[id]/ai">) => {
  const session = await assertAdmin(canCoach)
  const id = Number((await ctx.params).id)
  const meal = await prisma.mealLog.findFirst({ where: { id, user: await clientScope(session) }, include: { user: true } })
  if (!meal) throw new HttpError(404, "Meal not found")
  const analysis = await analyseMeal(session.adminId, meal.user, meal)
  // Saved only if consent still stands (it may have been withdrawn while the AI was working).
  await prisma.mealLog.updateMany({ where: { id, user: { aiConsentAt: { not: null } } }, data: { aiAnalysis: analysis } })
  return Response.json({ analysis })
})
