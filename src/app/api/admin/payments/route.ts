import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAdmin, HttpError } from "@/lib/auth"
import { leadFor } from "@/lib/crm"
import { createPaymentLink, recordPayment } from "@/lib/payments"

const body = z.object({
  mode: z.enum(["link", "record"]),
  purpose: z.enum(["PLAN", "ORDER", "OTHER"]),
  planId: z.number().int().positive().nullable().optional(),
  orderId: z.number().int().positive().nullable().optional(),
  description: z.string().trim().max(255).optional(),
  amount: z.number().int().min(1).max(10_000_000).optional(),
  isRenewal: z.boolean().default(false),
  upgrade: z.boolean().default(false),
  name: z.string().trim().max(100).default(""),
  phone: z.string().transform((v) => v.replace(/\D/g, "").replace(/^91(\d{10})$/, "$1")).pipe(z.string().regex(/^\d{6,15}$/, "must be 6-15 digits")),
  email: z.union([z.email().max(191), z.literal("")]).default(""),
  leadId: z.number().int().positive().nullable().optional(),
  method: z.enum(["CASH", "UPI", "BANK", "CARD"]).optional(),
  reference: z.string().trim().max(120).default(""),
  note: z.string().trim().max(1000).default(""),
  code: z.string().trim().max(40).default(""), // Spin & Win code the customer gives
})

/** Sends a payment link, or records money already received. */
export const POST = handle(async (req: Request) => {
  const me = await assertAdmin(() => true)
  const b = body.parse(await req.json())
  if (b.leadId) await leadFor(me, b.leadId) // must be a lead they can see
  const input = { ...b, source: "ADMIN" as const, createdById: me.adminId }
  if (b.mode === "record") {
    if (!b.method) throw new HttpError(400, "Choose how the money was paid")
    return Response.json(await recordPayment({ ...input, method: b.method }), { status: 201 })
  }
  return Response.json(await createPaymentLink(input), { status: 201 })
})
