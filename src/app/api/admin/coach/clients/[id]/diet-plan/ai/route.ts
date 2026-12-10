import { z } from "zod"

import { draftDietPlan } from "@/lib/ai"
import { handle } from "@/lib/api"
import { assertAdmin } from "@/lib/auth"
import { clientFor } from "@/lib/coaching"
import { canCoach } from "@/lib/roles"

export const maxDuration = 300

const body = z.object({ instructions: z.string().trim().max(1000).default("") })

/** Drafts a 7-day plan into the editor. Nothing is saved or shared until the coach publishes it. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/admin/coach/clients/[id]/diet-plan/ai">) => {
  const session = await assertAdmin(canCoach)
  const client = await clientFor(session, Number((await ctx.params).id))
  const { instructions } = body.parse(await req.json())
  return Response.json({ draft: await draftDietPlan(session.adminId, client, instructions) })
})
