import type { NextRequest } from "next/server"

import { handle } from "@/lib/api"
import { assertAdmin, HttpError } from "@/lib/auth"
import { demoHidden, demoParams, demoRow, isDemo } from "@/lib/demo"
import { buildWhere, delegateFor, freeSlugs, parseInput } from "@/lib/resource-data"
import { canOpenResource, getResource, type Resource } from "@/lib/resources"
import { expireOldWins } from "@/lib/spin"

async function resourceOr404(key: string, opts?: { demo: boolean }) {
  const r = getResource(key)
  if (!r) throw new HttpError(404, "Unknown module")
  const session = await assertAdmin((role) => canOpenResource(r, role), opts)
  return { resource: r, demo: isDemo(session.role) }
}

/** No switched-off or scheduled items: they aren't public yet. */
function publishedOnly(r: Resource) {
  const has = (name: string) => r.fields.some((f) => f.name === name)
  return { ...(has("isActive") && { isActive: true }), ...(has("publishedAt") && { publishedAt: { lte: new Date() } }) }
}

export const GET = handle(async (req: NextRequest, ctx: RouteContext<"/api/admin/resources/[resource]">) => {
  const { resource, demo } = await resourceOr404((await ctx.params).resource, { demo: true })
  const sp = req.nextUrl.searchParams
  const page = Math.max(1, Number(sp.get("page") ?? 1) || 1)
  const pageSize = Math.min(100, Math.max(5, Number(sp.get("pageSize") ?? 20) || 20))
  // The demo role sees published content only, and customer rows without personal details.
  const where = demo ? { AND: [buildWhere(resource, demoParams(resource, sp)), demoHidden(resource) ? {} : publishedOnly(resource)] } : buildWhere(resource, sp)
  if (resource.key === "spin-wins") await expireOldWins()
  const db = delegateFor(resource)
  const [rows, total] = await Promise.all([
    db.findMany({ where, orderBy: resource.orderBy, skip: (page - 1) * pageSize, take: pageSize }),
    db.count({ where }),
  ])
  if (demo) return Response.json({ rows: rows.map((r: Record<string, unknown>) => demoRow(resource, r)), total, page, pageSize })
  return Response.json({ rows, total, page, pageSize })
})

export const POST = handle(async (req: NextRequest, ctx: RouteContext<"/api/admin/resources/[resource]">) => {
  const { resource } = await resourceOr404((await ctx.params).resource)
  if (resource.canCreate === false) throw new HttpError(405, `${resource.title} are created by the app`)
  const body = (await req.json()) as Record<string, unknown>
  const data = await freeSlugs(resource, body, parseInput(resource, body, "create"))
  const row = await delegateFor(resource).create({ data })
  return Response.json(row, { status: 201 })
})
