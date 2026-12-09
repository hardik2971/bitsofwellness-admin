import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey, PHONE_RE, phoneSchemaMessage, userForPhone } from "@/lib/app-api"
import { callerPhone } from "@/lib/app-session"
import { intakeLead } from "@/lib/crm"
import { prisma } from "@/lib/db"

const TYPES = ["CALLBACK", "WHATSAPP", "CONSULTATION", "LIVE_CLASS", "HEALTH_TEST", "ASSESSMENT"] as const
const INTEREST: Record<(typeof TYPES)[number], string> = {
  CALLBACK: "Call-back request",
  WHATSAPP: "WhatsApp chat",
  CONSULTATION: "Free consultation",
  LIVE_CLASS: "Live class",
  HEALTH_TEST: "Health test",
  ASSESSMENT: "Health assessment",
}

const body = z.object({
  phone: z.string().regex(PHONE_RE, phoneSchemaMessage),
  type: z.enum(TYPES),
  subject: z.string().max(200).default(""),
  // Extra fields sent by website forms.
  name: z.string().trim().max(100).optional(),
  email: z.union([z.email().max(191), z.literal("")]).optional(),
  details: z.string().trim().max(1000).optional(),
  city: z.string().trim().max(100).optional(),
  age: z.coerce.number().int().min(1).max(120).optional().catch(undefined),
  gender: z.string().trim().max(20).optional(),
  goal: z.string().trim().max(100).optional(),
  // A consultation call slot picked from GET /api/v1/slots.
  slotId: z.number().int().positive().optional(),
  source: z.enum(["APP", "WEBSITE"]).default("APP"),
})

/** Call-back / WhatsApp / consultation / live class / health test requests from the app and website. Each one also lands in the sales CRM as a lead. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const { phone: claimed, type, subject, name, email, details, source, city, age, gender, goal, slotId } = body.parse(await req.json())
  const phone = await callerPhone(req, claimed, { publicForm: true })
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

  let slot: { startsAt: Date } | null = null
  let slotTaken = false
  try {
    const lead = await intakeLead({
      phone,
      name: name || user.name,
      email: email || user.email,
      city,
      age,
      gender: gender || user.gender,
      goal: goal || user.goal,
      source,
      interest: subject || INTEREST[type],
      details,
      userId: user.id,
      requestId: r.id,
      slotId,
    })
    slot = lead.slot
    slotTaken = Boolean(slotId) && !lead.slot
  } catch (e) {
    // The request is saved either way; a CRM hiccup must not lose the customer's enquiry.
    console.error("lead intake failed", e)
  }
  return Response.json({ id: r.id, slot: slot ? { startsAt: slot.startsAt } : null, slotTaken }, { status: 201 })
})
