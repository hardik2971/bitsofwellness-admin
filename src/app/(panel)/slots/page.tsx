import type { Metadata } from "next"

import { PageHeader } from "@/components/page-header"
import { requireAdmin } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { canUseCrm, roleLabel, seesAllLeads } from "@/lib/roles"

import { SlotsManager } from "./slots-manager"

export const metadata: Metadata = { title: "Call Slots" }
export const dynamic = "force-dynamic"

export default async function SlotsPage() {
  const session = await requireAdmin(canUseCrm)
  const all = seesAllLeads(session.role)
  const staff = all
    ? await prisma.admin.findMany({ where: { isActive: true, role: { notIn: ["EDITOR", "DEMO"] } }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } })
    : []
  return (
    <>
      <PageHeader
        title="Call Slots"
        description="Times you are free for consultation calls. Customers pick one when they book on the website, and the lead comes straight to whoever owns that slot."
        icon="calendar"
      />
      <SlotsManager meId={session.adminId} staff={staff.map((s) => ({ id: s.id, label: `${s.name} · ${roleLabel(s.role)}` }))} />
    </>
  )
}
