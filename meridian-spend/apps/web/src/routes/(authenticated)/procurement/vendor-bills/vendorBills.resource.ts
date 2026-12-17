import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api, collectionQueryFields } from '@/framework/api'
import { departmentRoutes, vendorBillRoutes, vendorRoutes } from '@/framework/routeAccess'
import { formatCents, formatIsoDate } from '@/utils/format'

const loadDetail = api.record(vendorBillRoutes.detail.path)
const loadDepartments = api.collection(departmentRoutes.list.path)
const loadVendors = api.collection(vendorRoutes.list.path)

export const vendorBillStatusOptions = {
  draft: { label: 'Draft', color: 'neutral' as const },
  posted: { label: 'Posted', color: 'warning' as const },
  paid: { label: 'Paid', color: 'success' as const },
}

const querySchema = z.object({
  ...collectionQueryFields,
  status: z.enum(['draft', 'posted', 'paid']).optional(),
  vendorId: z.string().optional(),
  departmentId: z.string().optional(),
  invoiceDateFrom: z.string().optional(),
  invoiceDateTo: z.string().optional(),
  sort: z.enum(['billNumber', 'invoiceDate', 'dueDate', 'amountCents', 'status', 'createdAt']).optional(),
})

const vendorBillFormSchema = z
  .strictObject({
    billNumber: z.string().trim().min(1, 'Bill number is required.').max(32),
    vendorId: z.string().trim().min(1, 'Vendor is required.'),
    departmentId: z.string().trim().min(1, 'Department is required.'),
    invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Select an invoice date.'),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Select a due date.'),
    amountCents: z.number().int().min(0, 'Must be 0 or greater.').max(1_000_000_000),
    notes: z.string().trim().max(4000).nullable().optional(),
  })
  .superRefine((values, context) => {
    if (values.dueDate < values.invoiceDate) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dueDate'],
        message: 'Due date must be on or after the invoice date.',
      })
    }
  })

const billDetailSchema = api.recordSchema(vendorBillRoutes.detail.path)
export type VendorBillRecord = z.output<typeof billDetailSchema>

export const vendorBills = defineResource({
  key: 'vendor-bills',
  identity: (record: VendorBillRecord) => record.id,
  fields: {
    billNumber: { label: 'Bill #', input: { renderer: 'text', props: { placeholder: 'e.g. BILL-2026-007' } } },
    vendorId: {
      label: 'Vendor',
      display: { read: (record: { vendorCode: string; vendorName: string }) => `${record.vendorCode} - ${record.vendorName}` },
      input: {
        renderer: 'select',
        props: {
          placeholder: 'Select vendor',
          source: {
            key: 'vendors',
            operation: 'bill-vendor-options',
            scope: { pageSize: 200, active: 'true' },
            load: async (context) => (await loadVendors(context)).data.map((vend) => ({ id: vend.id, label: `${vend.code} - ${vend.name}` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
    },
    departmentId: {
      label: 'Department',
      display: { read: (record: { departmentCode: string; departmentName: string }) => `${record.departmentCode} - ${record.departmentName}` },
      input: {
        renderer: 'select',
        props: {
          placeholder: 'Select department',
          source: {
            key: 'departments',
            operation: 'bill-department-options',
            scope: { pageSize: 200, active: 'true' },
            load: async (context) => (await loadDepartments(context)).data.map((dept) => ({ id: dept.id, label: `${dept.code} - ${dept.name}` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
    },
    sourceRequestNumber: {
      label: 'Source Request',
      display: { read: (record: { sourceRequestNumber: string | null }) => record.sourceRequestNumber ?? '-' },
    },
    invoiceDate: {
      label: 'Invoice Date',
      display: { read: (record: { invoiceDate: string }) => formatIsoDate(record.invoiceDate) },
      input: { renderer: 'date', props: { placeholder: 'Select invoice date' } },
    },
    dueDate: {
      label: 'Due Date',
      display: { read: (record: { dueDate: string }) => formatIsoDate(record.dueDate) },
      input: { renderer: 'date', props: { placeholder: 'Select due date' } },
    },
    amountCents: {
      label: 'Amount',
      display: { read: (record: { amountCents: number }) => formatCents(record.amountCents) },
      input: { renderer: 'number', initialValue: 0, props: { min: 0, step: 100, placeholder: 'Amount in cents' } },
    },
    status: {
      label: 'Status',
      display: { renderer: 'chip', props: { options: vendorBillStatusOptions } },
    },
    postedAt: { label: 'Posted At', display: { format: 'datetime' } },
    paidAt: { label: 'Paid At', display: { format: 'datetime' } },
    notes: {
      label: 'Notes',
      display: { read: (record: { notes: string | null }) => record.notes ?? '-' },
      input: { renderer: 'textarea', props: { rows: 3, placeholder: 'Invoice reference or accounting notes' } },
    },
    createdAt: { label: 'Created At', display: { format: 'datetime' } },
    updatedAt: { label: 'Updated At', display: { format: 'datetime' } },
  },
  list: {
    ...vendorBillRoutes.list.access,
    querySchema,
    load: api.collection(vendorBillRoutes.list.path),
    columns: {
      billNumber: { sortable: true, class: 'tabular-nums' },
      vendorId: {},
      departmentId: {},
      status: { align: 'center', sortable: true },
      invoiceDate: { sortable: true, class: 'tabular-nums' },
      dueDate: { sortable: true, class: 'tabular-nums' },
      amountCents: { align: 'end', sortable: true, class: 'tabular-nums' },
    },
    footerRows: ({ records }) => {
      if (!records.length) return []
      const sumCents = records.reduce((sum, row) => sum + row.amountCents, 0)
      return [
        {
          key: 'totals',
          cells: {
            billNumber: { text: `${records.length} ${records.length === 1 ? 'bill' : 'bills'}` },
            amountCents: { text: formatCents(sumCents), align: 'end', class: 'tabular-nums font-medium' },
          },
        },
      ]
    },
  },
  exports: {
    list: {
      permission: api.permission('GET', '/vendor-bills/export'),
      downloads: [
        {
          label: 'Export CSV',
          run: async ({ query }) => {
            const q = query as Record<string, string | undefined>
            await api.download('/vendor-bills/export', {
              params: {
                query: {
                  ...(q.search ? { search: q.search } : {}),
                  ...(q.status ? { status: q.status as 'draft' | 'posted' | 'paid' } : {}),
                  ...(q.vendorId ? { vendorId: q.vendorId } : {}),
                  ...(q.departmentId ? { departmentId: q.departmentId } : {}),
                  ...(q.invoiceDateFrom ? { invoiceDateFrom: q.invoiceDateFrom } : {}),
                  ...(q.invoiceDateTo ? { invoiceDateTo: q.invoiceDateTo } : {}),
                  ...(q.sort ? { sort: q.sort as 'billNumber' | 'invoiceDate' | 'dueDate' | 'amountCents' | 'status' | 'createdAt' } : {}),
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
    ...vendorBillRoutes.create.access,
    schema: vendorBillFormSchema,
    fields: ['billNumber', 'vendorId', 'departmentId', 'invoiceDate', 'dueDate', 'amountCents', 'notes'],
    invalidates: ['departments', 'vendors'],
    submit: (body) =>
      api.call(vendorBillRoutes.create.method, vendorBillRoutes.create.path, {
        body: {
          billNumber: body.billNumber,
          vendorId: body.vendorId,
          departmentId: body.departmentId,
          invoiceDate: body.invoiceDate,
          dueDate: body.dueDate,
          amountCents: body.amountCents,
          notes: body.notes?.trim() || null,
        },
      }),
  },
  detail: {
    ...vendorBillRoutes.detail.access,
    title: 'Vendor Bill Detail',
    load: loadDetail,
    fields: ['billNumber', 'status', 'vendorId', 'departmentId', 'sourceRequestNumber', 'invoiceDate', 'dueDate', 'amountCents', 'postedAt', 'paidAt', 'notes', 'createdAt', 'updatedAt'],
  },
  update: {
    ...vendorBillRoutes.update.access,
    visible: ({ record }) => record?.status === 'draft',
    schema: vendorBillFormSchema,
    fields: ['billNumber', 'vendorId', 'departmentId', 'invoiceDate', 'dueDate', 'amountCents', 'notes'],
    invalidates: ['departments', 'vendors'],
    load: loadDetail,
    toDraft: (record) => ({
      billNumber: record.billNumber,
      vendorId: record.vendorId,
      departmentId: record.departmentId,
      invoiceDate: record.invoiceDate,
      dueDate: record.dueDate,
      amountCents: record.amountCents,
      notes: record.notes ?? '',
    }),
    submit: (body, { id }) =>
      api.call(vendorBillRoutes.update.method, vendorBillRoutes.update.path, {
        params: { path: { id } },
        body: {
          billNumber: body.billNumber,
          vendorId: body.vendorId,
          departmentId: body.departmentId,
          invoiceDate: body.invoiceDate,
          dueDate: body.dueDate,
          amountCents: body.amountCents,
          notes: body.notes?.trim() || null,
        },
      }),
  },
  delete: {
    permission: api.permission('DELETE', '/vendor-bills/delete/{id}'),
    visible: ({ record }) => record?.status === 'draft',
    confirmTitle: 'Delete Vendor Bill',
    confirmMessage: 'Delete this draft vendor bill? Posted or paid bills cannot be deleted.',
    invalidates: ['departments', 'vendors', 'purchase-requests'],
    run: (record) => api.call('DELETE', '/vendor-bills/delete/{id}', { params: { path: { id: record.id } } }),
  },
})
