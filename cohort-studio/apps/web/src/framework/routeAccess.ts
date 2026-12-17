import type { ResourceOperation, ResourceRoute, ResourceRouteRequirement } from '@southneuhof/loom'
import { operationPermissions } from '../api/meta'

type PermissionKey = keyof typeof operationPermissions
export type PermissionMethod = PermissionKey extends `${infer Method} ${string}` ? Method : never
export type PermissionPath<M extends PermissionMethod, P extends string> = P & (`${M} ${P}` extends PermissionKey ? P : never)

export function permission<M extends PermissionMethod, P extends string>(method: M, path: PermissionPath<M, P>): (typeof operationPermissions)[`${M} ${P}` & PermissionKey] {
  return operationPermissions[`${method} ${path}` as `${M} ${P}` & PermissionKey]
}

function routeOperation<M extends PermissionMethod, P extends string, const R extends ResourceRoute<string>>(method: M, path: PermissionPath<M, P>, route: R) {
  return { method, path, access: { route, permission: permission<M, P>(method, path) } }
}

export const courseRoutes = {
  list: routeOperation('GET', '/courses/list', { name: 'curriculum-courses' }),
  create: routeOperation('POST', '/courses/create', { name: 'curriculum-courses-create' }),
  detail: routeOperation('GET', '/courses/detail/{id}', { name: 'curriculum-courses-detail', params: (id) => ({ id }) }),
  update: routeOperation('PATCH', '/courses/update/{id}', { name: 'curriculum-courses-edit', params: (id) => ({ id }) }),
}

export const cohortRoutes = {
  list: routeOperation('GET', '/cohorts/list', { name: 'curriculum-cohorts' }),
  create: routeOperation('POST', '/cohorts/create', { name: 'curriculum-cohorts-create' }),
  detail: routeOperation('GET', '/cohorts/detail/{id}', { name: 'curriculum-cohorts-detail', params: (id) => ({ id }) }),
  update: routeOperation('PATCH', '/cohorts/update/{id}', { name: 'curriculum-cohorts-edit', params: (id) => ({ id }) }),
}

export const sessionRoutes = {
  list: routeOperation('GET', '/sessions/list', { name: 'curriculum-sessions' }),
  create: routeOperation('POST', '/sessions/create', { name: 'curriculum-sessions-create' }),
  detail: routeOperation('GET', '/sessions/detail/{id}', { name: 'curriculum-sessions-detail', params: (id) => ({ id }) }),
  update: routeOperation('PATCH', '/sessions/update/{id}', { name: 'curriculum-sessions-edit', params: (id) => ({ id }) }),
}

export const enrollmentRoutes = {
  list: routeOperation('GET', '/enrollments/list', { name: 'admissions-enrollments' }),
  create: routeOperation('POST', '/enrollments/create', { name: 'admissions-enrollments-create' }),
  detail: routeOperation('GET', '/enrollments/detail/{id}', { name: 'admissions-enrollments-detail', params: (id) => ({ id }) }),
  update: routeOperation('PATCH', '/enrollments/update/{id}', { name: 'admissions-enrollments-edit', params: (id) => ({ id }) }),
}

export const userRoutes = {
  list: routeOperation('GET', '/users/list', { name: 'settings-users' }),
  create: routeOperation('POST', '/users/create', { name: 'settings-users-create' }),
  detail: routeOperation('GET', '/users/detail/{id}', { name: 'settings-users-detail', params: (id) => ({ userId: id }) }),
  update: routeOperation('PATCH', '/users/update/{id}', { name: 'settings-users-edit', params: (id) => ({ userId: id }) }),
}

export const roleRoutes = {
  list: routeOperation('GET', '/roles/list', { name: 'settings-roles' }),
  create: routeOperation('POST', '/roles/create', { name: 'settings-roles-create' }),
  detail: routeOperation('GET', '/roles/detail/{id}', { name: 'settings-roles-detail', params: (id) => ({ roleId: id }) }),
  update: routeOperation('PATCH', '/roles/update/{id}', { name: 'settings-roles-edit', params: (id) => ({ roleId: id }) }),
}

export const permissionRoutes = {
  list: routeOperation('GET', '/permissions/list', { name: 'settings-permissions' }),
  detail: routeOperation('GET', '/permissions/detail/{id}', { name: 'settings-permissions-detail', params: (id) => ({ permissionId: id }) }),
}

export const courseModulePath = '/courses/{courseId}/modules'
export const rolePermissionPath = '/roles/{roleId}/permissions'
export const roleAssignmentPath = '/users/{userId}/role-assignments'
export const listCourseModules = permission('GET', courseModulePath)
export const writeCourseModules = permission('POST', courseModulePath)
export const reviewEnrollmentsPermission = permission('POST', '/enrollments/{id}/status')
export const exportEnrollmentsPermission = permission('GET', '/enrollments/export')
export const writeSessionsPermission = permission('POST', '/sessions/{id}/status')
export const listRolePermissions = permission('GET', rolePermissionPath)
export const listRoleAssignments = permission('GET', roleAssignmentPath)

type RoutePolicies = Partial<Record<ResourceOperation, { access: { route: { name: string }; permission: string } }>>
const resources: Record<string, RoutePolicies> = {
  courses: courseRoutes,
  cohorts: cohortRoutes,
  sessions: sessionRoutes,
  enrollments: enrollmentRoutes,
  users: userRoutes,
  roles: roleRoutes,
  permissions: permissionRoutes,
}
export const routeAccess: ResourceRouteRequirement[] = Object.entries(resources).flatMap(([resourceKey, operations]) =>
  Object.entries(operations).map(([operation, { access }]) => ({ name: access.route.name, resourceKey, operation, permissions: [access.permission] }))
)
