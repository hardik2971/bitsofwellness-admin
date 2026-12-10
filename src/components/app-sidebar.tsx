"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { Icon } from "@/components/icons"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar"
import { canOpenResource, RESOURCE_GROUPS, RESOURCES } from "@/lib/resources"
import { isDemo } from "@/lib/demo"
import { canCoach, canManageContent, canManageLive, canSendPush, canUseClients, canUseCrm, type Role } from "@/lib/roles"

// Shown in the Coaching group for staff who have it, instead of in the content groups.
const COACHING_RESOURCES = ["live-sessions", "videos"]

export function AppSidebar({ role, hasTeam }: { role: Role; hasTeam: boolean }) {
  const demo = isDemo(role)
  const content = canManageContent(role)
  const crm = canUseCrm(role)
  const pathname = usePathname()
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`)

  const item = (href: string, label: string, icon: string) => (
    <SidebarMenuItem key={href}>
      <SidebarMenuButton asChild isActive={isActive(href)} tooltip={label}>
        <Link href={href}>
          <Icon name={icon} />
          <span>{label}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <Link href="/dashboard" className="flex items-center gap-2 px-1 py-1.5">
          <Image src="/logo_mark.png" alt="" width={32} height={32} className="shrink-0" />
          <div className="leading-tight group-data-[collapsible=icon]:hidden">
            <p className="font-bold text-[#1B5E20]">Bitsofwellness</p>
            <p className="text-muted-foreground text-xs">Admin panel</p>
          </div>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {(content || demo) && (
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>{item("/dashboard", "Dashboard", "dashboard")}</SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
        {canUseClients(role) && (
          <SidebarGroup>
            <SidebarGroupLabel>Coaching</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {item("/clients", role === "DIETITIAN" || role === "SUB_DIETITIAN" ? "My Clients" : "Clients", "doctor")}
                {item("/inbox", "Chats", "comment")}
                {item("/support", "Support Queue", "request")}
                {canManageLive(role) && item("/manage/live-sessions", "Live Sessions", "calendar")}
                {canManageLive(role) && item("/manage/videos", "Bites TV Videos", "video")}
                {canCoach(role) && item("/coach-profile", "My Coach Profile", "star")}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
        {crm && (
          <SidebarGroup>
            <SidebarGroupLabel>Sales CRM</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {item("/leads", "Leads", "leads")}
                {(role === "SUPER_ADMIN" || role === "FRONT_DESK" || hasTeam) && item("/team", role === "SUPER_ADMIN" || role === "FRONT_DESK" ? "Team" : "My Team", "team")}
                {item("/slots", "Call Slots", "calendar")}
                {item("/payments", "Payments", "subscription")}
                {role === "SUPER_ADMIN" && item("/manage/message-templates", "Message Templates", "message")}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
        {!crm && !demo && (
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>{item("/payments", "Payments", "subscription")}</SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
        {(content || demo) && RESOURCE_GROUPS.filter((group) => !demo || RESOURCES.some((r) => r.group === group && canOpenResource(r, role))).map((group) => (
          <SidebarGroup key={group}>
            <SidebarGroupLabel>{group}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {RESOURCES.filter((r) => r.group === group && (!demo || canOpenResource(r, role)) && (!COACHING_RESOURCES.includes(r.key) || !canUseClients(role))).map((r) => item(`/manage/${r.key}`, r.title, r.icon))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
        {!demo && <SidebarGroup>
          <SidebarGroupLabel>System</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {canSendPush(role) && item("/push", "Push Notifications", "push")}
              {content && item("/settings", "App Settings", "settings")}
              {role === "SUPER_ADMIN" && item("/admins", "Staff & Roles", "admins")}
              {!content && item("/account", "My Account", "admins")}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>}
      </SidebarContent>
      <SidebarFooter className="text-muted-foreground px-3 text-xs group-data-[collapsible=icon]:hidden">
        v1.0.0
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
