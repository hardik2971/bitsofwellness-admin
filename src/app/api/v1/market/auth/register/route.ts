import { Prisma } from "@prisma/client"
import bcrypt from "bcryptjs"
import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { HttpError } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { customerToken, passwordSchema, publicCustomer, SESSION_LONG } from "@/lib/market"

const body = z.object({
  firstName: z.string().trim().min(2).max(50),
  lastName: z.string().trim().min(1).max(50),
  email: z.email().max(120),
  countryCode: z.string().regex(/^\+\d{1,4}$/),
  phone: z.string().regex(/^\d{6,15}$/),
  company: z.string().trim().max(100).default(""),
  country: z.string().trim().min(2).max(60),
  newsletter: z.boolean().default(false),
  password: passwordSchema,
})

export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const { password, email, ...rest } = body.parse(await req.json())
  const passwordHash = await bcrypt.hash(password, 12)
  try {
    const c = await prisma.marketCustomer.create({ data: { ...rest, email: email.toLowerCase(), passwordHash, lastLoginAt: new Date() } })
    const token = await customerToken({ id: c.id, passwordHash }, "session", SESSION_LONG)
    return Response.json({ user: publicCustomer(c), token, maxAge: SESSION_LONG }, { status: 201 })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new HttpError(409, "An account with this email already exists.")
    throw e
  }
})
