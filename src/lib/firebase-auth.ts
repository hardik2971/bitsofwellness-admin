import "server-only"

import crypto from "node:crypto"

import { HttpError } from "./auth"
import { firebaseServiceAccount } from "./push"

// Verifies the ID token the app gets from Firebase Phone Auth, which proves the user
// received the SMS code for that number. No Firebase SDK needed: the token is a JWT
// signed by Google, checked against Google's published certificates.

const CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"

export function firebaseProjectId() {
  return process.env.FIREBASE_PROJECT_ID?.trim() || firebaseServiceAccount()?.project_id || ""
}

let certs: { keys: Record<string, crypto.KeyObject>; exp: number } | null = null

async function googleKeys(force = false) {
  if (!force && certs && certs.exp > Date.now()) return certs.keys
  const res = await fetch(CERTS_URL, { cache: "no-store" })
  if (!res.ok) throw new HttpError(503, "Couldn't reach Google to check the login. Please try again.")
  const pems = (await res.json()) as Record<string, string>
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get("cache-control") ?? "")?.[1] ?? 3600)
  const keys = Object.fromEntries(Object.entries(pems).map(([kid, pem]) => [kid, new crypto.X509Certificate(pem).publicKey]))
  certs = { keys, exp: Date.now() + Math.min(maxAge, 6 * 3600) * 1000 }
  return keys
}

const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>

/** Returns the verified phone number (E.164, e.g. +919876543210), or throws 401. */
export async function verifyFirebasePhoneToken(idToken: string) {
  const projectId = firebaseProjectId()
  if (!projectId) throw new HttpError(503, "Phone login isn't set up on the server yet")
  const bad = (why: string): never => {
    throw new HttpError(401, `Login could not be verified (${why}). Please try again.`)
  }
  const parts = idToken.split(".")
  if (parts.length !== 3) bad("malformed token")
  let header: Record<string, unknown>, claims: Record<string, unknown>
  try {
    header = decode(parts[0])
    claims = decode(parts[1])
  } catch {
    return bad("malformed token")
  }
  if (header.alg !== "RS256" || typeof header.kid !== "string") bad("wrong signature type")
  let keys = await googleKeys()
  if (!keys[header.kid as string]) keys = await googleKeys(true) // Google rotated its keys
  const key = keys[header.kid as string]
  if (!key) bad("unknown key")
  const ok = crypto.verify("RSA-SHA256", Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], "base64url"))
  if (!ok) bad("bad signature")

  const now = Math.floor(Date.now() / 1000)
  if (claims.aud !== projectId) bad("wrong project")
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) bad("wrong issuer")
  if (typeof claims.exp !== "number" || claims.exp <= now) bad("expired")
  if (typeof claims.iat !== "number" || claims.iat > now + 300) bad("issued in the future")
  if (typeof claims.sub !== "string" || !claims.sub) bad("no user")
  if (typeof claims.auth_time === "number" && claims.auth_time > now + 300) bad("bad sign-in time")
  // Only a fresh sign-in may open a session (a stolen old token is useless).
  if (typeof claims.auth_time !== "number" || now - claims.auth_time > 15 * 60) bad("sign-in too old")
  const phone = claims.phone_number
  if (typeof phone !== "string" || !/^\+\d{8,15}$/.test(phone)) bad("no phone number")
  return phone as string
}

/** "+919876543210" -> { countryCode: "+91", phone: "9876543210" }: the app stores 10-digit national numbers. */
export function splitE164(e164: string) {
  const digits = e164.replace(/\D/g, "")
  const national = digits.slice(-10)
  return { countryCode: `+${digits.slice(0, -10) || "91"}`, phone: national }
}
