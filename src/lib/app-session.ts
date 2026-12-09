import "server-only"

import crypto from "node:crypto"

import { HttpError } from "./auth"
import { prisma } from "./db"

const hash = (token: string) => crypto.createHash("sha256").update(token).digest("hex")

/**
 * Once APP_REQUIRE_VERIFIED_LOGIN is on, only phones proven by Firebase OTP (or the test
 * account) get a session, older unverified sessions stop working, and every call about a
 * user's own data needs the session token. Turn it on after the app with real OTP is live.
 */
export const verifiedLoginRequired = () => /^(1|true|yes|on)$/i.test(process.env.APP_REQUIRE_VERIFIED_LOGIN?.trim() ?? "")

/** Starts a session for an app install and returns its token (only the hash is stored). */
export async function createAppSession(userId: number, verified: boolean) {
  const token = crypto.randomBytes(32).toString("base64url")
  await prisma.appSession.create({ data: { userId, tokenHash: hash(token), verified } })
  return token
}

/** The app user behind the request's x-user-token, or 401. */
export async function sessionUser(req: Request) {
  const token = req.headers.get("x-user-token") ?? ""
  if (token.length < 20 || token.length > 100) throw new HttpError(401, "Please sign in again")
  const session = await prisma.appSession.findUnique({ where: { tokenHash: hash(token) }, include: { user: true } })
  if (!session || !session.user.isActive) throw new HttpError(401, "Please sign in again")
  if (!session.verified && verifiedLoginRequired()) throw new HttpError(401, "Please sign in again")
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

/**
 * The phone number a call acts for. With a session token it is always the signed-in user's
 * (whatever phone the body claims). Without one, older app versions are trusted on the phone
 * they send, until verified login is enforced. publicForm = also used by the website's
 * anonymous forms (orders, payments, enquiries), which keep working without a token.
 */
export async function callerPhone(req: Request, claimed: string, { publicForm = false } = {}) {
  if (req.headers.get("x-user-token")) return (await sessionUser(req)).phone
  if (verifiedLoginRequired() && !publicForm) throw new HttpError(401, "Please sign in again")
  return claimed
}
