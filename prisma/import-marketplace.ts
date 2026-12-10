// One-time import of the marketplace's built-in catalogue (marketplace-bitsofwellness/src/data) into
// the admin, so the marketplace can read products, plans, reviews, FAQs and settings from here.
// Safe to re-run: it only adds what's missing and never overwrites changes made in the admin.
//
//   npm run db:import-marketplace
import { PrismaClient } from "@prisma/client"

import { builtInFaqs, builtInTestimonials } from "../../marketplace-bitsofwellness/src/data/content"
import { builtInPlans } from "../../marketplace-bitsofwellness/src/data/installation"
import { builtInProducts } from "../../marketplace-bitsofwellness/src/data/products"
import { site, social } from "../../marketplace-bitsofwellness/src/lib/site"

const prisma = new PrismaClient()
const SITE = "https://marketplace-bitsofwellness.vercel.app"

/** "26-09-2026" → Date */
const day = (d: string) => new Date(`${d.split("-").reverse().join("-")}T00:00:00Z`)

async function main() {
  for (const [i, p] of builtInProducts.entries()) {
    await prisma.marketProduct.upsert({
      where: { slug: p.slug },
      update: {},
      create: {
        slug: p.slug,
        name: p.name,
        title: p.title,
        type: p.type,
        category: p.categoryLabel,
        price: p.price,
        oldPrice: p.oldPrice ?? 0,
        tagline: p.tagline,
        summary: p.summary,
        image: p.image ? `${SITE}${p.image}` : "",
        chips: p.chips,
        techStack: p.techStack,
        integrations: p.integrations,
        version: p.version,
        platform: p.platform,
        releasedAt: day(p.releaseDate),
        updatedOn: day(p.lastUpdate),
        rating: p.rating ?? 0,
        sales: p.sales ?? 0,
        icon: p.icon,
        themeFrom: p.theme.from.toUpperCase(),
        themeTo: p.theme.to.toUpperCase(),
        themeInk: p.theme.ink,
        isFeatured: Boolean(p.featured),
        isNew: Boolean(p.isNew),
        sortOrder: i + 1,
      },
    })
  }
  for (const [i, p] of builtInPlans.entries()) {
    await prisma.marketPlan.upsert({ where: { key: p.key }, update: {}, create: { ...p, sortOrder: i + 1 } })
  }
  if (!(await prisma.marketReview.count())) {
    await prisma.marketReview.createMany({ data: builtInTestimonials.map((r, i) => ({ ...r, sortOrder: i + 1 })) })
  }
  if (!(await prisma.marketFaq.count())) {
    await prisma.marketFaq.createMany({ data: builtInFaqs.map((f, i) => ({ question: f.q, answer: f.a, showOnHome: f.home, sortOrder: i + 1 })) })
  }

  const settings: [key: string, label: string, value: string][] = [
    ["email", "Support email", site.email],
    ["phone", "Phone number shown", site.phone],
    ["whatsapp", "WhatsApp number (with country code, digits only)", site.whatsapp],
    ["gstPercent", "GST added to prices at checkout (%). 0 = no GST", "18"],
    ["usdRate", "Rupees per US dollar (only for showing prices in $)", "84"],
    ...social.filter((s) => s.key !== "whatsapp").map((s): [string, string, string] => [s.key, `${s.label} link (blank hides it)`, s.href]),
  ]
  for (const [key, label, value] of settings) {
    await prisma.setting.upsert({ where: { key: `market.${key}` }, update: {}, create: { key: `market.${key}`, label, value, group: "Marketplace" } })
  }
  console.log(
    `Marketplace: ${await prisma.marketProduct.count()} products, ${await prisma.marketPlan.count()} plans, ${await prisma.marketReview.count()} reviews, ${await prisma.marketFaq.count()} FAQs`,
  )
}

main().finally(() => prisma.$disconnect())
