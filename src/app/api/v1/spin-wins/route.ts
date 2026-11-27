import { z } from "zod"

import { badRequest, handle } from "@/lib/api"
import { assertAppKey, PHONE_RE, phoneSchemaMessage, userForPhone } from "@/lib/app-api"
import { prisma } from "@/lib/db"

const body = z.object({
  phone: z.string().regex(PHONE_RE, phoneSchemaMessage),
  label: z.string().trim().min(1).max(100),
  code: z.string().trim().min(1).max(40),
})

/** Records a spin-the-wheel prize so the team can apply it to the user's next order. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const { phone, label, code } = body.parse(await req.json())
  const user = await userForPhone(phone)
  // One prize per user per 24 hours: re-opening the wheel and spinning again returns the earlier win.
  const recent = await prisma.spinWin.findFirst({
    where: { phone, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
    orderBy: { createdAt: "desc" },
  })
  const win = recent ?? (await prisma.spinWin.create({ data: { userId: user.id, phone, label, code } }))
  return Response.json(
    { id: win.id, label: win.label, code: win.code, status: win.status, createdAt: win.createdAt, isNew: !recent },
    { status: recent ? 200 : 201 },
  )
})

/** The user's prizes, with the status the team set (issued / redeemed / expired). */
export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  const phone = new URL(req.url).searchParams.get("phone") ?? ""
  if (!PHONE_RE.test(phone)) badRequest(phoneSchemaMessage)
  const wins = await prisma.spinWin.findMany({ where: { phone }, orderBy: { createdAt: "desc" }, take: 50 })
  return Response.json(wins.map((w) => ({ id: w.id, label: w.label, code: w.code, status: w.status, createdAt: w.createdAt })))
})
