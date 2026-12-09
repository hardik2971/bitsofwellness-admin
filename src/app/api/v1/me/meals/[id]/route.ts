import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { sessionUser } from "@/lib/app-session"
import { HttpError } from "@/lib/auth"
import { prisma } from "@/lib/db"

export const DELETE = handle(async (req: Request, ctx: RouteContext<"/api/v1/me/meals/[id]">) => {
  assertAppKey(req)
  const user = await sessionUser(req)
  const id = Number((await ctx.params).id)
  const meal = await prisma.mealLog.findFirst({ where: { id, userId: user.id } })
  if (!meal) throw new HttpError(404, "Meal not found")
  if (meal.reviewedAt) throw new HttpError(409, "Your coach has already reviewed this meal")
  await prisma.mealLog.delete({ where: { id } })
  return Response.json({ ok: true })
})
