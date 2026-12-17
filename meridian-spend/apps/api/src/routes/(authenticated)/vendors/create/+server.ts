import { create } from '@southneuhof/sprindle'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { vendors, type VendorCategory } from '../schema'

export const POST = create({
  ...requirePermission('write-vendors'),
  run: async ({ state }) => {
    const db = getDb()
    const input = state.input as {
      code: string
      name: string
      category: VendorCategory
      paymentTermsDays: number
      contactName: string
      contactEmail: string
      taxId?: string | null
      active?: boolean
    }

    const [created] = await db
      .insert(vendors)
      .values({
        code: input.code.toUpperCase(),
        name: input.name,
        category: input.category,
        paymentTermsDays: input.paymentTermsDays,
        contactName: input.contactName,
        contactEmail: input.contactEmail,
        taxId: input.taxId?.trim() || null,
        active: input.active ?? true,
        ...state.values,
      })
      .returning()

    return created
  },
})
