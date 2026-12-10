import { handle } from "@/lib/api"
import { assertAppKey } from "@/lib/app-api"
import { marketCustomer, publicCustomer } from "@/lib/market"

export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  return Response.json({ user: publicCustomer(await marketCustomer(req)) })
})
