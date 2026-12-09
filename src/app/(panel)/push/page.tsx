import type { Metadata } from "next"

import { PageHeader } from "@/components/page-header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { requireAdmin } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { formatDate } from "@/lib/format"
import { pushConfigured } from "@/lib/push"
import { canSendPush, PUSH_LINK_LABELS } from "@/lib/roles"

import { PushComposer } from "./push-composer"

export const metadata: Metadata = { title: "Push notifications" }
export const dynamic = "force-dynamic"

const AUDIENCE: Record<string, string> = { all: "Everyone", members: "Active plans", expired: "Expired plans" }

export default async function PushPage() {
  await requireAdmin(canSendPush)
  const [history, devices, videos] = await Promise.all([
    prisma.pushCampaign.findMany({ orderBy: { id: "desc" }, take: 50, include: { createdBy: { select: { name: true } } } }),
    prisma.pushToken.count(),
    prisma.video.findMany({ where: { isActive: true }, orderBy: { publishedAt: "desc" }, take: 100, select: { id: true, title: true } }),
  ])
  const ready = pushConfigured()

  return (
    <>
      <PageHeader
        title="Push notifications"
        description={`Send a notification to app users' phones. ${devices} ${devices === 1 ? "device has" : "devices have"} notifications turned on. Clients also get automatic pushes for coach messages, meal reviews, diet plans and request replies.`}
        icon="push"
      />
      {!ready && (
        <Card className="mb-6 border-amber-300 bg-amber-50">
          <CardContent className="text-sm text-amber-900">
            Push isn&apos;t set up yet. Create a Firebase project, then add its service account JSON to the admin&apos;s Vercel environment as{" "}
            <code>FIREBASE_SERVICE_ACCOUNT</code> and build the app with the Firebase keys. Until then nothing is sent.
          </CardContent>
        </Card>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>New notification</CardTitle>
          </CardHeader>
          <CardContent>
            <PushComposer disabled={!ready} videos={videos} />
          </CardContent>
        </Card>
        <Card className="h-fit py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sent</TableHead>
                <TableHead>Message</TableHead>
                <TableHead>To</TableHead>
                <TableHead className="text-right">Delivered</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-muted-foreground py-10 text-center">
                    Nothing sent yet.
                  </TableCell>
                </TableRow>
              )}
              {history.map((h) => (
                <TableRow key={h.id}>
                  <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                    {formatDate(h.createdAt)}
                    {h.createdBy ? <p>{h.createdBy.name}</p> : null}
                  </TableCell>
                  <TableCell className="max-w-72">
                    <p className="truncate font-medium">{h.title}</p>
                    <p className="text-muted-foreground truncate text-xs">{h.body}</p>
                    {h.link && <p className="text-muted-foreground text-xs">Opens: {PUSH_LINK_LABELS[h.link] ?? h.link}</p>}
                  </TableCell>
                  <TableCell className="text-sm">{AUDIENCE[h.audience] ?? h.audience}</TableCell>
                  <TableCell className="text-right text-sm">
                    {h.audience === "all" ? (h.sent ? "Broadcast" : "Failed") : `${h.sent}${h.failed ? ` (${h.failed} failed)` : ""}`}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
    </>
  )
}
