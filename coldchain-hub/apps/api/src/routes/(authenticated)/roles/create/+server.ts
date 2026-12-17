import { create } from '@southneuhof/sprindle'
import { requirePermission } from '../../../../identity'

export const POST = create({ ...requirePermission('create-roles') })
