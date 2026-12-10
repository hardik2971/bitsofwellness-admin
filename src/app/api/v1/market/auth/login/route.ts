import bcrypt from "bcryptjs"
import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { HttpError } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { customerToken, publicCustomer, SESSION_LONG, SESSION_SHORT } from "@/lib/market"

const body = z.object({ email: z.string().trim().max(120), password: z.string().min(1).max(200), remember: z.boolean().default(false) })

const MAX_FAILURES = 8
const LOCK_MS = 15 * 60_000
// Compared against when the email is unknown, so both cases take the same time.
let nobody: string | undefined

export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const { email, password, remember } = body.parse(await req.json())
  const c = await prisma.marketCustomer.findUnique({ where: { email: email.toLowerCase() }, omit: { passwordHash: false } })
  if (c?.lockedUntil && c.lockedUntil > new Date()) throw new HttpError(429, "Too many wrong passwords. Please try again in 15 minutes.")

  const ok = await bcrypt.compare(password, c?.passwordHash ?? (nobody ??= await bcrypt.hash("no-such-customer", 12)))
  if (!c || !ok || !c.isActive) {
    if (c && !ok) {
      const { failedLogins } = await prisma.marketCustomer.update({ where: { id: c.id }, data: { failedLogins: { increment: 1 } } })
      if (failedLogins >= MAX_FAILURES) {
        await prisma.marketCustomer.update({ where: { id: c.id }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } })
      }
    }
    throw new HttpError(401, "Incorrect email or password.")
  }
  await prisma.marketCustomer.update({ where: { id: c.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } })
  const maxAge = remember ? SESSION_LONG : SESSION_SHORT
  return Response.json({ user: publicCustomer(c), token: await customerToken(c, "session", maxAge), maxAge })
})
