import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey, PHONE_RE, phoneSchemaMessage, userForPhone } from "@/lib/app-api"
import { callerPhone } from "@/lib/app-session"
import { prisma } from "@/lib/db"

const body = z.object({
  phone: z.string().regex(PHONE_RE, phoneSchemaMessage),
  score: z.number().int().min(0).max(100),
  label: z.string().trim().min(1).max(50),
  answers: z.array(z.object({ question: z.string().max(300), answer: z.string().max(300) })).max(30).default([]),
  source: z.enum(["APP", "WEBSITE"]).default("APP"),
})

/**
 * Health assessment result. Saved on the user (latest score) and filed as an
 * ASSESSMENT request so the team can follow up with the lead.
 */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const { phone: claimed, score, label, answers, source } = body.parse(await req.json())
  // The website's assessment is anonymous; the app's is tied to the signed-in user.
  const phone = await callerPhone(req, claimed, { publicForm: source === "WEBSITE" })
  const user = await userForPhone(phone)
  await prisma.appUser.update({
    where: { id: user.id },
    data: { assessmentScore: score, assessmentLabel: label, assessmentAt: new Date() },
  })
  const details = answers.map((a) => `${a.question} — ${a.answer}`).join("\n").slice(0, 1000)
  const r = await prisma.request.create({
    data: {
      userId: user.id,
      phone,
      name: user.name,
      email: user.email,
      type: "ASSESSMENT",
      subject: `${label} · health score ${score}`,
      details,
      source,
    },
  })
  return Response.json({ id: r.id }, { status: 201 })
})
