import type { Metadata } from "next"
import Link from "next/link"

import { Icon } from "@/components/icons"
import { PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { requireAdmin } from "@/lib/auth"
import { assignableStaff, leadListWhere, leadScope, leadStats, type LeadFilters } from "@/lib/crm"
import { prisma } from "@/lib/db"
import { formatDate, rupees } from "@/lib/format"
import { canUseCrm, LEAD_SOURCE_LABELS, LEAD_STATUS_COLORS, LEAD_STATUS_LABELS, LEAD_STATUSES, roleLabel, seesAllLeads } from "@/lib/roles"

import { AddLead, LeadFiltersBar } from "./lead-tools"

export const metadata: Metadata = { title: "Leads" }
export const dynamic = "force-dynamic"

const PAGE = 25

export default async function LeadsPage({ searchParams }: PageProps<"/leads">) {
  const session = await requireAdmin(canUseCrm)
  const sp = await searchParams
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined)
  const filters: LeadFilters = { status: one("status"), owner: one("owner"), source: one("source"), q: one("q"), due: one("due") }
  const page = Math.max(1, Number(one("page")) || 1)

  const scope = await leadScope(session)
  const where = await leadListWhere(session, filters)
  const [stats, leads, total, staff, pendingMine] = await Promise.all([
    leadStats(scope),
    prisma.lead.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip: (page - 1) * PAGE,
      take: PAGE,
      include: { assignedTo: { select: { name: true } }, slot: { select: { startsAt: true } } },
    }),
    prisma.lead.count({ where }),
    assignableStaff(session),
    prisma.lead.count({ where: { assignedToId: session.adminId, assignStatus: "PENDING" } }),
  ])
  const pages = Math.max(1, Math.ceil(total / PAGE))
  const qs = (extra: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries({ ...filters, page: undefined, ...extra })) if (v) p.set(k, String(v))
    return p.toString()
  }
  const all = seesAllLeads(session.role)

  const cards: [string, string | number, string, string?][] = [
    ["Open leads", stats.total - (stats.counts.CONVERTED ?? 0) - (stats.counts.LOST ?? 0), "status=OPEN"],
    ["New today", stats.today, ""],
    ["Follow-ups due", stats.due, "due=1"],
    ["Converted this month", stats.convertedMonth, "status=CONVERTED", stats.valueMonth ? rupees(stats.valueMonth) : undefined],
    ["Conversion rate", `${stats.conversion}%`, "", "of closed leads"],
  ]

  return (
    <>
      <PageHeader
        title="Leads"
        description={all ? "Every enquiry from the website, the app and the front desk." : "Leads assigned to you and your team."}
        icon="leads"
        actions={
          <>
            <Button variant="outline" asChild>
              <a href={`/api/admin/crm/leads/export?${qs({})}`}>
                <Icon name="download" /> Export to Excel
              </a>
            </Button>
            <AddLead staff={staff.map((s) => ({ id: s.id, label: `${s.name} · ${roleLabel(s.role)}` }))} canChoose={staff.length > 1} />
          </>
        }
      />

      {pendingMine > 0 && (
        <Link href="/leads?owner=pending" className="mb-4 block rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>{pendingMine}</strong> new {pendingMine === 1 ? "lead is" : "leads are"} waiting for you to accept. Open {pendingMine === 1 ? "it" : "them"} to accept or hand back.
        </Link>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        {cards.map(([label, value, link, sub]) => (
          <Link key={label} href={link ? `/leads?${link}` : "/leads"}>
            <Card className="hover:border-primary/40 py-4 transition-colors">
              <CardContent className="px-4">
                <p className="text-muted-foreground text-xs">{label}</p>
                <p className="mt-1 text-2xl font-bold">{value}</p>
                {sub && <p className="text-muted-foreground text-xs">{sub}</p>}
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {LEAD_STATUSES.map((s) => (
          <Link
            key={s}
            href={`/leads?${qs({ status: filters.status === s ? undefined : s })}`}
            className={`rounded-full border px-3 py-1 text-xs font-medium ${filters.status === s ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}
          >
            {LEAD_STATUS_LABELS[s]} <span className="opacity-70">{stats.counts[s] ?? 0}</span>
          </Link>
        ))}
      </div>

      <LeadFiltersBar
        filters={filters}
        owners={[
          { value: "me", label: "Assigned to me" },
          { value: "pending", label: "Waiting to be accepted" },
          ...(all ? [{ value: "unassigned", label: "Unassigned" }] : []),
          ...staff.filter((s) => s.id !== session.adminId).map((s) => ({ value: String(s.id), label: s.name })),
        ]}
      />

      <Card className="overflow-hidden py-0">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead>Lead</TableHead>
              <TableHead>Interest</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Assigned to</TableHead>
              <TableHead>Next step</TableHead>
              <TableHead>Received</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {leads.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-muted-foreground py-10 text-center">
                  No leads match these filters.
                </TableCell>
              </TableRow>
            )}
            {leads.map((l) => {
              const overdue = l.followUpAt && l.followUpAt < new Date() && l.status !== "CONVERTED" && l.status !== "LOST"
              return (
                <TableRow key={l.id} className="relative">
                  <TableCell>
                    <Link href={`/leads/${l.id}`} className="font-medium after:absolute after:inset-0 hover:underline">
                      {l.name || "Unnamed"}
                    </Link>
                    <p className="text-muted-foreground text-xs">
                      {l.phone}
                      {l.city ? ` · ${l.city}` : ""}
                    </p>
                  </TableCell>
                  <TableCell className="max-w-56 truncate">{l.interest || "—"}</TableCell>
                  <TableCell>{LEAD_SOURCE_LABELS[l.source] ?? l.source}</TableCell>
                  <TableCell>
                    <Badge className={LEAD_STATUS_COLORS[l.status]}>{LEAD_STATUS_LABELS[l.status]}</Badge>
                  </TableCell>
                  <TableCell>
                    {l.assignedTo ? (
                      <>
                        {l.assignedTo.name}
                        {l.assignStatus === "PENDING" && <p className="text-xs text-amber-700">Not accepted yet</p>}
                      </>
                    ) : (
                      <span className="text-muted-foreground">Unassigned</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">
                    {l.slot && l.slot.startsAt > new Date() ? (
                      <span>Call {formatDate(l.slot.startsAt)}</span>
                    ) : l.followUpAt ? (
                      <span className={overdue ? "font-medium text-rose-700" : ""}>Follow up {formatDate(l.followUpAt)}</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">{formatDate(l.createdAt)}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </Card>

      <div className="text-muted-foreground mt-4 flex items-center justify-between text-sm">
        <span>
          {total} {total === 1 ? "lead" : "leads"}
        </span>
        <div className="flex items-center gap-2">
          {page > 1 && (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/leads?${qs({ page: page - 1 })}`}>Previous</Link>
            </Button>
          )}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/leads?${qs({ page: page + 1 })}`}>Next</Link>
            </Button>
          )}
        </div>
      </div>
    </>
  )
}
