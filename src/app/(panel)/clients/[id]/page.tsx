import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { AssignCoach, ChatPanel, DietPlanEditor, MealReview, PlanBenefits, RequestCard } from "@/components/coaching"
import { PageHeader } from "@/components/page-header"
import { TierBadge } from "@/components/tier-badge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { aiState } from "@/lib/ai"
import type { MealAnalysis, ReportSummary } from "@/lib/ai-types"
import { requireAdmin } from "@/lib/auth"
import { assignableCoaches, clientScope, dayString, openRequestWhere, planMeals, todayIST } from "@/lib/coaching"
import { prisma } from "@/lib/db"
import { formatDate } from "@/lib/format"
import { benefitStatus, runningSubscription } from "@/lib/plan-tiers"
import { canCoach, canUseClients, LEAD_ROLES, roleLabel } from "@/lib/roles"

export const metadata: Metadata = { title: "Client" }
export const dynamic = "force-dynamic"

const TABS = ["chat", "meals", "plan", "requests", "progress"] as const

export default async function ClientPage({ params, searchParams }: PageProps<"/clients/[id]">) {
  const session = await requireAdmin(canUseClients)
  const id = Number((await params).id)
  if (!Number.isInteger(id)) notFound()
  const sp = await searchParams
  const tab = TABS.includes(sp.tab as (typeof TABS)[number]) ? (sp.tab as string) : "chat"
  const now = new Date()

  const client = await prisma.appUser.findFirst({
    where: { AND: [{ id }, await clientScope(session)] },
    include: {
      coach: { select: { id: true, name: true } },
      subscriptions: { orderBy: { startDate: "desc" }, take: 5 },
      weightLogs: { orderBy: { loggedAt: "desc" }, take: 30 },
    },
  })
  if (!client) notFound()

  const running = await runningSubscription(id, now)
  const [messages, meals, plans, requests, coaches, staff, openCount, benefits] = await Promise.all([
    prisma.chatMessage.findMany({ where: { userId: id }, orderBy: { id: "desc" }, take: 200, include: { sender: { select: { name: true } } } }),
    prisma.mealLog.findMany({ where: { userId: id }, orderBy: [{ day: "desc" }, { createdAt: "desc" }], take: 120, include: { reviewedBy: { select: { name: true } } } }),
    prisma.dietPlan.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 10, include: { createdBy: { select: { name: true } } } }),
    prisma.request.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 50, omit: { aiSummary: false }, include: { assignedTo: { select: { id: true, name: true } } } }),
    assignableCoaches(session),
    prisma.admin.findMany({ where: { isActive: true, role: { in: LEAD_ROLES } }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } }),
    prisma.request.count({ where: { userId: id, ...openRequestWhere } }),
    benefitStatus(running),
  ])
  // Opening the chat tab marks the client's messages read.
  if (tab === "chat") await prisma.chatMessage.updateMany({ where: { userId: id, fromUser: true, readAt: null }, data: { readAt: now } })

  const active = plans.find((p) => p.isActive)
  const sub = running
  const toReview = meals.filter((m) => !m.reviewedAt).length
  const coachOptions = coaches.map((c) => ({ id: c.id, label: `${c.name} · ${roleLabel(c.role)}` }))
  const staffOptions = staff.map((s) => ({ id: s.id, label: `${s.name} · ${roleLabel(s.role)}` }))
  const mayCoach = canCoach(session.role)
  const ai = aiState(client.aiConsentAt)

  const mealsByDay = new Map<string, typeof meals>()
  for (const m of meals) {
    const k = dayString(m.day)
    mealsByDay.set(k, [...(mealsByDay.get(k) ?? []), m])
  }

  const facts: [string, string][] = [
    ["Phone", `${client.countryCode} ${client.phone}`],
    ["Email", client.email || "—"],
    ["Gender", client.gender || "—"],
    ["Age", client.dob ? String(Math.floor((now.getTime() - client.dob.getTime()) / (365.25 * 86_400_000))) : "—"],
    ["Height", client.heightCm ? `${client.heightCm} cm` : "—"],
    ["Weight", client.weightKg ? `${client.weightKg} kg` : "—"],
    ["Goal weight", client.targetWeightKg ? `${client.targetWeightKg} kg` : "—"],
    ["Goal", client.goal || "—"],
    ["Activity", client.activityLevel || "—"],
    ["Diet", client.dietPreference || "—"],
    ["Health", Array.isArray(client.healthConditions) && client.healthConditions.length ? client.healthConditions.join(", ") : "—"],
    ["Coach since", formatDate(client.coachSince, false)],
  ]

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link href="/clients">
          <HugeiconsIcon icon={ArrowLeft01Icon} /> All clients
        </Link>
      </Button>
      {sub && sub.tier !== "STARTER" && (
        <div className="-mb-3 flex items-center gap-2 text-sm">
          <TierBadge tier={sub.tier} />
          <span className="text-muted-foreground">{sub.tier === "ELITE" ? "Top priority client: reply first." : "Priority client."}</span>
        </div>
      )}
      <PageHeader
        title={client.name || "Unnamed client"}
        description={sub ? `${sub.planName} · ${sub.pausedUntil && sub.pausedUntil > now ? `paused until ${formatDate(sub.pausedUntil, false)}` : sub.endDate ? `ends ${formatDate(sub.endDate, false)}` : "no end date"}` : "No active plan"}
        icon="doctor"
        actions={<AssignCoach clientId={client.id} coachId={client.coachId} coaches={coachOptions} />}
      />

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {facts.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <span className="text-muted-foreground">{k}</span>
                <span className="text-right font-medium">{v}</span>
              </div>
            ))}
            <Button variant="outline" size="sm" asChild className="mt-2 w-full">
              <a href={`https://wa.me/${client.countryCode.replace(/\D/g, "")}${client.phone}`} target="_blank" rel="noreferrer">
                WhatsApp
              </a>
            </Button>
          </CardContent>
        </Card>
        {benefits.length > 0 && (
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>Plan benefits</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              <PlanBenefits clientId={client.id} initial={benefits} today={todayIST()} />
            </CardContent>
          </Card>
        )}
        </div>

        <Tabs defaultValue={tab}>
          <TabsList>
            <TabsTrigger value="chat">Chat</TabsTrigger>
            <TabsTrigger value="meals">
              Meals {toReview > 0 && <Badge className="ml-1 bg-amber-100 text-amber-800">{toReview}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="plan">Diet plan</TabsTrigger>
            <TabsTrigger value="requests">
              Requests {openCount > 0 && <Badge className="ml-1 bg-violet-100 text-violet-800">{openCount}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="progress">Progress</TabsTrigger>
          </TabsList>

          <TabsContent value="chat">
            <ChatPanel
              clientId={client.id}
              clientName={client.name}
              initial={messages.reverse().map((m) => ({
                id: m.id,
                fromUser: m.fromUser,
                body: m.body,
                imageUrl: m.imageUrl,
                senderName: m.sender?.name ?? "",
                readAt: m.readAt?.toISOString() ?? null,
                createdAt: m.createdAt.toISOString(),
              }))}
            />
          </TabsContent>

          <TabsContent value="meals" className="space-y-5">
            {meals.length === 0 && <p className="text-muted-foreground py-10 text-center text-sm">No meals logged yet. The client logs meals from My Coach → Meal log in the app.</p>}
            {[...mealsByDay.entries()].map(([day, list]) => (
              <section key={day} className="space-y-2">
                <h3 className="text-sm font-semibold">{formatDate(`${day}T00:00:00+05:30`, false)}</h3>
                {list.map((m) => (
                  <MealReview
                    key={m.id}
                    canReview={mayCoach}
                    ai={ai}
                    meal={{
                      id: m.id,
                      day,
                      meal: m.meal,
                      description: m.description,
                      photoUrl: m.photoUrl,
                      calories: m.calories,
                      feedback: m.feedback,
                      rating: m.rating,
                      reviewedBy: m.reviewedBy?.name ?? "",
                      reviewedAt: m.reviewedAt?.toISOString() ?? null,
                      aiAnalysis: mayCoach ? (m.aiAnalysis as MealAnalysis | null) : null,
                    }}
                  />
                ))}
              </section>
            ))}
          </TabsContent>

          <TabsContent value="plan" className="space-y-4">
            <Card>
              <CardContent>
                {mayCoach ? (
                  <DietPlanEditor
                    clientId={client.id}
                    today={todayIST()}
                    ai={ai}
                    current={
                      active
                        ? { title: active.title, notes: active.notes, startsOn: dayString(active.startsOn), endsOn: active.endsOn ? dayString(active.endsOn) : "", meals: planMeals(active.meals) }
                        : null
                    }
                  />
                ) : active ? (
                  <div className="space-y-2 text-sm">
                    <p className="font-medium">{active.title}</p>
                    {planMeals(active.meals).map((m, i) => (
                      <p key={i}>
                        <span className="text-muted-foreground">{m.time} {m.name}:</span> {m.items}
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">No diet plan yet. Only dietitians can write plans.</p>
                )}
              </CardContent>
            </Card>
            {plans.length > 1 && (
              <Card>
                <CardHeader>
                  <CardTitle>Earlier plans</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  {plans
                    .filter((p) => !p.isActive)
                    .map((p) => (
                      <p key={p.id}>
                        {p.title} · {formatDate(p.createdAt, false)}
                        {p.createdBy ? ` · ${p.createdBy.name}` : ""}
                      </p>
                    ))}
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="requests" className="space-y-3">
            {requests.length === 0 && <p className="text-muted-foreground py-10 text-center text-sm">No requests from this client.</p>}
            {requests.map((r) => (
              <RequestCard
                key={r.id}
                showClient={false}
                staff={staffOptions}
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
                  client: { id: client.id, name: client.name, phone: client.phone },
                  assignedTo: r.assignedTo,
                  ai: mayCoach && r.type === "MEDICAL_REPORT" ? { state: ai, summary: r.aiSummary as ReportSummary | null } : undefined,
                }}
              />
            ))}
          </TabsContent>

          <TabsContent value="progress">
            <Card>
              <CardHeader>
                <CardTitle>Weight log</CardTitle>
              </CardHeader>
              <CardContent>
                {client.weightLogs.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No weights logged yet.</p>
                ) : (
                  <table className="w-full text-sm">
                    <tbody>
                      {client.weightLogs.map((w, i) => {
                        const prev = client.weightLogs[i + 1]
                        const diff = prev ? Math.round((w.kg - prev.kg) * 10) / 10 : 0
                        return (
                          <tr key={w.id} className="border-b last:border-0">
                            <td className="text-muted-foreground py-2">{formatDate(w.loggedAt)}</td>
                            <td className="py-2 text-right font-medium">{w.kg} kg</td>
                            <td className={`w-20 py-2 text-right text-xs ${diff < 0 ? "text-primary" : diff > 0 ? "text-rose-700" : "text-muted-foreground"}`}>
                              {diff ? `${diff > 0 ? "+" : ""}${diff}` : ""}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
