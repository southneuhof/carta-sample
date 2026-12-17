import { detail } from '@southneuhof/sprindle'
import { requirePermission } from '../../../../../identity'

export const GET = detail({ ...requirePermission('detail-permissions') })
