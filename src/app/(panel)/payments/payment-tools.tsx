"use client"

import { Copy01Icon, Mail01Icon, MoreHorizontalIcon, PlusSignIcon, RefreshIcon, Search01Icon, WhatsappIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { formatDate, rupees } from "@/lib/format"

export type PaymentRow = {
  id: number
  ref: string
  createdAt: string
  paidAt: string | null
  name: string
  phone: string
  email: string
  description: string
  amount: number
  status: "PENDING" | "PAID" | "FAILED" | "CANCELLED" | "EXPIRED"
  method: string
  isRenewal: boolean
  source: string
  createdBy: string | null
  linkUrl: string
  invoiceNo: string | null
  invoiceUrl: string | null
  invoiceSentAt: string | null
  leadId: number | null
}

const STATUS_STYLE: Record<PaymentRow["status"], string> = {
  PENDING: "bg-amber-100 text-amber-800",
  PAID: "bg-primary/10 text-primary",
  FAILED: "bg-rose-100 text-rose-800",
  CANCELLED: "bg-muted text-muted-foreground",
  EXPIRED: "bg-muted text-muted-foreground",
}
const STATUS_LABEL: Record<PaymentRow["status"], string> = {
  PENDING: "Waiting",
  PAID: "Paid",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
}
const METHODS = [
  ["UPI", "UPI"],
  ["CASH", "Cash"],
  ["BANK", "Bank transfer"],
  ["CARD", "Card"],
] as const

const wa = (phone: string, text: string) =>
  `https://wa.me/${phone.length === 10 ? `91${phone}` : phone}?text=${encodeURIComponent(text)}`

async function call(id: number, body: Record<string, unknown>) {
  const res = await fetch(`/api/admin/payments/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? "Something went wrong")
  return data as { status: PaymentRow["status"] }
}

export function PaymentSearch({ status, q, statuses }: { status: string; q: string; statuses: string[] }) {
  const router = useRouter()
  const [text, setText] = useState(q)
  const go = (s: string, query: string) => {
    const p = new URLSearchParams()
    if (s) p.set("status", s)
    if (query.trim()) p.set("q", query.trim())
    router.push(`/payments?${p}`)
  }
  return (
    <form
      className="mb-4 flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        go(status, text)
      }}
    >
      <div className="relative w-full max-w-xs">
        <HugeiconsIcon icon={Search01Icon} className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Name, phone or invoice no." className="pl-8" />
      </div>
      <Select value={status || "all"} onValueChange={(v) => go(v === "all" ? "" : v, text)}>
        <SelectTrigger className="w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Every status</SelectItem>
          {statuses.map((s) => (
            <SelectItem key={s} value={s}>
              {STATUS_LABEL[s as PaymentRow["status"]]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button type="submit" variant="secondary">
        Search
      </Button>
    </form>
  )
}

export function PaymentRows({ rows }: { rows: PaymentRow[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState<number | null>(null)
  const [recording, setRecording] = useState<PaymentRow | null>(null)

  async function act(row: PaymentRow, body: Record<string, unknown>, done: (s: PaymentRow["status"]) => string) {
    setBusy(row.id)
    try {
      const r = await call(row.id, body)
      toast.success(done(r.status))
      router.refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <Card className="overflow-hidden py-0">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead>Customer</TableHead>
              <TableHead>For</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Paid by</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-muted-foreground py-10 text-center">
                  No payments yet.
                </TableCell>
              </TableRow>
            )}
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <p className="font-medium">{r.name || "—"}</p>
                  <p className="text-muted-foreground text-xs">{r.phone}</p>
                </TableCell>
                <TableCell className="max-w-64">
                  <p className="truncate">{r.description}</p>
                  <p className="text-muted-foreground text-xs">
                    {r.invoiceNo ?? (r.isRenewal ? "Renewal" : "")}
                    {r.leadId ? (
                      <>
                        {r.invoiceNo || r.isRenewal ? " · " : ""}
                        <Link href={`/leads/${r.leadId}`} className="underline">
                          lead
                        </Link>
                      </>
                    ) : null}
                  </p>
                </TableCell>
                <TableCell className="text-right font-medium">{rupees(r.amount)}</TableCell>
                <TableCell>
                  <Badge className={STATUS_STYLE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                </TableCell>
                <TableCell className="text-sm">{r.status === "PAID" ? r.method : "—"}</TableCell>
                <TableCell className="text-muted-foreground text-sm">
                  {formatDate(r.createdAt)}
                  <p className="text-xs">{r.createdBy ?? (r.source === "APP" ? "App" : r.source === "WEBSITE" ? "Website" : r.source === "MARKETPLACE" ? "Marketplace" : "")}</p>
                </TableCell>
                <TableCell>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" disabled={busy === r.id} title="Actions">
                        <HugeiconsIcon icon={MoreHorizontalIcon} />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {r.status === "PENDING" && r.linkUrl && (
                        <>
                          <DropdownMenuItem
                            onClick={() => {
                              navigator.clipboard.writeText(r.linkUrl)
                              toast.success("Payment link copied")
                            }}
                          >
                            <HugeiconsIcon icon={Copy01Icon} /> Copy payment link
                          </DropdownMenuItem>
                          <DropdownMenuItem asChild>
                            <a
                              href={wa(r.phone, `Hi ${r.name.split(" ")[0] || "there"}, here is your secure payment link for ${r.description} (₹${r.amount.toLocaleString("en-IN")}): ${r.linkUrl}`)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <HugeiconsIcon icon={WhatsappIcon} /> Send on WhatsApp
                            </a>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => act(r, { action: "sync" }, (s) => (s === "PAID" ? "Paid! Plan and invoice are ready" : "Not paid yet"))}>
                            <HugeiconsIcon icon={RefreshIcon} /> Check status
                          </DropdownMenuItem>
                        </>
                      )}
                      {r.status !== "PAID" && <DropdownMenuItem onClick={() => setRecording(r)}>Mark as paid (cash, UPI…)</DropdownMenuItem>}
                      {r.invoiceUrl && (
                        <>
                          <DropdownMenuItem asChild>
                            <a href={r.invoiceUrl} target="_blank" rel="noopener noreferrer">
                              Open invoice {r.invoiceNo}
                            </a>
                          </DropdownMenuItem>
                          <DropdownMenuItem asChild>
                            <a href={wa(r.phone, `Hi ${r.name.split(" ")[0] || "there"}, thank you for your payment! Your invoice ${r.invoiceNo}: ${r.invoiceUrl}`)} target="_blank" rel="noopener noreferrer">
                              <HugeiconsIcon icon={WhatsappIcon} /> Send invoice on WhatsApp
                            </a>
                          </DropdownMenuItem>
                          {r.email && (
                            <DropdownMenuItem onClick={() => act(r, { action: "email" }, () => `Invoice emailed to ${r.email}`)}>
                              <HugeiconsIcon icon={Mail01Icon} /> {r.invoiceSentAt ? "Email invoice again" : "Email invoice"}
                            </DropdownMenuItem>
                          )}
                        </>
                      )}
                      {r.status === "PENDING" && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive"
                            onClick={() => confirm("Cancel this payment link? The customer won't be able to pay with it.") && act(r, { action: "cancel" }, () => "Link cancelled")}
                          >
                            Cancel link
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <RecordDialog
        row={recording}
        onClose={() => setRecording(null)}
        onSave={(method, reference) => {
          const row = recording
          setRecording(null)
          if (row) act(row, { action: "markPaid", method, reference }, () => "Payment recorded")
        }}
      />
    </>
  )
}

function RecordDialog({ row, onClose, onSave }: { row: PaymentRow | null; onClose: () => void; onSave: (method: string, reference: string) => void }) {
  const [method, setMethod] = useState("UPI")
  const [reference, setReference] = useState("")
  return (
    <Dialog open={row !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark as paid</DialogTitle>
          <DialogDescription>
            {row ? `${rupees(row.amount)} from ${row.name || row.phone} for ${row.description}. The open link is cancelled.` : ""}
          </DialogDescription>
        </DialogHeader>
        <MethodFields method={method} setMethod={setMethod} reference={reference} setReference={setReference} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => onSave(method, reference)}>Record payment</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function MethodFields(p: { method: string; setMethod: (v: string) => void; reference: string; setReference: (v: string) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label>Paid by</Label>
        <Select value={p.method} onValueChange={p.setMethod}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {METHODS.map(([v, l]) => (
              <SelectItem key={v} value={v}>
                {l}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pm-ref">Reference (optional)</Label>
        <Input id="pm-ref" value={p.reference} onChange={(e) => p.setReference(e.target.value)} placeholder="UTR or receipt no." />
      </div>
    </div>
  )
}

type Plan = { id: number; name: string; durationLabel: string; price: number }
type Prefill = { leadId: number | null; name: string; phone: string; email: string; renewal: boolean; planId: number | null } | null

export function NewPayment({ plans, prefill, online }: { plans: Plan[]; prefill: Prefill; online: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(Boolean(prefill))
  const [mode, setMode] = useState<"link" | "record">(online ? "link" : "record")
  const [purpose, setPurpose] = useState<"PLAN" | "OTHER">("PLAN")
  const [planId, setPlanId] = useState(String(prefill?.planId ?? plans[0]?.id ?? ""))
  const [amount, setAmount] = useState("")
  const [description, setDescription] = useState("")
  const [renewal, setRenewal] = useState(prefill?.renewal ?? false)
  const [upgrade, setUpgrade] = useState(false)
  const [code, setCode] = useState("")
  const [name, setName] = useState(prefill?.name ?? "")
  const [phone, setPhone] = useState(prefill?.phone ?? "")
  const [email, setEmail] = useState(prefill?.email ?? "")
  const [method, setMethod] = useState("UPI")
  const [reference, setReference] = useState("")
  const [note, setNote] = useState("")
  const [saving, setSaving] = useState(false)
  const [created, setCreated] = useState<{ linkUrl: string; amount: number; description: string; status: string; invoiceNo: string | null } | null>(null)

  const plan = plans.find((p) => String(p.id) === planId)

  function close() {
    setOpen(false)
    setCreated(null)
    if (prefill) router.replace("/payments")
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const res = await fetch("/api/admin/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode,
        purpose,
        planId: purpose === "PLAN" ? Number(planId) : null,
        amount: amount ? Number(amount) : undefined,
        description: purpose === "OTHER" ? description : undefined,
        isRenewal: purpose === "PLAN" && renewal && !upgrade,
        upgrade: purpose === "PLAN" && upgrade,
        code: purpose === "PLAN" ? code : "",
        name,
        phone,
        email,
        leadId: prefill?.leadId ?? null,
        method: mode === "record" ? method : undefined,
        reference,
        note,
      }),
    })
    const data = await res.json().catch(() => ({}))
    setSaving(false)
    if (!res.ok) return toast.error(data.error ?? "Could not create the payment")
    setCreated(data)
    router.refresh()
  }

  const shareText = created
    ? `Hi ${name.split(" ")[0] || "there"}, here is your secure payment link for ${created.description} (₹${created.amount.toLocaleString("en-IN")}): ${created.linkUrl}`
    : ""

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <HugeiconsIcon icon={PlusSignIcon} /> New payment
      </Button>
      <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          {created ? (
            <>
              <DialogHeader>
                <DialogTitle>{created.status === "PAID" ? "Payment recorded" : "Payment link ready"}</DialogTitle>
                <DialogDescription>
                  {created.status === "PAID"
                    ? `${rupees(created.amount)} for ${created.description}. Invoice ${created.invoiceNo}.`
                    : `${rupees(created.amount)} for ${created.description}. When it's paid, the plan starts and the invoice is created automatically.`}
                </DialogDescription>
              </DialogHeader>
              {created.status !== "PAID" && (
                <div className="space-y-3">
                  <Input readOnly value={created.linkUrl} onFocus={(e) => e.target.select()} />
                  <div className="flex flex-wrap gap-2">
                    <Button asChild>
                      <a href={wa(phone.replace(/\D/g, "").replace(/^91(\d{10})$/, "$1"), shareText)} target="_blank" rel="noopener noreferrer">
                        <HugeiconsIcon icon={WhatsappIcon} /> Send on WhatsApp
                      </a>
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => {
                        navigator.clipboard.writeText(created.linkUrl)
                        toast.success("Link copied")
                      }}
                    >
                      <HugeiconsIcon icon={Copy01Icon} /> Copy link
                    </Button>
                  </div>
                </div>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={close}>
                  Done
                </Button>
              </DialogFooter>
            </>
          ) : (
            <form onSubmit={save}>
              <DialogHeader>
                <DialogTitle>New payment</DialogTitle>
                <DialogDescription>Send a secure Razorpay link, or record money you have already received.</DialogDescription>
              </DialogHeader>
              <div className="my-4 space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ["link", "Send payment link"],
                      ["record", "Record payment received"],
                    ] as const
                  ).map(([v, l]) => (
                    <button
                      key={v}
                      type="button"
                      disabled={v === "link" && !online}
                      onClick={() => setMode(v)}
                      className={`rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-40 ${mode === v ? "border-primary bg-primary/5 text-primary" : ""}`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="np-name">Customer name</Label>
                    <Input id="np-name" required value={name} onChange={(e) => setName(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="np-phone">Mobile number</Label>
                    <Input id="np-phone" required inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="np-email">Email for the invoice (optional)</Label>
                    <Input id="np-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>For</Label>
                  <Select value={purpose} onValueChange={(v) => setPurpose(v as "PLAN" | "OTHER")}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PLAN">A plan (starts or extends their subscription)</SelectItem>
                      <SelectItem value="OTHER">Something else (custom amount)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {purpose === "PLAN" ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label>Plan</Label>
                      <Select value={planId} onValueChange={setPlanId}>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Choose a plan" />
                        </SelectTrigger>
                        <SelectContent>
                          {plans.map((p) => (
                            <SelectItem key={p.id} value={String(p.id)}>
                              {p.durationLabel} {p.name} · {rupees(p.price)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="np-amount">Price (₹)</Label>
                      <Input
                        id="np-amount"
                        inputMode="numeric"
                        value={amount}
                        placeholder={plan ? String(plan.price) : ""}
                        onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
                      />
                      <p className="text-muted-foreground text-xs">Leave blank for the plan price, or enter a discounted price.</p>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="np-code">Spin &amp; Win code (optional)</Label>
                      <Input id="np-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="BITES-7KQ4XM" />
                      <p className="text-muted-foreground text-xs">Takes the prize off the plan price. Only works with the winner&apos;s mobile number.</p>
                    </div>
                    <div className="space-y-2 text-sm sm:col-span-2">
                      <label className="flex items-center gap-2">
                        <Checkbox checked={renewal && !upgrade} disabled={upgrade} onCheckedChange={(c) => setRenewal(c === true)} /> This is a renewal
                      </label>
                      <label className="flex items-center gap-2">
                        <Checkbox checked={upgrade} onCheckedChange={(c) => setUpgrade(c === true)} /> Upgrade from their current plan
                      </label>
                      {upgrade && <p className="text-muted-foreground text-xs">Starts today. The unused days of their plan are taken off the price automatically.</p>}
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="np-desc">Description</Label>
                      <Input id="np-desc" required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Diet consultation, health test…" />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="np-amt2">Amount (₹)</Label>
                      <Input id="np-amt2" required inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
                    </div>
                  </div>
                )}
                {mode === "record" && <MethodFields method={method} setMethod={setMethod} reference={reference} setReference={setReference} />}
                <div className="space-y-1.5">
                  <Label htmlFor="np-note">Internal note (optional)</Label>
                  <Textarea id="np-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={close}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : mode === "link" ? "Create link" : "Record payment"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
