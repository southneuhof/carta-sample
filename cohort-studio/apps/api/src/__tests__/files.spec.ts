import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { app } from '../app'
import { closeTestDb, createSystemSession } from '../testing/session'
import { createPresignedDownload, createPresignedUpload, deleteObject, listObjects } from '../storage/s3'

vi.mock('../storage/s3')
const upload = vi.mocked(createPresignedUpload)
const download = vi.mocked(createPresignedDownload)
const file = { filename: 'report.txt', contentType: 'text/plain', size: 12 }
const key = 'uploads/report.txt'
let session: string

beforeAll(async () => { session = (await createSystemSession([], 'files')).cookie })
afterAll(closeTestDb)
beforeEach(() => {
  vi.resetAllMocks()
  upload.mockResolvedValue({ url: 'https://storage.test/upload', expiresIn: 900 })
  download.mockResolvedValue({ url: 'https://storage.test/download', expiresIn: 900 })
})

const req = (path: string, method = 'GET', body?: unknown, cookie = session) =>
  app.request('/files' + path, {
    method,
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

it('authenticates, validates, and signs uploads while hiding signer failures', async () => {
  expect((await req('/presigned-url', 'POST', file, '')).status).toBe(401)
  for (const bad of ['{not-json', { ...file, contentType: 'textplain' }, { ...file, size: 0 }, { ...file, size: 25 * 1024 * 1024 + 1 }]) {
    expect((await req('/presigned-url', 'POST', bad)).status).toBe(400)
  }
  expect(upload).not.toHaveBeenCalled()

  const ok = await req('/presigned-url', 'POST', { ...file, filename: '../../secret.txt' })
  expect(ok.status).toBe(200)
  const { data } = await ok.json()
  expect(data).toMatchObject({ uploadUrl: 'https://storage.test/upload', method: 'PUT', headers: { 'Content-Type': 'text/plain' } })
  expect(data.asset.id).toMatch(/^uploads\/[0-9a-f-]+\.txt$/)
  expect(upload).toHaveBeenCalledWith({ key: data.asset.id, contentType: file.contentType })

  upload.mockRejectedValueOnce(new Error('storage secret'))
  const failed = await req('/presigned-url', 'POST', file)
  expect(failed.status).toBe(500)
  expect(await failed.json()).toEqual({ error: 'internal_error' })
})

it('paginates storage listing and validates keys for display and deletion', async () => {
  vi.mocked(listObjects)
    .mockResolvedValueOnce({ CommonPrefixes: [{ Prefix: 'uploads/images/' }], NextContinuationToken: 'next' })
    .mockResolvedValueOnce({ Contents: [{ Key: key, Size: 12 }] })
  const listed = await req('?prefix=uploads/&page=2&pageSize=1')
  expect(listed.status).toBe(200)
  expect(await listed.json()).toMatchObject({
    data: [{ id: key, kind: 'file', name: file.filename, mimeType: file.contentType, size: 12, url: 'http://localhost/files/object?key=uploads%2Freport.txt' }],
    meta: { page: 2, pageSize: 1, total: 2 },
  })

  const redirect = await req('/object?key=uploads%2Freport.txt')
  expect(redirect.status).toBe(302)
  expect(redirect.headers.get('Cache-Control')).toBe('private, max-age=600')
  expect(redirect.headers.get('Location')).toBe('https://storage.test/download')

  for (const invalid of ['https://files.test/report.txt', 'uploads/nested/report.txt', 'uploads/../report.txt']) {
    expect((await req('/object?key=' + encodeURIComponent(invalid))).status).toBe(400)
    expect((await req('/object', 'DELETE', { key: invalid })).status).toBe(400)
  }
  expect(deleteObject).not.toHaveBeenCalled()
  expect((await req('/object', 'DELETE', { key })).status).toBe(200)
  expect(deleteObject).toHaveBeenCalledWith(key)
})
