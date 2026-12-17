import { and, eq, sql } from 'drizzle-orm'
import { forbidden, unauthorized, type RequestArgs } from '@southneuhof/sprindle'
import { getDb } from './db'
import { permissions } from './routes/(authenticated)/permissions/schema'
import { roleAssignments, rolePermissions, roles } from './routes/(authenticated)/roles/schema'
import { users, type UserStatusCode } from './routes/(authenticated)/users/schema'

export const permissionCatalog = [
  ['view-users', 'View Users', 'View user accounts.'],
  ['list-users', 'List Users', 'List user accounts.'],
  ['detail-users', 'Detail Users', 'View a user account.'],
  ['create-users', 'Create Users', 'Create user accounts.'],
  ['update-users', 'Update Users', 'Update user accounts.'],
  ['view-roles', 'View Roles', 'View roles.'],
  ['list-roles', 'List Roles', 'List roles.'],
  ['detail-roles', 'Detail Roles', 'View a role.'],
  ['create-roles', 'Create Roles', 'Create roles.'],
  ['update-roles', 'Update Roles', 'Update roles.'],
  ['delete-roles', 'Delete Roles', 'Delete roles.'],
  ['view-permissions', 'View Permissions', 'View permissions.'],
  ['list-permissions', 'List Permissions', 'List permissions.'],
  ['detail-permissions', 'Detail Permissions', 'View a permission.'],
  ['list-role-permissions', 'List Role Permissions', "List a role's permissions."],
  ['create-role-permissions', 'Grant Role Permission', 'Grant a permission to a role.'],
  ['delete-role-permissions', 'Revoke Role Permission', 'Revoke a permission from a role.'],
  ['list-role-assignments', 'List Role Assignments', "List a user's roles."],
  ['create-role-assignments', 'Assign Role', 'Assign a role to a user.'],
  ['delete-role-assignments', 'Unassign Role', 'Remove a role from a user.'],
  ['read-storage-zones', 'Read Storage Zones', 'List and view storage zones and hierarchy rollups.'],
  ['write-storage-zones', 'Write Storage Zones', 'Create, update, and delete storage zones.'],
  ['read-refrigeration-units', 'Read Refrigeration Units', 'List and view refrigeration units and summary counts.'],
  ['write-refrigeration-units', 'Write Refrigeration Units', 'Create, update, and change status of refrigeration units.'],
  ['read-maintenance-tickets', 'Read Maintenance Tickets', 'List and view maintenance tickets and itemized lines.'],
  ['write-maintenance-tickets', 'Write Maintenance Tickets', 'Create, update, and transition maintenance tickets.'],
  ['export-maintenance-tickets', 'Export Maintenance Tickets', 'Export filtered maintenance tickets as CSV.'],
  ['read-temperature-readings', 'Read Temperature Readings', 'List, view, and summarize temperature readings.'],
  ['write-temperature-readings', 'Write Temperature Readings', 'Log new temperature readings and void existing readings.'],
  ['read-excursion-alarms', 'Read Excursion Alarms', 'View and filter incoming excursion alarms on the triage desk.'],
  ['triage-excursion-alarms', 'Triage Excursion Alarms', 'Dismiss alarms and convert alarms into draft maintenance tickets.'],
  ['read-inspections', 'Read Inspections', 'List and view scheduled inspections and available inspectors.'],
  ['write-inspections', 'Write Inspections', 'Create, update, complete, and cancel inspections.'],
] as const

export type PermissionCode = (typeof permissionCatalog)[number][0]

export type OrgIdentity = {
  userId: string
  user: { id: string; name: string; email: string; statusCode: UserStatusCode }
  roleCodes: string[]
  permissions: ReadonlySet<PermissionCode>
}

type SessionLike = { user?: { id?: unknown } }
type IdentityArgs = Pick<RequestArgs, 'c' | 'identity'>

declare module 'hono' {
  interface ContextVariableMap {
    orgIdentity?: Promise<OrgIdentity | null>
  }
}

const identityCache = new Map<string, { expiresAt: number; value: Promise<OrgIdentity | null> }>()

export function invalidateIdentityCache(userId?: string) {
  if (userId === undefined) identityCache.clear()
  else identityCache.delete(userId)
}

async function loadIdentity(userId: string): Promise<OrgIdentity | null> {
  const [row] = await getDb()
    .select({
      user: { id: users.id, name: users.name, email: users.email, statusCode: users.statusCode },
      roleCodes: sql<string[]>`array_remove(array_agg(distinct ${roles.roleCode}), null)`,
      permissions: sql<PermissionCode[]>`array_remove(array_agg(distinct ${permissions.permissionCode}), null)`,
    })
    .from(users)
    .leftJoin(roleAssignments, and(eq(roleAssignments.userId, users.id), eq(roleAssignments.active, true)))
    .leftJoin(roles, and(eq(roles.id, roleAssignments.roleId), eq(roles.active, true)))
    .leftJoin(rolePermissions, and(eq(rolePermissions.roleId, roles.id), eq(rolePermissions.active, true)))
    .leftJoin(permissions, and(eq(permissions.id, rolePermissions.permissionId), eq(permissions.active, true)))
    .where(and(eq(users.id, userId), eq(users.statusCode, 'active')))
    .groupBy(users.id)
  return row ? { ...row, userId, permissions: new Set(row.permissions) } : null
}

export function resolveIdentity(userId: string): Promise<OrgIdentity | null> {
  const now = Date.now()
  const cached = identityCache.get(userId)
  if (cached && cached.expiresAt > now) return cached.value
  identityCache.delete(userId)
  if (identityCache.size >= 500) {
    const oldest = identityCache.keys().next()
    if (!oldest.done) identityCache.delete(oldest.value)
  }
  const value = loadIdentity(userId).catch((error) => {
    if (identityCache.get(userId)?.value === value) identityCache.delete(userId)
    throw error
  })
  identityCache.set(userId, { expiresAt: now + 30_000, value })
  return value
}

async function loadOrgIdentity(args: IdentityArgs) {
  const session = await args.identity() as SessionLike | null
  const id = session?.user?.id
  return typeof id === 'string' && id ? resolveIdentity(id) : null
}

export async function requireOrgIdentity(args: IdentityArgs): Promise<OrgIdentity> {
  let pending = args.c.get('orgIdentity')
  if (!pending) {
    pending = loadOrgIdentity(args)
    args.c.set('orgIdentity', pending)
  }
  const identity = await pending
  if (!identity) throw unauthorized()
  return identity
}

export function requirePermission(code: PermissionCode) {
  return {
    meta: { permission: code },
    async authorize(args: IdentityArgs) {
      const identity = await requireOrgIdentity(args)
      if (!identity.permissions.has(code)) throw forbidden(`Missing permission "${code}".`)
    },
  }
}
