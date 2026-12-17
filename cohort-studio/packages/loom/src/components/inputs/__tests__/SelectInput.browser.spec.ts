import { h, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { mountCore } from '../../core/__tests__/harness'
import SelectInput from '../SelectInput.vue'
import '../../../test/tailwind.browser.css'

type SelectValue = Record<string, unknown> | Record<string, unknown>[] | null

function mountSelect(searchable: boolean, multi: boolean, initial: SelectValue) {
  const model = ref(initial)
  const submitted = vi.fn()
  const { host } = mountCore({
    render: () => h('form', { onSubmit: (e: SubmitEvent) => { e.preventDefault(); submitted() } }, [
      h(SelectInput, {
        searchable, multi, 'aria-label': 'Item',
        data: [{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }],
        modelValue: model.value,
        'onUpdate:modelValue': (v: SelectValue | undefined) => { model.value = v ?? null },
      }),
    ]),
  }, {})
  host.style.cssText = 'position: absolute; left: 100px; top: 120px; width: 300px;'
  return { model, submitted }
}

describe('SelectInput browser behavior', () => {
  it('aligns combobox popup under field, blocks form Enter, and restores focus on Escape', async () => {
    const { model, submitted } = mountSelect(true, false, null)
    const input = page.getByRole('combobox', { name: 'Item' })
    const list = page.getByRole('listbox')
    await input.fill('no match')
    await userEvent.keyboard('{Enter}')
    expect(submitted).not.toHaveBeenCalled()

    await input.fill('two')
    await list.getByRole('option', { name: 'Two' }).click()
    expect(model.value).toBe('two')

    await page.getByRole('button', { name: 'Show options' }).click()
    const field = input.element().closest('[data-slot="combobox-anchor"]')!.getBoundingClientRect()
    await vi.waitFor(() => {
      const menu = list.element().getBoundingClientRect()
      expect(Math.abs(menu.left - field.left)).toBeLessThan(2)
      expect(menu.top).toBeGreaterThan(field.bottom)
    })

    mountSelect(false, true, [])
    const trigger = page.getByRole('combobox', { name: 'Item' }).last()
    await trigger.click()
    await userEvent.keyboard('{Escape}')
    await expect.element(trigger).toHaveFocus()
  })
})
