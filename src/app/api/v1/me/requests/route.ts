import type { Prisma } from "@prisma/client"
import { z } from "zod"

import { badRequest, handle } from "@/lib/api"
import { absoluteUrl, assertAppKey } from "@/lib/app-api"
import { sessionUser } from "@/lib/app-session"
import { openRequestWhere, parseDay, requestOut, requireActivePlan, todayIST } from "@/lib/coaching"
import { prisma } from "@/lib/db"
import { CLIENT_REQUEST_TYPES, REQUEST_TYPE_LABELS } from "@/lib/roles"

export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  const user = await sessionUser(req)
  const rows = await prisma.request.findMany({
    where: { userId: user.id, type: { in: [...CLIENT_REQUEST_TYPES] } },
    orderBy: { createdAt: "desc" },
    take: 100,
  })
  return Response.json({ requests: rows.map((r) => requestOut(r, (u) => absoluteUrl(req, u))) })
})

const body = z.object({
  type: z.enum(CLIENT_REQUEST_TYPES),
  subject: z.string().trim().max(150).default(""),
  details: z.string().trim().max(1000).default(""),
  attachmentUrl: z.string().url().max(500).optional(),
  weightKg: z.number().min(20).max(400).optional(),
  pauseFrom: z.string().optional(),
  pauseDays: z.number().int().min(1).max(30).optional(),
})

export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const user = await sessionUser(req)
  const input = body.parse(await req.json())
  // Support tickets are open to everyone; coaching requests come with a plan.
  if (input.type !== "SUPPORT") await requireActivePlan(user.id)
  let data: Prisma.InputJsonValue | undefined
  let subject = input.subject

  if (input.type === "WEIGHT_UPDATE") {
    if (!input.weightKg) badRequest("Enter your weight")
    data = { weightKg: input.weightKg }
    subject ||= `Weight update: ${input.weightKg} kg`
    await prisma.$transaction([
      prisma.weightLog.create({ data: { userId: user.id, kg: input.weightKg } }),
      prisma.appUser.update({ where: { id: user.id }, data: { weightKg: input.weightKg } }),
    ])
  }
  if (input.type === "PAUSE_PLAN") {
    if (!input.pauseFrom || !input.pauseDays) badRequest("Pick a start date and how many days to pause")
    if (parseDay(input.pauseFrom) < parseDay(todayIST())) badRequest("The pause can't start in the past")
    const now = new Date()
    const running = await prisma.subscription.count({
      where: { userId: user.id, status: "ACTIVE", OR: [{ endDate: null }, { endDate: { gt: now } }] },
    })
    if (!running) badRequest("You don't have a running plan to pause")
    const pending = await prisma.request.count({ where: { userId: user.id, type: "PAUSE_PLAN", ...openRequestWhere } })
    if (pending) badRequest("You already have a pause request waiting for your coach")
    data = { pauseFrom: input.pauseFrom, pauseDays: input.pauseDays }
    subject ||= `Pause for ${input.pauseDays} day${input.pauseDays > 1 ? "s" : ""} from ${input.pauseFrom}`
  }
  if (input.type === "MEDICAL_REPORT" && !input.attachmentUrl) badRequest("Attach your report")
  if (input.type === "SUPPORT" && !subject) badRequest("Tell us what you need help with")

  const r = await prisma.request.create({
    data: {
      userId: user.id,
      phone: user.phone,
      name: user.name,
      email: user.email,
      type: input.type,
      subject: subject || REQUEST_TYPE_LABELS[input.type],
      details: input.details,
      attachmentUrl: input.attachmentUrl ?? "",
      data,
      source: "APP",
      // Coaching requests go straight to the client's coach; support tickets wait in the support queue.
      assignedToId: input.type === "SUPPORT" ? null : user.coachId,
    },
  })
  return Response.json({ request: requestOut(r, (u) => absoluteUrl(req, u)) }, { status: 201 })
})
