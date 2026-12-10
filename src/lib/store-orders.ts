import "server-only"

import { badRequest } from "./api"
import { prisma } from "./db"

async function setting(key: string, fallback: number) {
  const s = await prisma.setting.findUnique({ where: { key } })
  const n = Number(s?.value)
  return Number.isFinite(n) ? n : fallback
}

/** Delivery is free from `freeAbove` rupees, otherwise `charge`. */
export async function deliverySettings() {
  const [freeAbove, charge] = await Promise.all([setting("store.freeDeliveryAbove", 499), setting("store.deliveryCharge", 49)])
  return { freeAbove, charge }
}

export type CartItem = { productId: number; qty: number }

/** Prices a cart from the database, never from what the client sent. */
export async function priceCart(items: CartItem[]) {
  const products = await prisma.product.findMany({
    where: { id: { in: items.map((i) => i.productId) }, isActive: true },
  })
  const lines = items.map((i) => {
    const p = products.find((x) => x.id === i.productId)
    if (!p) badRequest(`Product ${i.productId} is no longer available`)
    return { productId: p.id, name: p.name, qty: i.qty, price: p.price }
  })
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0)
  const { freeAbove, charge } = await deliverySettings()
  const delivery = subtotal >= freeAbove ? 0 : charge
  return { lines, subtotal, delivery }
}
