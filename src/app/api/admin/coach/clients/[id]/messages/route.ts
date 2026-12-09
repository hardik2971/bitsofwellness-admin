import type { Prisma } from "@prisma/client"
import type { NextRequest } from "next/server"
import { z } from "zod"

import { badRequest, handle } from "@/lib/api"
import { assertAdmin } from "@/lib/auth"
import { clientFor } from "@/lib/coaching"
import { prisma } from "@/lib/db"
import { notifyUser } from "@/lib/push"
import { canUseClients } from "@/lib/roles"

const include = { sender: { select: { name: true } } } as const

const out = (m: Prisma.ChatMessageGetPayload<{ include: typeof include }>) => ({
  id: m.id,
  fromUser: m.fromUser,
  body: m.body,
  imageUrl: m.imageUrl,
  senderName: m.sender?.name ?? "",
  readAt: m.readAt,
  createdAt: m.createdAt,
})

/** The thread with a client (newer than ?after=id). Opening it marks the client's messages read. */
export const GET = handle(async (req: NextRequest, ctx: RouteContext<"/api/admin/coach/clients/[id]/messages">) => {
  const session = await assertAdmin(canUseClients)
  const client = await clientFor(session, Number((await ctx.params).id))
  const after = Number(req.nextUrl.searchParams.get("after") ?? 0) || 0
  const rows = after
    ? await prisma.chatMessage.findMany({ where: { userId: client.id, id: { gt: after } }, orderBy: { id: "asc" }, take: 200, include })
    : (await prisma.chatMessage.findMany({ where: { userId: client.id }, orderBy: { id: "desc" }, take: 200, include })).reverse()
  if (rows.some((m) => m.fromUser && !m.readAt)) {
    await prisma.chatMessage.updateMany({ where: { userId: client.id, fromUser: true, readAt: null }, data: { readAt: new Date() } })
  }
  return Response.json({ messages: rows.map(out) })
})

const body = z.object({
  body: z.string().trim().max(2000).default(""),
  imageUrl: z.string().max(500).optional(),
})

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/admin/coach/clients/[id]/messages">) => {
  const session = await assertAdmin(canUseClients)
  const client = await clientFor(session, Number((await ctx.params).id))
  const input = body.parse(await req.json())
  if (!input.body && !input.imageUrl) badRequest("Type a message or attach a photo")
  const m = await prisma.chatMessage.create({
    data: { userId: client.id, fromUser: false, senderId: session.adminId, body: input.body, imageUrl: input.imageUrl ?? "" },
    include,
  })
  notifyUser(client.id, { title: session.name, body: input.body || "📷 Sent you a photo", link: "chat" })
  return Response.json({ message: out(m) }, { status: 201 })
})
