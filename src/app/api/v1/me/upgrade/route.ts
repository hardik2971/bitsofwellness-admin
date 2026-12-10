import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { sessionUser } from "@/lib/app-session"
import { upgradeOptions } from "@/lib/plan-tiers"

/**
 * Higher plans the signed-in client can move up to today, each with the credit for the
 * unused days of their current plan and the amount left to pay. Pay with
 * POST /api/v1/payments { planId, upgrade: true }.
 */
export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  const user = await sessionUser(req)
  return Response.json(await upgradeOptions(user.id))
})
