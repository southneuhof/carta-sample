import { defineScope } from '@southneuhof/sprindle'
import { projectImage } from '../../../storage/assets'
import { user, users, userSelectSchema } from './schema'

export default defineScope({
  entity: user,
  read: { searchColumns: [users.name, users.email], defaultSort: { column: users.name, order: 'asc' } },
  enrich: { schema: userSelectSchema, run: projectImage },
})
