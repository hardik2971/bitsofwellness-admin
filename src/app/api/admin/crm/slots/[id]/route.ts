import { handle } from "@/lib/api"
import { assertAdmin, HttpError } from "@/lib/auth"
import { logActivity } from "@/lib/crm"
import { prisma } from "@/lib/db"
import { canUseCrm, seesAllLeads } from "@/lib/roles"

/** Removes a slot. A booked slot is freed and the lead's timeline notes the cancellation. */
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/admin/crm/slots/[id]">) => {
  const me = await assertAdmin(canUseCrm)
  const slot = await prisma.callSlot.findUnique({ where: { id: Number((await ctx.params).id) } })
  if (!slot) throw new HttpError(404, "Slot not found")
  if (slot.adminId !== me.adminId && !seesAllLeads(me.role)) throw new HttpError(403, "That isn't your slot")
  await prisma.callSlot.delete({ where: { id: slot.id } })
  if (slot.leadId) {
    await logActivity(slot.leadId, me.adminId, "SLOT", "Booked call slot was cancelled; please call to reschedule")
    await prisma.lead.updateMany({ where: { id: slot.leadId, status: "CONSULTATION_BOOKED" }, data: { status: "FOLLOW_UP" } })
  }
  return Response.json({ ok: true })
})
