import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { ResourceManager } from "@/components/resource-manager"
import { requireAdmin } from "@/lib/auth"
import { getResource } from "@/lib/resources"
import { canManageContent } from "@/lib/roles"

export async function generateMetadata({ params }: PageProps<"/manage/[resource]">): Promise<Metadata> {
  return { title: getResource((await params).resource)?.title ?? "Not found" }
}

export default async function ManagePage({ params }: PageProps<"/manage/[resource]">) {
  await requireAdmin(canManageContent)
  const { resource } = await params
  if (!getResource(resource)) notFound()
  // key forces a fresh state when switching between modules
  return <ResourceManager key={resource} resourceKey={resource} />
}
