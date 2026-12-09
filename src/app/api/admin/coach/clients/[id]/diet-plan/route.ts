import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAdmin } from "@/lib/auth"
import { clientFor, parseDay } from "@/lib/coaching"
import { prisma } from "@/lib/db"
import { notifyUser } from "@/lib/push"
import { canCoach } from "@/lib/roles"

const body = z.object({
  title: z.string().trim().min(1).max(120),
  notes: z.string().trim().max(5000).default(""),
  startsOn: z.string(),
  endsOn: z.string().nullish(),
  meals: z
    .array(z.object({ time: z.string().trim().max(20), name: z.string().trim().min(1).max(60), items: z.string().trim().min(1).max(1000) }))
    .min(1, "Add at least one meal")
    .max(15),
  notify: z.boolean().default(true),
})

/** Publishes a new diet plan; the client's previous plan is kept as history. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/admin/coach/clients/[id]/diet-plan">) => {
  const session = await assertAdmin(canCoach)
  const client = await clientFor(session, Number((await ctx.params).id))
  const input = body.parse(await req.json())
  const startsOn = parseDay(input.startsOn)
  const endsOn = input.endsOn ? parseDay(input.endsOn) : null
  if (endsOn && endsOn < startsOn) return Response.json({ error: "The plan can't end before it starts" }, { status: 400 })

  const [, plan] = await prisma.$transaction([
    prisma.dietPlan.updateMany({ where: { userId: client.id, isActive: true }, data: { isActive: false } }),
    prisma.dietPlan.create({
      data: { userId: client.id, createdById: session.adminId, title: input.title, notes: input.notes, meals: input.meals, startsOn, endsOn },
    }),
  ])
  if (input.notify) {
    await prisma.chatMessage.create({
      data: {
        userId: client.id,
        fromUser: false,
        senderId: session.adminId,
        body: `I've shared your new diet plan "${plan.title}". Open My Coach → Diet plan to see it.`,
      },
    })
  }
  notifyUser(client.id, { title: "Your diet plan is ready", body: `${session.name} shared "${plan.title}" with you.`, link: "plan" })
  return Response.json({ id: plan.id }, { status: 201 })
})
