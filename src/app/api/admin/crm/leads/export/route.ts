import type { NextRequest } from "next/server"

import { handle } from "@/lib/api"
import { assertAdmin } from "@/lib/auth"
import { leadListWhere } from "@/lib/crm"
import { prisma } from "@/lib/db"
import { canUseCrm, LEAD_SOURCE_LABELS, LEAD_STATUS_LABELS, roleLabel } from "@/lib/roles"

const ist = (d: Date | null) =>
  d ? d.toLocaleString("en-IN", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }) : ""

function csvCell(v: unknown) {
  let s = v == null ? "" : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}` // stop spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Leads as a CSV file that opens in Excel, with the same filters as the list. */
export const GET = handle(async (req: NextRequest) => {
  const me = await assertAdmin(canUseCrm)
  const sp = req.nextUrl.searchParams
  const where = await leadListWhere(me, Object.fromEntries(sp.entries()))
  const leads = await prisma.lead.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 20_000,
    include: { assignedTo: { select: { name: true, role: true } }, slot: { select: { startsAt: true } } },
  })
  const header = ["Lead ID", "Name", "Phone", "Email", "City", "Age", "Gender", "Goal", "Source", "Interest", "Status", "Assigned to", "Role", "Assignment", "Call slot", "Follow-up", "Deal value (₹)", "Lost reason", "Created", "Converted", "Details"]
  const rows = leads.map((l) => [
    l.id, l.name, l.phone, l.email, l.city, l.age ?? "", l.gender, l.goal,
    LEAD_SOURCE_LABELS[l.source] ?? l.source, l.interest, LEAD_STATUS_LABELS[l.status],
    l.assignedTo?.name ?? "", l.assignedTo ? roleLabel(l.assignedTo.role) : "", l.assignStatus.toLowerCase(),
    ist(l.slot?.startsAt ?? null), ist(l.followUpAt), l.dealValue || "", l.lostReason, ist(l.createdAt), ist(l.convertedAt), l.details ?? "",
  ])
  const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n")
  const day = new Date().toISOString().slice(0, 10)
  return new Response(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="leads-${day}.csv"` },
  })
})
