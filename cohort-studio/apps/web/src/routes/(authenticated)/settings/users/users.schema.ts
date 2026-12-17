import { z } from 'zod/v4'
import { api, type ApiBody } from '@/framework/api'
import { userRoutes } from '@/framework/routeAccess'

const createBody = api.bodySchema(userRoutes.create.method, userRoutes.create.path)
const roleId = z.string().trim().min(1)
const roleSelection = z.union([roleId, z.object({ id: roleId }).transform(({ id }) => id)])

export const createUserFormSchema = createBody.extend({
  name: z.string().trim().pipe(createBody.shape.name),
  email: z.string().trim().pipe(createBody.shape.email),
  roleIds: z
    .array(roleSelection)
    .pipe(createBody.shape.roleIds)
    .refine((ids) => new Set(ids).size === ids.length, 'Roles must be unique.'),
}) satisfies z.ZodType<ApiBody<typeof userRoutes.create.method, typeof userRoutes.create.path>>

export const userUpdateFormSchema = api.bodySchema(userRoutes.update.method, userRoutes.update.path)
