import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { assetAdapter, fileManagerOptions } from '../storage'

const fetchMock = vi.fn<typeof fetch>()
const signedAsset = {
  kind: 'file' as const,
  id: 'uploads/report.txt',
  url: 'https://api.test/files/object?key=uploads%2Freport.txt',
  name: 'report.txt',
  mimeType: 'text/plain',
  size: 1,
}

function mockPresign() {
  fetchMock.mockResolvedValueOnce(
    Response.json({
      data: { uploadUrl: 'https://minio.test/upload', asset: signedAsset, method: 'PUT', expiresIn: 300, headers: { 'Content-Type': 'text/plain' } },
    })
  )
}

class FakeXMLHttpRequest extends EventTarget {
  upload = new EventTarget()
  status = 0
  open = vi.fn()
  setRequestHeader = vi.fn()
  send = vi.fn()
}

describe('web S3 storage adapter', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('requests a signed URL, sends signed headers directly, and returns the API asset', async () => {
    const file = new File(['x'], 'report.txt', { type: 'text/plain' })
    const signal = new AbortController().signal
    mockPresign()
    fetchMock.mockResolvedValueOnce(new Response(null))

    await expect(fileManagerOptions.operations.upload?.(file, { parentId: 'uploads/', signal })).resolves.toMatchObject({ ...signedAsset, previewUrl: signedAsset.url })
    expect(fetchMock).toHaveBeenCalledWith('https://minio.test/upload', { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: file, signal })
  })

  it('uses XHR for progress and sends the signed header', async () => {
    const file = new File(['x'], 'report.txt', { type: 'text/plain' })
    mockPresign()
    let xhr!: FakeXMLHttpRequest
    vi.stubGlobal(
      'XMLHttpRequest',
      class extends FakeXMLHttpRequest {
        constructor() {
          super()
          xhr = this
        }
      }
    )
    const progress = vi.fn()
    const pending = assetAdapter.upload(file, { onProgress: progress })

    await vi.waitFor(() => expect(xhr).toBeDefined())
    xhr.upload.dispatchEvent(Object.assign(new Event('progress'), { loaded: 1, total: 2, lengthComputable: true }))
    xhr.status = 200
    xhr.dispatchEvent(new Event('load'))
    await expect(pending).resolves.toMatchObject({ id: signedAsset.id, name: signedAsset.name })
    expect(xhr.open).toHaveBeenCalledWith('PUT', 'https://minio.test/upload')
    expect(xhr.setRequestHeader).toHaveBeenCalledWith('Content-Type', 'text/plain')
    expect(progress).toHaveBeenCalledWith({ loaded: 1, total: 2 })
    expect(progress).toHaveBeenLastCalledWith({ loaded: file.size, total: file.size })
  })

  it('lists folders and maps file preview URLs', async () => {
    const folder = { kind: 'folder', id: 'uploads/docs/', name: 'docs', parentId: null }
    fetchMock.mockResolvedValueOnce(Response.json({ data: [folder, signedAsset], meta: { page: 1, pageSize: 10, total: 2 } }))

    await expect(fileManagerOptions.operations.list({ parentId: null, signal: new AbortController().signal })).resolves.toMatchObject({
      data: [folder, { ...signedAsset, previewUrl: signedAsset.url }],
      meta: { total: 2 },
    })
  })
})
