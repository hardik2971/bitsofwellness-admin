import "server-only"

import crypto from "node:crypto"

import { HttpError } from "./auth"
import { prisma } from "./db"

const hash = (token: string) => crypto.createHash("sha256").update(token).digest("hex")

/**
 * Starts a session for an app install and returns its token (only the hash is stored).
 * The app's OTP is still checked on the phone, so this trusts the phone number it is
 * given; when server-side OTP is added, verify it here before issuing the token.
 */
export async function createAppSession(userId: number) {
  const token = crypto.randomBytes(32).toString("base64url")
  await prisma.appSession.create({ data: { userId, tokenHash: hash(token) } })
  return token
}

/** The app user behind the request's x-user-token, or 401. */
export async function sessionUser(req: Request) {
  const token = req.headers.get("x-user-token") ?? ""
  if (token.length < 20 || token.length > 100) throw new HttpError(401, "Please sign in again")
  const session = await prisma.appSession.findUnique({ where: { tokenHash: hash(token) }, include: { user: true } })
  if (!session || !session.user.isActive) throw new HttpError(401, "Please sign in again")
  // Touch at most once an hour to avoid a write on every call.
  if (Date.now() - session.lastSeenAt.getTime() > 3600_000) {
    await prisma.appSession.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
  }
  return session.user
}

/** Like sessionUser, but null when no token was sent (for endpoints that also work signed out). */
export async function optionalSessionUser(req: Request) {
  if (!req.headers.get("x-user-token")) return null
  return sessionUser(req).catch(() => null)
}
