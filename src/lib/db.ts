import { PrismaClient } from "@prisma/client"

// AI summaries of medical reports are for coaches only, so they're left out of every query
// unless it asks for them (omit: { aiSummary: false } or select). The same goes for marketplace
// customers' password hashes.
const create = () => new PrismaClient({ omit: { request: { aiSummary: true }, marketCustomer: { passwordHash: true } } })

// Reuse one client across hot reloads in development.
const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof create> }

export const prisma = globalForPrisma.prisma ?? create()

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma
