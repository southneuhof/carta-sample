import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api, collectionQueryFields } from '@/framework/api'
import { refrigerationUnitRoutes, temperatureReadingRoutes } from '@/framework/routeAccess'

const loadUnits = api.collection(refrigerationUnitRoutes.list.path)

const querySchema = z.object({
  ...collectionQueryFields,
  unitId: z.string().optional(),
  status: z.enum(['active', 'voided']).optional(),
  excursionOnly: z.enum(['true', 'false']).optional(),
  sort: z.enum(['recordedAt', 'sequenceNumber', 'temperatureC']).optional(),
})

const createReadingSchema = z.strictObject({
  unitId: z.string().trim().min(1, 'Refrigeration unit is required.'),
  temperatureC: z.number().min(-100, 'Minimum -100 °C.').max(100, 'Maximum 100 °C.'),
  notes: z.string().trim().max(1000).nullable().optional(),
})

export const readingStateOptions = {
  normal: { label: 'Normal', color: 'success' as const },
  excursion: { label: 'Excursion', color: 'error' as const },
  voided: { label: 'Voided', color: 'neutral' as const },
}

const readingSchema = api.recordSchema('/temperature-readings/detail/{id}')
export type TemperatureReadingRecord = z.output<typeof readingSchema>

export const temperatureReadings = defineResource({
  key: 'temperature-readings',
  identity: (record: TemperatureReadingRecord) => record.id,
  fields: {
    unitId: {
      label: 'Refrigeration Unit',
      display: {
        read: (record: { unitCode: string; unitModelName: string }) => `${record.unitCode} - ${record.unitModelName}`,
      },
      input: {
        renderer: 'select',
        props: {
          placeholder: 'Select active unit',
          source: {
            key: 'refrigeration-units',
            operation: 'reading-unit-options',
            scope: { pageSize: 200 },
            load: async (context) => (await loadUnits(context)).data.filter((u) => u.status !== 'retired').map((unit) => ({ id: unit.id, label: `${unit.code} - ${unit.modelName}` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
    },
    sequenceNumber: {
      label: 'Seq #',
      display: { read: (record: { sequenceNumber: number }) => `#${record.sequenceNumber}` },
    },
    temperatureC: {
      label: 'Temperature (°C)',
      display: { read: (record: { temperatureC: number }) => `${record.temperatureC.toFixed(2)} °C` },
      input: { renderer: 'number', props: { min: -100, max: 100, step: 0.1 } },
    },
    state: {
      label: 'State',
      display: {
        renderer: 'chip',
        read: (record: TemperatureReadingRecord) => (record.voidedAt ? 'voided' : record.isExcursion ? 'excursion' : 'normal'),
        props: { options: readingStateOptions },
      },
    },
    recordedAt: { label: 'Recorded At', display: { format: 'datetime' } },
    notes: {
      label: 'Notes',
      display: { read: (record: { notes: string | null; voidReason: string | null }) => (record.voidReason ? `Voided: ${record.voidReason}` : (record.notes ?? '-')) },
      input: { renderer: 'textarea', props: { rows: 3, placeholder: 'Optional spot-check notes' } },
    },
  },
  list: {
    ...temperatureReadingRoutes.list.access,
    querySchema,
    load: api.collection(temperatureReadingRoutes.list.path),
    columns: {
      unitId: { label: 'Unit' },
      sequenceNumber: { align: 'end', sortable: true },
      temperatureC: { align: 'end', sortable: true },
      state: { align: 'center' },
      recordedAt: { sortable: true },
      notes: {},
    },
  },
  create: {
    ...temperatureReadingRoutes.create.access,
    schema: createReadingSchema,
    fields: ['unitId', 'temperatureC', 'notes'],
    submit: (body) =>
      api.call(temperatureReadingRoutes.create.method, temperatureReadingRoutes.create.path, {
        body: {
          unitId: body.unitId,
          temperatureC: body.temperatureC,
          notes: body.notes?.trim() || null,
        },
      }),
  },
})
