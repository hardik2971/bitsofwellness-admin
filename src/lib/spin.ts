import "server-only"

import crypto from "node:crypto"

import { Prisma, type AppUser, type SpinReward, type SpinWin } from "@prisma/client"

import { HttpError } from "./auth"
import { prisma } from "./db"

/**
 * Spin & Win. The server draws the prize (the app only animates it) and gives the winner a
 * personal code: tied to their phone number, good for one plan or store order, and it expires.
 */

// ------------------------------------------------------------------ Codes

const PREFIX = "BITES"
// No 0/O, 1/I/L: codes get read out on the phone.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
const CODE_LENGTH = 6

function newCode() {
  let s = ""
  for (let i = 0; i < CODE_LENGTH; i++) s += ALPHABET[crypto.randomInt(ALPHABET.length)]
  return `${PREFIX}-${s}`
}

/** Accepts "bites 7kq4xm", "BITES7KQ4XM"… and returns the stored form, or null when it can't be a code. */
export function normaliseCode(raw: string) {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "")
  return s.startsWith(PREFIX) && s.length === PREFIX.length + CODE_LENGTH ? `${PREFIX}-${s.slice(PREFIX.length)}` : null
}

// ------------------------------------------------------------------ Drawing a prize

async function numberSetting(key: string, fallback: number, min: number, max: number) {
  const n = Number((await prisma.setting.findUnique({ where: { key } }))?.value)
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : fallback
}

/** A prize with no chance, or a discount of nothing, is drawn on the wheel but never won. */
const winnable = (r: SpinReward) => r.weight > 0 && (r.kind === "GIFT" || r.percent > 0)

function draw(rewards: SpinReward[]) {
  const pool = rewards.filter(winnable)
  const total = pool.reduce((n, r) => n + r.weight, 0)
  if (!total) throw new HttpError(503, "Spin & Win is taking a break. Please check back soon.")
  let n = crypto.randomInt(total)
  for (const r of pool) {
    if (n < r.weight) return r
    n -= r.weight
  }
  return pool[pool.length - 1]
}

const isUniqueClash = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002"

/** One spin per period: spinning again within it returns the earlier prize. */
export async function spin(user: AppUser) {
  const hours = await numberSetting("spin.everyHours", 24, 1, 24 * 365)
  const validDays = await numberSetting("spin.codeValidDays", 7, 1, 365)
  const period = hours * 3600_000
  const rewards = await prisma.spinReward.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] })

  const run = () =>
    prisma.$transaction(async (tx) => {
      // Locks the user so two taps at once can't win two prizes.
      await tx.$queryRaw`SELECT id FROM AppUser WHERE id = ${user.id} FOR UPDATE`
      const recent = await tx.spinWin.findFirst({
        where: { phone: user.phone, createdAt: { gt: new Date(Date.now() - period) } },
        orderBy: { id: "desc" },
      })
      if (recent) return { win: recent, isNew: false }
      const r = draw(rewards)
      const win = await tx.spinWin.create({
        data: {
          userId: user.id,
          phone: user.phone,
          rewardId: r.id,
          label: r.label,
          kind: r.kind,
          percent: r.kind === "GIFT" ? 0 : Math.min(100, r.percent),
          maxDiscount: r.kind === "GIFT" ? 0 : r.maxDiscount,
          code: newCode(),
          expiresAt: new Date(Date.now() + validDays * 86_400_000),
        },
      })
      return { win, isNew: true }
    })

  let result
  try {
    result = await run()
  } catch (e) {
    if (!isUniqueClash(e)) throw e
    result = await run() // the random code was already taken
  }
  return {
    ...result,
    nextSpinAt: new Date(result.win.createdAt.getTime() + period),
    // What the wheel should show, so it always stops on the prize that was won.
    rewards: rewards.map((r) => ({ id: r.id, label: r.label, color: r.color })),
  }
}

/** Codes past their date show as Expired. Called before wins are listed. */
export const expireOldWins = () =>
  prisma.spinWin.updateMany({ where: { status: "ISSUED", expiresAt: { lt: new Date() } }, data: { status: "EXPIRED" } })

export const publicWin = (w: SpinWin) => ({
  id: w.id,
  rewardId: w.rewardId,
  label: w.label,
  code: w.code,
  kind: w.kind,
  percent: w.percent,
  maxDiscount: w.maxDiscount,
  status: w.status,
  expiresAt: w.expiresAt,
  createdAt: w.createdAt,
})

// ------------------------------------------------------------------ Using a code

export const codeNote = (w: SpinWin) => `${w.label.slice(0, 60)} · ${w.code}`

/** Rupees off `base`. Always leaves at least ₹1 to pay. Gifts take nothing off. */
export function discountFor(w: Pick<SpinWin, "kind" | "percent" | "maxDiscount">, base: number) {
  if (w.kind === "GIFT") return 0
  let d = Math.floor((base * Math.min(100, w.percent)) / 100)
  if (w.maxDiscount > 0) d = Math.min(d, w.maxDiscount)
  return Math.max(0, Math.min(d, base - 1))
}

function assertUsable(w: SpinWin | null): asserts w is SpinWin {
  if (!w) throw new HttpError(400, "This code isn't valid for this mobile number")
  if (w.status === "REDEEMED") throw new HttpError(409, "This code has already been used")
  if (w.status === "EXPIRED" || (w.expiresAt && w.expiresAt < new Date())) throw new HttpError(409, "This code has expired")
}

/** The win behind a code typed at checkout. Only works with the winner's own phone number. */
export async function usableWin(phone: string, rawCode: string) {
  const code = normaliseCode(rawCode)
  const win = code ? await prisma.spinWin.findFirst({ where: { code, phone } }) : null
  assertUsable(win)
  return win
}

/**
 * Inside a transaction: holds the code so nobody else can use it at the same moment, and
 * re-checks it. Refuses while another payment with the same code is still open.
 */
export async function lockWin(tx: Prisma.TransactionClient, id: number) {
  await tx.$queryRaw`SELECT id FROM SpinWin WHERE id = ${id} FOR UPDATE`
  const win = await tx.spinWin.findUnique({ where: { id } })
  assertUsable(win)
  if (await tx.payment.count({ where: { spinWinId: id, status: "PENDING" } })) {
    throw new HttpError(409, "A payment with this code is already open. Please try again in a minute.")
  }
  return win
}

export const redeemWin = (db: { spinWin: Pick<Prisma.TransactionClient["spinWin"], "updateMany"> }, id: number, usedFor: string) =>
  db.spinWin.updateMany({ where: { id }, data: { status: "REDEEMED", redeemedAt: new Date(), usedFor: usedFor.slice(0, 255) } })
