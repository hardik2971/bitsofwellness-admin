import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAdmin, HttpError } from "@/lib/auth"
import { clientFor, parseDay, todayIST } from "@/lib/coaching"
import { prisma } from "@/lib/db"
import { benefitStatus, runningSubscription } from "@/lib/plan-tiers"
import { notifyUser } from "@/lib/push"
import { canUseClients } from "@/lib/roles"

const add = z.object({
  key: z.string().trim().min(1).max(40),
  usedOn: z.string().optional(),
  note: z.string().trim().max(255).default(""),
})

/** Ticks off one use of a tracked plan benefit (blood test done, scale shipped...). */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/admin/coach/clients/[id]/benefits">) => {
  const session = await assertAdmin(canUseClients)
  const client = await clientFor(session, Number((await ctx.params).id))
  const b = add.parse(await req.json())
  const sub = await runningSubscription(client.id)
  if (!sub) throw new HttpError(409, "The client has no running plan")
  const benefit = (await benefitStatus(sub)).find((x) => x.key === b.key)
  if (!benefit) throw new HttpError(400, "Their plan doesn't include that benefit")
  if (benefit.left <= 0) throw new HttpError(409, `${benefit.label}: all ${benefit.total} already used`)
  await prisma.benefitUse.create({
    data: {
      subscriptionId: sub.id,
      userId: client.id,
      key: b.key,
      note: b.note,
      usedOn: parseDay(b.usedOn || todayIST()),
      recordedById: session.adminId,
    },
  })
  const left = benefit.left - 1
  notifyUser(client.id, {
    title: `${benefit.label} recorded`,
    body: `${benefit.used + 1} of ${benefit.total} used${left ? `, ${left} left in your plan` : ""}.`,
    link: "benefits",
  })
  return Response.json({ benefits: await benefitStatus(sub) }, { status: 201 })
})

/** Undoes a mistaken entry: DELETE ?useId=123 */
export const DELETE = handle(async (req: Request, ctx: RouteContext<"/api/admin/coach/clients/[id]/benefits">) => {
  const session = await assertAdmin(canUseClients)
  const client = await clientFor(session, Number((await ctx.params).id))
  const useId = Number(new URL(req.url).searchParams.get("useId"))
  const done = await prisma.benefitUse.deleteMany({ where: { id: useId, userId: client.id } })
  if (!done.count) throw new HttpError(404, "Entry not found")
  const sub = await runningSubscription(client.id)
  return Response.json({ benefits: await benefitStatus(sub) })
})
