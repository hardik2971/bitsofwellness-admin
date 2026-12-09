"use client"

import { Delete02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type Slot = {
  id: number
  adminId: number
  startsAt: string
  durationMins: number
  admin: { name: string }
  lead: { id: number; name: string; phone: string } | null
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const IST = 330 * 60_000
const istDate = (iso: string) => new Date(new Date(iso).getTime() + IST)
const todayIST = () => new Date(Date.now() + IST).toISOString().slice(0, 10)
const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short", timeZone: "Asia/Kolkata" })
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })

export function SlotsManager({ meId, staff }: { meId: number; staff: { id: number; label: string }[] }) {
  const [owner, setOwner] = useState(String(meId))
  const [slots, setSlots] = useState<Slot[]>([])
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((t) => t + 1), [])

  // Captured once so the preview stays stable between renders; the server drops any past times anyway.
  const [now] = useState(() => Date.now())
  const [from, setFrom] = useState(todayIST)
  const [weeks, setWeeks] = useState("1")
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5, 6])
  const [start, setStart] = useState("10:00")
  const [end, setEnd] = useState("13:00")
  const [mins, setMins] = useState("30")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch(`/api/admin/crm/slots?adminId=${owner}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => !cancelled && setSlots(d))
    return () => {
      cancelled = true
    }
  }, [owner, tick])

  // The start times this form would create, in India time.
  const preview = useMemo(() => {
    const out: string[] = []
    const step = Number(mins) || 30
    const [sh, sm] = start.split(":").map(Number)
    const [eh, em] = end.split(":").map(Number)
    const total = (Number(weeks) || 1) * 7
    const base = new Date(`${from}T00:00:00Z`)
    for (let d = 0; d < total; d++) {
      const day = new Date(base.getTime() + d * 86_400_000)
      if (!days.includes(day.getUTCDay())) continue
      const ymd = day.toISOString().slice(0, 10)
      for (let m = sh * 60 + sm; m + step <= eh * 60 + em; m += step) {
        const hh = String(Math.floor(m / 60)).padStart(2, "0")
        const mm = String(m % 60).padStart(2, "0")
        const iso = new Date(`${ymd}T${hh}:${mm}:00+05:30`).toISOString()
        if (new Date(iso).getTime() > now) out.push(iso)
      }
    }
    return out
  }, [from, weeks, days, start, end, mins, now])

  async function create() {
    if (!preview.length) return toast.error("Those settings don't make any future slots")
    if (preview.length > 200) return toast.error("That is more than 200 slots. Pick fewer weeks or a shorter window.")
    setSaving(true)
    const res = await fetch("/api/admin/crm/slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminId: Number(owner), starts: preview, durationMins: Number(mins) || 30 }),
    })
    const data = await res.json().catch(() => ({}))
    setSaving(false)
    if (!res.ok) return toast.error(data.error ?? "Could not open slots")
    toast.success(`${data.created} slots opened${data.skipped ? `, ${data.skipped} already existed` : ""}`)
    reload()
  }

  async function remove(s: Slot) {
    if (s.lead && !confirm(`${s.lead.name || s.lead.phone} has booked this slot. Cancel it? You'll need to call them to reschedule.`)) return
    const res = await fetch(`/api/admin/crm/slots/${s.id}`, { method: "DELETE" })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) return toast.error(data.error ?? "Could not remove the slot")
    toast.success(s.lead ? "Booking cancelled" : "Slot removed")
    reload()
  }

  const byDay = useMemo(() => {
    const groups = new Map<string, Slot[]>()
    for (const s of slots) {
      const k = istDate(s.startsAt).toISOString().slice(0, 10)
      groups.set(k, [...(groups.get(k) ?? []), s])
    }
    return [...groups.values()]
  }, [slots])
  const booked = slots.filter((s) => s.lead).length

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Open new slots</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {staff.length > 0 && (
            <div className="space-y-1.5">
              <Label>For</Label>
              <Select value={owner} onValueChange={setOwner}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Everyone (view only)</SelectItem>
                  {staff.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="s-from">Starting</Label>
              <Input id="s-from" type="date" value={from} min={new Date(now + IST).toISOString().slice(0, 10)} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>For</Label>
              <Select value={weeks} onValueChange={setWeeks}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 week</SelectItem>
                  <SelectItem value="2">2 weeks</SelectItem>
                  <SelectItem value="4">4 weeks</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>On</Label>
            <div className="flex flex-wrap gap-3">
              {DAYS.map((d, i) => (
                <label key={d} className="flex items-center gap-1.5 text-sm">
                  <Checkbox checked={days.includes(i)} onCheckedChange={(c) => setDays(c ? [...days, i] : days.filter((x) => x !== i))} />
                  {d}
                </label>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="s-start">From</Label>
              <Input id="s-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-end">To</Label>
              <Input id="s-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Each call</Label>
              <Select value={mins} onValueChange={setMins}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["15", "20", "30", "45", "60"].map((m) => (
                    <SelectItem key={m} value={m}>
                      {m} min
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="text-muted-foreground text-xs">Times are India time. This opens {preview.length} slots.</p>
          <Button onClick={create} disabled={saving || owner === "all"} className="w-full">
            {saving ? "Opening…" : "Open slots"}
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-4 lg:col-span-2">
        <p className="text-muted-foreground text-sm">
          {slots.length} upcoming slots · {booked} booked
        </p>
        {byDay.length === 0 && (
          <Card>
            <CardContent className="text-muted-foreground py-10 text-center text-sm">No upcoming slots yet.</CardContent>
          </Card>
        )}
        {byDay.map((group) => (
          <Card key={group[0].startsAt} className="gap-3">
            <CardHeader>
              <CardTitle className="text-base">{dayLabel(group[0].startsAt)}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {group.map((s) => (
                <div key={s.id} className={`flex items-center gap-2 rounded-lg border py-1 pr-1 pl-3 text-sm ${s.lead ? "border-primary/40 bg-primary/5" : ""}`}>
                  <span className="font-medium">{timeLabel(s.startsAt)}</span>
                  {owner === "all" && <span className="text-muted-foreground text-xs">{s.admin.name}</span>}
                  {s.lead ? (
                    <Link href={`/leads/${s.lead.id}`}>
                      <Badge className="bg-primary/10 text-primary">{s.lead.name || s.lead.phone}</Badge>
                    </Link>
                  ) : (
                    <span className="text-muted-foreground text-xs">free</span>
                  )}
                  <Button variant="ghost" size="icon" className="size-7" title={s.lead ? "Cancel booking" : "Remove slot"} onClick={() => remove(s)}>
                    <HugeiconsIcon icon={Delete02Icon} className="size-3.5" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
