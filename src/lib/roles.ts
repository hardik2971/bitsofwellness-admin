// Staff roles and what each one may do. Plain data, safe for server and client code.

export const ROLES = [
  "SUPER_ADMIN",
  "EDITOR",
  "SALES",
  "SUB_SALES",
  "DIETITIAN",
  "SUB_DIETITIAN",
  "FRONT_DESK",
  "SUPPORT",
] as const

export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super admin",
  EDITOR: "Content editor",
  SALES: "Sales",
  SUB_SALES: "Sub-sales",
  DIETITIAN: "Dietitian",
  SUB_DIETITIAN: "Sub-dietitian",
  FRONT_DESK: "Front desk",
  SUPPORT: "Support",
}

export const ROLE_HELP: Record<Role, string> = {
  SUPER_ADMIN: "Everything, including staff accounts.",
  EDITOR: "App and website content, store, customers and settings. No sales CRM.",
  SALES: "Their own leads and their team's leads, call slots and templates.",
  SUB_SALES: "Only the leads assigned to them.",
  DIETITIAN: "Their own leads and their team's leads, call slots and templates.",
  SUB_DIETITIAN: "Only the leads assigned to them.",
  FRONT_DESK: "All leads: adds walk-ins and phone enquiries and assigns them.",
  SUPPORT: "Support leads assigned to them.",
}

export const roleLabel = (r: string) => ROLE_LABELS[r as Role] ?? r

/** Content, store, customers and settings (the original admin panel). */
export const canManageContent = (r: string) => r === "SUPER_ADMIN" || r === "EDITOR"

/** The sales CRM: leads, call slots, templates. */
export const canUseCrm = (r: string) => r !== "EDITOR"

/** Sees every lead, not only their own and their team's. */
export const seesAllLeads = (r: string) => r === "SUPER_ADMIN" || r === "FRONT_DESK"

/** Can hand leads to other people (managers can also assign within their own team). */
export const canAssignAll = seesAllLeads

/** Roles that work leads and can be picked as an assignee. */
export const LEAD_ROLES: Role[] = ["SALES", "SUB_SALES", "DIETITIAN", "SUB_DIETITIAN", "SUPPORT", "FRONT_DESK", "SUPER_ADMIN"]

export const LEAD_STATUSES = ["NEW", "CONTACTED", "FOLLOW_UP", "CONSULTATION_BOOKED", "CONVERTED", "LOST"] as const
export type LeadStatus = (typeof LEAD_STATUSES)[number]

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  FOLLOW_UP: "Follow-up",
  CONSULTATION_BOOKED: "Consultation booked",
  CONVERTED: "Converted",
  LOST: "Lost",
}

export const LEAD_STATUS_COLORS: Record<LeadStatus, string> = {
  NEW: "bg-sky-100 text-sky-800",
  CONTACTED: "bg-amber-100 text-amber-800",
  FOLLOW_UP: "bg-violet-100 text-violet-800",
  CONSULTATION_BOOKED: "bg-indigo-100 text-indigo-800",
  CONVERTED: "bg-primary/10 text-primary",
  LOST: "bg-muted text-muted-foreground",
}

export const LEAD_SOURCES = ["WEBSITE", "APP", "PHONE", "WALK_IN", "REFERRAL", "SOCIAL", "OTHER"] as const
export const LEAD_SOURCE_LABELS: Record<string, string> = {
  WEBSITE: "Website",
  APP: "App",
  PHONE: "Phone call",
  WALK_IN: "Walk-in",
  REFERRAL: "Referral",
  SOCIAL: "Social media",
  OTHER: "Other",
}
