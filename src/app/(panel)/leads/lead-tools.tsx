"use client"

import { PlusSignIcon, Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import type { LeadFilters } from "@/lib/crm"
import { LEAD_SOURCE_LABELS, LEAD_SOURCES } from "@/lib/roles"

const ANY = "__any"

export function LeadFiltersBar({ filters, owners }: { filters: LeadFilters; owners: { value: string; label: string }[] }) {
  const router = useRouter()
  const [q, setQ] = useState(filters.q ?? "")

  function go(next: Partial<LeadFilters>) {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries({ ...filters, ...next })) if (v) p.set(k, v)
    router.push(`/leads?${p.toString()}`)
  }

  return (
    <form
      className="mb-4 flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        go({ q: q.trim() || undefined })
      }}
    >
      <div className="relative w-full max-w-xs">
        <HugeiconsIcon icon={Search01Icon} className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone, email or city" className="pl-8" />
      </div>
      <Select value={filters.owner ?? ANY} onValueChange={(v) => go({ owner: v === ANY ? undefined : v })}>
        <SelectTrigger className="w-52">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>Anyone</SelectItem>
          {owners.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={filters.source ?? ANY} onValueChange={(v) => go({ source: v === ANY ? undefined : v })}>
        <SelectTrigger className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>All sources</SelectItem>
          {LEAD_SOURCES.map((s) => (
            <SelectItem key={s} value={s}>
              {LEAD_SOURCE_LABELS[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button type="submit" variant="secondary">
        Search
      </Button>
      {Object.values(filters).some(Boolean) && (
        <Button type="button" variant="ghost" onClick={() => router.push("/leads")}>
          Clear filters
        </Button>
      )}
    </form>
  )
}

const blank = { name: "", phone: "", email: "", city: "", goal: "", source: "PHONE", interest: "", details: "", assignTo: "" }

export function AddLead({ staff, canChoose }: { staff: { id: number; label: string }[]; canChoose: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(blank)
  const [saving, setSaving] = useState(false)
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value })

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const res = await fetch("/api/admin/crm/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, assignTo: form.assignTo ? Number(form.assignTo) : null }),
    })
    const data = await res.json().catch(() => ({}))
    setSaving(false)
    if (!res.ok) return toast.error(data.error ?? "Could not save the lead")
    toast.success(data.created ? "Lead added" : "This number already had an open lead; the enquiry was added to it")
    setOpen(false)
    setForm(blank)
    router.push(`/leads/${data.id}`)
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <HugeiconsIcon icon={PlusSignIcon} /> Add lead
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <form onSubmit={save}>
            <DialogHeader>
              <DialogTitle>Add a lead</DialogTitle>
              <DialogDescription>A phone enquiry, walk-in or referral. If the number already has an open lead, this is added to it.</DialogDescription>
            </DialogHeader>
            <div className="my-4 grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="l-name">Name</Label>
                <Input id="l-name" required value={form.name} onChange={set("name")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="l-phone">Mobile number</Label>
                <Input id="l-phone" required inputMode="tel" value={form.phone} onChange={set("phone")} placeholder="98765 43210" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="l-email">Email (optional)</Label>
                <Input id="l-email" type="email" value={form.email} onChange={set("email")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="l-city">City</Label>
                <Input id="l-city" value={form.city} onChange={set("city")} />
              </div>
              <div className="space-y-1.5">
                <Label>Source</Label>
                <Select value={form.source} onValueChange={(v) => setForm({ ...form, source: v })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LEAD_SOURCES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {LEAD_SOURCE_LABELS[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="l-goal">Goal</Label>
                <Input id="l-goal" value={form.goal} onChange={set("goal")} placeholder="Lose 8 kg, PCOS…" />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="l-interest">Interested in</Label>
                <Input id="l-interest" value={form.interest} onChange={set("interest")} placeholder="Weight-loss plan, consultation…" />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="l-details">Notes</Label>
                <Textarea id="l-details" rows={3} value={form.details} onChange={set("details")} />
              </div>
              {canChoose && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Assign to</Label>
                  <Select value={form.assignTo || ANY} onValueChange={(v) => setForm({ ...form, assignTo: v === ANY ? "" : v })}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ANY}>Automatic (rotation, or me)</SelectItem>
                      {staff.map((s) => (
                        <SelectItem key={s.id} value={String(s.id)}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Add lead"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
