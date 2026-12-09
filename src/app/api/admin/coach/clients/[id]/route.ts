import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAdmin, HttpError } from "@/lib/auth"
import { assignableCoaches, assignCoach, clientFor } from "@/lib/coaching"
import { canUseClients } from "@/lib/roles"

const body = z.object({ coachId: z.number().int().positive().nullable() })

/** Gives the client to a coach (or none). */
export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/admin/coach/clients/[id]">) => {
  const session = await assertAdmin(canUseClients)
  const client = await clientFor(session, Number((await ctx.params).id))
  const { coachId } = body.parse(await req.json())
  if (coachId !== null) {
    const allowed = await assignableCoaches(session)
    if (!allowed.some((c) => c.id === coachId)) throw new HttpError(403, "You can't give clients to that person")
  }
  const user = await assignCoach(client.id, coachId)
  return Response.json({ coachId: user.coachId })
})
