import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey, PHONE_RE, phoneSchemaMessage, userForPhone } from "@/lib/app-api"
import { createAppSession } from "@/lib/app-session"

const body = z.object({
  phone: z.string().regex(PHONE_RE, phoneSchemaMessage),
  countryCode: z.string().max(6).optional(),
})

/** Issues the token the app sends as x-user-token for private data (chat, meals, reports). */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const { phone, countryCode } = body.parse(await req.json())
  const user = await userForPhone(phone, countryCode)
  return Response.json({ token: await createAppSession(user.id) }, { status: 201 })
})
