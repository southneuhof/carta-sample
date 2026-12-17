import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { z } from 'zod/v4'
import { mountCore, flush as settle } from './harness'
import Form from '../Form.vue'
import './browser.css'

describe('Form browser behavior', () => {
  it('blocks native Enter submit after a post-write failure', async () => {
    const submit = vi.fn(async () => {
      throw Object.assign(new Error('Write unconfirmed.'), { postWrite: true })
    })
    const { host } = mountCore(Form, {
      schema: z.object({ name: z.string() }),
      fields: { name: { renderer: 'text' } },
      initialData: { name: 'Ada' },
      submit,
    })
    await settle()

    const save = host.querySelector<HTMLButtonElement>('button[type="submit"]')!
    await userEvent.click(save)
    await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce())
    expect(save.disabled).toBe(true)

    await userEvent.click(host.querySelector<HTMLInputElement>('input[id$="-field-name"]')!)
    await userEvent.keyboard('{Enter}')
    await settle()
    expect(submit).toHaveBeenCalledOnce()
    expect(host.textContent).toContain('Check the record before starting another save.')
  })
})
