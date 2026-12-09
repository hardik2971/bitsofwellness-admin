import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { PageHeader } from "@/components/page-header"
import { requireAdmin } from "@/lib/auth"

import { AdminsManager } from "./admins-manager"

export const metadata: Metadata = { title: "Staff & Roles" }

export default async function AdminsPage() {
  const session = await requireAdmin()
  if (session.role !== "SUPER_ADMIN") redirect("/dashboard")
  return (
    <>
      <PageHeader
        title="Staff & Roles"
        description="Everyone who can sign in to this panel. Their role decides what they see: content editors manage the app and website, sales and dietitians work leads, super admins do everything."
        icon="admins"
      />
      <AdminsManager currentId={session.adminId} />
    </>
  )
}
