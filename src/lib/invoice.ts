import "server-only"

import type { Payment } from "@prisma/client"
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib"

export type InvoiceBusiness = {
  businessName: string
  address: string
  gstin: string
  gstPercent: number
  footer: string
  phone: string
  email: string
  methodLabel: string
  /** GST already worked out (marketplace). Otherwise it's taken out of the amount using gstPercent. */
  tax?: number
  /** One row per item, before GST. Otherwise the payment's description and amount. */
  lines?: { text: string; amount: number }[]
  /** More about the buyer: company, address, GSTIN. */
  billTo?: string[]
}

/** Stored numbers are 10 Indian digits, or carry their country code with or without the plus. */
export const intlPhone = (phone: string) => (phone.startsWith("+") ? phone : phone.length === 10 ? `+91${phone}` : `+${phone}`)

const GREEN = rgb(0.106, 0.369, 0.125)
const INK = rgb(0.13, 0.13, 0.13)
const MUTED = rgb(0.42, 0.42, 0.42)
const LINE = rgb(0.86, 0.86, 0.86)

// The built-in PDF fonts can't draw ₹ or most non-Latin letters, so text is kept to what they can show.
const safe = (s: string) => s.replace(/₹/g, "Rs. ").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "")
const money = (n: number) => `Rs. ${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const date = (d: Date | null) =>
  d ? d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : ""

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const out: string[] = []
  for (const para of safe(text).split(/\n/)) {
    let line = ""
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word
      if (font.widthOfTextAtSize(next, size) > width && line) {
        out.push(line)
        line = word
      } else line = next
    }
    out.push(line)
  }
  return out
}

/** A one-page A4 tax invoice / receipt for a paid payment. */
export async function buildInvoicePdf(p: Payment, b: InvoiceBusiness) {
  const doc = await PDFDocument.create()
  doc.setTitle(`Invoice ${p.invoiceNo}`)
  doc.setAuthor(safe(b.businessName))
  const page: PDFPage = doc.addPage([595.28, 841.89])
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const W = 595.28
  const M = 48
  let y = 841.89 - M

  const text = (t: string, x: number, yy: number, opts: { size?: number; f?: PDFFont; color?: typeof INK; right?: boolean } = {}) => {
    const size = opts.size ?? 10
    const f = opts.f ?? font
    const s = safe(t)
    const xx = opts.right ? x - f.widthOfTextAtSize(s, size) : x
    page.drawText(s, { x: xx, y: yy, size, font: f, color: opts.color ?? INK })
  }

  // Header
  page.drawRectangle({ x: 0, y: 841.89 - 8, width: W, height: 8, color: GREEN })
  text(b.businessName, M, y - 6, { size: 20, f: bold, color: GREEN })
  text(b.gstin ? "TAX INVOICE" : "INVOICE", W - M, y - 4, { size: 16, f: bold, right: true })
  y -= 28
  for (const line of wrap(b.address, font, 9, 260)) {
    text(line, M, y, { size: 9, color: MUTED })
    y -= 12
  }
  const contact = [b.phone, b.email].filter(Boolean).join("  |  ")
  if (contact) {
    text(contact, M, y, { size: 9, color: MUTED })
    y -= 12
  }
  if (b.gstin) {
    text(`GSTIN: ${b.gstin}`, M, y, { size: 9, color: MUTED })
    y -= 12
  }

  // Invoice meta (right column)
  let ry = 841.89 - M - 28
  for (const [k, v] of [
    ["Invoice no.", p.invoiceNo ?? ""],
    ["Date", date(p.paidAt)],
    ["Payment", b.methodLabel],
    ["Reference", p.gatewayPaymentId || p.reference || p.ref],
  ] as const) {
    text(k, W - M - 150, ry, { size: 9, color: MUTED })
    text(v, W - M, ry, { size: 9, f: bold, right: true })
    ry -= 14
  }

  y = Math.min(y, ry) - 20
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: LINE })
  y -= 22

  // Bill to
  text("BILL TO", M, y, { size: 8, f: bold, color: MUTED })
  y -= 15
  text(p.name || "Customer", M, y, { size: 11, f: bold })
  y -= 14
  text(intlPhone(p.phone).replace("+91", "+91 "), M, y, { size: 10, color: MUTED })
  if (p.email) {
    y -= 13
    text(p.email, M, y, { size: 10, color: MUTED })
  }
  for (const line of (b.billTo ?? []).flatMap((t) => wrap(t, font, 10, 330))) {
    y -= 13
    text(line, M, y, { size: 10, color: MUTED })
  }
  y -= 30

  // Line items table
  page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 22, color: rgb(0.95, 0.97, 0.95) })
  text("Description", M + 10, y + 1, { size: 9, f: bold })
  text("Amount", W - M - 10, y + 1, { size: 9, f: bold, right: true })
  y -= 26
  const gst = b.gstPercent > 0
  const taxable = b.tax !== undefined ? p.amount - b.tax : gst ? p.amount / (1 + b.gstPercent / 100) : p.amount
  for (const row of b.lines?.length ? b.lines : [{ text: p.description, amount: taxable }]) {
    const descLines = wrap(row.text, font, 10, 330)
    descLines.forEach((line, i) => text(line, M + 10, y - i * 13, { size: 10 }))
    text(money(row.amount), W - M - 10, y, { size: 10, right: true })
    y -= descLines.length * 13 + 5
  }
  y -= 7
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: LINE })
  y -= 18

  // Totals
  const totals: [string, string, boolean][] = []
  if (gst) {
    const tax = p.amount - taxable
    totals.push(["Taxable value", money(taxable), false])
    if (b.tax !== undefined) {
      // Marketplace buyers can be in any state or country, so GST isn't split into CGST and SGST.
      totals.push([`GST @ ${b.gstPercent}%`, money(tax), false])
    } else {
      totals.push([`CGST @ ${b.gstPercent / 2}%`, money(tax / 2), false])
      totals.push([`SGST @ ${b.gstPercent / 2}%`, money(tax / 2), false])
    }
  }
  totals.push(["Total paid", money(p.amount), true])
  for (const [k, v, strong] of totals) {
    text(k, W - M - 200, y, { size: strong ? 11 : 10, f: strong ? bold : font, color: strong ? INK : MUTED })
    text(v, W - M - 10, y, { size: strong ? 11 : 10, f: strong ? bold : font, right: true })
    y -= strong ? 18 : 15
  }

  // Paid stamp
  page.drawRectangle({ x: M, y: y + 6, width: 70, height: 24, borderColor: GREEN, borderWidth: 1.5 })
  text("PAID", M + 18, y + 14, { size: 12, f: bold, color: GREEN })

  // Footer
  let fy = M + 30
  for (const line of wrap(b.footer, font, 10, W - 2 * M).slice(0, 3)) {
    text(line, M, fy, { size: 10, color: GREEN })
    fy -= 13
  }
  text("This is a computer-generated invoice and needs no signature.", M, M - 4, { size: 8, color: MUTED })

  return doc.save()
}
