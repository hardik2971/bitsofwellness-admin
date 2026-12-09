import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey, PHONE_RE, phoneSchemaMessage, upsertUserByPhone } from "@/lib/app-api"
import { callerPhone } from "@/lib/app-session"
import { intakeLead } from "@/lib/crm"
import { prisma } from "@/lib/db"

const body = z.object({
  phone: z.string().regex(PHONE_RE, phoneSchemaMessage),
  countryCode: z.string().max(6).default("+91"),
  profile: z
    .object({
      name: z.string().max(120).optional(),
      email: z.string().max(160).optional(),
      gender: z.string().max(20).optional(),
      dob: z.string().nullable().optional(),
      heightCm: z.number().min(0).max(300).optional(),
      weightKg: z.number().min(0).max(500).optional(),
      targetWeightKg: z.number().min(0).max(500).optional(),
      goal: z.string().max(60).optional(),
      activityLevel: z.string().max(60).optional(),
      dietPreference: z.string().max(60).optional(),
      healthConditions: z.array(z.string().max(60)).max(20).optional(),
    })
    .optional(),
})

/** Called on every login and whenever the profile changes. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const { phone: claimed, countryCode, profile } = body.parse(await req.json())
  const phone = await callerPhone(req, claimed)
  const data = {
    countryCode,
    lastLoginAt: new Date(),
    ...(profile ?? {}),
    ...(profile?.dob !== undefined ? { dob: profile.dob ? new Date(profile.dob) : null } : {}),
  }
  const user = await upsertUserByPhone(phone, data, data)
  // A brand-new app sign-up becomes a sales lead (once).
  if (Date.now() - user.createdAt.getTime() < 60_000) {
    try {
      if (!(await prisma.lead.count({ where: { OR: [{ userId: user.id }, { phone }] } }))) {
        await intakeLead({ phone, name: user.name, email: user.email, gender: user.gender, goal: user.goal, source: "APP", interest: "App sign-up", userId: user.id })
      }
    } catch (e) {
      console.error("lead intake failed", e)
    }
  }
  return Response.json({ id: user.id, isActive: user.isActive })
})
