import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { HttpError } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { mailConfigured, sendMail } from "@/lib/mail"
import { customerToken, marketUrl } from "@/lib/market"

const body = z.object({ email: z.email().max(120) })

// At most one email a minute per address (per server instance).
const sent = new Map<string, number>()

/** Emails a link to set a new password. Says the same thing whether or not the account exists. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const email = body.parse(await req.json()).email.toLowerCase()
  if (!mailConfigured()) throw new HttpError(503, "Password emails aren't set up yet")
  const c = await prisma.marketCustomer.findUnique({ where: { email }, omit: { passwordHash: false } })
  if (c?.isActive && Date.now() - (sent.get(email) ?? 0) > 60_000) {
    sent.set(email, Date.now())
    const link = `${marketUrl()}/reset-password?token=${await customerToken(c, "reset", 3600)}`
    await sendMail({
      to: c.email,
      subject: "Set a new password for your BitesOfWellness account",
      text: `Hi ${c.firstName},\n\nUse this link to set a new password. It works for 1 hour:\n\n${link}\n\nIf you didn't ask for this, you can ignore this email.\n\nBitesOfWellness`,
    }).catch((e) => {
      sent.delete(email)
      console.error("password email failed", (e as Error).name)
      throw new HttpError(502, "We couldn't send the email. Please try again in a few minutes.")
    })
  }
  return Response.json({ ok: true })
})
