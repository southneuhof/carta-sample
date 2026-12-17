import { randomInt } from 'node:crypto'
import { defineRoute } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../db'
import {
  excursionAlarms,
  publicExcursionAlarmCreateSchema,
  publicExcursionAlarmReceiptSchema,
} from '../../(authenticated)/excursion-alarms/schema'
import { refrigerationUnits } from '../../(authenticated)/refrigeration-units/schema'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function generateReferenceCode(): string {
  let suffix = ''
  for (let i = 0; i < 6; i += 1) {
    suffix += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)]
  }
  return `ALM-${suffix}`
}

export const POST = defineRoute({
  authorize: [],
  input: publicExcursionAlarmCreateSchema,
  response: {
    status: 201,
    schema: z.object({ data: publicExcursionAlarmReceiptSchema }),
  },
  action: async ({ input }) => {
    const db = getDb()
    const [matchedUnit] = await db
      .select({ id: refrigerationUnits.id })
      .from(refrigerationUnits)
      .where(eq(refrigerationUnits.code, input.unitCode))
      .limit(1)

    let referenceCode = generateReferenceCode()
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const [collision] = await db
        .select({ id: excursionAlarms.id })
        .from(excursionAlarms)
        .where(eq(excursionAlarms.referenceCode, referenceCode))
        .limit(1)
      if (!collision) break
      referenceCode = generateReferenceCode()
    }

    const [created] = await db
      .insert(excursionAlarms)
      .values({
        referenceCode,
        reporterName: input.reporterName,
        reporterEmail: input.reporterEmail,
        reporterPhone: input.reporterPhone?.trim() || null,
        unitCode: input.unitCode,
        resolvedUnitId: matchedUnit?.id ?? null,
        bayLocation: input.bayLocation?.trim() || null,
        severity: input.severity,
        summary: input.summary,
        status: 'new',
      })
      .returning()

    return {
      data: {
        referenceCode: created.referenceCode,
        status: 'new' as const,
        severity: created.severity,
        createdAt: created.createdAt,
      },
    }
  },
})
