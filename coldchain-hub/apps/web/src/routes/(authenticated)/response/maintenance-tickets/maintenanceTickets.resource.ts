import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api, collectionQueryFields } from '@/framework/api'
import { maintenanceTicketRoutes, refrigerationUnitRoutes } from '@/framework/routeAccess'

const loadDetail = api.record(maintenanceTicketRoutes.detail.path)
const loadUnits = api.collection(refrigerationUnitRoutes.list.path)

export const ticketStatusOptions = {
  draft: { label: 'Draft', color: 'neutral' as const },
  open: { label: 'Open', color: 'warning' as const },
  completed: { label: 'Completed', color: 'success' as const },
  cancelled: { label: 'Cancelled', color: 'error' as const },
}

export function formatCents(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)
}

const querySchema = z.object({
  ...collectionQueryFields,
  status: z.enum(['draft', 'open', 'completed', 'cancelled']).optional(),
  unitId: z.string().optional(),
  sort: z.enum(['ticketNumber', 'title', 'status', 'totalCostCents', 'createdAt']).optional(),
})

const lineInputSchema = z.strictObject({
  description: z.string().trim().min(1, 'Description is required.').max(240),
  quantity: z.number().int().min(1, 'Min 1').max(100000),
  unitPriceCents: z.number().int().min(0, 'Min 0').max(100000000),
})

const createTicketSchema = z.strictObject({
  ticketNumber: z.string().trim().min(1, 'Ticket number is required.').max(32),
  unitId: z.string().trim().min(1, 'Refrigeration unit is required.'),
  title: z.string().trim().min(1, 'Title is required.').max(200),
  status: z.enum(['draft', 'open']),
  notes: z.string().trim().max(4000).nullable().optional(),
  lines: z.array(lineInputSchema),
})

const updateTicketSchema = z.strictObject({
  ticketNumber: z.string().trim().min(1, 'Ticket number is required.').max(32),
  unitId: z.string().trim().min(1, 'Refrigeration unit is required.'),
  title: z.string().trim().min(1, 'Title is required.').max(200),
  notes: z.string().trim().max(4000).nullable().optional(),
  lines: z.array(lineInputSchema),
})

const ticketDetailSchema = api.recordSchema(maintenanceTicketRoutes.detail.path)
export type MaintenanceTicketDetail = z.output<typeof ticketDetailSchema>
export type MaintenanceTicketRecord = Omit<MaintenanceTicketDetail, 'lines'> & {
  lines?: MaintenanceTicketDetail['lines']
}

export const maintenanceTickets = defineResource({
  key: 'maintenance-tickets',
  identity: (record: MaintenanceTicketRecord) => record.id,
  fields: {
    ticketNumber: { label: 'Ticket #', input: { renderer: 'text', props: { placeholder: 'e.g. MT-2026-010' } } },
    unitId: {
      label: 'Refrigeration Unit',
      display: {
        read: (record: { unitCode: string; unitModelName: string }) => `${record.unitCode} - ${record.unitModelName}`,
      },
      input: {
        renderer: 'select',
        props: {
          placeholder: 'Select refrigeration unit',
          source: {
            key: 'refrigeration-units',
            operation: 'ticket-unit-options',
            scope: { pageSize: 200 },
            load: async (context) => (await loadUnits(context)).data.filter((u) => u.status !== 'retired').map((unit) => ({ id: unit.id, label: `${unit.code} - ${unit.modelName}` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
    },
    title: { label: 'Title', input: { renderer: 'text', props: { placeholder: 'Summary of maintenance work' } } },
    status: {
      label: 'Status',
      display: { renderer: 'chip', props: { options: ticketStatusOptions } },
      input: {
        renderer: 'select',
        initialValue: 'draft',
        props: {
          data: [
            { id: 'draft', name: 'Draft' },
            { id: 'open', name: 'Open' },
          ],
        },
      },
    },
    lineCount: { label: 'Lines', display: { format: 'number' } },
    totalCostCents: {
      label: 'Total Cost',
      display: { read: (record: { totalCostCents: number }) => formatCents(record.totalCostCents) },
    },
    notes: {
      label: 'Notes',
      display: { read: (record: { notes: string | null }) => record.notes ?? '-' },
      input: { renderer: 'textarea', props: { rows: 3, placeholder: 'Optional service notes' } },
    },
    lines: {
      label: 'Itemized Work & Parts',
      input: {
        renderer: 'table',
        initialValue: () => [],
        props: {
          mode: 'inline',
          createRow: () => ({ description: '', quantity: 1, unitPriceCents: 0 }),
          fields: {
            description: { label: 'Description', renderer: 'text', props: { placeholder: 'Part or labor item' } },
            quantity: { label: 'Qty', renderer: 'number', props: { min: 1, step: 1 } },
            unitPriceCents: { label: 'Unit Price (Cents)', renderer: 'number', props: { min: 0, step: 100 } },
          },
        },
      },
    },
    closedAt: { label: 'Closed At', display: { format: 'datetime' } },
    createdAt: { label: 'Created At', display: { format: 'datetime' } },
    updatedAt: { label: 'Updated At', display: { format: 'datetime' } },
  },
  list: {
    ...maintenanceTicketRoutes.list.access,
    querySchema,
    load: api.collection(maintenanceTicketRoutes.list.path),
    columns: {
      ticketNumber: { sortable: true },
      title: { sortable: true },
      unitId: { label: 'Unit' },
      status: { align: 'center', sortable: true },
      lineCount: { align: 'end' },
      totalCostCents: { align: 'end', sortable: true },
      createdAt: { sortable: true },
    },
  },
  exports: {
    list: {
      permission: api.permission('GET', '/maintenance-tickets/export'),
      downloads: [
        {
          label: 'Export CSV',
          run: async ({ query }) => {
            const q = query as Record<string, string | undefined>
            await api.download('/maintenance-tickets/export', {
              params: {
                query: {
                  ...(q.search ? { search: q.search } : {}),
                  ...(q.status ? { status: q.status as 'draft' | 'open' | 'completed' | 'cancelled' } : {}),
                  ...(q.unitId ? { unitId: q.unitId } : {}),
                  ...(q.sort ? { sort: q.sort as 'ticketNumber' | 'title' | 'status' | 'totalCostCents' | 'createdAt' } : {}),
                  ...(q.order ? { order: q.order as 'asc' | 'desc' } : {}),
                },
              },
            })
          },
        },
      ],
    },
  },
  create: {
    ...maintenanceTicketRoutes.create.access,
    schema: createTicketSchema,
    fields: ['ticketNumber', 'unitId', 'title', 'status', 'notes', 'lines'],
    invalidates: ['refrigeration-units'],
    submit: (body) =>
      api.call(maintenanceTicketRoutes.create.method, maintenanceTicketRoutes.create.path, {
        body: {
          ticketNumber: body.ticketNumber,
          unitId: body.unitId,
          title: body.title,
          status: body.status,
          notes: body.notes?.trim() || null,
          lines: body.lines,
        },
      }),
  },
  detail: {
    ...maintenanceTicketRoutes.detail.access,
    title: 'Maintenance Ticket Detail',
    load: loadDetail,
    fields: ['ticketNumber', 'title', 'unitId', 'status', 'totalCostCents', 'notes', 'closedAt', 'createdAt', 'updatedAt'],
  },
  update: {
    ...maintenanceTicketRoutes.update.access,
    schema: updateTicketSchema,
    fields: ['ticketNumber', 'unitId', 'title', 'notes', 'lines'],
    invalidates: ['refrigeration-units'],
    load: loadDetail,
    toDraft: (record) => ({
      ticketNumber: record.ticketNumber,
      unitId: record.unitId,
      title: record.title,
      notes: record.notes ?? '',
      lines: record.lines.map((line) => ({
        description: line.description,
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
      })),
    }),
    submit: (body, { id }) =>
      api.call(maintenanceTicketRoutes.update.method, maintenanceTicketRoutes.update.path, {
        params: { path: { id } },
        body: {
          ticketNumber: body.ticketNumber,
          unitId: body.unitId,
          title: body.title,
          notes: body.notes?.trim() || null,
          lines: body.lines,
        },
      }),
  },
})
