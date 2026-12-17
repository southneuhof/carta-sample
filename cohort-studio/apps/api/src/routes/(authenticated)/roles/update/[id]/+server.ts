import { update } from '@southneuhof/sprindle'
import { invalidateIdentityCache, requirePermission } from '../../../../../identity'

export const PATCH = update({
  ...requirePermission('update-roles'),
  after: ({ response }) => { if (response.ok) invalidateIdentityCache() },
})
