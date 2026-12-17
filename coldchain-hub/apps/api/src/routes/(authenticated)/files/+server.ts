import { defineRoute, listMetaSchema, listQuery } from '@southneuhof/sprindle'
import { z } from 'zod/v4'
import { listObjects } from '../../../storage/s3'
import { storedAsset, storedAssetSchema, type StoredAsset } from '../../../storage/assets'

const folderSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  kind: z.literal('folder'),
  name: z.string(),
})

const querySchema = listQuery().extend({
  prefix: z.string().regex(/^uploads(?:\/[a-zA-Z0-9._-]+)*\/$/).default('uploads/'),
  sort: z.enum(['id', 'name', 'kind']).optional(),
})

function fileName(key: string, prefix: string) {
  return key.slice(prefix.length).replace(/\/$/, '').split('/').pop() || key
}

export const GET = defineRoute({
  query: querySchema,
  response: z.object({ data: z.array(z.union([folderSchema, storedAssetSchema])), meta: listMetaSchema }),
  action: async ({ query: { prefix, page, pageSize, search, sort, order } }) => {
    const folders: z.output<typeof folderSchema>[] = []
    const files: StoredAsset[] = []
    let continuationToken: string | undefined
    do {
      const result = await listObjects(prefix, continuationToken)
      for (const { Prefix } of result.CommonPrefixes ?? []) {
        if (Prefix) folders.push({ id: Prefix, parentId: prefix, kind: 'folder', name: fileName(Prefix, prefix) })
      }
      for (const item of result.Contents ?? []) {
        if (item.Key && item.Key !== prefix) files.push(storedAsset(item.Key, { size: item.Size, updatedAt: item.LastModified }))
      }
      continuationToken = result.NextContinuationToken
    } while (continuationToken)

    const term = search?.toLowerCase()
    const data = [...folders, ...files].filter(({ name }) => !term || name.toLowerCase().includes(term))
    if (sort) data.sort((left, right) => left[sort].localeCompare(right[sort]) || left.id.localeCompare(right.id))
    if (order === 'desc') data.reverse()
    const offset = (page - 1) * pageSize
    return { data: data.slice(offset, offset + pageSize), meta: { page, pageSize, total: data.length } }
  },
})
