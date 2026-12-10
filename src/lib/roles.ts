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
  "DEMO",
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
  DEMO: "Demo (view only)",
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
  DEMO: "For a public demo login. Looks around but changes nothing; customer names, phones and health details are hidden.",
}

export const roleLabel = (r: string) => ROLE_LABELS[r as Role] ?? r

/** Content, store, customers and settings (the original admin panel). */
export const canManageContent = (r: string) => r === "SUPER_ADMIN" || r === "EDITOR"

/** The sales CRM: leads, call slots, templates. */
export const canUseCrm = (r: string) => r !== "EDITOR" && r !== "DEMO"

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

// ---------- Coaching workspace (Phase 4) ----------

export const COACH_ROLES: Role[] = ["DIETITIAN", "SUB_DIETITIAN"]

/** Works with paying clients: chat, diet plans, meal reviews. */
export const canCoach = (r: string) => r === "SUPER_ADMIN" || r === "DIETITIAN" || r === "SUB_DIETITIAN"

/** Sees every client and every request, and can (re)assign coaches. */
export const seesAllClients = (r: string) => r === "SUPER_ADMIN" || r === "SUPPORT" || r === "FRONT_DESK"

/** The client workspace and inbox. */
export const canUseClients = (r: string) => canCoach(r) || seesAllClients(r)

/** Schedules live sessions. */
export const canManageLive = (r: string) => canManageContent(r) || canCoach(r)

export const CLIENT_REQUEST_TYPES = ["WEIGHT_UPDATE", "PAUSE_PLAN", "MEDICAL_REPORT", "SUPPORT"] as const

export const REQUEST_TYPE_LABELS: Record<string, string> = {
  CALLBACK: "Call-back",
  WHATSAPP: "WhatsApp",
  CONSULTATION: "Consultation",
  LIVE_CLASS: "Live class",
  HEALTH_TEST: "Health test",
  ASSESSMENT: "Assessment",
  WEIGHT_UPDATE: "Weight update",
  PAUSE_PLAN: "Pause plan",
  MEDICAL_REPORT: "Medical report",
  SUPPORT: "Support ticket",
}

export const REQUEST_STATUS_LABELS: Record<string, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  IN_PROGRESS: "In progress",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CLOSED: "Closed",
}

export const REQUEST_STATUS_COLORS: Record<string, string> = {
  NEW: "bg-sky-100 text-sky-800",
  CONTACTED: "bg-amber-100 text-amber-800",
  IN_PROGRESS: "bg-amber-100 text-amber-800",
  APPROVED: "bg-primary/10 text-primary",
  REJECTED: "bg-red-100 text-red-800",
  CLOSED: "bg-muted text-muted-foreground",
}

export const OPEN_REQUEST_STATUSES = ["NEW", "CONTACTED", "IN_PROGRESS"] as const

export const MEAL_TYPES = ["BREAKFAST", "MID_MORNING", "LUNCH", "EVENING_SNACK", "DINNER", "OTHER"] as const
export const MEAL_LABELS: Record<string, string> = {
  BREAKFAST: "Breakfast",
  MID_MORNING: "Mid-morning",
  LUNCH: "Lunch",
  EVENING_SNACK: "Evening snack",
  DINNER: "Dinner",
  OTHER: "Other",
}

export const MEAL_RATINGS = ["GREAT", "OK", "IMPROVE"] as const
export const MEAL_RATING_LABELS: Record<string, string> = { GREAT: "Great choice", OK: "Okay", IMPROVE: "Needs a change" }

// ---------- Push notifications (Phase 5) ----------

/** Sends broadcast push notifications. */
export const canSendPush = (r: string) => canManageContent(r) || r === "SUPPORT"

export const PUSH_LINKS = ["chat", "meals", "plan", "requests", "live", "videos", "video", "pro", "notifications", "store"] as const
export const PUSH_LINK_LABELS: Record<string, string> = {
  "": "Just open the app",
  chat: "Chat with coach",
  meals: "Meal log",
  plan: "Diet plan",
  requests: "My requests",
  live: "Live sessions",
  videos: "Bites TV",
  video: "A specific video",
  pro: "Plans (buy / renew)",
  benefits: "My plan (benefits & upgrade)",
  notifications: "Notifications list",
  store: "Store",
}
