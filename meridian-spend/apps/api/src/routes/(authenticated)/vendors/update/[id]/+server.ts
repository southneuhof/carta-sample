import { notFound, update } from '@southneuhof/sprindle'
import { and, eq, type SQL } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { vendors, type VendorCategory } from '../../schema'

export const PATCH = update({
  ...requirePermission('write-vendors'),
  run: async ({ state }) => {
    const db = getDb()
    const input = state.input as {
      code?: string
      name?: string
      category?: VendorCategory
      paymentTermsDays?: number
      contactName?: string
      contactEmail?: string
      taxId?: string | null
      active?: boolean
    }

    const patch: Record<string, unknown> = {}
    if (input.code !== undefined) patch.code = input.code.toUpperCase()
    if (input.name !== undefined) patch.name = input.name
    if (input.category !== undefined) patch.category = input.category
    if (input.paymentTermsDays !== undefined) patch.paymentTermsDays = input.paymentTermsDays
    if (input.contactName !== undefined) patch.contactName = input.contactName
    if (input.contactEmail !== undefined) patch.contactEmail = input.contactEmail
    if (input.taxId !== undefined) patch.taxId = input.taxId?.trim() || null
    if (input.active !== undefined) patch.active = input.active

    const [updated] = await db
      .update(vendors)
      .set({ ...patch, ...state.values })
      .where(and(eq(vendors.id, state.id), ...(state.where as SQL[])))
      .returning()

    if (!updated) throw notFound('Vendor not found.')
    return updated
  },
})
