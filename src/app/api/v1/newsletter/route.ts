import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { prisma } from "@/lib/db"

const body = z.object({
  email: z.email().max(191),
  source: z.enum(["APP", "WEBSITE"]).default("WEBSITE"),
})

/** Recipe newsletter sign-up. Signing up again re-activates an unsubscribed address. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const { email, source } = body.parse(await req.json())
  const normalized = email.toLowerCase()
  await prisma.newsletterSubscriber.upsert({
    where: { email: normalized },
    update: { isActive: true },
    create: { email: normalized, source },
  })
  return Response.json({ ok: true }, { status: 201 })
})
