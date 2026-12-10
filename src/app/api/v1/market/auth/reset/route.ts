import bcrypt from "bcryptjs"
import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { HttpError } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { customerFromToken, passwordSchema } from "@/lib/market"

const body = z.object({ token: z.string().max(1000), password: passwordSchema })
const USED = "This link has expired or was already used. Please ask for a new one."

/** Sets a new password from an emailed link. The link stops working once used. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const { token, password } = body.parse(await req.json())
  const c = await customerFromToken(token, "reset")
  if (!c) throw new HttpError(400, USED)
  const { count } = await prisma.marketCustomer.updateMany({
    where: { id: c.id, passwordHash: c.passwordHash },
    data: { passwordHash: await bcrypt.hash(password, 12), failedLogins: 0, lockedUntil: null },
  })
  if (!count) throw new HttpError(400, USED)
  return Response.json({ ok: true })
})
