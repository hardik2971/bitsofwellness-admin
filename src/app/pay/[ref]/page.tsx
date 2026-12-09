import type { Metadata } from "next"
import Image from "next/image"

import { prisma } from "@/lib/db"
import { invoiceUrl, syncPayment } from "@/lib/payments"

export const metadata: Metadata = { title: "Payment", robots: { index: false } }
export const dynamic = "force-dynamic"

/** Where Razorpay sends app customers (and anyone paying from a WhatsApp link) after paying. */
export default async function PayReturnPage({ params }: PageProps<"/pay/[ref]">) {
  const ref = (await params).ref
  const found = /^[A-Za-z0-9_-]{16}$/.test(ref) ? await prisma.payment.findUnique({ where: { ref } }) : null
  const payment = found ? await syncPayment(found).catch(() => found) : null

  const paid = payment?.status === "PAID"
  const pending = payment?.status === "PENDING"
  return (
    <main className="flex min-h-svh items-center justify-center bg-[#F1F8E9] p-6">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 text-center shadow-sm">
        <Image src="/logo_mark.png" alt="" width={48} height={48} className="mx-auto" />
        {!payment ? (
          <>
            <h1 className="mt-5 text-xl font-bold">Payment not found</h1>
            <p className="text-muted-foreground mt-2 text-sm">Check the link, or contact us and we&apos;ll help.</p>
          </>
        ) : paid ? (
          <>
            <h1 className="mt-5 text-xl font-bold text-[#1B5E20]">Payment received</h1>
            <p className="mt-2 text-sm">
              ₹{payment.amount.toLocaleString("en-IN")} for {payment.description}. Thank you!
            </p>
            <a href={invoiceUrl(payment.ref)} className="mt-5 inline-block rounded-full bg-[#1B5E20] px-5 py-2.5 text-sm font-semibold text-white">
              Download invoice
            </a>
            <p className="text-muted-foreground mt-4 text-xs">You can go back to the Bitsofwellness app now.</p>
          </>
        ) : pending ? (
          <>
            <h1 className="mt-5 text-xl font-bold">Payment not completed yet</h1>
            <p className="text-muted-foreground mt-2 text-sm">
              ₹{payment.amount.toLocaleString("en-IN")} for {payment.description}. If money left your account, it can take a minute to show here.
            </p>
            {payment.linkUrl && (
              <a href={payment.linkUrl} className="mt-5 inline-block rounded-full bg-[#1B5E20] px-5 py-2.5 text-sm font-semibold text-white">
                Pay now
              </a>
            )}
          </>
        ) : (
          <>
            <h1 className="mt-5 text-xl font-bold">This payment link has {payment.status === "EXPIRED" ? "expired" : "been closed"}</h1>
            <p className="text-muted-foreground mt-2 text-sm">Ask your coach for a new link, or buy again from the app.</p>
          </>
        )}
      </div>
    </main>
  )
}
