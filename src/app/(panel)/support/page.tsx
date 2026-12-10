import type { Prisma } from "@prisma/client"
import type { Metadata } from "next"
import Link from "next/link"

import { RequestCard } from "@/components/coaching"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { aiState } from "@/lib/ai"
import type { ReportSummary } from "@/lib/ai-types"
import { requireAdmin } from "@/lib/auth"
import { openRequestWhere, requestScope } from "@/lib/coaching"
import { prisma } from "@/lib/db"
import { canCoach, CLIENT_REQUEST_TYPES, canUseClients, LEAD_ROLES, REQUEST_TYPE_LABELS, roleLabel } from "@/lib/roles"

export const metadata: Metadata = { title: "Support queue" }
export const dynamic = "force-dynamic"

export default async function SupportPage({ searchParams }: PageProps<"/support">) {
  const session = await requireAdmin(canUseClients)
  const sp = await searchParams
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "")
  const type = one("type")
  const state = one("state") || "open"
  const who = one("who") || "all"

  const and: Prisma.RequestWhereInput[] = [await requestScope(session), { type: { in: [...CLIENT_REQUEST_TYPES] } }]
  if (type) and.push({ type: type as (typeof CLIENT_REQUEST_TYPES)[number] })
  if (state === "open") and.push(openRequestWhere)
  else and.push({ NOT: openRequestWhere })
  if (who === "me") and.push({ assignedToId: session.adminId })
  if (who === "none") and.push({ assignedToId: null })

  const [rows, staff, counts] = await Promise.all([
    prisma.request.findMany({
      where: { AND: and },
      orderBy: state === "open" ? { createdAt: "asc" } : { updatedAt: "desc" },
      take: 100,
      omit: { aiSummary: false },
      include: { assignedTo: { select: { id: true, name: true } }, user: { select: { aiConsentAt: true } } },
    }),
    prisma.admin.findMany({ where: { isActive: true, role: { in: LEAD_ROLES } }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } }),
    prisma.request.groupBy({
      by: ["type"],
      where: { AND: [await requestScope(session), { type: { in: [...CLIENT_REQUEST_TYPES] } }, openRequestWhere] },
      _count: { _all: true },
    }),
  ])
  const count = new Map(counts.map((c) => [c.type, c._count._all]))
  const link = (patch: Record<string, string>) => `/support?${new URLSearchParams({ type, state, who, ...patch })}`

  return (
    <>
      <PageHeader
        title="Support queue"
        description="Client requests from the app: weight updates, plan pauses, medical reports and support tickets. Oldest open requests first."
        icon="request"
      />
      <div className="mb-3 flex flex-wrap gap-1.5">
        <Button size="sm" variant={!type ? "default" : "outline"} asChild>
          <Link href={link({ type: "" })}>All types</Link>
        </Button>
        {CLIENT_REQUEST_TYPES.map((t) => (
          <Button key={t} size="sm" variant={type === t ? "default" : "outline"} asChild>
            <Link href={link({ type: t })}>
              {REQUEST_TYPE_LABELS[t]}
              {count.get(t) ? ` (${count.get(t)})` : ""}
            </Link>
          </Button>
        ))}
      </div>
      <div className="mb-5 flex flex-wrap gap-4 text-sm">
        {[
          ["open", "Open"],
          ["done", "Done"],
        ].map(([k, l]) => (
          <Link key={k} href={link({ state: k })} className={state === k ? "font-semibold" : "text-muted-foreground hover:underline"}>
            {l}
          </Link>
        ))}
        <span className="text-muted-foreground">|</span>
        {[
          ["all", "Everyone"],
          ["me", "Assigned to me"],
          ["none", "Unassigned"],
        ].map(([k, l]) => (
          <Link key={k} href={link({ who: k })} className={who === k ? "font-semibold" : "text-muted-foreground hover:underline"}>
            {l}
          </Link>
        ))}
      </div>
      <div className="space-y-3">
        {rows.length === 0 && <p className="text-muted-foreground py-12 text-center text-sm">Nothing here. 🎉</p>}
        {rows.map((r) => (
          <RequestCard
            key={r.id}
            staff={staff.map((s) => ({ id: s.id, label: `${s.name} · ${roleLabel(s.role)}` }))}
            r={{
              id: r.id,
              type: r.type,
              subject: r.subject,
              details: r.details,
              attachmentUrl: r.attachmentUrl,
              status: r.status,
              reply: r.reply,
              note: r.note,
              createdAt: r.createdAt.toISOString(),
              client: { id: r.userId, name: r.name, phone: r.phone },
              assignedTo: r.assignedTo,
              ai: canCoach(session.role) && r.type === "MEDICAL_REPORT" ? { state: aiState(r.user?.aiConsentAt), summary: r.aiSummary as ReportSummary | null } : undefined,
            }}
          />
        ))}
      </div>
    </>
  )
}
