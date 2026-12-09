import type { NextRequest } from "next/server"
import { z } from "zod"

import { badRequest, handle } from "@/lib/api"
import { absoluteUrl, assertAppKey } from "@/lib/app-api"
import { sessionUser } from "@/lib/app-session"
import { messageOut } from "@/lib/coaching"
import { prisma } from "@/lib/db"

const include = { sender: { select: { name: true } } } as const

export const GET = handle(async (req: NextRequest) => {
  assertAppKey(req)
  const user = await sessionUser(req)
  const after = Number(req.nextUrl.searchParams.get("after") ?? 0) || 0
  const rows = after
    ? await prisma.chatMessage.findMany({ where: { userId: user.id, id: { gt: after } }, orderBy: { id: "asc" }, take: 200, include })
    : (await prisma.chatMessage.findMany({ where: { userId: user.id }, orderBy: { id: "desc" }, take: 200, include })).reverse()
  if (rows.some((m) => !m.fromUser && !m.readAt)) {
    await prisma.chatMessage.updateMany({ where: { userId: user.id, fromUser: false, readAt: null }, data: { readAt: new Date() } })
  }
  return Response.json({ messages: rows.map((m) => messageOut(m, (u) => absoluteUrl(req, u))) })
})

const body = z.object({
  body: z.string().trim().max(2000).default(""),
  imageUrl: z.string().url().max(500).optional(),
})

export const POST = handle(async (req: NextRequest) => {
  assertAppKey(req)
  const user = await sessionUser(req)
  const input = body.parse(await req.json())
  if (!input.body && !input.imageUrl) badRequest("Type a message or attach a photo")
  const m = await prisma.chatMessage.create({
    data: { userId: user.id, fromUser: true, body: input.body, imageUrl: input.imageUrl ?? "" },
    include,
  })
  return Response.json({ message: messageOut(m, (u) => absoluteUrl(req, u)) }, { status: 201 })
})
