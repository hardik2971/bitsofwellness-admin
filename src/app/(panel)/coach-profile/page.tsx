import type { Metadata } from "next"

import { CoachProfileForm } from "@/components/coaching"
import { PageHeader } from "@/components/page-header"
import { Card, CardContent } from "@/components/ui/card"
import { requireAdmin } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { canCoach } from "@/lib/roles"

export const metadata: Metadata = { title: "My coach profile" }
export const dynamic = "force-dynamic"

export default async function CoachProfilePage() {
  const session = await requireAdmin(canCoach)
  const profile = await prisma.dietitian.findUnique({ where: { adminId: session.adminId } })
  return (
    <>
      <PageHeader
        title="My coach profile"
        description={
          "Your clients see this in the app's My Coach screen. A super admin can also list you among the experts in the app and on the website (Content → Dietitians)."
        }
        icon="doctor"
      />
      <Card>
        <CardContent>
          <CoachProfileForm
            exists={!!profile}
            initial={{
              name: profile?.name ?? session.name,
              title: profile?.title ?? "",
              bio: profile?.bio ?? "",
              image: profile?.image ?? "",
              years: profile?.years ?? 0,
              credentials: profile?.credentials ?? "",
            }}
          />
        </CardContent>
      </Card>
    </>
  )
}
