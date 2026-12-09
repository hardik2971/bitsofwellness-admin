// One-time import of the website's built-in content (Website/src/lib/data.ts) into the admin,
// so the website can read blog posts, success stories, experts and FAQs from here.
// Safe to re-run: posts, stories and experts are matched by slug; FAQs only load into an empty table.
//
//   npm run db:import-website
import { PrismaClient } from "@prisma/client"

import { experts, generalFaqs, posts, pricingFaqs, stories } from "../../Website/src/lib/data"

const prisma = new PrismaClient()

type Section = { heading: string; body: string[]; list?: string[] }

/** Sections -> the admin's plain-text article format ("## Heading", "- bullet", blank-line paragraphs). */
function toArticle(sections: Section[]) {
  return sections
    .map((s) =>
      [`## ${s.heading}`, ...s.body, ...(s.list?.length ? [s.list.map((i) => `- ${i}`).join("\n")] : [])].join("\n\n"),
    )
    .join("\n\n")
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

/** Website /images/x.webp covers are copied to the admin's public/uploads/website/. */
const cover = (image: string) => (image.startsWith("/images/") ? `/uploads/website/${image.slice("/images/".length)}` : image)

async function main() {
  let n = 0
  for (const p of posts) {
    const data = {
      title: p.title,
      excerpt: p.excerpt,
      category: p.category,
      image: cover(p.image),
      authorName: p.author.name,
      authorRole: p.author.role,
      reviewerName: p.reviewer?.name ?? "",
      reviewerRole: p.reviewer?.role ?? "",
      readMins: p.readMins,
      views: p.views,
      content: toArticle(p.sections),
      publishedAt: new Date(p.date),
    }
    await prisma.blogPost.upsert({ where: { slug: p.slug }, update: {}, create: { slug: p.slug, ...data } })
    n++
  }
  console.log(`blog posts: ${n}`)

  n = 0
  for (const s of stories) {
    const lostKg = Math.round(parseFloat(s.lost)) || 0
    const exists = await prisma.transformation.findUnique({ where: { slug: s.slug } })
    if (!exists) {
      await prisma.transformation.create({
        data: {
          slug: s.slug,
          name: s.name,
          city: s.city,
          lostKg,
          months: Math.max(1, Math.round(s.days / 30)),
          story: s.excerpt,
          title: s.title,
          excerpt: s.excerpt,
          quote: s.quote ?? null,
          content: toArticle(s.sections),
          beforeImage: s.beforePhoto ?? "",
          afterImage: s.afterPhoto ?? "",
          showOnWebsite: true,
          publishedAt: new Date(s.date),
          // Website-only until real before/after photos are added (the app carousel needs photos).
          isActive: Boolean(s.beforePhoto && s.afterPhoto),
        },
      })
    }
    n++
  }
  console.log(`success stories: ${n}`)

  // Existing app dietitians stay app-only; the website experts are added for the website.
  const websiteNames = new Set(experts.map((e) => e.name))
  await prisma.dietitian.updateMany({ where: { slug: null, name: { notIn: [...websiteNames] } }, data: { showOnWebsite: false } })
  n = 0
  for (const [i, e] of experts.entries()) {
    const slug = slugify(e.name)
    const exists = await prisma.dietitian.findUnique({ where: { slug } })
    if (!exists) {
      await prisma.dietitian.create({
        data: {
          slug,
          name: e.name,
          title: e.role,
          category: e.role === "Doctor" ? "Doctor" : "Dietitian",
          credentials: e.creds ?? "",
          bio: [e.role, e.creds].filter(Boolean).join(". "),
          image: "",
          showOnWebsite: true,
          sortOrder: 100 + i,
        },
      })
    }
    n++
  }
  console.log(`website experts: ${n}`)

  if ((await prisma.faq.count()) === 0) {
    await prisma.faq.createMany({
      data: [
        ...generalFaqs.map((f, i) => ({ question: f.q, answer: f.a, category: "General", sortOrder: i })),
        ...pricingFaqs.map((f, i) => ({ question: f.q, answer: f.a, category: "Pricing", sortOrder: i })),
      ],
    })
    console.log(`faqs: ${generalFaqs.length + pricingFaqs.length}`)
  } else {
    console.log("faqs: table not empty, skipped")
  }
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
