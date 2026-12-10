import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { ResourceManager } from "@/components/resource-manager"
import { requireAdmin } from "@/lib/auth"
import { isDemo } from "@/lib/demo"
import { canOpenResource, getResource } from "@/lib/resources"

export async function generateMetadata({ params }: PageProps<"/manage/[resource]">): Promise<Metadata> {
  return { title: getResource((await params).resource)?.title ?? "Not found" }
}

export default async function ManagePage({ params }: PageProps<"/manage/[resource]">) {
  const { resource } = await params
  const r = getResource(resource)
  if (!r) notFound()
  const session = await requireAdmin((role) => canOpenResource(r, role), { demo: true })
  // key forces a fresh state when switching between modules
  return <ResourceManager key={resource} resourceKey={resource} viewOnly={isDemo(session.role)} />
}
