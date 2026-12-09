import type { Prisma } from "@prisma/client"
import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAdmin, HttpError } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { pushConfigured, pushToTopic, pushToUsers } from "@/lib/push"
import { canSendPush, PUSH_LINKS } from "@/lib/roles"

export const maxDuration = 60

const body = z.object({
  title: z.string().trim().min(2).max(100),
  body: z.string().trim().min(2).max(500),
  audience: z.enum(["all", "members", "expired", "phone"]),
  phone: z.string().trim().max(15).optional(),
  link: z.enum(PUSH_LINKS).or(z.literal("")),
  id: z.string().trim().max(20).optional(),
  saveInApp: z.boolean().default(false),
})

// In-app notification types (they decide the icon in the app's notifications list).
const IN_APP_TYPE: Record<string, string> = { chat: "coach", plan: "plan", meals: "plan", pro: "offer", store: "offer" }

/** Sends a push notification to a group of app users (and optionally keeps it in the app's notifications list). */
export const POST = handle(async (req: Request) => {
  const session = await assertAdmin(canSendPush)
  if (!pushConfigured()) throw new HttpError(503, "Push isn't set up yet: add FIREBASE_SERVICE_ACCOUNT to the admin's environment")
  const input = body.parse(await req.json())
  const message = { title: input.title, body: input.body, link: input.link, id: input.id }
  const now = new Date()
  const activePlan: Prisma.SubscriptionWhereInput = { status: "ACTIVE", startDate: { lte: now }, OR: [{ endDate: null }, { endDate: { gt: now } }] }

  let result: { sent: number; failed: number }
  if (input.audience === "all") {
    result = await pushToTopic("all", message).catch((e: Error) => {
      throw new HttpError(502, e.message)
    })
  } else {
    let where: Prisma.AppUserWhereInput
    if (input.audience === "members") where = { subscriptions: { some: activePlan } }
    else if (input.audience === "expired") where = { subscriptions: { some: {}, none: activePlan } }
    else {
      const phone = (input.phone ?? "").replace(/\D/g, "").slice(-10)
      if (phone.length < 6) throw new HttpError(400, "Enter the client's phone number")
      where = { phone: { endsWith: phone } }
    }
    const users = await prisma.appUser.findMany({ where: { AND: [where, { pushTokens: { some: {} } }] }, select: { id: true }, take: 20000 })
    if (!users.length) throw new HttpError(400, "No one in that group has notifications turned on yet")
    result = await pushToUsers(users.map((u) => u.id), message)
  }

  if (input.saveInApp) {
    await prisma.notification.create({ data: { type: IN_APP_TYPE[input.link] ?? "tip", title: input.title, body: input.body } })
  }
  await prisma.pushCampaign.create({
    data: { title: input.title, body: input.body, audience: input.audience === "phone" ? `phone ${input.phone}` : input.audience, link: input.link, sent: result.sent, failed: result.failed, createdById: session.adminId },
  })
  return Response.json(result)
})
