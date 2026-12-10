import "server-only"

import { badRequest } from "./api"
import { prisma } from "./db"
import type { Field, Resource } from "./resources"

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Delegate = Record<string, (args?: any) => Promise<any>>

export function delegateFor(resource: Resource): Delegate {
  return (prisma as unknown as Record<string, Delegate>)[resource.model]
}

function isBlank(v: unknown) {
  return v === undefined || v === null || (typeof v === "string" && v.trim() === "")
}

function inRange(field: Field, n: number) {
  if (Math.abs(n) > 2147483647) badRequest(`${field.label} is too big`)
  if (field.min !== undefined && n < field.min) badRequest(`${field.label} can't be less than ${field.min}`)
  if (field.max !== undefined && n > field.max) badRequest(`${field.label} can't be more than ${field.max}`)
  return n
}

function coerce(field: Field, raw: unknown): unknown {
  switch (field.type) {
    case "int": {
      if (isBlank(raw)) return field.required ? badRequest(`${field.label} is required`) : 0
      const n = Number(raw)
      if (!Number.isFinite(n)) badRequest(`${field.label} must be a number`)
      return inRange(field, Math.round(n))
    }
    case "float": {
      if (isBlank(raw)) return field.required ? badRequest(`${field.label} is required`) : 0
      const n = Number(raw)
      if (!Number.isFinite(n)) badRequest(`${field.label} must be a number`)
      return inRange(field, n)
    }
    case "boolean":
      return raw === true || raw === "true" || raw === "on" || raw === 1
    case "list": {
      const items = (Array.isArray(raw) ? raw : String(raw ?? "").split("\n"))
        .map((s) => String(s).trim())
        .filter(Boolean)
      if (field.required && items.length === 0) badRequest(`${field.label} needs at least one entry`)
      return items
    }
    case "date":
    case "datetime": {
      if (isBlank(raw)) return field.required ? badRequest(`${field.label} is required`) : null
      const d = new Date(String(raw))
      if (Number.isNaN(d.getTime())) badRequest(`${field.label} is not a valid date`)
      return d
    }
    case "json":
      return raw
    default: {
      if (field.slug) {
        // Web address: "Manpreet Kaur" -> "manpreet-kaur". Blank is stored as NULL so the
        // unique index allows many rows without one.
        const slug = String(raw ?? "")
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 120)
        if (!slug) return field.required ? badRequest(`${field.label} is required`) : null
        return slug
      }
      const s = isBlank(raw) ? "" : String(raw).trim()
      if (field.required && !s) badRequest(`${field.label} is required`)
      if (field.type === "select" && s && field.options && !field.options.some((o) => o.value === s)) {
        badRequest(`${field.label} has an invalid value`)
      }
      if (field.type === "color" && s && !/^#[0-9a-fA-F]{6}$/.test(s)) badRequest(`${field.label} must be a hex colour like #7CB82F`)
      return s
    }
  }
}

/** Builds a Prisma data object from a request body, using only editable fields of the resource. */
export function parseInput(resource: Resource, body: Record<string, unknown>, mode: "create" | "update") {
  const data: Record<string, unknown> = {}
  for (const field of resource.fields) {
    if (field.readOnly) continue
    if (mode === "update" && !(field.name in body)) continue
    let raw = body[field.name]
    if (mode === "create" && raw === undefined) raw = field.default
    let value = coerce(field, raw)
    if (field.slugFrom && value === null) {
      // Cleared while editing: keep the address it already has.
      if (mode === "update") continue
      value = coerce(field, body[field.slugFrom])
      if (value === null) badRequest(`${field.label} is required: use English letters or numbers`)
    }
    // Leave optional dates out instead of writing null into required columns.
    if (value === null && mode === "create" && !field.slug) continue
    data[field.name] = value
  }
  const problem = resource.check?.(data)
  if (problem) badRequest(problem)
  return data
}

/** Adds a number to any address that was made from a name and is already taken: "freshcart" -> "freshcart-2". */
export async function freeSlugs(resource: Resource, body: Record<string, unknown>, data: Record<string, unknown>) {
  for (const f of resource.fields) {
    if (!f.slugFrom || coerce(f, body[f.name]) !== null) continue
    const base = String(data[f.name])
    const rows = await delegateFor(resource).findMany({ where: { [f.name]: { startsWith: base } }, select: { [f.name]: true } })
    const taken = new Set(rows.map((r: Record<string, unknown>) => r[f.name]))
    for (let n = 2; taken.has(data[f.name]); n++) data[f.name] = `${base}-${n}`
  }
  return data
}

export function buildWhere(resource: Resource, params: URLSearchParams) {
  const and: Record<string, unknown>[] = []
  const q = params.get("q")?.trim()
  if (q && resource.searchFields.length) {
    and.push({ OR: resource.searchFields.map((f) => ({ [f]: { contains: q } })) })
  }
  for (const field of resource.fields) {
    const v = params.get(`f_${field.name}`)
    if (!v) continue
    if (field.type === "select") and.push({ [field.name]: v })
    if (field.type === "boolean") and.push({ [field.name]: v === "true" })
  }
  return and.length ? { AND: and } : {}
}
