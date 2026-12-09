import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAdmin } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { canCoach } from "@/lib/roles"

const body = z.object({
  name: z.string().trim().min(2).max(80),
  title: z.string().trim().min(2).max(120),
  bio: z.string().trim().max(3000),
  image: z.string().trim().max(500),
  years: z.number().int().min(0).max(60),
  credentials: z.string().trim().max(300),
})

/**
 * A coach edits their own profile. Their clients see it in My Coach right away; a new profile
 * joins the app's experts list and the website only when a super admin turns it on (Content → Dietitians).
 */
export const PUT = handle(async (req: Request) => {
  const session = await assertAdmin(canCoach)
  const input = body.parse(await req.json())
  const existing = await prisma.dietitian.findUnique({ where: { adminId: session.adminId } })
  const profile = existing
    ? await prisma.dietitian.update({ where: { id: existing.id }, data: input })
    : await prisma.dietitian.create({ data: { ...input, adminId: session.adminId, showOnWebsite: false, isActive: false } })
  return Response.json({ id: profile.id })
})
