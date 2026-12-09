/** Admin fields the Staff & Roles screen reads (never the password hash). */
export const adminSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  phone: true,
  managerId: true,
  receivesLeads: true,
  dailyLeadLimit: true,
} as const
