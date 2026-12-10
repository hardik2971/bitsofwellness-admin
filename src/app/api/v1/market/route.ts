import { handle } from "@/lib/api"
import { absoluteUrl, assertAppKey } from "@/lib/app-api"
import { marketCatalogue } from "@/lib/market"

export const dynamic = "force-dynamic"

/** Products and kits (Store → Products), delivery charges, reviews, FAQs and contact details for the marketplace site. */
export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  return Response.json(await marketCatalogue((url) => absoluteUrl(req, url)))
})
