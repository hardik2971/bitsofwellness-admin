import { handle } from "@/lib/api"
import { absoluteUrl, assertAppKey } from "@/lib/app-api"
import { prisma } from "@/lib/db"

export const dynamic = "force-dynamic"

const order = [{ sortOrder: "asc" as const }, { id: "asc" as const }]

/**
 * Website content managed in the admin: blog, FAQs, coaches, success stories and plan prices.
 * The website caches this for a few minutes and falls back to its built-in copy.
 */
export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  const url = (v: string) => (v ? absoluteUrl(req, v) : "")

  const [posts, faqs, coaches, stories, plans] = await Promise.all([
    prisma.blogPost.findMany({ where: { isActive: true, publishedAt: { lte: new Date() } }, orderBy: { publishedAt: "desc" } }),
    prisma.faq.findMany({ where: { isActive: true }, orderBy: order }),
    prisma.dietitian.findMany({ where: { isActive: true, showOnWebsite: true }, orderBy: order }),
    prisma.transformation.findMany({
      // "Publish on website" alone decides; "Visible in app" only controls the app carousel.
      where: { showOnWebsite: true, slug: { not: null } },
      orderBy: [{ publishedAt: "desc" }, ...order],
    }),
    prisma.plan.findMany({ where: { isActive: true }, orderBy: order }),
  ])

  return Response.json({
    posts: posts.map((p) => ({
      slug: p.slug,
      title: p.title,
      excerpt: p.excerpt,
      category: p.category,
      image: url(p.image),
      authorName: p.authorName,
      authorRole: p.authorRole,
      reviewerName: p.reviewerName,
      reviewerRole: p.reviewerRole,
      readMins: p.readMins,
      views: p.views,
      content: p.content,
      publishedAt: p.publishedAt,
    })),
    // Plans customers can buy online (prices come from Store → Plans).
    plans: plans.map((p) => ({
      id: p.id,
      name: p.name,
      durationLabel: p.durationLabel,
      price: p.price,
      mrp: p.mrp,
      recommended: p.isRecommended,
      tier: p.tier,
      features: Array.isArray(p.features) ? (p.features as unknown[]).map(String) : [],
    })),
    faqs: faqs.map((f) => ({ q: f.question, a: f.answer, category: f.category })),
    coaches: coaches.map((c) => ({
      slug: c.slug,
      name: c.name,
      title: c.title,
      category: c.category,
      credentials: c.credentials,
      years: c.years,
      bio: c.bio,
      image: url(c.image),
    })),
    stories: stories.map((s) => ({
      slug: s.slug,
      name: s.name,
      city: s.city,
      lostKg: s.lostKg,
      months: s.months,
      title: s.title || `${s.name} Lost ${s.lostKg} Kg`,
      excerpt: s.excerpt || s.story,
      quote: s.quote ?? "",
      content: s.content ?? s.story,
      beforeImage: url(s.beforeImage),
      afterImage: url(s.afterImage),
      publishedAt: s.publishedAt ?? s.createdAt,
    })),
  })
})
