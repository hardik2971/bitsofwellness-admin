import type { NextRequest } from "next/server"
import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAdmin, HttpError } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { canUseCrm, seesAllLeads } from "@/lib/roles"

/** Upcoming call slots: your own, or anyone's for super admin / front desk (?adminId=, or "all"). */
export const GET = handle(async (req: NextRequest) => {
  const me = await assertAdmin(canUseCrm)
  const who = req.nextUrl.searchParams.get("adminId")
  const adminFilter = seesAllLeads(me.role) ? (who === "all" ? {} : { adminId: Number(who) || me.adminId }) : { adminId: me.adminId }
  const slots = await prisma.callSlot.findMany({
    where: { ...adminFilter, startsAt: { gte: new Date(Date.now() - 12 * 3_600_000) } },
    orderBy: { startsAt: "asc" },
    take: 500,
    include: { admin: { select: { name: true } }, lead: { select: { id: true, name: true, phone: true } } },
  })
  return Response.json(slots)
})

const body = z.object({
  adminId: z.number().int().positive().optional(),
  starts: z.array(z.iso.datetime({ offset: true })).min(1).max(200),
  durationMins: z.number().int().min(10).max(240).default(30),
  note: z.string().trim().max(190).default(""),
})

/** Opens slots. The browser turns "Mon 10:00–13:00 every 30 min" into the list of start times. */
export const POST = handle(async (req: Request) => {
  const me = await assertAdmin(canUseCrm)
  const { adminId, starts, durationMins, note } = body.parse(await req.json())
  const owner = adminId ?? me.adminId
  if (owner !== me.adminId && !seesAllLeads(me.role)) throw new HttpError(403, "You can only open your own slots")
  const now = Date.now()
  const data = starts.map((s) => new Date(s)).filter((d) => d.getTime() > now).map((startsAt) => ({ adminId: owner, startsAt, durationMins, note }))
  const { count } = await prisma.callSlot.createMany({ data, skipDuplicates: true })
  return Response.json({ created: count, skipped: starts.length - count }, { status: 201 })
})
