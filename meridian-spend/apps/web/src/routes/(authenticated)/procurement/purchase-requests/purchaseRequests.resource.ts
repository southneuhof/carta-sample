import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api, collectionQueryFields } from '@/framework/api'
import { departmentRoutes, purchaseRequestRoutes, vendorRoutes } from '@/framework/routeAccess'
import { formatCents, formatIsoDate } from '@/utils/format'

const loadDetail = api.record(purchaseRequestRoutes.detail.path)
const loadDepartments = api.collection(departmentRoutes.list.path)
const loadVendors = api.collection(vendorRoutes.list.path)

export const HIGH_VALUE_THRESHOLD_CENTS = 500_000

export const purchaseRequestStatusOptions = {
  draft: { label: 'Draft', color: 'neutral' as const },
  submitted: { label: 'Submitted', color: 'warning' as const },
  approved: { label: 'Approved', color: 'info' as const },
  rejected: { label: 'Rejected', color: 'error' as const },
  billed: { label: 'Billed', color: 'success' as const },
}

const querySchema = z.object({
  ...collectionQueryFields,
  status: z.enum(['draft', 'submitted', 'approved', 'rejected', 'billed']).optional(),
  departmentId: z.string().optional(),
  vendorId: z.string().optional(),
  sort: z.enum(['requestNumber', 'title', 'status', 'neededByDate', 'totalAmountCents', 'createdAt']).optional(),
})

const lineInputSchema = z.strictObject({
  description: z.string().trim().min(1, 'Description is required.').max(240),
  quantity: z.number().int().min(1, 'Min 1').max(100_000),
  unitPriceCents: z.number().int().min(0, 'Min 0').max(100_000_000),
})

const purchaseRequestFormSchema = z.strictObject({
  requestNumber: z.string().trim().min(1, 'Request number is required.').max(32),
  departmentId: z.string().trim().min(1, 'Department is required.'),
  vendorId: z.string().trim().min(1, 'Vendor is required.'),
  title: z.string().trim().min(1, 'Title is required.').max(200),
  neededByDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Select a needed-by date.'),
  justification: z.string().trim().max(4000).nullable().optional(),
  lines: z.array(lineInputSchema),
})

const requestDetailSchema = api.recordSchema(purchaseRequestRoutes.detail.path)
export type PurchaseRequestDetail = z.output<typeof requestDetailSchema>
export type PurchaseRequestRecord = Omit<PurchaseRequestDetail, 'lines' | 'vendorBillId' | 'vendorBillNumber'> & {
  lines?: PurchaseRequestDetail['lines']
  vendorBillId?: string | null
  vendorBillNumber?: string | null
}

export const purchaseRequests = defineResource({
  key: 'purchase-requests',
  identity: (record: PurchaseRequestRecord) => record.id,
  fields: {
    requestNumber: { label: 'Request #', input: { renderer: 'text', props: { placeholder: 'e.g. PR-2026-008' } } },
    title: { label: 'Title', input: { renderer: 'text', props: { placeholder: 'Brief description of purchase' } } },
    departmentId: {
      label: 'Department',
      display: { read: (record: { departmentCode: string; departmentName: string }) => `${record.departmentCode} - ${record.departmentName}` },
      input: {
        renderer: 'select',
        props: {
          placeholder: 'Select department',
          source: {
            key: 'departments',
            operation: 'request-department-options',
            scope: { pageSize: 200, active: 'true' },
            load: async (context) => (await loadDepartments(context)).data.map((dept) => ({ id: dept.id, label: `${dept.code} - ${dept.name}` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
    },
    vendorId: {
      label: 'Vendor',
      display: { read: (record: { vendorCode: string; vendorName: string }) => `${record.vendorCode} - ${record.vendorName}` },
      input: {
        renderer: 'select',
        props: {
          placeholder: 'Select vendor',
          source: {
            key: 'vendors',
            operation: 'request-vendor-options',
            scope: { pageSize: 200, active: 'true' },
            load: async (context) => (await loadVendors(context)).data.map((vend) => ({ id: vend.id, label: `${vend.code} - ${vend.name}` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
    },
    requesterName: { label: 'Requester' },
    neededByDate: {
      label: 'Needed By',
      display: { read: (record: { neededByDate: string }) => formatIsoDate(record.neededByDate) },
      input: { renderer: 'date', props: { placeholder: 'Select needed-by date' } },
    },
    status: {
      label: 'Status',
      display: { renderer: 'chip', props: { options: purchaseRequestStatusOptions } },
    },
    lineCount: { label: 'Lines', display: { format: 'number' } },
    totalAmountCents: {
      label: 'Total Amount',
      display: { read: (record: { totalAmountCents: number }) => formatCents(record.totalAmountCents) },
    },
    justification: {
      label: 'Justification',
      display: { read: (record: { justification: string | null }) => record.justification ?? '-' },
      input: { renderer: 'textarea', props: { rows: 3, placeholder: 'Business reason for this request' } },
    },
    approvedByName: {
      label: 'Reviewed By',
      display: { read: (record: { approvedByName: string | null }) => record.approvedByName ?? '-' },
    },
    approvedAt: { label: 'Reviewed At', display: { format: 'datetime' } },
    decisionNote: {
      label: 'Decision Note',
      display: { read: (record: { decisionNote: string | null }) => record.decisionNote ?? '-' },
    },
    lines: {
      label: 'Line Items',
      input: {
        renderer: 'table',
        initialValue: () => [{ description: '', quantity: 1, unitPriceCents: 0 }],
        props: {
          mode: 'inline',
          createRow: () => ({ description: '', quantity: 1, unitPriceCents: 0 }),
          fields: {
            description: { label: 'Description', renderer: 'text', props: { placeholder: 'Item or service' } },
            quantity: { label: 'Qty', renderer: 'number', props: { min: 1, step: 1 } },
            unitPriceCents: { label: 'Unit Price (Cents)', renderer: 'number', props: { min: 0, step: 100 } },
          },
        },
      },
    },
    createdAt: { label: 'Created At', display: { format: 'datetime' } },
    updatedAt: { label: 'Updated At', display: { format: 'datetime' } },
  },
  list: {
    ...purchaseRequestRoutes.list.access,
    querySchema,
    load: api.collection(purchaseRequestRoutes.list.path),
    columns: {
      requestNumber: { sortable: true, class: 'tabular-nums' },
      title: { sortable: true },
      departmentId: {},
      vendorId: {},
      status: { align: 'center', sortable: true },
      neededByDate: { sortable: true, class: 'tabular-nums' },
      totalAmountCents: { align: 'end', sortable: true, class: 'tabular-nums' },
    },
    footerRows: ({ records }) => {
      if (!records.length) return []
      const sumCents = records.reduce((sum, row) => sum + row.totalAmountCents, 0)
      return [
        {
          key: 'totals',
          cells: {
            requestNumber: { text: `${records.length} ${records.length === 1 ? 'request' : 'requests'}` },
            totalAmountCents: { text: formatCents(sumCents), align: 'end', class: 'tabular-nums font-medium' },
          },
        },
      ]
    },
  },
  create: {
    ...purchaseRequestRoutes.create.access,
    schema: purchaseRequestFormSchema,
    fields: ['requestNumber', 'departmentId', 'vendorId', 'title', 'neededByDate', 'justification', 'lines'],
    invalidates: ['departments', 'vendors'],
    submit: (body) =>
      api.call(purchaseRequestRoutes.create.method, purchaseRequestRoutes.create.path, {
        body: {
          requestNumber: body.requestNumber,
          departmentId: body.departmentId,
          vendorId: body.vendorId,
          title: body.title,
          neededByDate: body.neededByDate,
          justification: body.justification?.trim() || null,
          lines: body.lines,
        },
      }),
  },
  detail: {
    ...purchaseRequestRoutes.detail.access,
    title: 'Purchase Request Detail',
    load: loadDetail,
    fields: [
      'requestNumber',
      'title',
      'status',
      'departmentId',
      'vendorId',
      'requesterName',
      'neededByDate',
      'totalAmountCents',
      'justification',
      'approvedByName',
      'approvedAt',
      'decisionNote',
      'createdAt',
      'updatedAt',
    ],
  },
  update: {
    ...purchaseRequestRoutes.update.access,
    visible: ({ record }) => record?.status === 'draft',
    schema: purchaseRequestFormSchema,
    fields: ['requestNumber', 'departmentId', 'vendorId', 'title', 'neededByDate', 'justification', 'lines'],
    invalidates: ['departments', 'vendors'],
    load: loadDetail,
    toDraft: (record) => ({
      requestNumber: record.requestNumber,
      departmentId: record.departmentId,
      vendorId: record.vendorId,
      title: record.title,
      neededByDate: record.neededByDate,
      justification: record.justification ?? '',
      lines: record.lines.map((line) => ({
        description: line.description,
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
      })),
    }),
    submit: (body, { id }) =>
      api.call(purchaseRequestRoutes.update.method, purchaseRequestRoutes.update.path, {
        params: { path: { id } },
        body: {
          requestNumber: body.requestNumber,
          departmentId: body.departmentId,
          vendorId: body.vendorId,
          title: body.title,
          neededByDate: body.neededByDate,
          justification: body.justification?.trim() || null,
          lines: body.lines,
        },
      }),
  },
  delete: {
    permission: api.permission('DELETE', '/purchase-requests/delete/{id}'),
    visible: ({ record }) => record?.status === 'draft',
    confirmTitle: 'Delete Purchase Request',
    confirmMessage: 'Delete this draft purchase request and its line items?',
    invalidates: ['departments', 'vendors'],
    run: (record) => api.call('DELETE', '/purchase-requests/delete/{id}', { params: { path: { id: record.id } } }),
  },
})
