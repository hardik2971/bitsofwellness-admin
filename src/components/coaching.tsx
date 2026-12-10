"use client"

import { Attachment01Icon, SentIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { DietDraftBox, MealAiPanel, ReportAiPanel } from "@/components/coach-ai"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import type { AiState, MealAnalysis, ReportSummary } from "@/lib/ai-types"
import { formatDate } from "@/lib/format"
import {
  MEAL_LABELS,
  MEAL_RATING_LABELS,
  MEAL_RATINGS,
  REQUEST_STATUS_COLORS,
  REQUEST_STATUS_LABELS,
  REQUEST_TYPE_LABELS,
} from "@/lib/roles"

async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? "Could not save")
  return data
}

async function uploadFile(file: File) {
  const form = new FormData()
  form.append("file", file)
  const res = await fetch("/api/admin/upload", { method: "POST", body: form })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? "Upload failed")
  return data.url as string
}

const isPdf = (url: string) => /\.pdf($|\?)/i.test(url)

// ---------------------------------------------------------------- Assign coach

export function AssignCoach({ clientId, coachId, coaches }: { clientId: number; coachId: number | null; coaches: { id: number; label: string }[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  async function change(v: string) {
    setBusy(true)
    try {
      await send(`/api/admin/coach/clients/${clientId}`, "PATCH", { coachId: v === "none" ? null : Number(v) })
      toast.success(v === "none" ? "Coach removed" : "Coach assigned, and the client got a welcome message")
      router.refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Select value={coachId ? String(coachId) : "none"} onValueChange={change} disabled={busy}>
      <SelectTrigger className="w-60">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">No coach</SelectItem>
        {coaches.map((c) => (
          <SelectItem key={c.id} value={String(c.id)}>
            {c.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

// ---------------------------------------------------------------- Chat

export type ChatMsg = { id: number; fromUser: boolean; body: string; imageUrl: string; senderName: string; readAt: string | null; createdAt: string }

export function ChatPanel({ clientId, clientName, initial }: { clientId: number; clientName: string; initial: ChatMsg[] }) {
  const [messages, setMessages] = useState(initial)
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const bottom = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const lastId = messages.at(-1)?.id ?? 0

  // Poll for new messages every 5 seconds while the chat is open.
  useEffect(() => {
    let stop = false
    const t = setInterval(async () => {
      const res = await fetch(`/api/admin/coach/clients/${clientId}/messages?after=${lastId}`).catch(() => null)
      if (!res?.ok || stop) return
      const data = (await res.json()) as { messages: ChatMsg[] }
      if (data.messages.length) setMessages((m) => [...m, ...data.messages.filter((n) => !m.some((x) => x.id === n.id))])
    }, 5000)
    return () => {
      stop = true
      clearInterval(t)
    }
  }, [clientId, lastId])

  useEffect(() => bottom.current?.scrollIntoView({ block: "end" }), [messages.length])

  async function post(body: string, imageUrl?: string) {
    setBusy(true)
    try {
      const data = await send(`/api/admin/coach/clients/${clientId}/messages`, "POST", { body, imageUrl })
      setMessages((m) => [...m, data.message])
      setText("")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function attach(file: File | undefined) {
    if (!file) return
    setBusy(true)
    try {
      const url = await uploadFile(file)
      await post(text.trim(), url)
    } catch (e) {
      toast.error((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Card className="flex h-[620px] flex-col gap-0 py-0">
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && <p className="text-muted-foreground py-16 text-center text-sm">No messages yet. Say hello to {clientName || "your client"}!</p>}
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.fromUser ? "justify-start" : "justify-end"}`}>
            <div className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${m.fromUser ? "bg-muted rounded-bl-sm" : "bg-primary text-primary-foreground rounded-br-sm"}`}>
              {m.imageUrl &&
                (isPdf(m.imageUrl) ? (
                  <a href={m.imageUrl} target="_blank" rel="noreferrer" className="mb-1 block underline">
                    Open PDF
                  </a>
                ) : (
                  <a href={m.imageUrl} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.imageUrl} alt="" className="mb-1 max-h-60 rounded-lg" />
                  </a>
                ))}
              {m.body && <p className="whitespace-pre-line">{m.body}</p>}
              <p className={`mt-1 text-[11px] ${m.fromUser ? "text-muted-foreground" : "text-primary-foreground/75"}`}>
                {m.fromUser ? "" : `${m.senderName || "Team"} · `}
                {formatDate(m.createdAt)}
                {!m.fromUser && m.readAt ? " · Seen" : ""}
              </p>
            </div>
          </div>
        ))}
        <div ref={bottom} />
      </div>
      <form
        className="flex items-end gap-2 border-t p-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim()) post(text.trim())
        }}
      >
        <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => attach(e.target.files?.[0])} />
        <Button type="button" variant="ghost" size="icon" disabled={busy} onClick={() => fileInput.current?.click()} aria-label="Attach a photo">
          <HugeiconsIcon icon={Attachment01Icon} />
        </Button>
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault()
              if (text.trim()) post(text.trim())
            }
          }}
          placeholder="Write a message… (Enter to send, Shift+Enter for a new line)"
          className="min-h-10 flex-1 resize-none"
          rows={1}
          maxLength={2000}
        />
        <Button type="submit" disabled={busy || !text.trim()}>
          <HugeiconsIcon icon={SentIcon} /> Send
        </Button>
      </form>
    </Card>
  )
}

// ---------------------------------------------------------------- Meal review

export type MealRow = {
  id: number
  day: string
  meal: string
  description: string
  photoUrl: string
  calories: number | null
  feedback: string
  rating: string
  reviewedBy: string
  reviewedAt: string | null
  aiAnalysis: MealAnalysis | null
}

const RATING_COLORS: Record<string, string> = {
  GREAT: "bg-primary/10 text-primary",
  OK: "bg-amber-100 text-amber-800",
  IMPROVE: "bg-red-100 text-red-800",
}

export function MealReview({ meal, canReview, ai }: { meal: MealRow; canReview: boolean; ai: AiState }) {
  const router = useRouter()
  const [rating, setRating] = useState(meal.rating)
  const [feedback, setFeedback] = useState(meal.feedback)
  const [calories, setCalories] = useState(meal.calories === null ? "" : String(meal.calories))
  const [editing, setEditing] = useState(!meal.reviewedAt && canReview)
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    try {
      await send(`/api/admin/coach/meals/${meal.id}`, "PATCH", { rating, feedback, ...(calories === "" ? {} : { calories: Number(calories) }) })
      toast.success("Feedback sent to the client")
      setEditing(false)
      router.refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex gap-3 rounded-lg border p-3">
      {meal.photoUrl ? (
        <a href={meal.photoUrl} target="_blank" rel="noreferrer" className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={meal.photoUrl} alt="" className="size-20 rounded-md object-cover" />
        </a>
      ) : (
        <div className="bg-muted text-muted-foreground flex size-20 shrink-0 items-center justify-center rounded-md text-xs">No photo</div>
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{MEAL_LABELS[meal.meal] ?? meal.meal}</span>
          {meal.calories ? <span className="text-muted-foreground text-xs">{meal.calories} kcal</span> : null}
          {meal.reviewedAt && meal.rating && <Badge className={RATING_COLORS[meal.rating]}>{MEAL_RATING_LABELS[meal.rating]}</Badge>}
          {!meal.reviewedAt && <Badge variant="outline">Not reviewed</Badge>}
        </div>
        <p className="text-sm whitespace-pre-line">{meal.description}</p>
        {editing ? (
          <div className="space-y-2">
            <MealAiPanel
              mealId={meal.id}
              state={ai}
              initial={meal.aiAnalysis}
              onUse={(a) => {
                setRating(a.rating)
                setFeedback(a.feedback)
                setCalories(String(a.kcal))
              }}
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {MEAL_RATINGS.map((r) => (
                <Button key={r} type="button" size="sm" variant={rating === r ? "default" : "outline"} onClick={() => setRating(rating === r ? "" : r)}>
                  {MEAL_RATING_LABELS[r]}
                </Button>
              ))}
              <label className="ml-auto flex items-center gap-1.5 text-xs">
                <Input value={calories} onChange={(e) => setCalories(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" className="h-8 w-20" aria-label="Calories" /> kcal
              </label>
            </div>
            <Textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Feedback for the client (optional)" rows={2} maxLength={1000} />
            <div className="flex gap-2">
              <Button size="sm" onClick={save} disabled={busy || (!rating && !feedback.trim())}>
                Send feedback
              </Button>
              {meal.reviewedAt && (
                <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              )}
            </div>
          </div>
        ) : (
          meal.reviewedAt && (
            <div className="bg-muted/50 rounded-md p-2 text-sm">
              {meal.feedback && <p className="whitespace-pre-line">{meal.feedback}</p>}
              <p className="text-muted-foreground mt-1 text-xs">
                {meal.reviewedBy} · {formatDate(meal.reviewedAt)}
                {canReview && (
                  <button type="button" className="ml-2 underline" onClick={() => setEditing(true)}>
                    Edit
                  </button>
                )}
              </p>
            </div>
          )
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Diet plan editor

type PlanMeal = { time: string; name: string; items: string }
export type PlanDraft = { title: string; notes: string; startsOn: string; endsOn: string; meals: PlanMeal[] }

const DEFAULT_MEALS: PlanMeal[] = [
  { time: "07:00", name: "Early morning", items: "" },
  { time: "08:30", name: "Breakfast", items: "" },
  { time: "11:00", name: "Mid-morning", items: "" },
  { time: "13:30", name: "Lunch", items: "" },
  { time: "17:00", name: "Evening snack", items: "" },
  { time: "20:00", name: "Dinner", items: "" },
]

export function DietPlanEditor({ clientId, current, today, ai }: { clientId: number; current: PlanDraft | null; today: string; ai: AiState }) {
  const router = useRouter()
  const [plan, setPlan] = useState<PlanDraft>(
    current ?? { title: "Diet plan", notes: "", startsOn: today, endsOn: "", meals: DEFAULT_MEALS },
  )
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<PlanDraft>) => setPlan((p) => ({ ...p, ...patch }))
  const setMeal = (i: number, patch: Partial<PlanMeal>) => set({ meals: plan.meals.map((m, j) => (j === i ? { ...m, ...patch } : m)) })

  async function publish() {
    const meals = plan.meals.filter((m) => m.items.trim())
    if (!meals.length) return toast.error("Fill in at least one meal")
    setBusy(true)
    try {
      await send(`/api/admin/coach/clients/${clientId}/diet-plan`, "POST", {
        title: plan.title,
        notes: plan.notes,
        startsOn: plan.startsOn,
        endsOn: plan.endsOn || null,
        meals,
      })
      toast.success("Diet plan shared with the client")
      router.refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <DietDraftBox clientId={clientId} state={ai} hasContent={plan.meals.some((m) => m.items.trim())} onDraft={(d) => set({ title: d.title, notes: d.notes, meals: d.meals })} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-3">
          <Label>Title</Label>
          <Input value={plan.title} onChange={(e) => set({ title: e.target.value })} maxLength={120} />
        </div>
        <div className="space-y-1.5">
          <Label>Starts</Label>
          <Input type="date" value={plan.startsOn} onChange={(e) => set({ startsOn: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>Ends (optional)</Label>
          <Input type="date" value={plan.endsOn} onChange={(e) => set({ endsOn: e.target.value })} />
        </div>
      </div>
      <div className="space-y-3">
        {plan.meals.map((m, i) => (
          <div key={i} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[110px_180px_1fr_auto]">
            <Input type="time" value={m.time} onChange={(e) => setMeal(i, { time: e.target.value })} aria-label="Time" />
            <Input value={m.name} onChange={(e) => setMeal(i, { name: e.target.value })} placeholder="Meal" maxLength={60} aria-label="Meal name" />
            <Textarea value={m.items} onChange={(e) => setMeal(i, { items: e.target.value })} placeholder="What to eat, one item per line" rows={Math.min(8, Math.max(2, m.items.split("\n").length))} maxLength={1000} />
            <Button variant="ghost" size="sm" onClick={() => set({ meals: plan.meals.filter((_, j) => j !== i) })}>
              Remove
            </Button>
          </div>
        ))}
        <Button variant="outline" size="sm" onClick={() => set({ meals: [...plan.meals, { time: "", name: "", items: "" }] })} disabled={plan.meals.length >= 15}>
          Add a meal
        </Button>
      </div>
      <div className="space-y-1.5">
        <Label>Notes for the client</Label>
        <Textarea value={plan.notes} onChange={(e) => set({ notes: e.target.value })} rows={4} placeholder="Water, supplements, foods to avoid, tips…" maxLength={5000} />
      </div>
      <Button onClick={publish} disabled={busy}>
        {current ? "Publish updated plan" : "Share plan with client"}
      </Button>
      <p className="text-muted-foreground text-xs">The client sees the new plan in the app right away and gets a chat message. Older plans are kept as history.</p>
    </div>
  )
}

// ---------------------------------------------------------------- Requests / support tickets

export type RequestRow = {
  id: number
  type: string
  subject: string
  details: string
  attachmentUrl: string
  status: string
  reply: string
  note: string
  createdAt: string
  client: { id: number | null; name: string; phone: string }
  assignedTo: { id: number; name: string } | null
  /** Set for coaches on medical reports. */
  ai?: { state: AiState; summary: ReportSummary | null }
}

export function RequestCard({ r, staff, showClient = true }: { r: RequestRow; staff: { id: number; label: string }[]; showClient?: boolean }) {
  const router = useRouter()
  const [reply, setReply] = useState("")
  const [busy, setBusy] = useState(false)
  const open = r.status === "NEW" || r.status === "CONTACTED" || r.status === "IN_PROGRESS"
  const approvable = r.type === "PAUSE_PLAN" || r.type === "WEIGHT_UPDATE" || r.type === "MEDICAL_REPORT"

  async function act(body: Record<string, unknown>, done: string) {
    setBusy(true)
    try {
      await send(`/api/admin/coach/requests/${r.id}`, "PATCH", body)
      toast.success(done)
      setReply("")
      router.refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{REQUEST_TYPE_LABELS[r.type] ?? r.type}</Badge>
              <Badge className={REQUEST_STATUS_COLORS[r.status]}>{REQUEST_STATUS_LABELS[r.status] ?? r.status}</Badge>
              <span className="text-muted-foreground text-xs">#{r.id} · {formatDate(r.createdAt)}</span>
            </div>
            <p className="mt-1.5 font-medium">{r.subject}</p>
            {showClient && (
              <p className="text-muted-foreground text-sm">
                {r.client.id ? (
                  <a href={`/clients/${r.client.id}`} className="hover:underline">
                    {r.client.name || "Unnamed"}
                  </a>
                ) : (
                  r.client.name || "Unnamed"
                )}{" "}
                · {r.client.phone}
              </p>
            )}
          </div>
          <Select value={r.assignedTo ? String(r.assignedTo.id) : "none"} onValueChange={(v) => act({ action: "assign", assignedToId: v === "none" ? null : Number(v) }, "Assigned")} disabled={busy}>
            <SelectTrigger className="w-52" size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Unassigned</SelectItem>
              {staff.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {r.details && <p className="bg-muted/50 rounded-md p-3 text-sm whitespace-pre-line">{r.details}</p>}
        {r.attachmentUrl && (
          <a href={r.attachmentUrl} target="_blank" rel="noreferrer" className="inline-block">
            {isPdf(r.attachmentUrl) ? (
              <span className="text-primary text-sm font-medium underline">Open attached PDF</span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.attachmentUrl} alt="Attachment" className="max-h-48 rounded-md border" />
            )}
          </a>
        )}
        {r.ai && r.attachmentUrl && <ReportAiPanel requestId={r.id} state={r.ai.state} initial={r.ai.summary} />}
        {r.reply && (
          <p className="border-primary/40 border-l-2 pl-3 text-sm">
            <span className="text-muted-foreground text-xs">Reply shown to the client</span>
            <br />
            {r.reply}
          </p>
        )}
        {open && (
          <div className="space-y-2">
            <Textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={2} maxLength={1000} placeholder="Reply to the client (they see it in the app)" />
            <div className="flex flex-wrap gap-2">
              {approvable && (
                <Button size="sm" disabled={busy} onClick={() => act({ action: "approve", reply: reply.trim() }, r.type === "PAUSE_PLAN" ? "Pause approved and the plan end moved" : "Approved")}>
                  {r.type === "PAUSE_PLAN" ? "Approve pause" : "Mark reviewed"}
                </Button>
              )}
              {r.type === "PAUSE_PLAN" && (
                <Button size="sm" variant="outline" disabled={busy || !reply.trim()} onClick={() => act({ action: "reject", reply: reply.trim() }, "Declined")}>
                  Decline
                </Button>
              )}
              <Button size="sm" variant={approvable ? "outline" : "default"} disabled={busy || !reply.trim()} onClick={() => act({ action: "reply", reply: reply.trim(), close: false }, "Reply sent")}>
                Send reply
              </Button>
              <Button size="sm" variant="outline" disabled={busy || !reply.trim()} onClick={() => act({ action: "reply", reply: reply.trim(), close: true }, "Replied and closed")}>
                Reply & close
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => act({ action: "status", status: "CLOSED" }, "Closed")}>
                Close without reply
              </Button>
            </div>
          </div>
        )}
        {!open && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => act({ action: "status", status: "IN_PROGRESS" }, "Reopened")}>
            Reopen
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------- Coach profile

export type CoachProfile = { name: string; title: string; bio: string; image: string; years: number; credentials: string }

export function CoachProfileForm({ initial, exists }: { initial: CoachProfile; exists: boolean }) {
  const router = useRouter()
  const [p, setP] = useState(initial)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<CoachProfile>) => setP((x) => ({ ...x, ...patch }))

  async function save() {
    setBusy(true)
    try {
      await send("/api/admin/coach/profile", "PUT", p)
      toast.success(exists ? "Profile updated" : "Profile created")
      router.refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function photo(file: File | undefined) {
    if (!file) return
    try {
      set({ image: await uploadFile(file) })
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  return (
    <div className="grid gap-6 md:grid-cols-[180px_1fr]">
      <div className="space-y-2">
        {p.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.image} alt="" className="aspect-square w-full rounded-xl object-cover" />
        ) : (
          <div className="bg-muted text-muted-foreground flex aspect-square w-full items-center justify-center rounded-xl text-sm">No photo</div>
        )}
        <Input type="file" accept="image/*" onChange={(e) => photo(e.target.files?.[0])} />
      </div>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Name</Label>
            <Input value={p.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} />
          </div>
          <div className="space-y-1.5">
            <Label>Title</Label>
            <Input value={p.title} onChange={(e) => set({ title: e.target.value })} placeholder="Clinical Dietitian" maxLength={120} />
          </div>
          <div className="space-y-1.5">
            <Label>Years of experience</Label>
            <Input type="number" min={0} max={60} value={p.years} onChange={(e) => set({ years: Number(e.target.value) || 0 })} />
          </div>
          <div className="space-y-1.5">
            <Label>Credentials</Label>
            <Input value={p.credentials} onChange={(e) => set({ credentials: e.target.value })} placeholder="M.Sc. Nutrition, RD" maxLength={300} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>About you</Label>
          <Textarea value={p.bio} onChange={(e) => set({ bio: e.target.value })} rows={6} maxLength={3000} />
        </div>
        <Button onClick={save} disabled={busy || p.name.trim().length < 2 || p.title.trim().length < 2}>
          Save profile
        </Button>
      </div>
    </div>
  )
}

// ---------- Plan benefits ----------

export type BenefitRow = { key: string; label: string; total: number; used: number; left: number; uses: { id: number; usedOn: string; note: string }[] }

/** Tracked extras of the client's plan (body scale, blood tests...): staff tick them off as they're delivered. */
export function PlanBenefits({ clientId, initial, today }: { clientId: number; initial: BenefitRow[]; today: string }) {
  const [rows, setRows] = useState(initial)
  const [adding, setAdding] = useState<string | null>(null)
  const [usedOn, setUsedOn] = useState(today)
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const url = `/api/admin/coach/clients/${clientId}/benefits`

  async function record(key: string) {
    setBusy(true)
    try {
      const data = await send(url, "POST", { key, usedOn, note })
      setRows(data.benefits)
      setAdding(null)
      setNote("")
      toast.success("Recorded. The client has been notified.")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function undo(useId: number) {
    if (!confirm("Remove this entry?")) return
    try {
      const res = await fetch(`${url}?useId=${useId}`, { method: "DELETE" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? "Could not remove it")
      setRows(data.benefits)
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  return (
    <div className="space-y-3">
      {rows.map((b) => (
        <div key={b.key} className="space-y-1.5 border-b pb-3 last:border-0 last:pb-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium">{b.label}</span>
            <Badge variant="outline" className={b.left ? "" : "bg-muted"}>
              {b.used} / {b.total}
            </Badge>
          </div>
          {b.uses.map((u) => (
            <p key={u.id} className="text-muted-foreground flex items-center justify-between gap-2 text-xs">
              <span>
                {formatDate(`${u.usedOn}T00:00:00+05:30`, false)}
                {u.note ? ` · ${u.note}` : ""}
              </span>
              <button type="button" className="hover:text-destructive underline" onClick={() => undo(u.id)}>
                Undo
              </button>
            </p>
          ))}
          {adding === b.key ? (
            <div className="space-y-1.5">
              <Input type="date" value={usedOn} max={today} onChange={(e) => setUsedOn(e.target.value)} />
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional): lab, doctor, tracking no." maxLength={255} />
              <div className="flex gap-2">
                <Button size="sm" disabled={busy} onClick={() => record(b.key)}>
                  Save
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAdding(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            b.left > 0 && (
              <Button size="sm" variant="outline" className="w-full" onClick={() => { setAdding(b.key); setUsedOn(today) }}>
                Record one ({b.left} left)
              </Button>
            )
          )}
        </div>
      ))}
    </div>
  )
}
