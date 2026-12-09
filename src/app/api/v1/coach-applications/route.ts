import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey, PHONE_RE, phoneSchemaMessage } from "@/lib/app-api"
import { prisma } from "@/lib/db"

const body = z.object({
  name: z.string().trim().min(1).max(100),
  phone: z.string().regex(PHONE_RE, phoneSchemaMessage),
  email: z.union([z.email().max(191), z.literal("")]).default(""),
  city: z.string().trim().max(100).default(""),
  qualification: z.string().trim().min(2).max(150),
  experienceYears: z.number().int().min(0).max(60).default(0),
  specialization: z.string().trim().max(150).default(""),
  message: z.string().trim().max(3000).optional(),
})

/** "Join as a coach" application from the website. Reviewed in the admin under Coach Applications. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const data = body.parse(await req.json())
  const a = await prisma.coachApplication.create({ data: { ...data, email: data.email.toLowerCase() } })
  return Response.json({ id: a.id }, { status: 201 })
})
