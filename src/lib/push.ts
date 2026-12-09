import "server-only"

import crypto from "node:crypto"

import { after } from "next/server"

import { prisma } from "./db"

// Firebase Cloud Messaging (HTTP v1). Configure with FIREBASE_SERVICE_ACCOUNT: the service
// account JSON from Firebase console → Project settings → Service accounts (raw JSON or base64).
// Without it every send is a quiet no-op, so the rest of the app works unchanged.

type ServiceAccount = { project_id: string; client_email: string; private_key: string }

export function firebaseServiceAccount(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim()
  if (!raw) return null
  try {
    const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8")
    const a = JSON.parse(json) as ServiceAccount
    return a.project_id && a.client_email && a.private_key ? a : null
  } catch {
    console.error("FIREBASE_SERVICE_ACCOUNT is not valid JSON")
    return null
  }
}

export const pushConfigured = () => firebaseServiceAccount() !== null

let cached: { token: string; exp: number } | null = null

async function accessToken(a: ServiceAccount) {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token
  const now = Math.floor(Date.now() / 1000)
  const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url")
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: a.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`
  const signature = crypto.createSign("RSA-SHA256").update(unsigned).sign(a.private_key.replace(/\n/g, "\n"), "base64url")
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
  })
  const data = (await res.json()) as { access_token?: string; expires_in?: number; error_description?: string }
  if (!res.ok || !data.access_token) throw new Error(`Firebase auth failed: ${data.error_description ?? res.status}`)
  cached = { token: data.access_token, exp: Date.now() + (data.expires_in ?? 3600) * 1000 }
  return cached.token
}

export type PushMessage = {
  title: string
  body: string
  /** Screen the app opens on tap: chat, meals, plan, requests, live, videos, video, pro, notifications, store. */
  link?: string
  id?: string | number
}

type Target = { token: string } | { topic: string }

/** Sends one message. Returns "ok", "gone" (the token is dead and should be dropped) or "error". */
async function sendOne(a: ServiceAccount, target: Target, m: PushMessage): Promise<"ok" | "gone" | "error"> {
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken(a)}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        ...target,
        notification: { title: m.title.slice(0, 100), body: m.body.slice(0, 500) },
        data: { link: m.link ?? "", id: m.id === undefined ? "" : String(m.id) },
        android: { priority: "high", notification: { sound: "default" } },
        apns: { payload: { aps: { sound: "default" } } },
      },
    }),
  })
  if (res.ok) return "ok"
  const err = await res.text()
  if (res.status === 404 || /UNREGISTERED|registration-token-not-registered/.test(err)) return "gone"
  if (res.status === 400 && "token" in target && /INVALID_ARGUMENT/.test(err)) return "gone"
  console.error("FCM send failed", res.status, err.slice(0, 300))
  return "error"
}

/** Sends to every install of these users; dead tokens are removed. */
export async function pushToUsers(userIds: number[], m: PushMessage) {
  const a = firebaseServiceAccount()
  if (!a || !userIds.length) return { sent: 0, failed: 0 }
  const tokens = await prisma.pushToken.findMany({ where: { userId: { in: userIds } }, select: { id: true, token: true } })
  let sent = 0
  let failed = 0
  const dead: number[] = []
  // Small batches keep us well inside FCM's rate limits and the function's time limit.
  for (let i = 0; i < tokens.length; i += 50) {
    const batch = tokens.slice(i, i + 50)
    const results = await Promise.all(batch.map((t) => sendOne(a, { token: t.token }, m).catch(() => "error" as const)))
    results.forEach((r, j) => {
      if (r === "ok") sent++
      else {
        failed++
        if (r === "gone") dead.push(batch[j].id)
      }
    })
  }
  if (dead.length) await prisma.pushToken.deleteMany({ where: { id: { in: dead } } })
  return { sent, failed }
}

/** Broadcast to every install subscribed to a topic ("all"). */
export async function pushToTopic(topic: string, m: PushMessage) {
  const a = firebaseServiceAccount()
  if (!a) return { sent: 0, failed: 0 }
  const r = await sendOne(a, { topic }, m)
  return r === "ok" ? { sent: 1, failed: 0 } : { sent: 0, failed: 1 }
}

/** Notifies one client after the response is sent, so a slow push never delays the admin. */
export function notifyUser(userId: number | null | undefined, m: PushMessage) {
  if (!userId || !pushConfigured()) return
  const run = () => pushToUsers([userId], m).then(() => undefined, (e) => console.error("push failed", e))
  try {
    after(run)
  } catch {
    // Outside a request (scripts): just send.
    void run()
  }
}
