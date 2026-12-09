"use client"

import { ArrowTurnBackwardIcon, Call02Icon, CheckmarkCircle02Icon, WhatsappIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { LEAD_STATUS_LABELS, LEAD_STATUSES, type LeadStatus } from "@/lib/roles"

type Lead = {
  id: number
  name: string
  phone: string
  status: LeadStatus
  followUpAt: string | null
  dealValue: number
  lostReason: string
  assignedToId: number | null
  assignStatus: "UNASSIGNED" | "PENDING" | "ACCEPTED"
  slotText: string
  slotId: number | null
}
type Option = { id: number; label: string }
type Template = { id: number; title: string; language: string; body: string }

// Follow-up times are entered and shown in India time, whatever the browser's zone.
const IST = 330 * 60_000
const toInput = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + IST).toISOString().slice(0, 16) : "")
const fromInput = (v: string) => (v ? new Date(`${v}:00+05:30`).toISOString() : null)

const waNumber = (phone: string) => (phone.length === 10 ? `91${phone}` : phone)
const firstName = (name: string) => name.trim().split(/\s+/)[0] || "there"

export function LeadActions({
  lead,
  me,
  isMine,
  canAssign,
  canUnassign,
  staff,
  templates,
  zoomLink,
  freeSlots,
}: {
  lead: Lead
  me: { id: number; name: string }
  isMine: boolean
  canAssign: boolean
  canUnassign: boolean
  staff: Option[]
  templates: Template[]
  zoomLink: string
  freeSlots: Option[]
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<LeadStatus>(lead.status)
  const [followUp, setFollowUp] = useState(toInput(lead.followUpAt))
  const [deal, setDeal] = useState(lead.dealValue ? String(lead.dealValue) : "")
  const [lostReason, setLostReason] = useState(lead.lostReason)
  const [note, setNote] = useState("")
  const [assignTo, setAssignTo] = useState(lead.assignedToId ? String(lead.assignedToId) : "none")
  const [slotId, setSlotId] = useState("")

  async function patch(body: Record<string, unknown>, done: string) {
    setBusy(true)
    const res = await fetch(`/api/admin/crm/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) {
      toast.error(data.error ?? "Could not save")
      return false
    }
    toast.success(done)
    router.refresh()
    return true
  }

  function saveUpdate() {
    if (status === "LOST" && !lostReason.trim()) return toast.error("Add a reason before marking the lead lost")
    const body: Record<string, unknown> = {}
    if (status !== lead.status) body.status = status
    if (followUp !== toInput(lead.followUpAt)) body.followUpAt = fromInput(followUp)
    const value = Number(deal) || 0
    if (value !== lead.dealValue) body.dealValue = value
    if (lostReason.trim() !== lead.lostReason) body.lostReason = lostReason.trim()
    if (!Object.keys(body).length) return toast.info("Nothing changed")
    patch(body, "Lead updated")
  }

  function fill(body: string) {
    return body
      .replaceAll("{name}", firstName(lead.name))
      .replaceAll("{staff}", me.name)
      .replaceAll("{slot}", lead.slotText || "the agreed time")
      .replaceAll("{zoom}", zoomLink || "(link to follow)")
  }

  function sendTemplate(t: Template) {
    const text = fill(t.body)
    window.open(`https://wa.me/${waNumber(lead.phone)}?text=${encodeURIComponent(text)}`, "_blank", "noopener")
    patch({ log: { kind: "WHATSAPP", text: `Sent “${t.title}” (${t.language}) on WhatsApp` } }, "Opened WhatsApp and logged the message")
  }

  return (
    <>
      <Card>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild>
            <a href={`tel:+${waNumber(lead.phone)}`}>
              <HugeiconsIcon icon={Call02Icon} /> Call
            </a>
          </Button>
          <Button variant="outline" asChild>
            <a href={`https://wa.me/${waNumber(lead.phone)}`} target="_blank" rel="noopener noreferrer">
              <HugeiconsIcon icon={WhatsappIcon} /> WhatsApp
            </a>
          </Button>
          {isMine && lead.assignStatus === "PENDING" && (
            <Button disabled={busy} onClick={() => patch({ action: "accept" }, "Lead accepted")}>
              <HugeiconsIcon icon={CheckmarkCircle02Icon} /> Accept lead
            </Button>
          )}
          {isMine && (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                if (confirm("Hand this lead back? It goes to the next person in the rotation, or to the unassigned list.")) {
                  patch({ action: "revert", note: note.trim() || undefined }, "Lead handed back").then((ok) => ok && router.push("/leads"))
                }
              }}
            >
              <HugeiconsIcon icon={ArrowTurnBackwardIcon} /> Hand back
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Update</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as LeadStatus)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEAD_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {LEAD_STATUS_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-follow">Follow up on (India time)</Label>
            <Input id="f-follow" type="datetime-local" value={followUp} onChange={(e) => setFollowUp(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-deal">Deal value (₹)</Label>
            <Input id="f-deal" inputMode="numeric" value={deal} onChange={(e) => setDeal(e.target.value.replace(/\D/g, ""))} placeholder="0" />
          </div>
          {status === "LOST" && (
            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="f-lost">Why was it lost?</Label>
              <Input id="f-lost" value={lostReason} onChange={(e) => setLostReason(e.target.value)} placeholder="Price, not reachable, joined elsewhere…" />
            </div>
          )}
          <div className="sm:col-span-3">
            <Button onClick={saveUpdate} disabled={busy}>
              Save update
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Note or call log</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you discuss? What happens next?" />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={busy || !note.trim()}
              onClick={() => patch({ note: note.trim() }, "Note added").then((ok) => ok && setNote(""))}
            >
              Add note
            </Button>
            <Button
              variant="outline"
              disabled={busy || !note.trim()}
              onClick={() => patch({ log: { kind: "CALL", text: note.trim() } }, "Call logged").then((ok) => ok && setNote(""))}
            >
              <HugeiconsIcon icon={Call02Icon} /> Log as call
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {canAssign && (
          <Card>
            <CardHeader>
              <CardTitle>Assign</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Select value={assignTo} onValueChange={setAssignTo}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {canUnassign && <SelectItem value="none">Unassigned</SelectItem>}
                  {staff.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="secondary"
                disabled={busy || assignTo === (lead.assignedToId ? String(lead.assignedToId) : "none")}
                onClick={() => patch({ assignTo: assignTo === "none" ? null : Number(assignTo) }, "Lead reassigned")}
              >
                Save assignment
              </Button>
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>{lead.slotId ? "Move the call" : "Book a call slot"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {freeSlots.length ? (
              <>
                <Select value={slotId} onValueChange={setSlotId}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Pick a free slot" />
                  </SelectTrigger>
                  <SelectContent>
                    {freeSlots.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="secondary" disabled={busy || !slotId} onClick={() => patch({ slotId: Number(slotId) }, "Call booked")}>
                  Book this slot
                </Button>
              </>
            ) : (
              <p className="text-muted-foreground text-sm">
                No free slots. Open some on the <a className="text-primary underline" href="/slots">Call Slots</a> page.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>WhatsApp templates</CardTitle>
        </CardHeader>
        <CardContent>
          {templates.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {templates.map((t) => (
                <div key={t.id} className="flex flex-col rounded-lg border p-3">
                  <p className="text-sm font-medium">
                    {t.title} <span className="text-muted-foreground font-normal">· {t.language}</span>
                  </p>
                  <p className="text-muted-foreground mt-1 line-clamp-3 flex-1 text-xs whitespace-pre-line">{fill(t.body)}</p>
                  <Button size="sm" variant="outline" className="mt-2 self-start" disabled={busy} onClick={() => sendTemplate(t)}>
                    <HugeiconsIcon icon={WhatsappIcon} /> Send
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">No templates yet. A super admin can add them under Message Templates.</p>
          )}
        </CardContent>
      </Card>
    </>
  )
}
