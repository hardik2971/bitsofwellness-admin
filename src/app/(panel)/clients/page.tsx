import type { Prisma } from "@prisma/client"
import type { Metadata } from "next"
import Link from "next/link"

import { PageHeader } from "@/components/page-header"
import { TierBadge } from "@/components/tier-badge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { requireAdmin } from "@/lib/auth"
import { assignableCoaches, clientScope, openRequestWhere, unreadByClient } from "@/lib/coaching"
import { prisma } from "@/lib/db"
import { formatDate } from "@/lib/format"
import { byPriority, tiersByUser } from "@/lib/plan-tiers"
import { canUseClients, seesAllClients } from "@/lib/roles"

export const metadata: Metadata = { title: "Clients" }
export const dynamic = "force-dynamic"

const PAGE = 30

export default async function ClientsPage({ searchParams }: PageProps<"/clients">) {
  const session = await requireAdmin(canUseClients)
  const sp = await searchParams
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "")
  const q = one("q").trim()
  const coach = one("coach")
  const show = one("show") || (seesAllClients(session.role) ? "coached" : "all")
  const page = Math.max(1, Number(one("page")) || 1)
  const now = new Date()

  const and: Prisma.AppUserWhereInput[] = [await clientScope(session)]
  if (q) and.push({ OR: [{ name: { contains: q } }, { phone: { contains: q } }, { email: { contains: q } }] })
  if (coach === "none") and.push({ coachId: null })
  else if (coach) and.push({ coachId: Number(coach) })
  if (show === "coached") and.push({ coachId: { not: null } })
  if (show === "paying") and.push({ subscriptions: { some: { status: "ACTIVE", OR: [{ endDate: null }, { endDate: { gt: now } }] } } })
  if (show === "elite") and.push({ subscriptions: { some: { status: "ACTIVE", tier: "ELITE", startDate: { lte: now }, OR: [{ endDate: null }, { endDate: { gt: now } }] } } })
  if (show === "unreviewed") and.push({ mealLogs: { some: { reviewedAt: null } } })
  if (show === "unread") and.push({ chatMessages: { some: { fromUser: true, readAt: null } } })
  if (show === "requests") and.push({ requests: { some: openRequestWhere } })
  const where: Prisma.AppUserWhereInput = { AND: and }

  // Elite clients first, then Core, then everyone else (newest coached first within each).
  const allIds = (await prisma.appUser.findMany({ where, orderBy: [{ coachSince: "desc" }, { id: "desc" }], select: { id: true } })).map((u) => u.id)
  const tiers = await tiersByUser(allIds, now)
  const pageIds = byPriority(allIds, (id) => tiers.get(id)).slice((page - 1) * PAGE, page * PAGE)
  const total = allIds.length

  const [rows, unread, coaches] = await Promise.all([
    prisma.appUser.findMany({
      where: { id: { in: pageIds } },
      include: {
        coach: { select: { name: true } },
        subscriptions: { where: { status: "ACTIVE", OR: [{ endDate: null }, { endDate: { gt: now } }] }, orderBy: { startDate: "asc" }, take: 1 },
        _count: { select: { mealLogs: { where: { reviewedAt: null } }, requests: { where: openRequestWhere } } },
      },
    }),
    unreadByClient(session),
    assignableCoaches(session),
  ])
  const byId = new Map(rows.map((r) => [r.id, r]))
  const clients = pageIds.map((id) => byId.get(id)!).filter(Boolean)
  const pages = Math.max(1, Math.ceil(total / PAGE))
  const qs = (patch: Record<string, string | number>) => new URLSearchParams({ q, coach, show, page: String(page), ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, String(v)])) }).toString()

  const FILTERS: [string, string][] = [
    ["all", "All"],
    ["coached", "With a coach"],
    ["paying", "Active plan"],
    ["elite", "Elite"],
    ["unread", "Unread messages"],
    ["unreviewed", "Meals to review"],
    ["requests", "Open requests"],
  ]

  return (
    <>
      <PageHeader
        title={session.role === "SUPER_ADMIN" || seesAllClients(session.role) ? "Clients" : "My Clients"}
        description="Paying clients and their coaches. Elite and Core clients are listed first. Open a client to chat, share a diet plan, review meals and handle requests."
        icon="doctor"
      />
      <form className="mb-4 flex flex-wrap items-center gap-2" action="/clients">
        <Input name="q" defaultValue={q} placeholder="Search name, phone or email" className="w-64" />
        <input type="hidden" name="show" value={show} />
        {coaches.length > 1 && (
          <select name="coach" defaultValue={coach} className="border-input h-9 rounded-md border bg-transparent px-3 text-sm">
            <option value="">All coaches</option>
            {seesAllClients(session.role) && <option value="none">No coach</option>}
            {coaches.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        <Button type="submit" variant="outline" size="sm">
          Search
        </Button>
      </form>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {FILTERS.map(([k, label]) => (
          <Button key={k} size="sm" variant={show === k ? "default" : "outline"} asChild>
            <Link href={`/clients?${qs({ show: k, page: 1 })}`}>{label}</Link>
          </Button>
        ))}
      </div>

      <Card className="py-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Client</TableHead>
              <TableHead>Coach</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Weight</TableHead>
              <TableHead>Needs attention</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {clients.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground py-10 text-center">
                  No clients here yet. Clients get a coach automatically when they buy a plan.
                </TableCell>
              </TableRow>
            )}
            {clients.map((c) => {
              const sub = c.subscriptions[0]
              const u = unread.get(c.id) ?? 0
              return (
                <TableRow key={c.id} className="relative">
                  <TableCell>
                    <span className="flex items-center gap-1.5">
                      <Link href={`/clients/${c.id}`} className="font-medium after:absolute after:inset-0 hover:underline">
                        {c.name || "Unnamed"}
                      </Link>
                      <TierBadge tier={tiers.get(c.id)} />
                    </span>
                    <p className="text-muted-foreground text-xs">{c.phone}</p>
                  </TableCell>
                  <TableCell>{c.coach?.name ?? <span className="text-muted-foreground">No coach</span>}</TableCell>
                  <TableCell className="text-sm">
                    {sub ? (
                      <>
                        {sub.planName}
                        <p className="text-muted-foreground text-xs">
                          {sub.pausedUntil && sub.pausedUntil > now ? `Paused until ${formatDate(sub.pausedUntil, false)}` : sub.endDate ? `Ends ${formatDate(sub.endDate, false)}` : "No end date"}
                        </p>
                      </>
                    ) : (
                      <span className="text-muted-foreground">No active plan</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">
                    {c.weightKg ? `${c.weightKg} kg` : "—"}
                    {c.targetWeightKg ? <p className="text-muted-foreground text-xs">Goal {c.targetWeightKg} kg</p> : null}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {u > 0 && <Badge className="bg-sky-100 text-sky-800">{u} unread</Badge>}
                      {c._count.mealLogs > 0 && <Badge className="bg-amber-100 text-amber-800">{c._count.mealLogs} meals</Badge>}
                      {c._count.requests > 0 && <Badge className="bg-violet-100 text-violet-800">{c._count.requests} requests</Badge>}
                      {!u && !c._count.mealLogs && !c._count.requests && <span className="text-muted-foreground text-sm">—</span>}
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </Card>
      <div className="text-muted-foreground mt-4 flex items-center justify-between text-sm">
        <span>
          {total} {total === 1 ? "client" : "clients"}
        </span>
        <div className="flex items-center gap-2">
          {page > 1 && (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/clients?${qs({ page: page - 1 })}`}>Previous</Link>
            </Button>
          )}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/clients?${qs({ page: page + 1 })}`}>Next</Link>
            </Button>
          )}
        </div>
      </div>
    </>
  )
}
