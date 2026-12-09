"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { PUSH_LINK_LABELS, PUSH_LINKS } from "@/lib/roles"

const AUDIENCES = [
  ["all", "Everyone with the app"],
  ["members", "Clients with an active plan"],
  ["expired", "Clients whose plan has ended (renewal nudge)"],
  ["phone", "One client (by phone number)"],
] as const

export function PushComposer({ disabled, videos }: { disabled: boolean; videos: { id: number; title: string }[] }) {
  const router = useRouter()
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [audience, setAudience] = useState<string>("all")
  const [phone, setPhone] = useState("")
  const [link, setLink] = useState("none")
  const [videoId, setVideoId] = useState("")
  const [saveInApp, setSaveInApp] = useState(true)
  const [busy, setBusy] = useState(false)

  async function send() {
    if (link === "video" && !videoId) return toast.error("Pick the video to open")
    const who = AUDIENCES.find(([k]) => k === audience)?.[1] ?? audience
    if (!window.confirm(`Send "${title}" to: ${audience === "phone" ? phone : who.toLowerCase()}?`)) return
    setBusy(true)
    const res = await fetch("/api/admin/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        body,
        audience,
        phone: audience === "phone" ? phone : undefined,
        link: link === "none" ? "" : link,
        id: link === "video" ? videoId : undefined,
        saveInApp,
      }),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return toast.error(data.error ?? "Could not send")
    toast.success(audience === "all" ? "Broadcast sent" : `Sent to ${data.sent} device${data.sent === 1 ? "" : "s"}${data.failed ? ` (${data.failed} failed)` : ""}`)
    setTitle("")
    setBody("")
    router.refresh()
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label>Title</Label>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="Live yoga at 7 AM tomorrow 🧘" />
      </div>
      <div className="space-y-1.5">
        <Label>Message</Label>
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={500} rows={3} placeholder="Join Dt. Mansi for a 30-minute session. Tap to set a reminder." />
      </div>
      <div className="space-y-1.5">
        <Label>Send to</Label>
        <Select value={audience} onValueChange={setAudience}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AUDIENCES.map(([k, l]) => (
              <SelectItem key={k} value={k}>
                {l}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {audience === "phone" && <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit phone number" inputMode="numeric" maxLength={15} />}
      </div>
      <div className="space-y-1.5">
        <Label>When tapped, open</Label>
        <Select value={link} onValueChange={setLink}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{PUSH_LINK_LABELS[""]}</SelectItem>
            {PUSH_LINKS.map((k) => (
              <SelectItem key={k} value={k}>
                {PUSH_LINK_LABELS[k]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {link === "video" && (
          <Select value={videoId} onValueChange={setVideoId}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Pick a video" />
            </SelectTrigger>
            <SelectContent>
              {videos.map((v) => (
                <SelectItem key={v.id} value={String(v.id)}>
                  {v.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={saveInApp} onCheckedChange={setSaveInApp} /> Also show it in the app&apos;s notifications list
      </label>
      <Button onClick={send} disabled={disabled || busy || title.trim().length < 2 || body.trim().length < 2 || (audience === "phone" && phone.replace(/\D/g, "").length < 6)}>
        Send notification
      </Button>
    </div>
  )
}
