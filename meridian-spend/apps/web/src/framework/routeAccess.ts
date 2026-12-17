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

export const departmentRoutes = {
  list: routeOperation('GET', '/departments/list', { name: 'directory-departments' }),
  create: routeOperation('POST', '/departments/create', { name: 'directory-departments-create' }),
  detail: routeOperation('GET', '/departments/detail/{id}', { name: 'directory-departments-detail', params: (id) => ({ id }) }),
  update: routeOperation('PATCH', '/departments/update/{id}', { name: 'directory-departments-edit', params: (id) => ({ id }) }),
}

export const vendorRoutes = {
  list: routeOperation('GET', '/vendors/list', { name: 'directory-vendors' }),
  create: routeOperation('POST', '/vendors/create', { name: 'directory-vendors-create' }),
  detail: routeOperation('GET', '/vendors/detail/{id}', { name: 'directory-vendors-detail', params: (id) => ({ id }) }),
  update: routeOperation('PATCH', '/vendors/update/{id}', { name: 'directory-vendors-edit', params: (id) => ({ id }) }),
}

export const purchaseRequestRoutes = {
  list: routeOperation('GET', '/purchase-requests/list', { name: 'procurement-purchase-requests' }),
  create: routeOperation('POST', '/purchase-requests/create', { name: 'procurement-purchase-requests-create' }),
  detail: routeOperation('GET', '/purchase-requests/detail/{id}', { name: 'procurement-purchase-requests-detail', params: (id) => ({ id }) }),
  update: routeOperation('PATCH', '/purchase-requests/update/{id}', { name: 'procurement-purchase-requests-edit', params: (id) => ({ id }) }),
}

export const vendorBillRoutes = {
  list: routeOperation('GET', '/vendor-bills/list', { name: 'procurement-vendor-bills' }),
  create: routeOperation('POST', '/vendor-bills/create', { name: 'procurement-vendor-bills-create' }),
  detail: routeOperation('GET', '/vendor-bills/detail/{id}', { name: 'procurement-vendor-bills-detail', params: (id) => ({ id }) }),
  update: routeOperation('PATCH', '/vendor-bills/update/{id}', { name: 'procurement-vendor-bills-edit', params: (id) => ({ id }) }),
}

export const rolePermissionPath = '/roles/{roleId}/permissions'
export const roleAssignmentPath = '/users/{userId}/role-assignments'
export const listRolePermissions = permission('GET', rolePermissionPath)
export const listRoleAssignments = permission('GET', roleAssignmentPath)

type RoutePolicies = Partial<Record<ResourceOperation, { access: { route: { name: string }; permission: string } }>>
const resources: Record<string, RoutePolicies> = {
  users: userRoutes,
  roles: roleRoutes,
  permissions: permissionRoutes,
  departments: departmentRoutes,
  vendors: vendorRoutes,
  'purchase-requests': purchaseRequestRoutes,
  'vendor-bills': vendorBillRoutes,
}
export const routeAccess: ResourceRouteRequirement[] = Object.entries(resources).flatMap(([resourceKey, operations]) =>
  Object.entries(operations).map(([operation, { access }]) => ({ name: access.route.name, resourceKey, operation, permissions: [access.permission] }))
)
