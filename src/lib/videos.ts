// Plain helpers for Bites TV video links. Safe for server and client code.

export type VideoKind = "youtube" | "file" | "link"

/** The YouTube video id in any common link shape (watch, youtu.be, shorts, embed, live), else null. */
export function youtubeId(url: string): string | null {
  let u: URL
  try {
    u = new URL(url.trim())
  } catch {
    return null
  }
  const host = u.hostname.replace(/^(www\.|m\.|music\.)/, "")
  const valid = (id: string | null | undefined) => (id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null)
  if (host === "youtu.be") return valid(u.pathname.split("/")[1])
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") return valid(u.searchParams.get("v"))
    const [, kind, id] = u.pathname.split("/")
    if (["shorts", "embed", "live", "v"].includes(kind)) return valid(id)
  }
  return null
}

export function videoKind(url: string): VideoKind {
  if (youtubeId(url)) return "youtube"
  try {
    const path = new URL(url.trim()).pathname.toLowerCase()
    if (/\.(mp4|m4v|mov|webm|m3u8)$/.test(path)) return "file"
  } catch {
    // not a URL: treated as an external link and rejected when saving
  }
  return "link"
}

export const youtubeThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
