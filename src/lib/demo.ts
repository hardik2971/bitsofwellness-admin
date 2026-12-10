// What the public Demo role may see. Plain data, safe for server and client code.
// Anything not listed here is closed to it, and it can never change anything
// (assertAdmin and requireAdmin refuse the role unless a screen opts in).

import type { Resource } from "./resources"

export const isDemo = (role: string) => role === "DEMO"

/** Modules shown as they are: content that's already public in the app or on the website. */
const OPEN = new Set([
  "dietitians", "reviews", "transformations", "recipes", "stories", "feed", "onboarding", "tips", "products", "plans",
  "services", "spin-rewards", "notifications", "videos", "live-sessions", "assessment", "food-swaps", "food-items",
  "blog-posts", "faqs", "market-products", "market-plans", "market-reviews", "market-faqs",
])

/** Members-only and paid-for links, left out of open modules. */
const PRIVATE_FIELDS: Record<string, string[]> = { videos: ["url"], "live-sessions": ["joinUrl"], "market-products": ["downloadUrl"] }

/** Customer modules: only these columns are sent; every other column shows as "Hidden". */
const CUSTOMER: Record<string, string[]> = {
  users: ["createdAt", "isActive"],
  orders: ["source", "total", "status", "createdAt"],
  subscriptions: ["planName", "tier", "price", "status", "startDate"],
  requests: ["type", "source", "status", "createdAt"],
  "spin-wins": ["label", "status", "expiresAt", "createdAt"],
  newsletter: ["isActive", "createdAt"],
  "blog-comments": ["postSlug", "status", "createdAt"],
  "contact-messages": ["source", "status", "createdAt"],
  "coach-applications": ["status", "createdAt"],
  "market-orders": ["total", "paymentStatus", "status", "createdAt"],
  "market-customers": ["country", "isActive", "createdAt"],
}

export const demoCanOpen = (key: string) => OPEN.has(key) || Object.hasOwn(CUSTOMER, key)

/** Columns hidden from the demo role; null for modules it sees in full. */
export function demoHidden(r: Resource): string[] | null {
  const shown = CUSTOMER[r.key]
  return shown ? r.columns.filter((c) => !shown.includes(c)) : null
}

/** Search parameters the demo role may use. Searching or filtering on hidden columns would reveal them. */
export function demoParams(r: Resource, sp: URLSearchParams) {
  const shown = CUSTOMER[r.key]
  if (!shown) return sp
  const safe = new URLSearchParams()
  for (const c of shown) {
    const v = sp.get(`f_${c}`)
    if (v) safe.set(`f_${c}`, v)
  }
  return safe
}

/** Copies only the allowed fields of a row, so new database columns never slip through. */
export function demoRow(r: Resource, row: Record<string, unknown>) {
  const shown = CUSTOMER[r.key] ?? [...r.fields.map((f) => f.name), ...r.columns].filter((f) => !PRIVATE_FIELDS[r.key]?.includes(f))
  return Object.fromEntries(["id", ...shown].filter((k) => k in row).map((k) => [k, row[k]]))
}
