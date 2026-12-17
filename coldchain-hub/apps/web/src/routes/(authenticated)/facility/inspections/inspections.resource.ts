import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api, collectionQueryFields } from '@/framework/api'
import { inspectionRoutes, refrigerationUnitRoutes } from '@/framework/routeAccess'

const loadUnits = api.collection(refrigerationUnitRoutes.list.path)

async function loadInspectors() {
  return api.call('GET', '/inspections/inspectors', {})
}

export const inspectionStatusOptions = {
  scheduled: { label: 'Scheduled', color: 'info' as const },
  completed: { label: 'Completed', color: 'success' as const },
  cancelled: { label: 'Cancelled', color: 'neutral' as const },
}

export function toUtcIso(localDateTime: string): string {
  const trimmed = localDateTime.trim()
  if (trimmed.includes('T') && (trimmed.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(trimmed))) {
    return new Date(trimmed).toISOString()
  }
  const normalized = trimmed.replace(' ', 'T')
  const withSeconds = normalized.length === 16 ? `${normalized}:00` : normalized
  return new Date(`${withSeconds}Z`).toISOString()
}

export function fromUtcIsoToPicker(iso: string): string {
  const date = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`
}

const querySchema = z.object({
  ...collectionQueryFields,
  status: z.enum(['scheduled', 'completed', 'cancelled']).optional(),
  unitId: z.string().optional(),
  inspectorUserId: z.string().optional(),
  sort: z.enum(['startsAt', 'endsAt', 'status', 'createdAt']).optional(),
})

const inspectionFormSchema = z
  .strictObject({
    unitId: z.string().trim().min(1, 'Refrigeration unit is required.'),
    inspectorUserId: z.string().trim().min(1, 'Inspector is required.'),
    startsAt: z.string().trim().min(1, 'Start time (UTC) is required.'),
    endsAt: z.string().trim().min(1, 'End time (UTC) is required.'),
    checklistNotes: z.string().trim().max(2000).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const start = Date.parse(toUtcIso(data.startsAt))
    const end = Date.parse(toUtcIso(data.endsAt))
    if (!Number.isNaN(start) && !Number.isNaN(end) && end <= start) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endsAt'], message: 'End time must be after start time.' })
    }
  })

const inspectionSchema = api.recordSchema('/inspections/detail/{id}')
export type InspectionRecord = z.output<typeof inspectionSchema>

export const inspections = defineResource({
  key: 'inspections',
  identity: (record: InspectionRecord) => record.id,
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
            operation: 'inspection-unit-options',
            scope: { pageSize: 200 },
            load: async (context) => (await loadUnits(context)).data.filter((u) => u.status !== 'retired').map((unit) => ({ id: unit.id, label: `${unit.code} - ${unit.modelName}` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
    },
    inspectorUserId: {
      label: 'Inspector',
      display: {
        read: (record: { inspectorName: string; inspectorEmail: string }) => record.inspectorName || record.inspectorEmail,
      },
      input: {
        renderer: 'select',
        props: {
          placeholder: 'Select active inspector',
          source: {
            key: 'inspections',
            operation: 'inspector-options',
            load: async () => (await loadInspectors()).map((user) => ({ id: user.id, label: `${user.name} (${user.email})` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
    },
    startsAt: {
      label: 'Starts At (UTC)',
      display: { format: 'datetime' },
      input: { renderer: 'datetime', props: {} },
    },
    endsAt: {
      label: 'Ends At (UTC)',
      display: { format: 'datetime' },
      input: { renderer: 'datetime', props: {} },
    },
    status: {
      label: 'Status',
      display: { renderer: 'chip', props: { options: inspectionStatusOptions } },
    },
    checklistNotes: {
      label: 'Checklist Notes',
      display: { read: (record: { checklistNotes: string | null }) => record.checklistNotes ?? '-' },
      input: { renderer: 'textarea', props: { rows: 3, placeholder: 'Inspection checklist and notes' } },
    },
  },
  list: {
    ...inspectionRoutes.list.access,
    querySchema,
    load: api.collection(inspectionRoutes.list.path),
    columns: {
      unitId: { label: 'Unit' },
      inspectorUserId: { label: 'Inspector' },
      status: { align: 'center', sortable: true },
      startsAt: { sortable: true },
      endsAt: { sortable: true },
    },
  },
  create: {
    ...inspectionRoutes.create.access,
    schema: inspectionFormSchema,
    fields: ['unitId', 'inspectorUserId', 'startsAt', 'endsAt', 'checklistNotes'],
    invalidates: ['refrigeration-units'],
    submit: (body) =>
      api.call(inspectionRoutes.create.method, inspectionRoutes.create.path, {
        body: {
          unitId: body.unitId,
          inspectorUserId: body.inspectorUserId,
          startsAt: toUtcIso(body.startsAt),
          endsAt: toUtcIso(body.endsAt),
          checklistNotes: body.checklistNotes?.trim() || null,
        },
      }),
  },
  update: {
    ...inspectionRoutes.update.access,
    schema: inspectionFormSchema,
    fields: ['unitId', 'inspectorUserId', 'startsAt', 'endsAt', 'checklistNotes'],
    invalidates: ['refrigeration-units'],
    load: api.record('/inspections/detail/{id}'),
    toDraft: (record) => ({
      unitId: record.unitId,
      inspectorUserId: record.inspectorUserId,
      startsAt: fromUtcIsoToPicker(record.startsAt),
      endsAt: fromUtcIsoToPicker(record.endsAt),
      checklistNotes: record.checklistNotes ?? '',
    }),
    submit: (body, { id }) =>
      api.call(inspectionRoutes.update.method, inspectionRoutes.update.path, {
        params: { path: { id } },
        body: {
          unitId: body.unitId,
          inspectorUserId: body.inspectorUserId,
          startsAt: toUtcIso(body.startsAt),
          endsAt: toUtcIso(body.endsAt),
          checklistNotes: body.checklistNotes?.trim() || null,
        },
      }),
  },
})
