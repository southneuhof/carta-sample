import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api, collectionQueryFields } from '@/framework/api'
import { refrigerationUnitRoutes, storageZoneRoutes } from '@/framework/routeAccess'

const detailSchema = api.recordSchema(refrigerationUnitRoutes.detail.path)
export type RefrigerationUnitDetail = z.output<typeof detailSchema>
export type RefrigerationUnitRecord = Omit<RefrigerationUnitDetail, 'openTicketCount' | 'totalTicketCount' | 'scheduledInspectionCount'> & {
  openTicketCount?: number
  totalTicketCount?: number
  scheduledInspectionCount?: number
}

const loadDetail = api.record(refrigerationUnitRoutes.detail.path)
const loadZones = api.collection(storageZoneRoutes.list.path)

export const unitStatusOptions = {
  online: { label: 'Online', color: 'success' as const },
  in_service: { label: 'In Service', color: 'warning' as const },
  retired: { label: 'Retired', color: 'neutral' as const },
}

const querySchema = z.object({
  ...collectionQueryFields,
  status: z.enum(['online', 'in_service', 'retired']).optional(),
  storageZoneId: z.string().optional(),
  calibrationDueFrom: z.string().optional(),
  calibrationDueTo: z.string().optional(),
  sort: z.enum(['code', 'modelName', 'status', 'nextCalibrationDueDate', 'createdAt']).optional(),
})

const unitFormSchema = z.strictObject({
  code: z.string().trim().min(1, 'Code is required.').max(32),
  modelName: z.string().trim().min(1, 'Model name is required.').max(160),
  storageZoneId: z.string().trim().min(1, 'Storage zone is required.'),
  nextCalibrationDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Select a calibration due date.'),
  sensorTagsText: z.string().max(1500).optional(),
  specFile: z.instanceof(File).nullable().optional(),
})

function parseTagsText(text?: string): string[] {
  if (!text) return []
  return text
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
}

export const refrigerationUnits = defineResource({
  key: 'refrigeration-units',
  identity: (record: RefrigerationUnitRecord) => record.id,
  fields: {
    code: { label: 'Unit Code', input: { renderer: 'text', props: { placeholder: 'e.g. RF-301' } } },
    modelName: { label: 'Model', input: { renderer: 'text', props: { placeholder: 'Manufacturer and model' } } },
    storageZoneId: {
      label: 'Storage Zone',
      display: {
        read: (record: RefrigerationUnitRecord) => (record.storageZoneCode ? `${record.storageZoneCode} - ${record.storageZoneName}` : '-'),
      },
      input: {
        renderer: 'select',
        props: {
          placeholder: 'Select active zone',
          source: {
            key: 'storage-zones',
            operation: 'unit-zone-options',
            scope: { pageSize: 200 },
            load: async (context) => (await loadZones(context)).data.filter((zone) => zone.active).map((zone) => ({ id: zone.id, label: `${zone.code} - ${zone.name}` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
    },
    status: {
      label: 'Status',
      display: { renderer: 'chip', props: { options: unitStatusOptions } },
    },
    nextCalibrationDueDate: {
      label: 'Next Calibration Due',
      display: { format: 'date' },
      input: { renderer: 'date', props: {} },
    },
    sensorTags: {
      label: 'Sensor Tags',
      display: {
        read: (record: RefrigerationUnitRecord) => (record.sensorTags.length ? record.sensorTags.join(', ') : '-'),
      },
    },
    sensorTagsText: {
      label: 'Sensor Tags',
      input: { renderer: 'text', props: { placeholder: 'Comma-separated tags, e.g. probe-core, door-reed' } },
    },
    specFile: {
      label: 'JSON Specification Sheet',
      input: {
        renderer: 'file',
        props: {
          mode: 'file',
          accept: ['application/json', '.json'],
          maxSize: 0.25,
        },
      },
    },
    specSummary: {
      label: 'Specification Summary',
      display: { read: (record: RefrigerationUnitRecord) => record.specSummary ?? '-' },
    },
    openTicketCount: { label: 'Open Tickets', display: { format: 'number' } },
    totalTicketCount: { label: 'Total Tickets', display: { format: 'number' } },
    scheduledInspectionCount: { label: 'Scheduled Inspections', display: { format: 'number' } },
    createdAt: { label: 'Created At', display: { format: 'datetime' } },
    updatedAt: { label: 'Updated At', display: { format: 'datetime' } },
  },
  list: {
    ...refrigerationUnitRoutes.list.access,
    querySchema,
    load: api.collection(refrigerationUnitRoutes.list.path),
    columns: {
      code: { sortable: true },
      modelName: { sortable: true },
      storageZoneId: {},
      status: { align: 'center', sortable: true },
      nextCalibrationDueDate: { sortable: true },
      sensorTags: {},
    },
  },
  create: {
    ...refrigerationUnitRoutes.create.access,
    schema: unitFormSchema,
    fields: ['code', 'modelName', 'storageZoneId', 'nextCalibrationDueDate', 'sensorTagsText', 'specFile'],
    invalidates: ['storage-zones'],
    submit: async (body) => {
      const specFileContent = body.specFile instanceof File ? await body.specFile.text() : undefined
      return api.call(refrigerationUnitRoutes.create.method, refrigerationUnitRoutes.create.path, {
        body: {
          code: body.code,
          modelName: body.modelName,
          storageZoneId: body.storageZoneId,
          nextCalibrationDueDate: body.nextCalibrationDueDate,
          sensorTags: parseTagsText(body.sensorTagsText),
          ...(specFileContent !== undefined ? { specFileContent } : {}),
        },
      })
    },
  },
  detail: {
    ...refrigerationUnitRoutes.detail.access,
    title: 'Refrigeration Unit Detail',
    load: loadDetail,
    fields: [
      'code',
      'modelName',
      'status',
      'storageZoneId',
      'nextCalibrationDueDate',
      'sensorTags',
      'specSummary',
      'openTicketCount',
      'totalTicketCount',
      'scheduledInspectionCount',
      'createdAt',
      'updatedAt',
    ],
  },
  update: {
    ...refrigerationUnitRoutes.update.access,
    schema: unitFormSchema,
    fields: ['code', 'modelName', 'storageZoneId', 'nextCalibrationDueDate', 'sensorTagsText', 'specFile'],
    invalidates: ['storage-zones'],
    load: loadDetail,
    toDraft: (record) => ({
      code: record.code,
      modelName: record.modelName,
      storageZoneId: record.storageZoneId ?? '',
      nextCalibrationDueDate: record.nextCalibrationDueDate,
      sensorTagsText: record.sensorTags.join(', '),
      specFile: null,
    }),
    submit: async (body, { id }) => {
      const specFileContent = body.specFile instanceof File ? await body.specFile.text() : undefined
      return api.call(refrigerationUnitRoutes.update.method, refrigerationUnitRoutes.update.path, {
        params: { path: { id } },
        body: {
          code: body.code,
          modelName: body.modelName,
          storageZoneId: body.storageZoneId,
          nextCalibrationDueDate: body.nextCalibrationDueDate,
          sensorTags: parseTagsText(body.sensorTagsText),
          ...(specFileContent !== undefined ? { specFileContent } : {}),
        },
      })
    },
  },
})
