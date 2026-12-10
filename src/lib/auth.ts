import "server-only"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"

import { prisma } from "./db"
import { canManageContent } from "./roles"
import { SESSION_COOKIE, verifySession, type SessionPayload } from "./session"

/** Current admin session, re-checked against the database so disabled admins lose access. */
export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies()
  const session = await verifySession(store.get(SESSION_COOKIE)?.value)
  if (!session) return null
  const admin = await prisma.admin.findUnique({ where: { id: session.adminId } })
  if (!admin || !admin.isActive) return null
  return { adminId: admin.id, email: admin.email, name: admin.name, role: admin.role }
}

/** For server components/pages: redirects to /login when signed out, and home when the role may not open the page. */
export async function requireAdmin(allowed?: (role: string) => boolean, { demo = false } = {}) {
  const session = await getSession()
  if (!session) redirect("/login")
  // The public demo role only opens pages that say so.
  if (session.role === "DEMO" && !demo) redirect("/dashboard")
  if (allowed && !allowed(session.role)) redirect(homeFor(session.role))
  return session
}

/** Where each role lands after signing in. */
export const homeFor = (role: string) =>
  canManageContent(role) || role === "DEMO" ? "/dashboard" : role === "SUB_DIETITIAN" ? "/clients" : role === "SUPPORT" ? "/support" : "/leads"

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

/**
 * For admin API routes: throws 401/403 instead of redirecting. With no argument any
 * content role (super admin or editor) passes; pass "SUPER_ADMIN" or a role check otherwise.
 * The public demo role is always refused unless a read-only route passes { demo: true } and masks its data.
 */
export async function assertAdmin(allowed: "SUPER_ADMIN" | ((role: string) => boolean) = canManageContent, { demo = false } = {}) {
  const session = await getSession()
  if (!session) throw new HttpError(401, "Not signed in")
  if (session.role === "DEMO" && !demo) throw new HttpError(403, "The demo account is view only")
  const ok = allowed === "SUPER_ADMIN" ? session.role === "SUPER_ADMIN" : allowed(session.role)
  if (!ok) throw new HttpError(403, allowed === "SUPER_ADMIN" ? "Only super admins can do this" : "Your role can't do this")
  return session
}
