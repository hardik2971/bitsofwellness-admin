import bcrypt from "bcryptjs"
import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAdmin } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { ROLES } from "@/lib/roles"
import { adminSelect } from "@/lib/staff"

export const GET = handle(async () => {
  await assertAdmin("SUPER_ADMIN")
  return Response.json(await prisma.admin.findMany({ select: adminSelect, orderBy: { id: "asc" } }))
})

const body = z.object({
  name: z.string().trim().min(2),
  email: z.string().trim().email(),
  password: z.string().min(8, "must be at least 8 characters"),
  role: z.enum(ROLES),
  phone: z.string().trim().max(20).default(""),
  managerId: z.number().int().positive().nullable().default(null),
  receivesLeads: z.boolean().default(false),
  dailyLeadLimit: z.number().int().min(0).max(1000).default(0),
})

export const POST = handle(async (req: Request) => {
  await assertAdmin("SUPER_ADMIN")
  const { email, password, ...rest } = body.parse(await req.json())
  const admin = await prisma.admin.create({
    data: { ...rest, email: email.toLowerCase(), passwordHash: await bcrypt.hash(password, 12) },
    select: adminSelect,
  })
  return Response.json(admin, { status: 201 })
})
