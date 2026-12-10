import type { Metadata } from "next"
import Link from "next/link"

import { PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { requireAdmin } from "@/lib/auth"
import { startOfMonthIST, startOfTodayIST, teamIds } from "@/lib/crm"
import { prisma } from "@/lib/db"
import { rupees } from "@/lib/format"
import { canUseCrm, roleLabel, seesAllLeads } from "@/lib/roles"

export const metadata: Metadata = { title: "Team" }
export const dynamic = "force-dynamic"

export default async function TeamPage() {
  const session = await requireAdmin(canUseCrm)
  const all = seesAllLeads(session.role)
  const ids = all ? undefined : [session.adminId, ...(await teamIds(session.adminId))]
  const members = await prisma.admin.findMany({
    where: { isActive: true, role: { notIn: ["EDITOR", "DEMO"] }, ...(ids ? { id: { in: ids } } : {}) },
    select: { id: true, name: true, role: true, receivesLeads: true, dailyLeadLimit: true, manager: { select: { name: true } } },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  })
  const memberIds = members.map((m) => m.id)
  const today = startOfTodayIST()
  const month = startOfMonthIST()
  const inTeam = { assignedToId: { in: memberIds } }

  const [open, pending, todayCount, statusAll, monthWon, overdue, calls] = await Promise.all([
    prisma.lead.groupBy({ by: ["assignedToId"], where: { ...inTeam, status: { notIn: ["CONVERTED", "LOST"] } }, _count: true }),
    prisma.lead.groupBy({ by: ["assignedToId"], where: { ...inTeam, assignStatus: "PENDING" }, _count: true }),
    prisma.lead.groupBy({ by: ["assignedToId"], where: { ...inTeam, assignedAt: { gte: today } }, _count: true }),
    prisma.lead.groupBy({ by: ["assignedToId", "status"], where: { ...inTeam, status: { in: ["CONVERTED", "LOST"] } }, _count: true }),
    prisma.lead.groupBy({ by: ["assignedToId"], where: { ...inTeam, convertedAt: { gte: month } }, _count: true, _sum: { dealValue: true } }),
    prisma.lead.groupBy({ by: ["assignedToId"], where: { ...inTeam, status: { notIn: ["CONVERTED", "LOST"] }, followUpAt: { lt: new Date() } }, _count: true }),
    prisma.callSlot.groupBy({ by: ["adminId"], where: { adminId: { in: memberIds }, leadId: { not: null }, startsAt: { gte: new Date() } }, _count: true }),
  ])
  const count = (rows: { assignedToId: number | null; _count: number }[], id: number) => rows.find((r) => r.assignedToId === id)?._count ?? 0
  const won = (id: number) => statusAll.find((r) => r.assignedToId === id && r.status === "CONVERTED")?._count ?? 0
  const lost = (id: number) => statusAll.find((r) => r.assignedToId === id && r.status === "LOST")?._count ?? 0

  const rows = members.map((m) => {
    const w = won(m.id)
    const l = lost(m.id)
    const month = monthWon.find((r) => r.assignedToId === m.id)
    return {
      ...m,
      open: count(open, m.id),
      pending: count(pending, m.id),
      today: count(todayCount, m.id),
      overdue: count(overdue, m.id),
      calls: calls.find((c) => c.adminId === m.id)?._count ?? 0,
      monthWon: month?._count ?? 0,
      monthValue: month?._sum.dealValue ?? 0,
      rate: w + l ? Math.round((w / (w + l)) * 100) : null,
    }
  })
  const totals = rows.reduce((t, r) => ({ open: t.open + r.open, monthWon: t.monthWon + r.monthWon, monthValue: t.monthValue + r.monthValue }), { open: 0, monthWon: 0, monthValue: 0 })

  return (
    <>
      <PageHeader
        title={all ? "Team" : "My Team"}
        description={all ? "How every sales person and dietitian is doing. Change roles, managers and lead limits under Staff & Roles." : "You and the people who report to you."}
        icon="team"
      />
      <div className="mb-4 grid grid-cols-3 gap-3">
        {[
          ["Open leads", String(totals.open)],
          ["Converted this month", String(totals.monthWon)],
          ["Sales this month", rupees(totals.monthValue)],
        ].map(([k, v]) => (
          <Card key={k} className="py-4">
            <CardContent className="px-4">
              <p className="text-muted-foreground text-xs">{k}</p>
              <p className="mt-1 text-2xl font-bold">{v}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="overflow-hidden py-0">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead>Person</TableHead>
              <TableHead className="text-right">Open</TableHead>
              <TableHead className="text-right">To accept</TableHead>
              <TableHead className="text-right">Today / limit</TableHead>
              <TableHead className="text-right">Overdue follow-ups</TableHead>
              <TableHead className="text-right">Booked calls</TableHead>
              <TableHead className="text-right">Won this month</TableHead>
              <TableHead className="text-right">Sales this month</TableHead>
              <TableHead className="text-right">Win rate</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <Link href={`/leads?owner=${r.id === session.adminId ? "me" : r.id}`} className="font-medium hover:underline">
                    {r.name}
                  </Link>
                  {r.id === session.adminId && <span className="text-muted-foreground text-xs"> (you)</span>}
                  <p className="text-muted-foreground text-xs">
                    {roleLabel(r.role)}
                    {r.manager ? ` · reports to ${r.manager.name}` : ""}
                    {r.receivesLeads ? "" : " · not in rotation"}
                  </p>
                </TableCell>
                <TableCell className="text-right">{r.open}</TableCell>
                <TableCell className="text-right">{r.pending ? <Badge className="bg-amber-100 text-amber-800">{r.pending}</Badge> : 0}</TableCell>
                <TableCell className="text-right">
                  {r.today} / {r.dailyLeadLimit || "∞"}
                </TableCell>
                <TableCell className={`text-right ${r.overdue ? "font-medium text-rose-700" : ""}`}>{r.overdue}</TableCell>
                <TableCell className="text-right">{r.calls}</TableCell>
                <TableCell className="text-right">{r.monthWon}</TableCell>
                <TableCell className="text-right">{rupees(r.monthValue)}</TableCell>
                <TableCell className="text-right">{r.rate === null ? "—" : `${r.rate}%`}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </>
  )
}
