import { test, expect } from './fixtures'

test('users list renders', async ({ authenticatedPage: page }) => {
  await page.goto('/settings/users')
  await expect(page.getByRole('table')).toBeVisible()
  await expect(page.getByRole('cell', { name: 'admin@example.com', exact: true })).toBeVisible()
})

test('roles list renders', async ({ authenticatedPage: page }) => {
  await page.goto('/settings/roles')
  await expect(page.getByRole('table')).toBeVisible()
  await expect(page.getByRole('cell', { name: 'administrator', exact: true })).toBeVisible()
})
