import { Badge } from "@/components/ui/badge"

const STYLE: Record<string, string> = {
  ELITE: "bg-amber-100 text-amber-900 border-amber-300",
  CORE: "bg-emerald-100 text-emerald-900 border-emerald-300",
}
const LABEL: Record<string, string> = { ELITE: "★ Elite", CORE: "Core", STARTER: "Starter" }

/** Plan tier chip. Starter (and no plan) shows nothing unless `showStarter`. */
export function TierBadge({ tier, showStarter = false }: { tier: string | null | undefined; showStarter?: boolean }) {
  if (!tier || (tier === "STARTER" && !showStarter)) return null
  return (
    <Badge variant="outline" className={STYLE[tier] ?? ""}>
      {LABEL[tier] ?? tier}
    </Badge>
  )
}
