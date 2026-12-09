import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { sessionUser } from "@/lib/app-session"
import { prisma } from "@/lib/db"

const body = z.object({
  token: z.string().trim().min(20).max(255),
  platform: z.enum(["android", "ios"]).default("android"),
})

/** Registers this install for push. A token that moved to another account (re-login) follows it. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const user = await sessionUser(req)
  const { token, platform } = body.parse(await req.json())
  await prisma.pushToken.upsert({
    where: { token },
    update: { userId: user.id, platform, lastSeenAt: new Date() },
    create: { token, platform, userId: user.id },
  })
  return Response.json({ ok: true })
})

export const DELETE = handle(async (req: Request) => {
  assertAppKey(req)
  const user = await sessionUser(req)
  const { token } = body.pick({ token: true }).parse(await req.json())
  await prisma.pushToken.deleteMany({ where: { token, userId: user.id } })
  return Response.json({ ok: true })
})
