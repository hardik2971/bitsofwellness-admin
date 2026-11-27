import { z } from "zod"

import { badRequest, handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { prisma } from "@/lib/db"

const SLUG_RE = /^[a-z0-9-]{1,191}$/

const body = z.object({
  postSlug: z.string().regex(SLUG_RE, "invalid post"),
  name: z.string().trim().min(1).max(100),
  email: z.email().max(191),
  body: z.string().trim().min(2).max(3000),
})

/** New blog comment from the website. Held as PENDING until approved in the admin panel. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const data = body.parse(await req.json())
  const c = await prisma.blogComment.create({ data: { ...data, email: data.email.toLowerCase() } })
  return Response.json({ id: c.id, status: c.status }, { status: 201 })
})

/** Approved comments for one post. Emails are never returned. */
export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  const slug = new URL(req.url).searchParams.get("slug") ?? ""
  if (!SLUG_RE.test(slug)) badRequest("invalid post")
  const comments = await prisma.blogComment.findMany({
    where: { postSlug: slug, status: "APPROVED" },
    orderBy: { createdAt: "asc" },
    take: 200,
  })
  return Response.json(comments.map((c) => ({ id: c.id, name: c.name, body: c.body, createdAt: c.createdAt })))
})
