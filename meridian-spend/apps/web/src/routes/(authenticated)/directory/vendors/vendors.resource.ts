import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api, collectionQueryFields } from '@/framework/api'
import { vendorRoutes } from '@/framework/routeAccess'
import { formatCents } from '@/utils/format'
import { activeStatusOptions } from '../departments/departments.resource'

const loadDetail = api.record(vendorRoutes.detail.path)

export const vendorCategoryOptions = {
  software: { label: 'Software', color: 'info' as const },
  hardware: { label: 'Hardware', color: 'neutral' as const },
  services: { label: 'Services', color: 'success' as const },
  facilities: { label: 'Facilities', color: 'warning' as const },
  logistics: { label: 'Logistics', color: 'neutral' as const },
}

export const vendorCategorySelectData = [
  { id: 'software', name: 'Software' },
  { id: 'hardware', name: 'Hardware' },
  { id: 'services', name: 'Services' },
  { id: 'facilities', name: 'Facilities' },
  { id: 'logistics', name: 'Logistics' },
]

const querySchema = z.object({
  ...collectionQueryFields,
  category: z.enum(['software', 'hardware', 'services', 'facilities', 'logistics']).optional(),
  active: z.enum(['true', 'false']).optional(),
  sort: z.enum(['code', 'name', 'category', 'paymentTermsDays', 'createdAt']).optional(),
})

const vendorFormSchema = z.strictObject({
  code: z.string().trim().min(1, 'Code is required.').max(24),
  name: z.string().trim().min(1, 'Vendor name is required.').max(160),
  category: z.enum(['software', 'hardware', 'services', 'facilities', 'logistics']),
  paymentTermsDays: z.number().int().min(0, 'Must be 0 or greater.').max(365),
  contactName: z.string().trim().min(1, 'Contact name is required.').max(160),
  contactEmail: z.string().trim().email('Enter a valid email address.').max(240),
  taxId: z.string().trim().max(64).nullable().optional(),
  active: z.boolean(),
})

const vendorDetailSchema = api.recordSchema(vendorRoutes.detail.path)
export type VendorRecord = z.output<typeof vendorDetailSchema>

export const vendors = defineResource({
  key: 'vendors',
  identity: (record: VendorRecord) => record.id,
  fields: {
    code: { label: 'Code', input: { renderer: 'text', props: { placeholder: 'e.g. VND-107' } } },
    name: { label: 'Vendor', input: { renderer: 'text', props: { placeholder: 'Acme Cloud Services' } } },
    category: {
      label: 'Category',
      display: { renderer: 'chip', props: { options: vendorCategoryOptions } },
      input: { renderer: 'select', initialValue: 'software', props: { data: vendorCategorySelectData } },
    },
    paymentTermsDays: {
      label: 'Payment Terms',
      display: { read: (record: { paymentTermsDays: number }) => (record.paymentTermsDays === 0 ? 'Due on Receipt' : `Net ${record.paymentTermsDays}`) },
      input: { renderer: 'number', initialValue: 30, props: { min: 0, max: 365, step: 5 } },
    },
    contactName: { label: 'Contact', input: { renderer: 'text', props: { placeholder: 'Primary billing contact' } } },
    contactEmail: { label: 'Email', input: { renderer: 'text', props: { placeholder: 'billing@vendor.example' } } },
    taxId: {
      label: 'Tax ID',
      display: { read: (record: { taxId: string | null }) => record.taxId ?? '-' },
      input: { renderer: 'text', props: { placeholder: 'Optional tax identifier' } },
    },
    active: {
      label: 'Status',
      display: {
        read: (record: { active: boolean }) => String(record.active),
        renderer: 'chip',
        props: { options: activeStatusOptions },
      },
      input: { renderer: 'switch', initialValue: true },
    },
    requestCount: { label: 'Requests', display: { format: 'number' } },
    billCount: { label: 'Bills', display: { format: 'number' } },
    totalBilledCents: {
      label: 'Total Billed',
      display: { read: (record: { totalBilledCents: number }) => formatCents(record.totalBilledCents) },
    },
    createdAt: { label: 'Created At', display: { format: 'datetime' } },
    updatedAt: { label: 'Updated At', display: { format: 'datetime' } },
  },
  list: {
    ...vendorRoutes.list.access,
    querySchema,
    load: api.collection(vendorRoutes.list.path),
    columns: {
      code: { sortable: true },
      name: { sortable: true },
      category: { align: 'center', sortable: true },
      paymentTermsDays: { sortable: true, class: 'tabular-nums' },
      contactName: {},
      totalBilledCents: { align: 'end', class: 'tabular-nums' },
      active: { align: 'center' },
    },
  },
  create: {
    ...vendorRoutes.create.access,
    schema: vendorFormSchema,
    fields: ['code', 'name', 'category', 'paymentTermsDays', 'contactName', 'contactEmail', 'taxId', 'active'],
    submit: (body) =>
      api.call(vendorRoutes.create.method, vendorRoutes.create.path, {
        body: {
          code: body.code,
          name: body.name,
          category: body.category,
          paymentTermsDays: body.paymentTermsDays,
          contactName: body.contactName,
          contactEmail: body.contactEmail,
          taxId: body.taxId?.trim() || null,
          active: body.active,
        },
      }),
  },
  detail: {
    ...vendorRoutes.detail.access,
    title: 'Vendor Detail',
    load: loadDetail,
    fields: ['code', 'name', 'category', 'active', 'paymentTermsDays', 'contactName', 'contactEmail', 'taxId', 'requestCount', 'billCount', 'totalBilledCents', 'createdAt', 'updatedAt'],
  },
  update: {
    ...vendorRoutes.update.access,
    schema: vendorFormSchema,
    fields: ['code', 'name', 'category', 'paymentTermsDays', 'contactName', 'contactEmail', 'taxId', 'active'],
    load: loadDetail,
    toDraft: (record) => ({
      code: record.code,
      name: record.name,
      category: record.category,
      paymentTermsDays: record.paymentTermsDays,
      contactName: record.contactName,
      contactEmail: record.contactEmail,
      taxId: record.taxId ?? '',
      active: record.active,
    }),
    submit: (body, { id }) =>
      api.call(vendorRoutes.update.method, vendorRoutes.update.path, {
        params: { path: { id } },
        body: {
          code: body.code,
          name: body.name,
          category: body.category,
          paymentTermsDays: body.paymentTermsDays,
          contactName: body.contactName,
          contactEmail: body.contactEmail,
          taxId: body.taxId?.trim() || null,
          active: body.active,
        },
      }),
  },
  delete: {
    permission: api.permission('DELETE', '/vendors/delete/{id}'),
    confirmTitle: 'Delete Vendor',
    confirmMessage: 'Delete this vendor? Vendors with purchase requests or vendor bills cannot be deleted.',
    run: (record) => api.call('DELETE', '/vendors/delete/{id}', { params: { path: { id: record.id } } }),
  },
})
