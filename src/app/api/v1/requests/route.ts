import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey, PHONE_RE, phoneSchemaMessage, userForPhone } from "@/lib/app-api"
import { prisma } from "@/lib/db"

const body = z.object({
  phone: z.string().regex(PHONE_RE, phoneSchemaMessage),
  type: z.enum(["CALLBACK", "WHATSAPP", "CONSULTATION", "LIVE_CLASS", "HEALTH_TEST", "ASSESSMENT"]),
  subject: z.string().max(200).default(""),
  // Extra fields sent by website forms.
  name: z.string().trim().max(100).optional(),
  email: z.union([z.email().max(191), z.literal("")]).optional(),
  details: z.string().trim().max(1000).optional(),
  source: z.enum(["APP", "WEBSITE"]).default("APP"),
})

/** Call-back / WhatsApp / consultation / live class / health test requests from the app and website. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const { phone, type, subject, name, email, details, source } = body.parse(await req.json())
  let user = await userForPhone(phone)
  if ((name && !user.name) || (email && !user.email)) {
    user = await prisma.appUser.update({
      where: { id: user.id },
      data: { ...(name && !user.name ? { name } : {}), ...(email && !user.email ? { email } : {}) },
    })
  }
  const r = await prisma.request.create({
    data: { userId: user.id, phone, name: name || user.name, email: email || user.email, type, subject, details: details ?? "", source },
  })
  return Response.json({ id: r.id }, { status: 201 })
})
