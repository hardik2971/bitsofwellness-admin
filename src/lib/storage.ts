import "server-only"

import crypto from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"

import { put } from "@vercel/blob"

/**
 * Uploaded images live outside /public so they are served even after `next build`.
 * Seed images are also shipped in public/uploads/seed, so they work where the disk is empty (Vercel).
 */
export const UPLOAD_ROOT = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR ?? "./storage/uploads")

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

/** Detects the real image format from its first bytes (the browser-sent type can't be trusted). */
function detectImageExt(b: Buffer): string | null {
  if (b.length < 12) return null
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ".jpg"
  if (b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG") return ".png"
  if (b.toString("ascii", 0, 4) === "GIF8") return ".gif"
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return ".webp"
  return null
}

export const MAX_PDF_BYTES = 10 * 1024 * 1024

/** Saves an image (or, with allowPdf, a PDF such as a medical report) and returns its URL. */
export async function saveUpload(file: File, { allowPdf = false } = {}): Promise<string> {
  if (file.size > (allowPdf ? MAX_PDF_BYTES : MAX_UPLOAD_BYTES)) {
    throw new Error(allowPdf ? "Files must be 10 MB or smaller" : "Image must be 5 MB or smaller")
  }
  const data = Buffer.from(await file.arrayBuffer())
  const isPdf = allowPdf && data.toString("ascii", 0, 5) === "%PDF-"
  const ext = isPdf ? ".pdf" : detectImageExt(data)
  if (!ext) throw new Error(allowPdf ? "Only JPG, PNG, WEBP, GIF or PDF files are allowed" : "Only JPG, PNG, WEBP or GIF images are allowed")
  if (!isPdf && data.length > MAX_UPLOAD_BYTES) throw new Error("Image must be 5 MB or smaller")

  const month = new Date().toISOString().slice(0, 7) // 2026-10
  const name = `${crypto.randomBytes(12).toString("hex")}${ext}`

  // On Vercel the disk is temporary, so uploads go to Vercel Blob (connect a Blob
  // store to the project: that sets a token or, on newer stores, a store ID). The stored value is then a full https URL.
  if (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID) {
    const blob = await put(`uploads/${month}/${name}`, data, {
      access: "public",
      contentType: MIME_BY_EXT[ext],
      addRandomSuffix: false,
    })
    return blob.url
  }

  // Vercel's disk is read-only, so without a Blob store there is nowhere to keep the file.
  if (process.env.VERCEL) throw new Error("File uploads aren't set up yet. Connect a Vercel Blob store to the admin project.")

  const dir = path.join(/*turbopackIgnore: true*/ UPLOAD_ROOT, month)
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(/*turbopackIgnore: true*/ dir, name), data)
  return `/uploads/${month}/${name}`
}

/** Resolves an /uploads/... path to a file on disk, refusing anything outside UPLOAD_ROOT. */
export function resolveUploadPath(segments: string[]): string | null {
  const full = path.resolve(/*turbopackIgnore: true*/ UPLOAD_ROOT, ...segments)
  return full.startsWith(UPLOAD_ROOT + path.sep) ? full : null
}

export const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
}

const BLOB_HOST = /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i

/**
 * Reads back a file saved by saveUpload. Links come from the app, so only our own places are
 * opened (the uploads folder and Vercel Blob); anything else returns null.
 */
export async function loadUpload(url: string): Promise<Buffer | null> {
  try {
    const u = new URL(url, "http://local")
    if (u.protocol === "https:" && BLOB_HOST.test(u.hostname)) {
      const res = await fetch(u, { redirect: "error", signal: AbortSignal.timeout(20_000), cache: "no-store" })
      if (!res.ok || Number(res.headers.get("content-length") ?? 0) > MAX_PDF_BYTES) return null
      const data = Buffer.from(await res.arrayBuffer())
      return data.length <= MAX_PDF_BYTES ? data : null
    }
    if (!u.pathname.startsWith("/uploads/")) return null
    const file = resolveUploadPath(decodeURIComponent(u.pathname.slice("/uploads/".length)).split("/"))
    return file ? await fs.readFile(/*turbopackIgnore: true*/ file) : null
  } catch {
    return null
  }
}
