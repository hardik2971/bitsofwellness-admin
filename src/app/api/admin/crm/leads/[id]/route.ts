import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAdmin, HttpError } from "@/lib/auth"
import { assignableStaff, assignLead, bookSlot, leadFor, logActivity, nextInRotation } from "@/lib/crm"
import { prisma } from "@/lib/db"
import { canUseCrm, LEAD_STATUS_LABELS, LEAD_STATUSES } from "@/lib/roles"

type Ctx = RouteContext<"/api/admin/crm/leads/[id]">

const body = z.object({
  name: z.string().trim().max(100).optional(),
  email: z.union([z.email().max(191), z.literal("")]).optional(),
  city: z.string().trim().max(100).optional(),
  age: z.number().int().min(1).max(120).nullable().optional(),
  gender: z.string().trim().max(20).optional(),
  goal: z.string().trim().max(100).optional(),
  status: z.enum(LEAD_STATUSES).optional(),
  followUpAt: z.iso.datetime({ offset: true }).nullable().optional(),
  dealValue: z.number().int().min(0).max(10_000_000).optional(),
  lostReason: z.string().trim().max(190).optional(),
  note: z.string().trim().max(1000).optional(),
  // CALL / WHATSAPP: something the person did, recorded on the timeline.
  log: z.object({ kind: z.enum(["CALL", "WHATSAPP"]), text: z.string().trim().min(1).max(1000) }).optional(),
  assignTo: z.number().int().positive().nullable().optional(),
  action: z.enum(["accept", "revert"]).optional(),
  // Book (or move) the consultation call into a free slot.
  slotId: z.number().int().positive().optional(),
})

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const me = await assertAdmin(canUseCrm)
  const lead = await leadFor(me, Number((await ctx.params).id))
  const { note, log, assignTo, action, status, followUpAt, slotId, ...fields } = body.parse(await req.json())

  if (action) {
    if (lead.assignedToId !== me.adminId) throw new HttpError(403, "Only the person this lead is assigned to can do that")
    if (action === "accept") {
      await prisma.lead.update({ where: { id: lead.id }, data: { assignStatus: "ACCEPTED" } })
      await logActivity(lead.id, me.adminId, "ASSIGN", `${me.name} accepted the lead`)
    } else {
      const next = await nextInRotation(me.adminId)
      await assignLead(lead.id, next?.id ?? null, me.adminId, `${me.name} handed it back${note ? `: ${note}` : ""}`)
    }
  }

  if (assignTo !== undefined && assignTo !== lead.assignedToId) {
    if (assignTo !== null) {
      const allowed = await assignableStaff(me)
      if (!allowed.some((s) => s.id === assignTo)) throw new HttpError(403, "You can't assign leads to that person")
    } else if (me.role !== "SUPER_ADMIN" && me.role !== "FRONT_DESK") {
      throw new HttpError(403, "Only super admins and front desk can unassign leads")
    }
    await assignLead(lead.id, assignTo, me.adminId)
  }

  const data: Record<string, unknown> = { ...fields }
  if (followUpAt !== undefined) data.followUpAt = followUpAt ? new Date(followUpAt) : null
  if (status && status !== lead.status) {
    data.status = status
    data.convertedAt = status === "CONVERTED" ? new Date() : null
    if (status === "CONVERTED" && lead.assignStatus === "PENDING" && lead.assignedToId === me.adminId) data.assignStatus = "ACCEPTED"
    const why = status === "LOST" && fields.lostReason ? ` (${fields.lostReason})` : ""
    await logActivity(lead.id, me.adminId, "STATUS", `Status: ${LEAD_STATUS_LABELS[lead.status]} → ${LEAD_STATUS_LABELS[status]}${why}`)
  }
  if (followUpAt !== undefined && followUpAt) {
    await logActivity(lead.id, me.adminId, "STATUS", `Follow-up set for ${new Date(followUpAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}`)
  }
  if (slotId) {
    const old = await prisma.callSlot.findUnique({ where: { leadId: lead.id } })
    if (old?.id !== slotId) {
      if (old) await prisma.callSlot.update({ where: { id: old.id }, data: { leadId: null } })
      const booked = await bookSlot(slotId, lead.id, me.adminId)
      if (!booked) {
        if (old) await prisma.callSlot.update({ where: { id: old.id }, data: { leadId: lead.id } })
        throw new HttpError(409, "That slot was just taken. Pick another one.")
      }
      delete data.status // booking sets "Consultation booked"
    }
  }
  if (Object.keys(data).length) await prisma.lead.update({ where: { id: lead.id }, data })
  if (note && action !== "revert") await logActivity(lead.id, me.adminId, "NOTE", note)
  if (log) await logActivity(lead.id, me.adminId, log.kind, log.text)

  return Response.json({ ok: true })
})

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  await assertAdmin("SUPER_ADMIN")
  await prisma.lead.delete({ where: { id: Number((await ctx.params).id) } })
  return Response.json({ ok: true })
})
