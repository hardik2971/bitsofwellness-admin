import type { Metadata } from "next"
import Link from "next/link"

import { PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { requireAdmin } from "@/lib/auth"
import { clientScope, unreadByClient } from "@/lib/coaching"
import { prisma } from "@/lib/db"
import { formatDate } from "@/lib/format"
import { canUseClients } from "@/lib/roles"

export const metadata: Metadata = { title: "Chats" }
export const dynamic = "force-dynamic"

export default async function InboxPage({ searchParams }: PageProps<"/inbox">) {
  const session = await requireAdmin(canUseClients)
  const unreadOnly = (await searchParams).unread === "1"
  const scope = await clientScope(session)

  // Latest message per client, newest conversations first.
  const latest = await prisma.chatMessage.groupBy({
    by: ["userId"],
    where: { user: scope, ...(unreadOnly ? { fromUser: true, readAt: null } : {}) },
    _max: { id: true },
    orderBy: { _max: { id: "desc" } },
    take: 100,
  })
  const ids = latest.map((l) => l._max.id).filter((v): v is number => v !== null)
  const [messages, unread] = await Promise.all([
    prisma.chatMessage.findMany({
      where: { id: { in: ids } },
      include: { user: { select: { id: true, name: true, phone: true, coach: { select: { name: true } } } }, sender: { select: { name: true } } },
    }),
    unreadByClient(session),
  ])
  const byId = new Map(messages.map((m) => [m.id, m]))
  const threads = ids.map((id) => byId.get(id)!).filter(Boolean)

  return (
    <>
      <PageHeader title="Chats" description="Conversations with clients. New client messages show first; open one to reply." icon="comment" />
      <div className="mb-4 flex gap-2 text-sm">
        <Link href="/inbox" className={unreadOnly ? "text-muted-foreground hover:underline" : "font-semibold"}>
          All
        </Link>
        <span className="text-muted-foreground">·</span>
        <Link href="/inbox?unread=1" className={unreadOnly ? "font-semibold" : "text-muted-foreground hover:underline"}>
          Unread
        </Link>
      </div>
      <Card className="divide-y py-0">
        {threads.length === 0 && <p className="text-muted-foreground py-12 text-center text-sm">{unreadOnly ? "You're all caught up." : "No conversations yet."}</p>}
        {threads.map((m) => {
          const n = unread.get(m.userId) ?? 0
          return (
            <Link key={m.id} href={`/clients/${m.userId}?tab=chat`} className="hover:bg-muted/50 flex items-center gap-4 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2">
                  <span className={n ? "font-semibold" : "font-medium"}>{m.user.name || m.user.phone}</span>
                  {m.user.coach && <span className="text-muted-foreground text-xs">Coach: {m.user.coach.name}</span>}
                </p>
                <p className={`truncate text-sm ${n ? "text-foreground" : "text-muted-foreground"}`}>
                  {m.fromUser ? "" : `${m.sender?.name ?? "Team"}: `}
                  {m.body || (m.imageUrl ? "📷 Photo" : "")}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-muted-foreground text-xs">{formatDate(m.createdAt)}</p>
                {n > 0 && <Badge className="mt-1 bg-sky-100 text-sky-800">{n} new</Badge>}
              </div>
            </Link>
          )
        })}
      </Card>
    </>
  )
}
