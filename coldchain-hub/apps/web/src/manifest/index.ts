import type { RemixIconName } from '@southneuhof/loom'
import type { RouteNamedMap } from 'vue-router/auto-routes'
import {
  excursionAlarmRoutes,
  inspectionRoutes,
  maintenanceTicketRoutes,
  permissionRoutes,
  refrigerationUnitRoutes,
  roleRoutes,
  storageZoneRoutes,
  temperatureReadingRoutes,
  userRoutes,
} from '../framework/routeAccess'

type AppRouteName = keyof RouteNamedMap & string

export type NavigationIcon = RemixIconName
export type NavigationDirect<TName extends AppRouteName = AppRouteName> = {
  to: { [Name in TName]: { name: Name } }[TName]
  permission: string | null
  title: string
  icon: NavigationIcon
}
export type NavigationModule = {
  name: string
  title: string
  icon: NavigationIcon
  description: string
} & ({ kind: 'module'; pathPrefix?: string; routes: readonly NavigationDirect[] } | { kind: 'standalone'; routes: readonly [NavigationDirect] })

function settingsLink<N extends NavigationDirect['to']>({ route, permission }: { route: N; permission: string }, title: string) {
  return { to: route, permission, title, icon: 'folder' } as const
}

export const navigation = [
  { kind: 'standalone', name: 'dashboard', title: 'Dashboard', icon: 'home', description: 'Dashboard', routes: [{ to: { name: 'dashboard' }, permission: null, title: 'Dashboard', icon: 'home' }] },
  {
    kind: 'module',
    name: 'facility',
    title: 'Facility',
    icon: 'building',
    description: 'Cold-storage facility structure, units, readings, and inspections',
    routes: [
      { to: storageZoneRoutes.list.access.route, permission: storageZoneRoutes.list.access.permission, title: 'Storage Zones', icon: 'node-tree' },
      { to: refrigerationUnitRoutes.list.access.route, permission: refrigerationUnitRoutes.list.access.permission, title: 'Refrigeration Units', icon: 'temp-cold' },
      { to: temperatureReadingRoutes.list.access.route, permission: temperatureReadingRoutes.list.access.permission, title: 'Temperature Readings', icon: 'thermometer' },
      { to: inspectionRoutes.list.access.route, permission: inspectionRoutes.list.access.permission, title: 'Inspections', icon: 'calendar-check' },
    ],
  },
  {
    kind: 'module',
    name: 'response',
    title: 'Response',
    icon: 'alarm-warning',
    description: 'Maintenance tickets and excursion alarm triage',
    routes: [
      { to: maintenanceTicketRoutes.list.access.route, permission: maintenanceTicketRoutes.list.access.permission, title: 'Maintenance Tickets', icon: 'tools' },
      { to: excursionAlarmRoutes.list.access.route, permission: excursionAlarmRoutes.list.access.permission, title: 'Alarm Triage', icon: 'alarm-warning' },
    ],
  },
  {
    kind: 'module',
    name: 'settings',
    title: 'Settings',
    icon: 'settings',
    description: 'Settings',
    routes: [settingsLink(userRoutes.list.access, 'Users'), settingsLink(roleRoutes.list.access, 'Roles'), settingsLink(permissionRoutes.list.access, 'Permissions')],
  },
] as const satisfies readonly NavigationModule[]

export type VisibleNavigationRoute = { name: string; to: NavigationDirect['to']; title: string; icon: NavigationIcon }
export type VisibleNavigationModule = Omit<(typeof navigation)[number], 'routes'> & { routes: VisibleNavigationRoute[] }

export function visibleNavigation(allows: (permission: string) => boolean): VisibleNavigationModule[] {
  return navigation.flatMap((module) => {
    const routes = module.routes.filter((entry) => entry.permission === null || allows(entry.permission)).map(({ to, title, icon }) => ({ name: to.name, to, title, icon }))
    return routes.length ? [{ ...module, routes }] : []
  })
}

export function activeNavigationEntry(
  path: string,
  resolve: (to: VisibleNavigationRoute['to']) => { path: string },
  modules: readonly VisibleNavigationModule[]
): { module: VisibleNavigationModule; entry: VisibleNavigationRoute } | undefined {
  let match: { module: VisibleNavigationModule; entry: VisibleNavigationRoute; pathLength: number } | undefined
  for (const module of modules) {
    for (const entry of module.routes) {
      const entryPath = resolve(entry.to).path
      if ((path === entryPath || path.startsWith(`${entryPath}/`)) && (!match || entryPath.length > match.pathLength)) {
        match = { module, entry, pathLength: entryPath.length }
      }
    }
  }
  return match ? { module: match.module, entry: match.entry } : undefined
}
