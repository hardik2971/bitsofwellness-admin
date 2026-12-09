import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAdmin, HttpError } from "@/lib/auth"
import { assignableStaff, intakeLead } from "@/lib/crm"
import { canUseCrm, LEAD_SOURCES } from "@/lib/roles"

const body = z.object({
  name: z.string().trim().min(1, "is required").max(100),
  phone: z.string().transform((v) => v.replace(/\D/g, "")).pipe(z.string().regex(/^\d{6,15}$/, "must be 6-15 digits")),
  email: z.union([z.email().max(191), z.literal("")]).default(""),
  city: z.string().trim().max(100).default(""),
  age: z.number().int().min(1).max(120).nullable().optional(),
  gender: z.string().trim().max(20).default(""),
  goal: z.string().trim().max(100).default(""),
  source: z.enum(LEAD_SOURCES).default("PHONE"),
  interest: z.string().trim().max(150).default(""),
  details: z.string().trim().max(3000).default(""),
  assignTo: z.number().int().positive().nullable().optional(),
})

/** Adds a lead by hand (phone enquiry, walk-in, referral...). */
export const POST = handle(async (req: Request) => {
  const me = await assertAdmin(canUseCrm)
  const { assignTo, ...input } = body.parse(await req.json())
  let to = assignTo ?? null
  if (to) {
    const allowed = await assignableStaff(me)
    if (!allowed.some((s) => s.id === to)) throw new HttpError(403, "You can't assign leads to that person")
  } else if (me.role !== "SUPER_ADMIN" && me.role !== "FRONT_DESK") {
    to = me.adminId // sales staff own the leads they add
  }
  const lead = await intakeLead(input, me.adminId, to)
  return Response.json(lead, { status: 201 })
})
