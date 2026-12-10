import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAdmin, HttpError } from "@/lib/auth"
import { clientScope } from "@/lib/coaching"
import { prisma } from "@/lib/db"
import { notifyUser } from "@/lib/push"
import { canCoach, MEAL_LABELS, MEAL_RATING_LABELS, MEAL_RATINGS } from "@/lib/roles"

const body = z.object({
  feedback: z.string().trim().max(1000).default(""),
  rating: z.enum(MEAL_RATINGS).or(z.literal("")),
  // Sent when the coach accepts or corrects the calorie figure; left out, it stays as it is.
  calories: z.number().int().min(0).max(5000).optional(),
})

/** The coach's review of a logged meal. */
export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/admin/coach/meals/[id]">) => {
  const session = await assertAdmin(canCoach)
  const id = Number((await ctx.params).id)
  const meal = await prisma.mealLog.findFirst({ where: { id, user: await clientScope(session) } })
  if (!meal) throw new HttpError(404, "Meal not found")
  const input = body.parse(await req.json())
  if (!input.feedback && !input.rating) throw new HttpError(400, "Add a rating or a comment")
  await prisma.mealLog.update({
    where: { id },
    data: { feedback: input.feedback, rating: input.rating, calories: input.calories, reviewedById: session.adminId, reviewedAt: new Date() },
  })
  const verdict = [input.rating ? MEAL_RATING_LABELS[input.rating] : "", input.feedback].filter(Boolean).join(" · ")
  notifyUser(meal.userId, { title: `Your coach reviewed your ${(MEAL_LABELS[meal.meal] ?? "meal").toLowerCase()}`, body: verdict, link: "meals" })
  return Response.json({ ok: true })
})
