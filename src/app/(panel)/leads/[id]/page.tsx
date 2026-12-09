import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { requireAdmin } from "@/lib/auth"
import { assignableStaff, leadScope, slotText } from "@/lib/crm"
import { prisma } from "@/lib/db"
import { formatDate, rupees } from "@/lib/format"
import { canAssignAll, canUseCrm, LEAD_SOURCE_LABELS, LEAD_STATUS_COLORS, LEAD_STATUS_LABELS, roleLabel, seesAllLeads } from "@/lib/roles"

import { LeadActions } from "./lead-actions"

export const metadata: Metadata = { title: "Lead" }
export const dynamic = "force-dynamic"

const KIND_LABEL: Record<string, string> = {
  CREATED: "Created",
  ENQUIRY: "Enquiry",
  NOTE: "Note",
  STATUS: "Update",
  ASSIGN: "Assignment",
  CALL: "Call",
  WHATSAPP: "WhatsApp",
  SLOT: "Call slot",
  PAYMENT: "Payment",
}

export default async function LeadPage({ params }: PageProps<"/leads/[id]">) {
  const session = await requireAdmin(canUseCrm)
  const id = Number((await params).id)
  if (!Number.isInteger(id)) notFound()
  const lead = await prisma.lead.findFirst({
    where: { AND: [{ id }, await leadScope(session)] },
    include: {
      assignedTo: { select: { id: true, name: true, role: true } },
      user: { select: { id: true } },
      slot: { include: { admin: { select: { name: true } } } },
      activities: { orderBy: { id: "desc" }, include: { admin: { select: { name: true } } } },
    },
  })
  if (!lead) notFound()

  const slotOwners = seesAllLeads(session.role) ? undefined : [lead.assignedToId ?? session.adminId]
  const [staff, templates, zoom, freeSlots] = await Promise.all([
    assignableStaff(session),
    prisma.messageTemplate.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.setting.findUnique({ where: { key: "sales.zoomLink" } }),
    prisma.callSlot.findMany({
      where: { leadId: null, startsAt: { gt: new Date() }, ...(slotOwners ? { adminId: { in: slotOwners } } : {}) },
      orderBy: { startsAt: "asc" },
      take: 120,
      include: { admin: { select: { name: true } } },
    }),
  ])

  const isMine = lead.assignedToId === session.adminId
  const canAssign = canAssignAll(session.role) || staff.length > 1
  const details: [string, string][] = [
    ["Phone", lead.phone],
    ["Email", lead.email || "—"],
    ["City", lead.city || "—"],
    ["Age", lead.age ? String(lead.age) : "—"],
    ["Gender", lead.gender || "—"],
    ["Goal", lead.goal || "—"],
    ["Source", LEAD_SOURCE_LABELS[lead.source] ?? lead.source],
    ["Interested in", lead.interest || "—"],
    ["Received", formatDate(lead.createdAt)],
    ["Follow-up", formatDate(lead.followUpAt)],
    ["Deal value", lead.dealValue ? rupees(lead.dealValue) : "—"],
    ...(lead.convertedAt ? ([["Converted", formatDate(lead.convertedAt)]] as [string, string][]) : []),
    ...(lead.status === "LOST" && lead.lostReason ? ([["Lost because", lead.lostReason]] as [string, string][]) : []),
  ]

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link href="/leads">
          <HugeiconsIcon icon={ArrowLeft01Icon} /> All leads
        </Link>
      </Button>
      <PageHeader
        title={lead.name || "Unnamed lead"}
        description={`Lead #${lead.id} · ${lead.assignedTo ? `${lead.assignedTo.name} (${roleLabel(lead.assignedTo.role)})${lead.assignStatus === "PENDING" ? ", not accepted yet" : ""}` : "Unassigned"}`}
        icon="leads"
        actions={
          <>
            <Badge className={LEAD_STATUS_COLORS[lead.status]}>{LEAD_STATUS_LABELS[lead.status]}</Badge>
            <Button size="sm" asChild>
              <Link href={`/payments?${new URLSearchParams({ new: "1", leadId: String(lead.id), name: lead.name, phone: lead.phone, email: lead.email })}`}>
                Request payment
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              {details.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <span className="text-muted-foreground">{k}</span>
                  <span className="text-right font-medium">{v}</span>
                </div>
              ))}
              {lead.details && <p className="bg-muted/50 mt-3 rounded-md p-3 whitespace-pre-line">{lead.details}</p>}
              {lead.user && (
                <Button variant="outline" size="sm" asChild className="mt-2 w-full">
                  <Link href={`/users/${lead.user.id}`}>Open app profile</Link>
                </Button>
              )}
            </CardContent>
          </Card>
          {lead.slot && (
            <Card>
              <CardHeader>
                <CardTitle>Consultation call</CardTitle>
              </CardHeader>
              <CardContent className="text-sm">
                <p className="font-medium">{slotText(lead.slot.startsAt)}</p>
                <p className="text-muted-foreground">
                  {lead.slot.durationMins} min with {lead.slot.admin.name}
                </p>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-4 lg:col-span-2">
          <LeadActions
            lead={{
              id: lead.id,
              name: lead.name,
              phone: lead.phone,
              status: lead.status,
              followUpAt: lead.followUpAt?.toISOString() ?? null,
              dealValue: lead.dealValue,
              lostReason: lead.lostReason,
              assignedToId: lead.assignedToId,
              assignStatus: lead.assignStatus,
              slotText: lead.slot ? slotText(lead.slot.startsAt) : "",
              slotId: lead.slot?.id ?? null,
            }}
            me={{ id: session.adminId, name: session.name }}
            isMine={isMine}
            canAssign={canAssign}
            canUnassign={canAssignAll(session.role)}
            staff={staff.map((s) => ({ id: s.id, label: `${s.name} · ${roleLabel(s.role)}` }))}
            templates={templates.map((t) => ({ id: t.id, title: t.title, language: t.language, body: t.body }))}
            zoomLink={zoom?.value ?? ""}
            freeSlots={freeSlots.map((s) => ({ id: s.id, label: `${slotText(s.startsAt)}${slotOwners ? "" : ` · ${s.admin.name}`}` }))}
          />

          <Card>
            <CardHeader>
              <CardTitle>Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="space-y-4">
                {lead.activities.map((a) => (
                  <li key={a.id} className="border-primary/30 border-l-2 pl-3 text-sm">
                    <p className="text-muted-foreground text-xs">
                      <span className="text-foreground font-medium">{KIND_LABEL[a.kind] ?? a.kind}</span> · {formatDate(a.createdAt)}
                      {a.admin ? ` · ${a.admin.name}` : " · automatic"}
                    </p>
                    <p className="mt-0.5 whitespace-pre-line">{a.text}</p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
