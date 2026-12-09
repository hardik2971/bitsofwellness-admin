import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { prisma } from "@/lib/db"

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/v1/videos/[id]/view">) => {
  assertAppKey(req)
  const id = Number((await ctx.params).id)
  if (Number.isInteger(id)) await prisma.video.updateMany({ where: { id, isActive: true }, data: { views: { increment: 1 } } })
  return Response.json({ ok: true })
})
