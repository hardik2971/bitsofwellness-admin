import type { Prisma } from "@prisma/client"
import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAdmin, HttpError } from "@/lib/auth"
import { applyPause, requestScope } from "@/lib/coaching"
import { prisma } from "@/lib/db"
import { notifyUser } from "@/lib/push"
import { canUseClients, LEAD_ROLES, REQUEST_TYPE_LABELS } from "@/lib/roles"

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("assign"), assignedToId: z.number().int().positive().nullable() }),
  z.object({ action: z.literal("status"), status: z.enum(["NEW", "IN_PROGRESS", "CLOSED"]) }),
  z.object({ action: z.literal("reply"), reply: z.string().trim().min(1).max(1000), close: z.boolean().default(false) }),
  z.object({ action: z.literal("approve"), reply: z.string().trim().max(1000).default("") }),
  z.object({ action: z.literal("reject"), reply: z.string().trim().min(1, "Tell the client why").max(1000) }),
  z.object({ action: z.literal("note"), note: z.string().max(5000) }),
])

/** Works a client request or support ticket. Replies are shown to the client in the app. */
export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/admin/coach/requests/[id]">) => {
  const session = await assertAdmin(canUseClients)
  const id = Number((await ctx.params).id)
  const r = await prisma.request.findFirst({ where: { AND: [{ id }, await requestScope(session)] } })
  if (!r) throw new HttpError(404, "Request not found")
  const input = body.parse(await req.json())
  const data: Prisma.RequestUpdateInput = {}

  switch (input.action) {
    case "assign": {
      if (input.assignedToId) {
        const to = await prisma.admin.findFirst({ where: { id: input.assignedToId, isActive: true, role: { in: LEAD_ROLES } } })
        if (!to) throw new HttpError(400, "Pick an active staff member")
      }
      data.assignedTo = input.assignedToId ? { connect: { id: input.assignedToId } } : { disconnect: true }
      if (r.status === "NEW" && input.assignedToId) data.status = "IN_PROGRESS"
      break
    }
    case "status":
      data.status = input.status
      data.resolvedAt = input.status === "CLOSED" ? new Date() : null
      break
    case "reply":
      data.reply = input.reply
      data.status = input.close ? "CLOSED" : "IN_PROGRESS"
      if (input.close) data.resolvedAt = new Date()
      break
    case "approve": {
      if (r.type !== "PAUSE_PLAN" && r.type !== "WEIGHT_UPDATE" && r.type !== "MEDICAL_REPORT") {
        throw new HttpError(400, "Only pause, weight and report requests are approved")
      }
      let reply = input.reply
      if (r.type === "PAUSE_PLAN") {
        const p = await applyPause(r)
        const fmt = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })
        reply ||= `Your plan is paused from ${fmt(p.from)} for ${p.days} day${p.days > 1 ? "s" : ""}. We've added those days to the end of your plan.`
      }
      data.status = "APPROVED"
      data.reply = reply || "Noted by your coach. Thank you!"
      data.resolvedAt = new Date()
      break
    }
    case "reject":
      data.status = "REJECTED"
      data.reply = input.reply
      data.resolvedAt = new Date()
      break
    case "note":
      data.note = input.note
      break
  }
  if (!r.assignedToId && input.action !== "assign" && input.action !== "note") data.assignedTo = { connect: { id: session.adminId } }
  await prisma.request.update({ where: { id }, data })
  if (typeof data.reply === "string" && data.reply) {
    const what = (REQUEST_TYPE_LABELS[r.type] ?? "request").toLowerCase()
    const title = data.status === "APPROVED" ? `Your ${what} was approved` : data.status === "REJECTED" ? `Update on your ${what}` : `Reply to your ${what}`
    notifyUser(r.userId, { title, body: data.reply, link: "requests" })
  }
  return Response.json({ ok: true })
})
