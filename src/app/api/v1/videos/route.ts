import { handle } from "@/lib/api"
import { absoluteUrl, assertAppKey } from "@/lib/app-api"
import { optionalSessionUser } from "@/lib/app-session"
import { prisma } from "@/lib/db"
import { videoKind, youtubeId, youtubeThumb } from "@/lib/videos"

/** Bites TV. Members-only videos come back locked (no playable URL) unless the viewer has an active plan. */
export const GET = handle(async (req: Request) => {
  assertAppKey(req)
  const user = await optionalSessionUser(req)
  const now = new Date()
  const [rows, order, member] = await Promise.all([
    prisma.video.findMany({
      where: { isActive: true, publishedAt: { lte: now } },
      orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }, { publishedAt: "desc" }],
      take: 300,
    }),
    prisma.setting.findUnique({ where: { key: "videos.categories" } }),
    user
      ? prisma.subscription
          .count({ where: { userId: user.id, status: "ACTIVE", startDate: { lte: now }, OR: [{ endDate: null }, { endDate: { gt: now } }] } })
          .then((n) => n > 0)
      : false,
  ])

  const preferred = (order?.value ?? "").split(",").map((c) => c.trim()).filter(Boolean)
  // A link that isn't a web address can't be played or opened, so it's left out.
  const playable = rows.filter((v) => /^https?:\/\//i.test(v.url.trim()))
  const used = [...new Set(playable.map((v) => v.category))]
  const categories = [...preferred.filter((c) => used.includes(c)), ...used.filter((c) => !preferred.includes(c))]

  const videos = playable.map((v) => {
    const kind = videoKind(v.url)
    const yt = youtubeId(v.url)
    const locked = v.membersOnly && !member
    return {
      id: v.id,
      title: v.title,
      description: v.description,
      category: v.category,
      thumbnail: v.thumbnail ? absoluteUrl(req, v.thumbnail) : yt ? youtubeThumb(yt) : "",
      durationLabel: v.durationLabel,
      kind,
      youtubeId: locked ? null : yt,
      url: locked ? null : v.url.trim(),
      membersOnly: v.membersOnly,
      locked,
      isFeatured: v.isFeatured,
      views: v.views,
      publishedAt: v.publishedAt,
    }
  })
  return Response.json({ categories, videos })
})
