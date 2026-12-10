"use client"

import { useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import type { AiState, DietDraft, MealAnalysis, ReportSummary } from "@/lib/ai-types"
import { formatDate } from "@/lib/format"
import { MEAL_RATING_LABELS } from "@/lib/roles"

// AI drafts for coaches. Each one is checked by a person before anything reaches the client.

async function ask<T>(url: string, body: unknown = {}): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? "The AI couldn't answer. Please try again.")
  return data as T
}

function useAsk() {
  const [busy, setBusy] = useState(false)
  async function run(fn: () => Promise<void>) {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return { busy, run }
}

const NoConsent = () => <p className="text-muted-foreground text-xs">AI help is off for this client. They can turn it on in the app: My Coach.</p>

export function MealAiPanel({ mealId, state, initial, onUse }: { mealId: number; state: AiState; initial: MealAnalysis | null; onUse: (a: MealAnalysis) => void }) {
  const [a, setA] = useState(initial)
  const { busy, run } = useAsk()
  if (state === "off") return null
  if (state === "no-consent") return <NoConsent />
  const analyse = () => run(async () => setA((await ask<{ analysis: MealAnalysis }>(`/api/admin/coach/meals/${mealId}/ai`)).analysis))
  if (!a) {
    return (
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={analyse}>
        {busy ? "Analysing…" : "Analyse with AI"}
      </Button>
    )
  }
  return (
    <div className="bg-muted/50 space-y-2 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">AI estimate</span>
        <Badge variant="outline">{a.confidence.toLowerCase()} confidence</Badge>
      </div>
      {a.isFood ? (
        <>
          <p>
            <b>{a.kcal} kcal</b> · protein {a.proteinG} g · carbs {a.carbsG} g · fat {a.fatG} g · {MEAL_RATING_LABELS[a.rating]}
          </p>
          <ul className="text-muted-foreground text-xs">
            {a.items.map((i, n) => (
              <li key={n}>
                {i.name}, {i.portion}: {i.kcal} kcal
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>No food found in this entry.</p>
      )}
      {a.coachNote && <p className="rounded bg-amber-50 p-2 text-xs text-amber-900">For you: {a.coachNote}</p>}
      <div className="flex gap-2">
        {a.isFood && (
          <Button type="button" size="sm" onClick={() => onUse(a)}>
            Fill in below
          </Button>
        )}
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={analyse}>
          {busy ? "Analysing…" : "Analyse again"}
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">An estimate. Check it, then send your feedback below.</p>
    </div>
  )
}

const STATUS: Record<string, string> = { LOW: "bg-sky-100 text-sky-800", HIGH: "bg-red-100 text-red-800", UNCLEAR: "bg-amber-100 text-amber-800", NORMAL: "" }
const STATUS_LABEL: Record<string, string> = { LOW: "Low", HIGH: "High", UNCLEAR: "Check", NORMAL: "Normal" }

export function ReportAiPanel({ requestId, state, initial }: { requestId: number; state: AiState; initial: ReportSummary | null }) {
  const [s, setS] = useState(initial)
  const [all, setAll] = useState(false)
  const { busy, run } = useAsk()
  if (state === "off") return null
  if (state === "no-consent") return <NoConsent />
  const summarise = () => run(async () => setS((await ask<{ summary: ReportSummary }>(`/api/admin/coach/requests/${requestId}/ai`)).summary))
  if (!s) {
    return (
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={summarise}>
        {busy ? "Reading the report… this can take a minute" : "Summarise with AI"}
      </Button>
    )
  }
  const flagged = s.values.filter((v) => v.status !== "NORMAL")
  const rows = all ? s.values : flagged
  return (
    <div className="space-y-3 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">AI summary</span>
        <span className="text-muted-foreground text-xs">
          {s.reportDate ? `Report dated ${s.reportDate} · ` : ""}made {formatDate(s.at)} · only staff see this
        </span>
      </div>
      {!s.isMedicalReport && <p className="rounded bg-amber-50 p-2 text-amber-900">This doesn&apos;t look like a medical report.</p>}
      {s.needsDoctor && <p className="rounded bg-red-50 p-2 font-medium text-red-900">Suggest seeing a doctor: {s.doctorReason}</p>}
      <p>{s.summary}</p>
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1 pr-3 font-medium">Test</th>
                <th className="py-1 pr-3 font-medium">Value</th>
                <th className="py-1 pr-3 font-medium">Range on report</th>
                <th className="py-1 pr-3 font-medium">Result</th>
                <th className="py-1 font-medium">Page</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((v, i) => (
                <tr key={i} className="border-t">
                  <td className="py-1 pr-3">{v.name}</td>
                  <td className="py-1 pr-3 font-medium">
                    {v.value} {v.unit}
                  </td>
                  <td className="py-1 pr-3">{v.range || "—"}</td>
                  <td className="py-1 pr-3">
                    <Badge variant="outline" className={STATUS[v.status]}>
                      {STATUS_LABEL[v.status]}
                    </Badge>
                  </td>
                  <td className="py-1">{v.page}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {s.values.length > flagged.length && (
        <button type="button" className="text-xs underline" onClick={() => setAll(!all)}>
          {all ? "Show only values to look at" : `Show all ${s.values.length} values`}
        </button>
      )}
      {s.dietPoints.length > 0 && (
        <div>
          <p className="font-medium">Diet points to consider</p>
          <ul className="list-disc pl-5">
            {s.dietPoints.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
      )}
      {s.unreadable && <p className="rounded bg-amber-50 p-2 text-xs text-amber-900">Not readable: {s.unreadable}</p>}
      <p className="text-muted-foreground text-xs">
        Check the values against the original before acting on them. This is not a diagnosis.{" "}
        <button type="button" className="underline" disabled={busy} onClick={summarise}>
          {busy ? "Reading…" : "Read again"}
        </button>
      </p>
    </div>
  )
}

export function DietDraftBox({ clientId, state, hasContent, onDraft }: { clientId: number; state: AiState; hasContent: boolean; onDraft: (d: DietDraft) => void }) {
  const [instructions, setInstructions] = useState("")
  const [note, setNote] = useState("")
  const { busy, run } = useAsk()
  if (state === "off") return null
  if (state === "no-consent") return <NoConsent />
  const draft = () => {
    if (hasContent && !confirm("Replace what's in the form with an AI draft? The plan the client has now stays until you publish.")) return
    return run(async () => {
      const { draft: d } = await ask<{ draft: DietDraft }>(`/api/admin/coach/clients/${clientId}/diet-plan/ai`, { instructions })
      onDraft(d)
      setNote(d.coachNote)
      toast.success("Draft ready. Check it before sharing.")
    })
  }
  return (
    <div className="bg-muted/50 space-y-2 rounded-lg border p-3">
      <p className="text-sm font-medium">Draft a 7-day plan with AI</p>
      <Textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={2} maxLength={1000} placeholder="Instructions (optional): 1,500 kcal, no dairy, Gujarati food, fasts on Monday…" />
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={draft}>
        {busy ? "Writing the draft… this can take a minute" : "Draft with AI"}
      </Button>
      {note && <p className="rounded bg-amber-50 p-2 text-xs whitespace-pre-line text-amber-900">For you, not the client: {note}</p>}
      <p className="text-muted-foreground text-xs">Uses the client&apos;s profile, weights, recent meals and reviewed reports. The client sees it only after you edit and share it.</p>
    </div>
  )
}
