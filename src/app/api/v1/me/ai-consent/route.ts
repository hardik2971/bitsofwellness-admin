import { Prisma } from "@prisma/client"
import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { sessionUser } from "@/lib/app-session"
import { prisma } from "@/lib/db"

const body = z.object({ agree: z.boolean() })

/** The client's own choice about AI help. Withdrawing it also deletes the saved AI results. */
export const PUT = handle(async (req: Request) => {
  assertAppKey(req)
  const user = await sessionUser(req)
  const { agree } = body.parse(await req.json())
  await prisma.$transaction([
    prisma.appUser.update({ where: { id: user.id }, data: { aiConsentAt: agree ? (user.aiConsentAt ?? new Date()) : null } }),
    ...(agree
      ? []
      : [
          prisma.mealLog.updateMany({ where: { userId: user.id }, data: { aiAnalysis: Prisma.DbNull } }),
          prisma.request.updateMany({ where: { userId: user.id }, data: { aiSummary: Prisma.DbNull } }),
        ]),
  ])
  return Response.json({ aiConsent: agree })
})
