import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { prisma } from "@/lib/db"

const body = z
  .object({
    name: z.string().trim().min(1).max(100),
    phone: z.string().trim().max(20).default(""),
    email: z.union([z.email().max(191), z.literal("")]).default(""),
    subject: z.string().trim().max(150).default(""),
    message: z.string().trim().min(5).max(3000),
    source: z.enum(["WEBSITE", "MARKETPLACE"]).default("WEBSITE"),
  })
  .refine((b) => b.phone || b.email, { message: "Give a phone number or an email address" })

/** Message from the website's or marketplace's Contact page. Shows in the admin under Website → Contact Messages. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const data = body.parse(await req.json())
  const m = await prisma.contactMessage.create({ data: { ...data, email: data.email.toLowerCase() } })
  return Response.json({ id: m.id }, { status: 201 })
})
