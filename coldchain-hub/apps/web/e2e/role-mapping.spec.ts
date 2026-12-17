import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

async function openPermissions(page: Page) {
  await page.goto('/settings/roles')
  const admin = page.getByRole('row', { name: /administrator/i }).first()
  await admin.locator('a[href*="/detail"]').first().click()
  await expect(page).toHaveURL(/\/settings\/roles\/.+\/detail/)
  const permissions = page.locator('section.is-list-view', { hasText: 'Permissions' }).last()
  await expect(permissions.getByRole('table')).toBeVisible()
  return permissions
}

test('keeps the current page when a permission changes', async ({ authenticatedPage: page }) => {
  const permissions = await openPermissions(page)
  const pages = permissions.getByRole('navigation', { name: 'Pagination' })
  await expect(pages).toContainText('1 / 2')
  await expect(pages).toContainText('Showing data 1–10 out of 20')
  await pages.getByRole('button', { name: 'Next page' }).click()
  await expect(pages).toContainText('2 / 2')
  await expect(pages).toContainText('Showing data 11–20 out of 20')
  await pages.getByRole('button', { name: 'Previous page' }).click()
  await expect(pages).toContainText('1 / 2')
  const target = permissions.getByRole('switch').first()
  await expect(target).toBeChecked()
  await target.click()
  await expect(target).not.toBeChecked()
  await expect(target).toBeEnabled()
  await expect(pages).toContainText('1 / 2')
  await target.click()
  await expect(target).toBeChecked()
  await expect(target).toBeEnabled()
})

test('shows a pending permission change and rolls back a refused update', async ({ authenticatedPage: page }) => {
  const permissions = await openPermissions(page)
  const pending = Promise.withResolvers<void>()
  await page.route('**/roles/*/permissions/*', async (route) => {
    await pending.promise
    await route.fulfill({ status: 403, json: { error: 'forbidden', message: 'Denied' } })
  })
  const target = permissions.getByRole('switch').first()
  const before = await target.isChecked()
  await target.click()
  try {
    await expect(target).toBeDisabled()
    await expect(target).toBeChecked({ checked: !before })
  } finally {
    pending.resolve()
  }
  await expect(page.getByText('Denied')).toBeVisible()
  await expect(target).toBeChecked({ checked: before })
  await expect(target).toBeEnabled()
})
