import { z } from "zod"

import { badRequest, handle } from "@/lib/api"
import { assertAppKey, PHONE_RE, phoneSchemaMessage } from "@/lib/app-api"
import { callerPhone } from "@/lib/app-session"
import { createPaymentLink, publicPayment, safeReturnUrl } from "@/lib/payments"

const body = z.object({
  phone: z.string().regex(PHONE_RE, phoneSchemaMessage),
  name: z.string().trim().max(100).default(""),
  email: z.union([z.email().max(191), z.literal("")]).default(""),
  planId: z.number().int().positive().optional(),
  orderId: z.number().int().positive().optional(),
  renewal: z.boolean().default(false),
  // Move the running plan up to this higher plan now; the unused days count as credit.
  upgrade: z.boolean().default(false),
  // A Spin & Win code won by this phone number. Plans only: store orders take it when they're placed.
  code: z.string().trim().max(40).optional(),
  // Website only: the page Razorpay returns the customer to. The app leaves it out.
  returnUrl: z.string().max(500).optional(),
  source: z.enum(["APP", "WEBSITE"]).default("APP"),
})

/** Starts an online payment for a plan or a store order and returns the Razorpay page to send the customer to. */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const b = body.parse(await req.json())
  b.phone = await callerPhone(req, b.phone, { publicForm: true })
  if (!b.planId === !b.orderId) badRequest("Send either planId or orderId")
  if (b.code && b.orderId) badRequest("Use the code when placing the order")
  const returnUrl = b.returnUrl ? safeReturnUrl(b.returnUrl) : null
  if (b.returnUrl && !returnUrl) badRequest("returnUrl is not on an allowed host")
  const payment = await createPaymentLink(
    {
      purpose: b.planId ? "PLAN" : "ORDER",
      planId: b.planId,
      orderId: b.orderId,
      isRenewal: b.renewal && !b.upgrade,
      upgrade: Boolean(b.planId) && b.upgrade,
      name: b.name,
      phone: b.phone,
      email: b.email,
      source: b.source,
      code: b.code,
    },
    returnUrl,
  )
  return Response.json(await publicPayment(payment), { status: 201 })
})
