"use client"

/* eslint-disable @next/next/no-img-element -- images come from our own /uploads route */
import { Delete02Icon, ImageUpload01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { shrinkImage } from "@/lib/shrink-image"

export function ImageField({
  value,
  onChange,
  onUploading,
}: {
  value: string
  onChange: (url: string) => void
  /** Told when an upload starts and ends, so the form can wait for it before saving. */
  onUploading?: (busy: boolean) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState("")
  // The photo just uploaded: shown with a reminder until the form is saved.
  const [fresh, setFresh] = useState("")

  // Closing the form drops a running upload, so it can't land in the next form opened.
  const open = useRef(false)
  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])

  async function upload(file: File) {
    setError("")
    setUploading(true)
    onUploading?.(true)
    try {
      const form = new FormData()
      form.append("file", await shrinkImage(file))
      const res = await fetch("/api/admin/upload", { method: "POST", body: form }).catch(() => null)
      const data = (await res?.json().catch(() => null)) ?? {}
      if (!res?.ok || !data.url) {
        throw new Error(data.error ?? (res?.status === 413 ? "The photo is too big. Use one under 4 MB." : "Please check your connection and try again."))
      }
      if (!open.current) return
      onChange(data.url)
      setFresh(data.url)
    } catch (e) {
      setError(`Photo not uploaded. ${(e as Error).message}`)
    } finally {
      setUploading(false)
      onUploading?.(false)
    }
  }

  return (
    <div className="flex items-center gap-4">
      <div className="bg-muted flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border">
        {value ? (
          <img src={value} alt="" className="size-full object-cover" />
        ) : (
          <HugeiconsIcon icon={ImageUpload01Icon} className="text-muted-foreground size-7" />
        )}
      </div>
      <div className="flex flex-col gap-2">
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) upload(f)
            e.target.value = ""
          }}
        />
        <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => input.current?.click()}>
          <HugeiconsIcon icon={ImageUpload01Icon} />
          {uploading ? "Uploading…" : value ? "Replace image" : "Upload image"}
        </Button>
        {value && (
          <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => onChange("")}>
            <HugeiconsIcon icon={Delete02Icon} />
            Remove
          </Button>
        )}
        {error ? (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        ) : value && value === fresh ? (
          <p role="status" className="text-primary text-sm font-medium">
            Photo ready. Press Save to keep it.
          </p>
        ) : (
          <p className="text-muted-foreground text-xs">JPG, PNG or WEBP. Big photos are made smaller for you.</p>
        )}
      </div>
    </div>
  )
}
