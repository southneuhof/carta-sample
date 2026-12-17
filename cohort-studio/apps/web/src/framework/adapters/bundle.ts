import type { Router } from 'vue-router'
import type { AccessAdapter, FrameworkAdaptersInput, UiAdapter } from '@southneuhof/loom'
import { dataAdapter } from './data/normalize'
import { createRouteQueryAdapter } from './query/routeQuery'
import { useColorPreference } from '@/stores/colorpreference'
import { allowsPermission, identity } from '@/framework/identity'
import { assetAdapter } from './storage'

export const accessAdapter: AccessAdapter = {
  allows({ operation, permission, record }) {
    if ((operation === 'update' || operation === 'delete') && record && Object.hasOwn(record, 'allowedOperations')) {
      const operations = Reflect.get(record, 'allowedOperations')
      return Array.isArray(operations) && operations.every((name) => typeof name === 'string' && name.length > 0) && operations.includes(operation)
    }
    return allowsPermission(permission)
  },
}

const uiAdapter: UiAdapter = {
  colorPreference: () => ({ value: useColorPreference().value }),
}

export function createFrameworkAdapters(router: Router): FrameworkAdaptersInput {
  return {
    data: dataAdapter,
    access: accessAdapter,
    principalKey: () => identity.value?.userId,
    query: createRouteQueryAdapter(router),
    ui: uiAdapter,
    assets: assetAdapter,
  }
}
