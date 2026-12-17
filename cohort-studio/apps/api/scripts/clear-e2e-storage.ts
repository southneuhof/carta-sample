import { assertE2eStorageTarget } from './e2e-target'
import { deleteObject, listObjects } from '../src/storage/s3'

async function clearPrefix(prefix: string) {
  for (;;) {
    const page = await listObjects(prefix)
    const keys = (page.Contents ?? []).flatMap(({ Key }) => Key ? [Key] : [])
    const folders = (page.CommonPrefixes ?? []).flatMap(({ Prefix }) => Prefix ? [Prefix] : [])
    for (const folder of folders) await clearPrefix(folder)
    for (let index = 0; index < keys.length; index += 16) {
      await Promise.all(keys.slice(index, index + 16).map(deleteObject))
    }
    if (!page.IsTruncated) return
    if (!keys.length && !folders.length) throw new Error('E2E storage listing returned an empty truncated page.')
  }
}

export async function clearE2eStorage() {
  assertE2eStorageTarget()
  await clearPrefix('')
  const remaining = await listObjects('')
  if (remaining.Contents?.length || remaining.CommonPrefixes?.length || remaining.IsTruncated) {
    throw new Error('E2E storage bucket is not empty after clear.')
  }
}

await clearE2eStorage()
console.log('E2E storage clear complete.')
