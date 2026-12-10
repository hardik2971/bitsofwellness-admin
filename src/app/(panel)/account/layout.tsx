import { requireAdmin } from "@/lib/auth"

// The page itself runs in the browser, so the check lives here. Keeps the demo role out.
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin()
  return children
}
