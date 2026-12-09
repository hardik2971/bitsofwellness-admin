import { z } from "zod"

import { handle } from "@/lib/api"
import { assertAppKey, PHONE_RE, phoneSchemaMessage, userForPhone } from "@/lib/app-api"
import { createAppSession, verifiedLoginRequired } from "@/lib/app-session"
import { HttpError } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { splitE164, verifyFirebasePhoneToken } from "@/lib/firebase-auth"

const body = z.union([
  z.object({ firebaseIdToken: z.string().min(100).max(4096) }),
  z.object({
    phone: z.string().regex(PHONE_RE, phoneSchemaMessage),
    countryCode: z.string().max(6).optional(),
    demoOtp: z.string().max(10).optional(),
  }),
])

const setting = async (key: string, fallback: string) => (await prisma.setting.findUnique({ where: { key } }))?.value?.trim() || fallback

/**
 * Signs an app install in and returns the token it sends as x-user-token.
 * Normal path: a Firebase Phone Auth ID token, which proves the SMS code was entered.
 * Test account: the number and code from App Settings → Test account (for store reviewers).
 * Legacy (phone only): accepted until APP_REQUIRE_VERIFIED_LOGIN is turned on.
 */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  const input = body.parse(await req.json())
  let phone: string
  let countryCode: string
  let verified = false

  if ("firebaseIdToken" in input) {
    ;({ phone, countryCode } = splitE164(await verifyFirebasePhoneToken(input.firebaseIdToken)))
    verified = true
  } else {
    phone = input.phone
    countryCode = input.countryCode || "+91"
    const [demoPhone, demoOtp] = await Promise.all([setting("demo.phone", "9999999999"), setting("demo.otp", "123456")])
    if (input.demoOtp !== undefined) {
      if (phone !== demoPhone || countryCode !== "+91" || input.demoOtp !== demoOtp) throw new HttpError(401, "Incorrect OTP. Please try again.")
      verified = true
    } else if (verifiedLoginRequired()) {
      throw new HttpError(401, "Please update the app to sign in")
    }
  }

  const user = await userForPhone(phone, countryCode)
  if (!user.isActive) throw new HttpError(403, "This account is disabled. Please contact support.")
  return Response.json({ token: await createAppSession(user.id, verified), phone, countryCode }, { status: 201 })
})
