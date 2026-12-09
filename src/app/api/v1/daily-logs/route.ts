import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey, PHONE_RE, phoneSchemaMessage, userForPhone } from "@/lib/app-api"
import { callerPhone } from "@/lib/app-session"
import { prisma } from "@/lib/db"

const body = z.object({
  phone: z.string().regex(PHONE_RE, phoneSchemaMessage),
  /** The user's local calendar day, YYYY-MM-DD. */
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "day must be YYYY-MM-DD"),
  waterMl: z.number().int().min(0).max(10000),
  steps: z.number().int().min(0).max(200000),
})

/** Water and steps for one day. The app sends the day's running totals, so this overwrites. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const { phone: claimed, day, waterMl, steps } = body.parse(await req.json())
  const phone = await callerPhone(req, claimed)
  const user = await userForPhone(phone)
  const date = new Date(`${day}T00:00:00.000Z`)
  await prisma.dailyLog.upsert({
    where: { userId_day: { userId: user.id, day: date } },
    update: { waterMl, steps },
    create: { userId: user.id, day: date, waterMl, steps },
  })
  return Response.json({ ok: true })
})
