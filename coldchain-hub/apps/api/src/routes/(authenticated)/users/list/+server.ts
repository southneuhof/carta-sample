import { list } from '@southneuhof/sprindle'
import { requirePermission } from '../../../../identity'
import { userStatusCodeSchema } from '../schema'

export const GET = list({ ...requirePermission('list-users'), query: { enumFilters: { statusCode: userStatusCodeSchema.options } } })
