import type { NextRequest } from "next/server"
import { z } from "zod"

import { handle } from "@/lib/api"
import { absoluteUrl, assertAppKey } from "@/lib/app-api"
import { sessionUser } from "@/lib/app-session"
import { mealOut, parseDay, requireActivePlan, todayIST } from "@/lib/coaching"
import { prisma } from "@/lib/db"
import { MEAL_TYPES } from "@/lib/roles"

const include = { reviewedBy: { select: { name: true } } } as const

export const GET = handle(async (req: NextRequest) => {
  assertAppKey(req)
  const user = await sessionUser(req)
  const days = Math.min(90, Math.max(1, Number(req.nextUrl.searchParams.get("days") ?? 14) || 14))
  const since = new Date(parseDay(todayIST()).getTime() - (days - 1) * 86_400_000)
  const rows = await prisma.mealLog.findMany({
    where: { userId: user.id, day: { gte: since } },
    orderBy: [{ day: "desc" }, { createdAt: "desc" }],
    include,
  })
  return Response.json({ meals: rows.map((m) => mealOut(m, (u) => absoluteUrl(req, u))) })
})

const body = z.object({
  day: z.string(),
  meal: z.enum(MEAL_TYPES),
  description: z.string().trim().min(1, "Say what you ate").max(500),
  photoUrl: z.string().url().max(500).optional(),
  calories: z.number().int().min(0).max(5000).nullish(),
})

export const POST = handle(async (req: NextRequest) => {
  assertAppKey(req)
  const user = await sessionUser(req)
  await requireActivePlan(user.id)
  const input = body.parse(await req.json())
  const day = parseDay(input.day)
  const today = parseDay(todayIST())
  if (day > today) return Response.json({ error: "You can't log meals for a future day" }, { status: 400 })
  const m = await prisma.mealLog.create({
    data: {
      userId: user.id,
      day,
      meal: input.meal,
      description: input.description,
      photoUrl: input.photoUrl ?? "",
      calories: input.calories ?? null,
    },
    include,
  })
  return Response.json({ meal: mealOut(m, (u) => absoluteUrl(req, u)) }, { status: 201 })
})
