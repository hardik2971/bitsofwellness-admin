/**
 * One-off: switch an existing database's store to the Herbalife catalogue.
 *
 *   npm run db:replace-products
 *
 * - Hides every current product (isActive = false) — nothing is deleted, so old
 *   products can be re-enabled from the admin panel.
 * - Adds the Herbalife products (skips any whose name already exists).
 * - Copies the placeholder images and points the store promo banner at the new one.
 */
import { PrismaClient } from "@prisma/client"
import fs from "node:fs"
import path from "node:path"

import { herbalifeBannerImage, herbalifeProducts } from "./herbalife-products"

const prisma = new PrismaClient()

async function main() {
  const src = path.join(__dirname, "seed-images")
  const dest = path.join(process.env.UPLOAD_DIR ?? "./storage/uploads", "seed")
  fs.mkdirSync(dest, { recursive: true })
  for (const f of fs.readdirSync(src).filter((f) => f.startsWith("herbalife_"))) {
    const target = path.join(dest, f)
    if (!fs.existsSync(target)) fs.copyFileSync(path.join(src, f), target)
  }

  const names = herbalifeProducts.map((p) => p.name)
  const hidden = await prisma.product.updateMany({
    where: { name: { notIn: names }, isActive: true },
    data: { isActive: false },
  })
  console.log(`- hid ${hidden.count} old products`)

  const existing = new Set(
    (await prisma.product.findMany({ where: { name: { in: names } }, select: { name: true } })).map((p) => p.name),
  )
  const toAdd = herbalifeProducts
    .map((p, i) => ({ ...p, sortOrder: i, isActive: true }))
    .filter((p) => !existing.has(p.name))
  if (toAdd.length) await prisma.product.createMany({ data: toAdd })
  console.log(`+ added ${toAdd.length} Herbalife products (${existing.size} already present)`)

  await prisma.setting.updateMany({ where: { key: "store.bannerImage" }, data: { value: herbalifeBannerImage } })
  console.log("+ store banner set to Herbalife placeholder")
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e)
    await prisma.$disconnect()
    process.exit(1)
  })
