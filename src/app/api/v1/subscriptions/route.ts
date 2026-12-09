import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { HttpError } from "@/lib/auth"

/**
 * Old app builds "subscribed" here without paying. Plans now only start from a paid payment
 * (POST /api/v1/payments, or a cash/UPI payment recorded by staff), so this always refuses.
 */
export const POST = handle(async (req: Request) => {
  assertAppKey(req)
  throw new HttpError(410, "Please update the Bitsofwellness app to buy a plan with online payment.")
})
