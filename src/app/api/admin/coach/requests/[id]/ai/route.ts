import { summariseReport } from "@/lib/ai"
import { handle } from "@/lib/api"
import { assertAdmin, HttpError } from "@/lib/auth"
import { requestScope } from "@/lib/coaching"
import { prisma } from "@/lib/db"
import { canCoach } from "@/lib/roles"

export const maxDuration = 300

/** AI summary of an attached medical report, for the coach only. */
export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/admin/coach/requests/[id]/ai">) => {
  const session = await assertAdmin(canCoach)
  const id = Number((await ctx.params).id)
  const r = await prisma.request.findFirst({ where: { AND: [{ id, type: "MEDICAL_REPORT" }, await requestScope(session)] } })
  if (!r) throw new HttpError(404, "Report not found")
  if (!r.userId || !r.attachmentUrl) throw new HttpError(400, "This request has no report attached")
  const summary = await summariseReport(session.adminId, r.userId, r.attachmentUrl)
  await prisma.request.updateMany({ where: { id, user: { aiConsentAt: { not: null } } }, data: { aiSummary: summary } })
  return Response.json({ summary })
})
