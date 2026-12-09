import { handle } from "@/lib/api"
import { HttpError } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { invoicePdf } from "@/lib/payments"

/**
 * The customer's invoice PDF. Opened from a link (WhatsApp, the app, the website), so it has no
 * app key: the 16-character random reference is the only way to reach it.
 */
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/v1/invoices/[ref]">) => {
  const ref = (await ctx.params).ref
  if (!/^[A-Za-z0-9_-]{16}$/.test(ref)) throw new HttpError(404, "Invoice not found")
  const payment = await prisma.payment.findUnique({ where: { ref } })
  if (!payment || payment.status !== "PAID") throw new HttpError(404, "Invoice not found")
  const pdf = await invoicePdf(payment)
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${payment.invoiceNo}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  })
})
